import crypto from "node:crypto";
import { Router } from "express";
import { isDbConnected, ProjectLikeModel, ProjectFeedbackModel, ContactInquiryModel } from "../db.js";
import { isSafeResourceId, sanitizePlain, isValidEmail } from "../lib/sanitize.js";
import { validate, schemas } from "../lib/validate.js";

export function createProjectsRouter({ io, store, sessionMgr, adminAuth, limiters, securityLog = null }) {
  const router = Router();
  const { state, addActivity, recordProjectView } = store;
  const { getVerifiedSessionFromReq } = sessionMgr;
  const { requireAdmin } = adminAuth;
  const { strictSubmissionLimiter } = limiters;

  function getAvailabilityPayload() {
    const rawJson = (process.env.AVAILABILITY_JSON || "").trim();
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson);
        if (parsed && typeof parsed === "object") {
          return {
            ok: true,
            available: parsed.available !== false,
            status: String(parsed.status || "open"),
            label: String(parsed.label || "Open for Freelance & Part-Time Work"),
            responseTime: String(parsed.responseTime || "Usually replies within 24h"),
            location: String(parsed.location || "Manila, PH (Remote Friendly)"),
            turnstileSiteKey: (process.env.TURNSTILE_SITE_KEY || "").trim(),
          };
        }
      } catch {}
    }
    const status = (process.env.AVAILABILITY_STATUS || "open").trim().toLowerCase();
    return {
      ok: true,
      available: status !== "unavailable" && status !== "closed",
      status,
      label: (process.env.AVAILABILITY_LABEL || "Open for Freelance & Part-Time Work").trim(),
      responseTime: (process.env.AVAILABILITY_RESPONSE_TIME || "Usually replies within 24h").trim(),
      location: (process.env.AVAILABILITY_LOCATION || "Manila, PH (Remote Friendly)").trim(),
      turnstileSiteKey: (process.env.TURNSTILE_SITE_KEY || "").trim(),
    };
  }

  function dispatchContactNotifications(inquiry) {
    const resendKey = (process.env.RESEND_API_KEY || "").trim();
    const notifyEmail = (process.env.CONTACT_NOTIFY_EMAIL || "").trim();
    const fromEmail = (process.env.RESEND_FROM_EMAIL || "Portfolio OS <onboarding@resend.dev>").trim();
    if (resendKey && notifyEmail) {
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [notifyEmail],
          reply_to: inquiry.email,
          subject: `[Portfolio OS] ${inquiry.subject}`,
          text: `New inquiry from ${inquiry.name} <${inquiry.email}>\n\nSubject: ${inquiry.subject}\n\n${inquiry.message}`,
        }),
        signal: AbortSignal.timeout(6000),
      }).catch((err) => console.error("[Contact Resend Notify Error]:", err.message));
    }

    const discordWebhook = (process.env.DISCORD_WEBHOOK_URL || "").trim();
    if (discordWebhook && /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//i.test(discordWebhook)) {
      fetch(discordWebhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: `**New Portfolio OS Inquiry**\n**From:** ${inquiry.name} (${inquiry.email})\n**Subject:** ${inquiry.subject}\n>>> ${inquiry.message.slice(0, 600)}`,
        }),
        signal: AbortSignal.timeout(6000),
      }).catch((err) => console.error("[Contact Discord Webhook Error]:", err.message));
    }

    const tgToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
    const tgChatId = (process.env.TELEGRAM_CHAT_ID || "").trim();
    if (tgToken && tgChatId) {
      fetch(`https://api.telegram.org/bot${encodeURIComponent(tgToken)}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: tgChatId,
          text: `New Portfolio OS Inquiry\nFrom: ${inquiry.name} (${inquiry.email})\nSubject: ${inquiry.subject}\n\n${inquiry.message.slice(0, 600)}`,
        }),
        signal: AbortSignal.timeout(6000),
      }).catch((err) => console.error("[Contact Telegram Notify Error]:", err.message));
    }
  }

  router.get("/api/availability", (req, res) => {
    res.json(getAvailabilityPayload());
  });

  router.get("/api/projects", (req, res) => res.json(state.projects));

  router.post("/api/projects/:id/view", (req, res) => {
    const { id } = req.params;
    if (!isSafeResourceId(id) || !state.projects.some((item) => item.id === id)) {
      return res.status(404).json({ ok: false, error: "Project not found" });
    }
    const verified = getVerifiedSessionFromReq(req);
    recordProjectView(id, verified?.sessionId || "");
    res.json({ ok: true, id });
  });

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
    res.json({ count: state.contactInquiries.length, inquiries: state.contactInquiries.slice(0, 50) });
  });

  router.patch(
    "/api/contact/inquiries/:id/status",
    requireAdmin,
    validate({ body: schemas.inquiryStatusBody }),
    (req, res) => {
      const { id } = req.params;
      const target = state.contactInquiries.find((i) => i.id === id);
      if (!target) {
        return res.status(404).json({ ok: false, error: "Inquiry not found" });
      }
      target.status = req.validated.body.status;
      if (isDbConnected) {
        ContactInquiryModel.updateOne({ id }, { $set: { status: target.status } }).catch((err) =>
          console.error("[DB] Failed to update inquiry status:", err.message)
        );
      }
      securityLog?.recordFromReq(req, {
        event: "admin_action",
        severity: "info",
        detail: `Admin updated inquiry ${id} status to ${target.status}.`,
      });
      res.json({ ok: true, inquiry: target });
    }
  );

  router.post(
    "/api/contact",
    strictSubmissionLimiter,
    validate({ body: schemas.contactBody }),
    async (req, res) => {
      const { name, email, subject, message, turnstileToken, website, company_url } = req.body || {};

      if ((typeof website === "string" && website.trim()) || (typeof company_url === "string" && company_url.trim())) {
        return res.status(201).json({
          ok: true,
          message: "Thank you! Your message has been received.",
        });
      }

      const turnstileSecret = (process.env.TURNSTILE_SECRET_KEY || "").trim();
      if (turnstileSecret) {
        if (!turnstileToken || typeof turnstileToken !== "string") {
          return res.status(400).json({ ok: false, error: "Please complete the human verification challenge." });
        }
        try {
          const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              secret: turnstileSecret,
              response: turnstileToken.trim(),
            }),
            signal: AbortSignal.timeout(8000),
          });
          const verifyData = await verifyRes.json().catch(() => ({ success: false }));
          if (!verifyData?.success) {
            return res.status(400).json({ ok: false, error: "Turnstile verification failed. Please retry." });
          }
        } catch {
          return res.status(503).json({ ok: false, error: "Unable to verify human challenge right now." });
        }
      }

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

      const requireDbForCritical = process.env.REQUIRE_DB_FOR_CRITICAL_WRITES === "true";
      if (requireDbForCritical && !isDbConnected) {
        securityLog?.recordFromReq(req, {
          event: "db_outage_reject",
          severity: "high",
          detail: "Rejected critical contact inquiry write while MongoDB persistence is disconnected.",
        });
        return res.status(503).json({
          ok: false,
          error: "Database persistence is temporarily unavailable. Please try again shortly.",
        });
      }

      const inquiry = {
        id: `inq-${crypto.randomUUID()}`,
        name: cleanName,
        email: cleanEmail,
        subject: cleanSubject,
        message: cleanMsg,
        status: "new",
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
      dispatchContactNotifications(inquiry);
      res.status(201).json({
        ok: true,
        id: inquiry.id,
        persisted: isDbConnected,
        message: `Thank you, ${cleanName}! Your message was successfully recorded. James will get back to ${cleanEmail} soon.`,
      });
    }
  );

  return router;
}
