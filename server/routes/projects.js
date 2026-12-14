import crypto from "node:crypto";
import { Router } from "express";
import { isDbConnected, ProjectLikeModel, ProjectFeedbackModel, ContactInquiryModel } from "../db.js";
import { isSafeResourceId, sanitizePlain, isValidEmail } from "../lib/sanitize.js";
import { validate, schemas } from "../lib/validate.js";

export function createProjectsRouter({ io, store, sessionMgr, adminAuth, limiters }) {
  const router = Router();
  const { state, addActivity } = store;
  const { getVerifiedSessionFromReq } = sessionMgr;
  const { requireAdmin } = adminAuth;
  const { strictSubmissionLimiter } = limiters;

  router.get("/api/projects", (req, res) => res.json(state.projects));

  router.get("/api/projects/likes", (req, res) => {
    const out = Object.create(null);
    for (const [k, v] of state.projectLikes.entries()) out[k] = v;
    res.json(out);
  });

  router.post(
    "/api/projects/:id/like",
    strictSubmissionLimiter,
    validate({ body: schemas.projectLikeBody }),
    (req, res) => {
      const { id } = req.params;
      if (!isSafeResourceId(id)) {
        return res.status(404).json({ ok: false, error: "Project not found" });
      }
      const p = state.projects.find((item) => item.id === id);
      if (!p) {
        return res.status(404).json({ ok: false, error: "Project not found" });
      }
      const verified = getVerifiedSessionFromReq(req);
      if (!verified) {
        return res.status(401).json({ ok: false, error: "Valid session token required." });
      }

      const { action } = req.body || {};
      let voters = state.projectLikeVoters.get(id);
      if (!voters) {
        voters = new Set();
        state.projectLikeVoters.set(id, voters);
      }

      const hadLiked = voters.has(verified.sessionId);
      let next = state.projectLikes.get(id) || 0;

      if (action === "unlike") {
        if (!hadLiked) {
          return res.json({ id, count: next, liked: false });
        }
        voters.delete(verified.sessionId);
        next = Math.max(0, next - 1);
      } else {
        if (hadLiked) {
          return res.json({ id, count: next, liked: true });
        }
        voters.add(verified.sessionId);
        next = next + 1;
      }

      state.projectLikes.set(id, next);
      if (isDbConnected) {
        if (action === "unlike") {
          ProjectLikeModel.deleteOne({ projectId: id, sessionId: verified.sessionId }).catch((err) =>
            console.error("[DB] Failed to remove project like:", err.message)
          );
        } else {
          ProjectLikeModel.updateOne(
            { projectId: id, sessionId: verified.sessionId },
            { $set: { projectId: id, sessionId: verified.sessionId, ts: Date.now() } },
            { upsert: true }
          ).catch((err) => console.error("[DB] Failed to save project like:", err.message));
        }
      }
      io.emit("project:liked", { id, count: next });
      if (action !== "unlike") {
        addActivity("project", `Project "${p.title}" received a star!`);
      }
      res.json({ id, count: next, liked: voters.has(verified.sessionId) });
    }
  );

  router.get("/api/projects/stats", (req, res) => {
    let totalLikes = 0;
    for (const v of state.projectLikes.values()) totalLikes += Number(v) || 0;
    const stacks = Array.from(new Set(state.projects.flatMap((p) => p.stack)));
    res.json({
      totalProjects: state.projects.length,
      totalLikes,
      categories: Array.from(new Set(state.projects.map((p) => p.category))),
      techStack: stacks,
      lastUpdated: "2026",
    });
  });

  router.get("/api/projects/:id/feedback", (req, res) => {
    const { id } = req.params;
    const list = state.projectFeedbackList.filter((f) => f.projectId === id);
    res.json(list);
  });

  router.post(
    "/api/projects/:id/feedback",
    strictSubmissionLimiter,
    validate({ body: schemas.projectFeedbackBody }),
    (req, res) => {
      const { id } = req.params;
      if (!isSafeResourceId(id) || !state.projects.some((item) => item.id === id)) {
        return res.status(404).json({ ok: false, error: "Project not found" });
      }
      const { author, role, rating, comment } = req.body || {};

      const cleanAuthor = sanitizePlain(author, 50) || "Anonymous Visitor";
      const cleanRole = sanitizePlain(role || "Developer", 40);
      const cleanRating = Math.min(5, Math.max(1, Number(rating) || 5));
      const cleanComment = sanitizePlain(comment, 600);

      if (!cleanComment || cleanComment.length < 3) {
        return res.status(400).json({ ok: false, error: "Validation Error", details: ["Comment is required (minimum 3 characters)."] });
      }

      const newFeedback = {
        id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: id,
        author: cleanAuthor,
        role: cleanRole,
        rating: cleanRating,
        comment: cleanComment,
        ts: Date.now(),
      };

      state.projectFeedbackList.unshift(newFeedback);
      const perProjectIds = new Set(
        state.projectFeedbackList.filter((f) => f.projectId === id).slice(0, 50).map((f) => f.id)
      );
      state.projectFeedbackList = state.projectFeedbackList
        .filter((f) => f.projectId !== id || perProjectIds.has(f.id))
        .slice(0, 500);
      if (isDbConnected) {
        ProjectFeedbackModel.create(newFeedback).catch((err) =>
          console.error("[DB] Failed to save project feedback:", err.message)
        );
      }
      io.emit("project:feedback", newFeedback);
      const p = state.projects.find((item) => item.id === id);
      addActivity("project", `${cleanAuthor} reviewed "${p ? p.title : id}" (${cleanRating}★)`);
      res.status(201).json(newFeedback);
    }
  );

  router.get("/api/contact/inquiries", requireAdmin, (req, res) => {
    res.json({ count: state.contactInquiries.length, inquiries: state.contactInquiries.slice(0, 20) });
  });

  router.post(
    "/api/contact",
    strictSubmissionLimiter,
    validate({ body: schemas.contactBody }),
    (req, res) => {
      const { name, email, subject, message } = req.body || {};
      const errors = [];

      const cleanName = sanitizePlain(name, 60);
      const cleanEmail = sanitizePlain(email, 100);
      const cleanSubject = sanitizePlain(subject || "General Inquiry", 120);
      const cleanMsg = sanitizePlain(message, 1500);

      if (!cleanName || cleanName.length < 2) errors.push("Your name is required (minimum 2 characters).");
      if (!cleanEmail || !isValidEmail(cleanEmail)) errors.push("Please enter a valid email address (e.g. name@domain.com).");
      if (!cleanMsg || cleanMsg.length < 5) errors.push("Message body must be at least 5 characters long.");

      if (errors.length > 0) {
        return res.status(400).json({ ok: false, error: "Validation Error", details: errors });
      }

      const inquiry = {
        id: `inq-${crypto.randomUUID()}`,
        name: cleanName,
        email: cleanEmail,
        subject: cleanSubject,
        message: cleanMsg,
        ts: Date.now(),
      };

      state.contactInquiries.unshift(inquiry);
      if (state.contactInquiries.length > 50) state.contactInquiries = state.contactInquiries.slice(0, 50);
      addActivity("contact", "New inquiry received");
      if (isDbConnected) {
        ContactInquiryModel.create(inquiry).catch((err) =>
          console.error("[DB] Failed to save contact inquiry:", err.message)
        );
      }
      res.status(201).json({
        ok: true,
        message: `Thank you, ${cleanName}! Your message was successfully recorded. James will get back to ${cleanEmail} soon.`,
      });
    }
  );

  return router;
}
