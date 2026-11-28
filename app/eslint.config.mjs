import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "packages/*/dist/**",
    "packages/*/fixtures/*/.next/**",
    "packages/*/fixtures/*/next-env.d.ts",
  ]),

  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      eqeqeq: ["warn", "always", { null: "ignore" }],
      "no-self-compare": "warn",
      "no-constant-binary-expression": "warn",
      "no-throw-literal": "warn",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-non-null-assertion": "warn",
    },
  },
  {
    files: ["packages/*/src/**/*.tsx"],
    rules: {
      "@next/next/no-img-element": "off",
    },
  },

  {
    files: ["src/components/**/*.tsx", "src/app/**/*.tsx", "src/plugins/**/*.tsx", "packages/*/src/**/*.tsx"],
    ignores: [
      "src/components/ui/**",
      "packages/*/src/components/ui/**",
      "**/*.test.tsx",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXOpeningElement[name.name='label']",
          message:
            "Use <Label htmlFor> from @/components/ui/label. A raw <label> loses the control association.",
        },
        {
          selector: "JSXOpeningElement[name.name='button']",
          message:
            "Use <Button> from @/components/ui/button. A raw <button> has no focus-visible ring.",
        },
        {
          selector: "JSXOpeningElement[name.name='table']",
          message:
            "Use <Table> from @/components/ui/table so every grid shares one set of semantics.",
        },
      ],
    },
  },
]);

export default eslintConfig;
