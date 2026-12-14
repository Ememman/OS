import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./server.js";

export { createApp } from "./app.js";
export { startServer } from "./server.js";
export {
  sanitizeText,
  sanitizePlain,
  sanitizeSafeUrl,
  sanitizeSafeAvatar,
  isValidEmail,
  isSafeResourceId,
  stripControlChars,
  decodeLegacyHtmlEntities,
} from "./lib/sanitize.js";
export { evaluateMathExpression } from "./lib/mathParser.js";
export { sortLeaderboardEntries } from "./lib/state.js";

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  startServer();
}
