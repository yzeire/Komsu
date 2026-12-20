import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "html"],
      reportsDirectory: "./coverage",
      include: [
        "src/lib/borrow/state-machine.ts",
        "src/lib/borrow/calendar-utils.ts",
        "src/lib/borrow/handover-code.ts",
        "src/lib/security/location-privacy.ts",
        "src/lib/security/headers.ts",
        "src/lib/security/image-validator.ts",
        "src/lib/trust/trust-badges.ts",
        "src/lib/messaging/message-sanitizer.ts",
        "src/lib/seo/site-metadata.ts",
        "src/lib/seo/sitemap-service.ts",
        "src/lib/validations/**/*.ts",
      ],
      exclude: ["src/__tests__/**", "**/*.d.ts"],
      thresholds: {
        lines: 80,
        functions: 80,
        statements: 80,
        branches: 75,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "server-only": path.resolve(
        __dirname,
        "./node_modules/server-only/empty.js",
      ),
    },
  },
});
