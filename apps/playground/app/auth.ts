import "server-only";
import { appendFile } from "node:fs/promises";
import { MongoClient } from "mongodb";
import { after } from "next/server";
import { createResendDelivery } from "@ad-auth/email";
import { createAuth, createAuthEmailDelivery, isEmailListed, mongoDatabase, type Auth } from "@ad-auth/server";
import { nextAuth } from "@ad-auth/nextjs";

const env = {
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL?.trim() ?? "",
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET?.trim() ?? "",
  MONGODB_URI: process.env.MONGODB_URI?.trim() ?? "",
};
const google = {
  clientId: process.env.GOOGLE_CLIENT_ID?.trim() ?? "",
  clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "",
};
export const googleEnabled = Boolean(google.clientId && google.clientSecret);
const mailEnv = {
  RESEND_API_KEY: process.env.RESEND_API_KEY?.trim() ?? "",
  EMAIL_FROM: process.env.EMAIL_FROM?.trim() ?? "",
};
const testMailbox = process.env.AUTH_TEST_MAILBOX?.trim() ?? "";

// Accept the original explicit opt-out and enable mail when credentials are supplied.
export const emailEnabled = process.env.AUTH_EMAIL_ENABLED !== "false" && Boolean(
  testMailbox || mailEnv.RESEND_API_KEY || mailEnv.EMAIL_FROM ||
  process.env.AUTH_EMAIL_ENABLED === "true" || process.env.AUTH_REQUIRE_VERIFIED_EMAIL === "true"
);
export const requireVerifiedEmail = emailEnabled && process.env.AUTH_REQUIRE_VERIFIED_EMAIL !== "false";

export const missingAuthSettings = Object.entries(
  emailEnabled && !testMailbox ? { ...env, ...mailEnv } : env,
)
  .filter(([, value]) => !value)
  .map(([key]) => key);
if (process.env.AUTH_REQUIRE_VERIFIED_EMAIL === "true" && !emailEnabled) {
  missingAuthSettings.push("AUTH_EMAIL_ENABLED=true");
}

// Keep one pool per server process, including during Next.js hot reload.
const cache = globalThis as typeof globalThis & {
  playgroundMongo?: MongoClient;
};
let auth: Auth | undefined;
export function getMongo() {
  return (cache.playgroundMongo ??= new MongoClient(env.MONGODB_URI));
}
export function getAuth() {
  if (auth) return auth;
  if (missingAuthSettings.length) {
    throw new Error(
      `Missing playground settings: ${missingAuthSettings.join(", ")}`,
    );
  }
  const client = getMongo();
  auth = createAuth(
    {
      appName: "ad-auth Playground",
      origin: env.BETTER_AUTH_URL,
      secret: env.BETTER_AUTH_SECRET,
      emailAndPassword: true,
      disablePasswordRegistration: !emailEnabled,
      allowSignUp: process.env.ALLOWED_EMAILS?.trim()
        ? (email) => isEmailListed(email, process.env.ALLOWED_EMAILS)
        : undefined,
      google: googleEnabled ? { ...google, callbackPath: "/google/callback" } : undefined,
      passkeys: true,
      totp: true,
      deleteAccount: true,
      clientIp: process.env.VERCEL ? "vercel" : undefined,
      email: emailEnabled
        ? {
            deliver: testMailbox
              ? async (message) => {
                  await appendFile(testMailbox, JSON.stringify({
                    kind: message.kind,
                    to: message.to,
                    url: message.url ?? null,
                  }) + "\n");
                }
              : createAuthEmailDelivery(createResendDelivery({
                  apiKey: mailEnv.RESEND_API_KEY,
                  from: mailEnv.EMAIL_FROM,
                })),
            registrationPath: "/register/password",
            verification: requireVerifiedEmail ? "required" : "optional",
            passwordReset: true,
            changeEmail: true,
            notifications: true,
            waitUntil: (task) => after(task),
          }
        : undefined,
    },
    mongoDatabase(client, { transaction: process.env.NODE_ENV !== "development" }),
  );
  return auth;
}
export const { handlers, getSession, requireSession, requireUser, revokeSessionById } = nextAuth(getAuth);
