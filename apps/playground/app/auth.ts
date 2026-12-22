import { MongoClient } from "mongodb";
import { createAuth, mongoDatabase, type Auth } from "@ad-auth/server";
import { nextAuth } from "@ad-auth/nextjs";
import { deliverDevelopmentEmail } from "./development-email";

const env = {
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL?.trim() ?? "",
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET?.trim() ?? "",
  MONGODB_URI: process.env.MONGODB_URI?.trim() ?? "",
};

export const missingAuthSettings = Object.entries(env)
  .filter(([, value]) => !value)
  .map(([key]) => key);

export const emailEnabled = process.env.NODE_ENV === "development";
export const requireVerifiedEmail = emailEnabled && process.env.AUTH_REQUIRE_VERIFIED_EMAIL !== "false";

// Keep one pool per server process, including during Next.js hot reload.
const cache = globalThis as typeof globalThis & {
  playgroundMongo?: MongoClient;
};
let auth: Auth | undefined;
export const { handlers, getSession, requireSession, requireUser } = nextAuth(() => {
  if (auth) return auth;
  if (missingAuthSettings.length) {
    throw new Error(
      `Missing playground settings: ${missingAuthSettings.join(", ")}`,
    );
  }
  const client = (cache.playgroundMongo ??= new MongoClient(env.MONGODB_URI));
  auth = createAuth(
    {
      appName: "ad-auth Playground",
      origin: env.BETTER_AUTH_URL,
      secret: env.BETTER_AUTH_SECRET,
      emailAndPassword: true,
      passkeys: false,
      deleteAccount: true,
      email: emailEnabled
        ? {
            deliver: deliverDevelopmentEmail,
            verification: requireVerifiedEmail ? "required" : "optional",
            passwordReset: true,
            changeEmail: true,
          }
        : undefined,
    },
    mongoDatabase(client, { transaction: process.env.NODE_ENV !== "development" }),
  );
  return auth;
});
