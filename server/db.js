import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

export let isDbConnected = false;

const ChatMessageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    sessionId: { type: String, default: "", index: true },
    senderId: { type: String, default: "" },
    name: { type: String, required: true },
    text: { type: String, required: true },
    ts: { type: Number, required: true, index: true },
    reactions: { type: Map, of: Number, default: () => new Map() },
    userReactions: { type: Map, of: String, default: () => new Map() },
    replyTo: {
      id: String,
      name: String,
      text: String,
      removed: { type: Boolean, default: false },
    },
    isPinned: { type: Boolean, default: false, index: true },
    removed: { type: Boolean, default: false },
    channel: { type: String, enum: ["general", "projects", "feedback"], default: "general", index: true },
    isOwner: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ChatMessageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

const GameScoreSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    sessionId: { type: String, default: "", index: true },
    game: { type: String, required: true, index: true },
    gameName: { type: String, required: true },
    player: { type: String, required: true, index: true },
    score: { type: Number, required: true, index: true },
    details: { type: String, default: "" },
    time: { type: String, default: "" },
    badge: { type: String, default: "🎮 Player" },
    ts: { type: Number, required: true, index: true },
  },
  { timestamps: true }
);

GameScoreSchema.index({ game: 1, player: 1 });

const GuestbookSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    sessionId: { type: String, default: "", index: true },
    name: { type: String, required: true },
    role: { type: String, default: "Visitor" },
    message: { type: String, required: true },
    avatar: { type: String, default: "" },
    reactions: { type: Number, default: 0 },
    pinned: { type: Boolean, default: false },
    ts: { type: Number, required: true, index: true },
  },
  { timestamps: true }
);

const ContactInquirySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    subject: { type: String, default: "General Inquiry" },
    message: { type: String, required: true },
    status: { type: String, enum: ["new", "read", "replied"], default: "new", index: true },
    ts: { type: Number, required: true, index: true },
  },
  { timestamps: true }
);

ContactInquirySchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

const NoteSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    sessionId: { type: String, required: true, index: true },
    title: { type: String, default: "Untitled Note" },
    content: { type: String, default: "" },
    tag: { type: String, default: "general" },
    color: { type: String, default: "amber" },
    pinned: { type: Boolean, default: false },
    updatedAt: { type: String, default: () => new Date().toISOString() },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
NoteSchema.index({ sessionId: 1, id: 1 }, { unique: true });

const CloudFileSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    sessionId: { type: String, required: true, index: true },
    name: { type: String, required: true },
    path: { type: String, default: "/" },
    type: { type: String, default: "text" },
    size: { type: Number, default: 0 },
    mimeType: { type: String, default: "text/plain" },
    content: { type: String, default: "" },
    updatedAt: { type: Number, default: () => Date.now() },
    readOnly: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
CloudFileSchema.index({ sessionId: 1, id: 1 }, { unique: true });

const SnippetSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    sessionId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    language: { type: String, default: "javascript" },
    code: { type: String, required: true },
    description: { type: String, default: "" },
    category: { type: String, default: "Custom Snippet" },
    isCustom: { type: Boolean, default: true },
    createdAt: { type: Number, default: () => Date.now(), index: true },
  },
  { timestamps: false }
);
SnippetSchema.index({ sessionId: 1, id: 1 }, { unique: true });

const ProjectLikeSchema = new mongoose.Schema(
  {
    projectId: { type: String, required: true, index: true },
    sessionId: { type: String, required: true, index: true },
    ts: { type: Number, default: () => Date.now() },
  },
  { timestamps: true }
);
ProjectLikeSchema.index({ projectId: 1, sessionId: 1 }, { unique: true });

const ProjectFeedbackSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    projectId: { type: String, required: true, index: true },
    author: { type: String, required: true },
    role: { type: String, default: "Developer" },
    rating: { type: Number, required: true },
    comment: { type: String, required: true },
    ts: { type: Number, required: true, index: true },
  },
  { timestamps: true }
);

const UpdateReactionSchema = new mongoose.Schema(
  {
    updateId: { type: String, required: true, index: true },
    sessionId: { type: String, required: true, index: true },
    type: { type: String, required: true, enum: ["heart", "fire", "rocket", "party"] },
    ts: { type: Number, default: () => Date.now() },
  },
  { timestamps: true }
);
UpdateReactionSchema.index({ updateId: 1, sessionId: 1 }, { unique: true });

const UpdatePinSchema = new mongoose.Schema(
  {
    updateId: { type: String, required: true, unique: true, index: true },
    pinned: { type: Boolean, required: true, default: true },
    ts: { type: Number, default: () => Date.now() },
  },
  { timestamps: true }
);

const CustomUpdateSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    date: { type: String, required: true },
    tag: { type: String, default: "feature" },
    category: { type: String, default: "feature" },
    title: { type: String, required: true },
    body: { type: String, required: true },
    pinned: { type: Boolean, default: false },
    ts: { type: Number, default: () => Date.now(), index: true },
  },
  { timestamps: true }
);

const DailyAnalyticsSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, unique: true, index: true },
    uniqueSessions: { type: [String], default: [] },
    uniqueSessionCount: { type: Number, default: 0 },
    totalRequests: { type: Number, default: 0 },
    projectViews: { type: Map, of: Number, default: () => new Map() },
    latencyP50Ms: { type: Number, default: 0 },
    latencyP95Ms: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const ChatModel = mongoose.model("ChatMessage", ChatMessageSchema);
export const GameScoreModel = mongoose.model("GameScore", GameScoreSchema);
export const GuestbookModel = mongoose.model("Guestbook", GuestbookSchema);
export const ContactInquiryModel = mongoose.model("ContactInquiry", ContactInquirySchema);
export const NoteModel = mongoose.model("Note", NoteSchema);
export const CloudFileModel = mongoose.model("CloudFile", CloudFileSchema);
export const SnippetModel = mongoose.model("Snippet", SnippetSchema);
export const ProjectLikeModel = mongoose.model("ProjectLike", ProjectLikeSchema);
export const ProjectFeedbackModel = mongoose.model("ProjectFeedback", ProjectFeedbackSchema);
export const UpdateReactionModel = mongoose.model("UpdateReaction", UpdateReactionSchema);
export const UpdatePinModel = mongoose.model("UpdatePin", UpdatePinSchema);
export const CustomUpdateModel = mongoose.model("CustomUpdate", CustomUpdateSchema);
export const DailyAnalyticsModel = mongoose.model("DailyAnalytics", DailyAnalyticsSchema);

const connectedListeners = [];
export function onDatabaseConnected(fn) {
  if (typeof fn === "function") connectedListeners.push(fn);
}

mongoose.connection.on("connected", () => {
  isDbConnected = true;
  for (const fn of connectedListeners) {
    try {
      fn();
    } catch (e) {
      console.error("[MongoDB Listener Error]:", e.message);
    }
  }
});

mongoose.connection.on("disconnected", () => {
  isDbConnected = false;
  console.log("[MongoDB] Connection disconnected.");
});

mongoose.connection.on("error", (err) => {
  isDbConnected = false;
  console.error("[MongoDB] Connection error:", err.message);
});

let retryTimer = null;
let connectAttempts = 0;

export async function connectDB() {
  const uri = (process.env.MONGODB_URI || "").trim();

  if (!uri) {
    isDbConnected = false;
    console.warn("[MongoDB] MONGODB_URI is not set. Running with in-memory storage fallback.");
    return false;
  }

  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }

  try {
    mongoose.set("strictQuery", false);
    await mongoose.connect(uri, {
      dbName: "portfolio_os",
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });

    connectAttempts = 0;
    isDbConnected = true;
    console.log("[MongoDB] Successfully connected to MongoDB Atlas (portfolio_os)!");
    return true;
  } catch (err) {
    connectAttempts++;
    const baseDelayMs = Math.min(60000, 5000 * Math.pow(2, Math.min(connectAttempts - 1, 4)));
    const jitterMs = Math.round(baseDelayMs * (0.8 + Math.random() * 0.4));
    console.error("[MongoDB] Connection failed:", err.message);
    console.log(`[MongoDB] Falling back to in-memory storage. Retrying in ${Math.round(jitterMs / 1000)}s (attempt ${connectAttempts})...`);
    isDbConnected = false;

    retryTimer = setTimeout(() => {
      connectDB().catch(() => {});
    }, jitterMs);
    retryTimer.unref?.();

    return false;
  }
}

export async function disconnectDB() {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
  isDbConnected = false;
}
