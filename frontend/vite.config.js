import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  // Discover the worker dependency before opening an unsaved workspace.
  optimizeDeps: { include: ["@zip.js/zip.js/index-native.js"] },
  server: {
    fs: {
      allow: [
        resolve("."),
        resolve("../reports/model_evaluation.json"),
        resolve("../examples/library.briefready.json"),
        resolve("../examples/hackhub.briefready.json"),
      ],
    },
  },
});
