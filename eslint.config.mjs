import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Deployment copies, installed skills and generated output are not app source.
    "deploy_bundle/**",
    ".agents/**",
    ".playwright-mcp/**",
    "output/**",
    "artifacts/**",
    "test-results/**",
    "public/**",
    "generated_cards/**",
    "christmas_card_covers/**",
    "inspiration_covers/**",
  ]),
]);

export default eslintConfig;
