import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const origin = "http://localhost:3010";
const mailbox = process.env.AUTH_TEST_MAILBOX
  ?? join(mkdtempSync(join(tmpdir(), "ad-auth-e2e-")), "mailbox.jsonl");
process.env.AUTH_TEST_MAILBOX = mailbox;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: origin,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -w playground -- --port 3010",
    url: origin,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      BETTER_AUTH_URL: origin,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET?.trim() || randomBytes(32).toString("hex"),
      MONGODB_URI: "mongodb://127.0.0.1:27017/ad_auth_e2e",
      AUTH_TEST_MAILBOX: mailbox,
      AUTH_REQUIRE_VERIFIED_EMAIL: "true",
      AUTH_EMAIL_ENABLED: "true",
      PLAYGROUND_DIST_DIR: ".next-e2e",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      ALLOWED_EMAILS: "",
    },
  },
});
