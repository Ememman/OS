import { Router } from "express";
import { toPublicChatMessage } from "../lib/state.js";
import { validate, schemas } from "../lib/validate.js";

export function createAdminRouter({ store, adminAuth, limiters }) {
  const router = Router();
  const { state } = store;
  const { verifyRawAdminKey, issueOwnerToken, requireAdmin } = adminAuth;
  const { strictSubmissionLimiter } = limiters;

  router.post(
    "/api/admin/login",
    strictSubmissionLimiter,
    validate({ body: schemas.adminLoginBody }),
    (req, res) => {
      const provided = String(req.body?.apiKey || "").trim();

      if (!adminAuth.isConfigured()) {
        return res.status(503).json({ ok: false, error: "Admin API is not configured on this server." });
      }
      if (!verifyRawAdminKey(provided)) {
        return res.status(401).json({ ok: false, error: "Invalid admin API key." });
      }

      const issued = issueOwnerToken();
      return res.json({
        ok: true,
        role: "owner",
        token: issued.token,
        expiresAt: issued.expiresAt,
        expiresInSeconds: issued.expiresInSeconds,
      });
    }
  );

  router.get("/api/admin/verify", requireAdmin, (req, res) => {
    res.json({ ok: true, role: "owner" });
  });

  router.get("/api/admin/overview", requireAdmin, (req, res) => {
    res.json({
      ok: true,
      inquiries: state.contactInquiries.slice(0, 50),
      chatMessages: state.chatHistory.slice(-40).reverse().map(toPublicChatMessage),
      guestbook: state.guestbookEntries.slice(0, 30),
      updates: state.liveUpdates.slice(0, 25),
    });
  });

  return router;
}
