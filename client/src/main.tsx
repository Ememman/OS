import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "react-loading-skeleton/dist/skeleton.css";
import "./index.css";
import App from "./App";
import { canAutoReloadForChunkError, reloadWebsite } from "./lib/chunkRecovery";

window.addEventListener("vite:preloadError", (event) => {
  if (canAutoReloadForChunkError()) {
    event.preventDefault();
    void reloadWebsite();
  }
});

if (typeof window !== "undefined" && "serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
