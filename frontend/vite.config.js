import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  server: {
    fs: { allow: [resolve("."), resolve("../reports/model_evaluation.json")] },
  },
});
