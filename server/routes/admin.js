import { Router } from "express";
import { toPublicChatMessage } from "../lib/state.js";
import { validate, schemas } from "../lib/validate.js";

const ADMIN_DISPLAY_NAME = "ADMIN_001";

export function createAdminRouter({ store, adminAuth, limiters, syncGithubUpdates }) {
  const router = Router();
  const { state, getRealOnlineCount } = store;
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
        username: ADMIN_DISPLAY_NAME,
        token: issued.token,
        expiresAt: issued.expiresAt,
        expiresInSeconds: issued.expiresInSeconds,
      });
    }
  );

  router.get("/api/admin/verify", requireAdmin, (req, res) => {
    res.json({ ok: true, role: "owner", username: ADMIN_DISPLAY_NAME });
  });

  router.get("/api/admin/overview", requireAdmin, async (req, res) => {
    if (!state.fullGithubBackfillDone && typeof syncGithubUpdates === "function") {
      try {
        await syncGithubUpdates(false);
      } catch {}
    }

    const sortedUpdates = [...state.liveUpdates].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      if (a.prNumber && b.prNumber) return b.prNumber - a.prNumber;
      return String(b.date || "").localeCompare(String(a.date || ""));
    });

    const chatMessages = [...state.chatHistory].reverse().map(toPublicChatMessage);
    const inquiries = [...state.contactInquiries];
    const guestbook = [...state.guestbookEntries];

    res.json({
      ok: true,
      username: ADMIN_DISPLAY_NAME,
      stats: {
        totalInquiries: inquiries.length,
        newInquiries: inquiries.filter((i) => (i.status || "new") === "new").length,
        totalChat: chatMessages.length,
        totalGuestbook: guestbook.length,
        totalUpdates: sortedUpdates.length,
        pinnedUpdates: sortedUpdates.filter((u) => Boolean(u.pinned)).length,
        onlineUsers: typeof getRealOnlineCount === "function" ? getRealOnlineCount() : 1,
      },
      inquiries,
      chatMessages,
      guestbook,
      updates: sortedUpdates,
    });
  });

  return router;
}
