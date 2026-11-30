import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    // Playwright specs run through `npm run test:e2e`, not vitest.
    exclude: [...configDefaults.exclude, "e2e/**", "tests/e2e/**"]
  }
});
