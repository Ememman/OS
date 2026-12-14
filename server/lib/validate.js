import { z } from "zod";

function formatIssues(error) {
  const issues = Array.isArray(error?.issues) ? error.issues : [];
  return issues.map((issue) => {
    const pathStr = Array.isArray(issue.path) && issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
    return `${pathStr}${issue.message}`;
  });
}

export function validate(schemas = {}) {
  return (req, res, next) => {
    const details = [];
    req.validated = {};

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params || {});
      if (!parsed.success) details.push(...formatIssues(parsed.error));
      else req.validated.params = parsed.data;
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query || {});
      if (!parsed.success) details.push(...formatIssues(parsed.error));
      else req.validated.query = parsed.data;
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body ?? {});
      if (!parsed.success) details.push(...formatIssues(parsed.error));
      else req.validated.body = parsed.data;
    }

    if (details.length > 0) {
      return res.status(400).json({
        ok: false,
        error: "Validation Error",
        details,
      });
    }
    return next();
  };
}

export const schemas = {
  updatesQuery: z.object({
    tag: z.string().max(40).optional(),
    category: z.string().max(40).optional(),
    priority: z.string().max(24).optional(),
    status: z.string().max(24).optional(),
    q: z.string().max(120).optional(),
    sort: z.enum(["latest", "oldest", "popular", "number"]).optional().catch("latest"),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    all: z.enum(["true", "false"]).optional(),
  }),

  createUpdateBody: z.object({
    title: z.string().min(3, "Title must be at least 3 characters.").max(160),
    tag: z.string().max(40).optional(),
    category: z.string().max(40).optional(),
    body: z.string().min(5, "Body must be at least 5 characters.").max(4000),
    date: z.string().max(32).optional(),
    pinned: z.boolean().optional(),
  }),

  updateReactBody: z.object({
    type: z.enum(["heart", "fire", "rocket", "party"]).optional(),
    action: z.enum(["add", "remove", "toggle"]).optional(),
  }),

  projectLikeBody: z.object({
    action: z.enum(["like", "unlike"]).optional(),
  }),

  projectFeedbackBody: z.object({
    author: z.string().max(80).optional(),
    role: z.string().max(60).optional(),
    rating: z.coerce.number().min(1).max(5).optional(),
    comment: z.string().min(3, "Comment is required (minimum 3 characters).").max(600),
  }),

  contactBody: z.object({
    name: z.string().min(2, "Your name is required (minimum 2 characters).").max(80),
    email: z.string().email("Please enter a valid email address (e.g. name@domain.com).").max(120),
    subject: z.string().max(120).optional(),
    message: z.string().min(5, "Message body must be at least 5 characters long.").max(1500),
    turnstileToken: z.string().max(2048).optional(),
    website: z.string().max(200).optional(),
    company_url: z.string().max(200).optional(),
  }),

  inquiryStatusBody: z.object({
    status: z.enum(["new", "read", "replied"]),
  }),

  adminLoginBody: z.object({
    apiKey: z.string().min(1, "Admin key is required").max(256),
  }),

  assistantBody: z.object({
    message: z.string().trim().min(1, "Question is required.").max(300, "Question cannot exceed 300 characters."),
  }),

  diagnosticsQuery: z.object({
    fps: z.coerce.number().min(1).max(240).optional(),
    pingMs: z.coerce.number().min(0).max(60000).optional(),
  }),

  systemLogsQuery: z.object({
    level: z.string().max(24).optional(),
    module: z.string().max(40).optional(),
  }),

  noteBody: z.object({
    id: z.string().min(1).max(64),
    title: z.string().max(200).optional(),
    content: z.string().optional(),
    tag: z.string().max(40).optional(),
    color: z.string().max(32).optional(),
    pinned: z.boolean().optional(),
    updatedAt: z.union([z.string().max(64), z.number()]).optional(),
  }),

  notesSyncBody: z.object({
    notes: z.array(z.record(z.string(), z.unknown())).max(100, "Sync payload cannot exceed 100 notes."),
  }),

  calcConvertQuery: z.object({
    type: z.string().max(20).optional(),
    from: z.string().max(20).optional(),
    to: z.string().max(20).optional(),
    value: z.string().max(40).optional(),
  }),

  snippetsQuery: z.object({
    lang: z.string().max(32).optional(),
    q: z.string().max(120).optional(),
  }),

  createSnippetBody: z.object({
    title: z.string().min(2, "Title must be at least 2 characters.").max(120),
    language: z.string().max(32).optional(),
    code: z.string().min(1, "Code content cannot be empty."),
    description: z.string().max(400).optional(),
    category: z.string().max(60).optional(),
  }),

  runSnippetBody: z.object({
    code: z.string().min(1, "No code provided"),
    language: z.string().max(32).optional(),
  }),

  leaderboardQuery: z.object({
    game: z.string().max(32).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  }),

  gameRunStartBody: z.object({
    game: z.string().min(1).max(32),
  }),

  leaderboardPostBody: z.object({
    game: z.string().min(1).max(32),
    player: z.string().max(40).optional(),
    score: z.coerce.number().finite(),
    details: z.string().max(100).optional(),
    time: z.string().max(40).optional(),
    runId: z.string().max(512).optional(),
  }),

  filesQuery: z.object({
    path: z.string().max(160).optional(),
    search: z.string().max(120).optional(),
  }),

  createFileBody: z.object({
    id: z.string().max(64).optional(),
    name: z.string().min(1, "Filename is required").max(80),
    path: z.string().max(160).optional(),
    content: z.string().optional(),
    type: z.string().max(32).optional(),
  }),

  searchQuery: z.object({
    q: z.string().max(120).optional(),
  }),

  weatherQuery: z.object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
  }),

  guestbookQuery: z.object({
    search: z.string().max(120).optional(),
    role: z.string().max(40).optional(),
    sort: z.enum(["latest", "oldest", "popular"]).optional().catch("latest"),
  }),

  createGuestbookBody: z.object({
    name: z.string().min(2, "Name must be between 2 and 40 characters.").max(60),
    role: z.string().max(50).optional(),
    message: z.string().min(3, "Message must be between 3 and 500 characters.").max(600),
    avatar: z.string().optional(),
    link: z.string().max(250).optional(),
    location: z.string().max(80).optional(),
  }),

  guestbookReactBody: z.object({
    action: z.enum(["like", "unlike", "remove", "add"]).optional(),
  }),

  terminalExecBody: z.object({
    command: z.string().min(1, "Command is required").max(500),
  }),

  musicSearchQuery: z.object({
    q: z.string().max(120).optional(),
  }),

  browserSearchQuery: z.object({
    q: z.string().max(120).optional(),
    category: z.string().max(32).optional(),
  }),
};
