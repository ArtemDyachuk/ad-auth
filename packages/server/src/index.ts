import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { passkey } from "@better-auth/passkey";
import type { MongoClient } from "mongodb";
import { validateConfig, type AuthConfig, type AuthEmailMessage } from "@ad-auth/core";

export type { AuthConfig, AuthEmailDelivery, AuthEmailMessage } from "@ad-auth/core";

export function mongoDatabase(
  client: MongoClient,
  { transaction = true } = {},
) {
  return mongodbAdapter(client.db(), { client, transaction });
}

export function createAuth(
  config: AuthConfig,
  database: NonNullable<BetterAuthOptions["database"]>,
) {
  const { hostname, origin } = validateConfig(config);
  const { email } = config;

  async function deliver(
    kind: AuthEmailMessage["kind"],
    { user, url }: { user: { email: string }; url: string },
  ) {
    if (!email) return;
    // Keep provider failures and their potentially sensitive details out of auth responses.
    const task = Promise.resolve()
      .then(() => email.deliver({ kind, to: user.email, url, appName: config.appName }))
      .catch(() => console.error("Authentication email delivery failed."));
    if (email.waitUntil) email.waitUntil(task);
    else await task;
  }

  return betterAuth({
    appName: config.appName,
    baseURL: origin,
    secret: config.secret,
    database,
    emailAndPassword: {
      enabled: config.emailAndPassword ?? false,
      autoSignIn: false,
      requireEmailVerification: email?.verification === "required",
      sendResetPassword: config.emailAndPassword && email?.passwordReset
        ? (message) => deliver("reset-password", message)
        : undefined,
      resetPasswordTokenExpiresIn: 30 * 60,
      revokeSessionsOnPasswordReset: true,
    },
    emailVerification: email?.verification || email?.changeEmail
      ? {
          sendVerificationEmail: (message) => deliver("verify-email", message),
          sendOnSignUp: Boolean(email.verification),
          expiresIn: 60 * 60,
        }
      : undefined,
    user: {
      changeEmail: email?.changeEmail
        ? {
            enabled: true,
            sendChangeEmailConfirmation: (message) => deliver("confirm-email-change", message),
          }
        : undefined,
      deleteUser: { enabled: config.deleteAccount ?? false },
    },
    disabledPaths: config.deleteAccount ? ["/delete-user/callback"] : undefined,
    hooks: config.deleteAccount
      ? {
          before: createAuthMiddleware(async (ctx) => {
            if (ctx.path === "/delete-user" && !ctx.body?.password) {
              throw APIError.fromStatus("BAD_REQUEST", { message: "Enter your current password." });
            }
          }),
        }
      : undefined,
    socialProviders: config.google ? { google: config.google } : {},
    account: {
      encryptOAuthTokens: true,
      accountLinking: { enabled: true, disableImplicitLinking: true },
    },
    session: { expiresIn: 7 * 86400, updateAge: 86400 },
    advanced: config.clientIp ? { ipAddress: config.clientIp } : undefined,
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/request-password-reset": { window: 60, max: 5 },
        "/send-verification-email": { window: 60, max: 5 },
      },
    },
    logger: process.env.NODE_ENV === "production"
      ? { level: "error", log: () => console.error("Better Auth reported an error.") }
      : undefined,
    plugins: config.passkeys === false
      ? []
      : [
          passkey({
            rpID: hostname,
            rpName: config.appName,
            origin,
            authenticatorSelection: {
              userVerification: "required",
              residentKey: "required",
            },
          }),
        ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
