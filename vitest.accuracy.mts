import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["accuracy/*.eval.ts"], testTimeout: 900_000, disableConsoleIntercept: true },
});
