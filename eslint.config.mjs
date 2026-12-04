import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import html from "eslint-plugin-html";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  // Claude Code's mod types: written by Claude Code, or copied from it.
  { ignores: ["desk-pet-feed/.claude-plugin/types/", "types/"] },
  js.configs.recommended,
  // The app: its script lives in index.html and runs in a browser window.
  {
    files: ["**/*.html"],
    plugins: { html },
    languageOptions: { sourceType: "module", globals: globals.browser },
  },
  // The tests and the make-pet checker run in Node.
  {
    files: ["**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  // The mod runs in Claude Code, which gives it neither a DOM nor Node.
  {
    files: ["**/*.ts"],
    extends: [tseslint.configs.strict],
  },
);
