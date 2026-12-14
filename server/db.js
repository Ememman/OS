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
  },
  { timestamps: true }
);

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
    ts: { type: Number, required: true, index: true },
  },
  { timestamps: true }
);

export const ChatModel = mongoose.model("ChatMessage", ChatMessageSchema);
export const GameScoreModel = mongoose.model("GameScore", GameScoreSchema);
export const GuestbookModel = mongoose.model("Guestbook", GuestbookSchema);
export const ContactInquiryModel = mongoose.model("ContactInquiry", ContactInquirySchema);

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

    isDbConnected = true;
    console.log("[MongoDB] Successfully connected to MongoDB Atlas (portfolio_os)!");
    return true;
  } catch (err) {
    console.error("[MongoDB] Connection failed:", err.message);
    console.log("[MongoDB] Falling back to in-memory storage. Will retry connection in 15 seconds...");
    isDbConnected = false;

    retryTimer = setTimeout(() => {
      connectDB().catch(() => {});
    }, 15000);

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
