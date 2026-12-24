import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  build: {
    outDir: "dist-web",
    emptyOutDir: true,
  },
  optimizeDeps: {
    exclude: ["@huggingface/transformers"],
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
