import { betterAuth, type BetterAuthOptions } from "better-auth";
import { resolveClientIp, validateConfig, type AuthConfig } from "@ad-auth/core";

import { databaseHooks } from "./database-hooks.ts";
import { createDeliver } from "./delivery.ts";
import { afterAuth, beforeAuth } from "./hooks.ts";
import { authPlugins } from "./plugins.ts";
import type { AuthRuntime, CreatedAuth } from "./runtime.ts";
import { disableUnreadableTwoFactor } from "./two-factor-recovery.ts";

export function createAuth(
  config: AuthConfig,
  database: NonNullable<BetterAuthOptions["database"]>,
) {
  const { hostname, origin } = validateConfig(config);
  const { email } = config;
  const ipAddress = resolveClientIp(config.clientIp);
  const registrationURL = email?.registrationPath ? new URL(email.registrationPath, origin) : undefined;
  if (registrationURL && (registrationURL.origin !== origin || !config.emailAndPassword)) {
    throw new Error("Email-first registration requires email/password auth and a same-origin setup page.");
  }
  const created: { auth?: CreatedAuth } = {};
  const runtime: AuthRuntime = {
    config,
    hostname,
    origin,
    email,
    registrationURL,
    redactTokens: config.redactSessionTokens ?? true,
    bindPasswordReset: Boolean(config.emailAndPassword && email?.passwordReset && email.changeEmail),
    restrictSignUp: typeof config.allowSignUp === "function",
    passkeysEnabled: config.passkeys === true,
    twoFactorPath: config.twoFactorPath ?? "/two-factor",
    created,
    previousAddresses: new WeakMap<object, string>(),
    deliver: createDeliver(config),
  };
  const { bindPasswordReset, passkeysEnabled, deliver } = runtime;

  const auth = betterAuth({
    appName: config.appName,
    baseURL: origin,
    secret: config.secret,
    database,
    emailAndPassword: {
      enabled: config.emailAndPassword ?? false,
      autoSignIn: false,
      disableSignUp: config.disablePasswordRegistration ?? false,
      requireEmailVerification: email?.verification === "required",
      sendResetPassword: config.emailAndPassword && email?.passwordReset
        ? ({ user, url }) => deliver(user.email, { kind: "reset-password", url })
        : undefined,
      onPasswordReset: async ({ user }) => {
        if (config.totp && created.auth) {
          await disableUnreadableTwoFactor({ context: await created.auth.$context }, user.id);
        }
        if (email?.notifications) await deliver(user.email, { kind: "password-changed" });
      },
      resetPasswordTokenExpiresIn: 30 * 60,
      revokeSessionsOnPasswordReset: true,
    },
    verification: bindPasswordReset ? {
      additionalFields: {
        resetEmail: { type: "string", required: false, input: false },
      },
    } : undefined,
    emailVerification: email?.verification || email?.changeEmail
      ? {
          sendVerificationEmail: ({ user, url }, request) => {
            const path = request ? new URL(request.url).pathname : "";
            const change = path.endsWith("/change-email");
            return deliver(user.email, { kind: change ? "verify-email-change" : "verify-email", url });
          },
          sendOnSignUp: !registrationURL && Boolean(email.verification),
          expiresIn: 60 * 60,
        }
      : undefined,
    user: {
      additionalFields: {
        lastSignInAt: { type: "date", required: false, input: false },
        lastSignInMethod: { type: "string", required: false, input: false },
      },
      changeEmail: { enabled: email?.changeEmail ?? false },
      deleteUser: {
        enabled: config.deleteAccount ?? false,
        beforeDelete: config.beforeDeleteAccount
          ? async (user) => { await config.beforeDeleteAccount!({ id: user.id, email: user.email }); }
          : undefined,
        afterDelete: config.deleteAccount
          ? async (user) => {
              const context = await created.auth!.$context;
              if (config.totp) {
                await context.adapter.deleteMany({
                  model: "twoFactor",
                  where: [{ field: "userId", value: user.id }],
                });
              }
              if (passkeysEnabled) {
                await context.adapter.deleteMany({
                  model: "passkey",
                  where: [{ field: "userId", value: user.id }],
                });
              }
            }
          : undefined,
      },
    },
    databaseHooks: databaseHooks(runtime),
    disabledPaths: config.deleteAccount ? ["/delete-user/callback"] : undefined,
    hooks: {
      before: beforeAuth(runtime),
      after: afterAuth(runtime),
    },
    socialProviders: config.google
      ? { google: { clientId: config.google.clientId, clientSecret: config.google.clientSecret } }
      : {},
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        disableImplicitLinking: true,
        // Passkeys are not Better Auth accounts, so last-account checks would
        // otherwise block unlinking Google when a passkey is the remaining method.
        allowUnlinkingAll: passkeysEnabled,
      },
    },
    session: { expiresIn: 7 * 86400, updateAge: 86400, freshAge: 15 * 60 },
    advanced: ipAddress ? { ipAddress } : undefined,
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/registration/request": { window: 60, max: 5 },
        "/registration/verify": { window: 60, max: 15 },
        "/request-password-reset": { window: 60, max: 5 },
        "/send-verification-email": { window: 60, max: 5 },
        "/verify-email": { window: 60, max: 10 },
        "/change-email": { window: 60, max: 5 },
        "/delete-user": { window: 60, max: 5 },
        "/change-password": { window: 60, max: 5 },
      },
    },
    logger: { level: "error", log: () => console.error("Better Auth reported an error.") },
    plugins: authPlugins(config, hostname, origin, registrationURL, deliver),
  });

  created.auth = auth;
  return auth;
}

export type Auth = ReturnType<typeof createAuth>;
