import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  { ignores: ["**/.next/**", "**/.next-e2e/**", "**/next-env.d.ts", "**/playwright-report/**", "**/test-results/**"] },
  ...next,
  ...ts,
  { settings: { next: { rootDir: "apps/playground/" } } },
];
export default config;
