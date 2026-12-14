import { z } from "zod";

const NoteShareItemSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(120),
  content: z.string().max(25000),
  tag: z.string().max(32).optional(),
  color: z.string().max(24).optional(),
  pinned: z.boolean().optional(),
  updatedAt: z.union([z.string().max(48), z.number()]).optional(),
});

export const WorkspaceSnapshotSchema = z.object({
  version: z.literal(1).optional().default(1),
  themeMode: z.enum(["dark", "night", "light"]).optional(),
  accent: z.string().max(40).optional(),
  wallpaper: z.string().max(2048).optional(),
  osMode: z.enum(["mac", "win"]).optional(),
  dockPosition: z.enum(["bottom", "left", "right"]).optional(),
  glassAlpha: z.number().min(0.1).max(1).optional(),
  compact: z.boolean().optional(),
  reduceMotion: z.boolean().optional(),
  notes: z.union([z.string().max(100000), z.array(NoteShareItemSchema).max(50)]).optional(),
  customFiles: z.string().max(100000).optional(),
  calcHistory: z.string().max(20000).optional(),
  exportedAt: z.string().max(64).optional(),
});

export type WorkspaceSnapshot = z.infer<typeof WorkspaceSnapshotSchema>;

const SHARE_PREFIX = "POS1:";

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const binary = atob(normalized + "=".repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeWorkspaceShareCode(snapshot: WorkspaceSnapshot): string {
  const compactPayload: WorkspaceSnapshot = {
    version: 1,
    themeMode: snapshot.themeMode,
    accent: snapshot.accent,
    wallpaper: snapshot.wallpaper?.startsWith("data:") ? undefined : snapshot.wallpaper,
    osMode: snapshot.osMode,
    dockPosition: snapshot.dockPosition,
    glassAlpha: snapshot.glassAlpha,
    compact: snapshot.compact,
    reduceMotion: snapshot.reduceMotion,
    notes: Array.isArray(snapshot.notes) ? snapshot.notes.slice(0, 10) : snapshot.notes,
  };
  return `${SHARE_PREFIX}${toBase64Url(JSON.stringify(compactPayload))}`;
}

export function parseAndValidateWorkspaceImport(rawInput: string): {
  ok: boolean;
  data?: WorkspaceSnapshot;
  error?: string;
} {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) return { ok: false, error: "Import payload is empty." };

  let jsonStr = trimmed;
  if (trimmed.startsWith(SHARE_PREFIX)) {
    try {
      jsonStr = fromBase64Url(trimmed.slice(SHARE_PREFIX.length));
    } catch {
      return { ok: false, error: "Invalid Portfolio OS share code." };
    }
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(jsonStr);
  } catch {
    return { ok: false, error: "Could not parse workspace JSON." };
  }

  const result = WorkspaceSnapshotSchema.safeParse(parsedRaw);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    return {
      ok: false,
      error: firstIssue
        ? `Invalid workspace field (${firstIssue.path.join(".") || "root"}): ${firstIssue.message}`
        : "Workspace payload failed schema validation.",
    };
  }
  return { ok: true, data: result.data };
}
