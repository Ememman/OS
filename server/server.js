import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectDB, disconnectDB, onDatabaseConnected } from "./db.js";
import { createApp } from "./app.js";

export async function startServer() {
  const PORT = process.env.PORT || 4000;
  const IS_PRODUCTION = process.env.NODE_ENV === "production";
  const CONFIGURED_SESSION_SECRET = (process.env.SESSION_SECRET || "").trim();
  const CONFIGURED_ADMIN_KEY = (process.env.ADMIN_API_KEY || "").trim();

  if (IS_PRODUCTION) {
    if (CONFIGURED_SESSION_SECRET.length < 32) {
      console.error("[Security] FATAL: SESSION_SECRET must be set and at least 32 characters in production.");
      process.exit(1);
    }
    if (CONFIGURED_ADMIN_KEY.length < 32) {
      console.error("[Security] FATAL: ADMIN_API_KEY must be set and at least 32 characters in production.");
      process.exit(1);
    }
  } else if (!CONFIGURED_SESSION_SECRET && process.env.NODE_ENV !== "test") {
    console.warn("[Security] SESSION_SECRET not set — using ephemeral development secret.");
  }

  const instance = createApp({ port: PORT });
  const { server, io, hydrateFromDatabase, startBackgroundTasks, stopBackgroundTasks } = instance;

  onDatabaseConnected(() => {
    hydrateFromDatabase();
  });

  startBackgroundTasks();

  let isShuttingDown = false;
  async function gracefulShutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[Server] Received ${signal}. Starting graceful shutdown...`);
    const forceExitTimer = setTimeout(() => {
      console.error("[Server] Forced exit after shutdown timeout.");
      process.exit(1);
    }, 10000);
    forceExitTimer.unref();

    try {
      stopBackgroundTasks();
      await new Promise((resolve) => io.close(() => resolve()));
      await new Promise((resolve) => server.close(() => resolve()));
      await disconnectDB();
      clearTimeout(forceExitTimer);
      process.exit(0);
    } catch (err) {
      console.error("[Server] Error during graceful shutdown:", err);
      clearTimeout(forceExitTimer);
      process.exit(1);
    }
  }

  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
  process.on("unhandledRejection", (reason) => {
    console.error("[Server] Unhandled promise rejection:", reason);
  });
  process.on("uncaughtException", (err) => {
    console.error("[Server] Uncaught exception:", err);
  });

  const connected = await connectDB();
  if (connected) {
    await hydrateFromDatabase();
  }

  server.listen(PORT, () => {
    console.log(`Portfolio OS server listening on http://localhost:${PORT}`);
  });

  return instance;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  startServer();
}
