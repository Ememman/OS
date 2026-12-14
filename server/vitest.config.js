import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.spec.js"],
    environment: "node",
    testTimeout: 15000,
  },
});
