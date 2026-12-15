import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: { environment: "node", include: ["tests/**/*.test.ts"], env: { APP_SECRET: "x".repeat(40) } },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
