import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware, freshSessionMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { deleteSessionCookie } from "better-auth/cookies";
import { generateRandomString, verifyJWT } from "better-auth/crypto";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { passkey } from "@better-auth/passkey";
import { twoFactor } from "better-auth/plugins";
import type { DBAdapter } from "@better-auth/core/db/adapter";
import type { Db, MongoClient } from "mongodb";
import { passwordIssue, resolveClientIp, validateConfig, type AuthConfig, type AuthEmailContent } from "@ad-auth/core";

import { consumeRegistration, emailRegistration } from "./registration.ts";
import { disableUnreadableTwoFactor, rejectUnreadableTwoFactor } from "./two-factor-recovery.ts";

export type { AllowSignUp, AuthConfig, AuthEmailDelivery, AuthEmailMessage, ClientIpConfig } from "@ad-auth/core";
export { isEmailListed, parseEmailList, parseTotpUri, passwordIssue, resolveClientIp } from "@ad-auth/core";
export { createAuthEmailDelivery } from "./email.ts";

function withoutToken(value: object) {
  return { ...value, token: undefined };
}

function sameIndexKey(left: unknown, right: Record<string, number>) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export async function ensureAuthIndexes(db: Db) {
  const twoFactor = db.collection("twoFactor");
  const userIdKey = { userId: 1 };
  const indexes = await twoFactor.indexes().catch((error: { codeName?: string }) => {
    if (error?.codeName === "NamespaceNotFound") return [];
    throw error;
  });
  for (const index of indexes) {
    if (index.name && index.name !== "_id_" && sameIndexKey(index.key, userIdKey) && index.unique !== true) {
      await twoFactor.dropIndex(index.name);
    }
  }
  const current = await twoFactor.indexes().catch((error: { codeName?: string }) => {
    if (error?.codeName === "NamespaceNotFound") return [];
    throw error;
  });
  if (!current.some((index) => sameIndexKey(index.key, userIdKey) && index.unique === true)) {
    await twoFactor.createIndex(userIdKey, { unique: true, name: "twoFactor_userId_uidx" });
  }
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function uniqueTwoFactor(issuer: string) {
  const plugin = twoFactor({ issuer });
  // Better Auth marks userId as indexed, not unique. The adapter names a unique
  // field index twoFactor_userId_uidx, matching the Atlas migration below.
  (plugin.schema.twoFactor.fields.userId as { unique?: boolean }).unique = true;
  return plugin;
}

function deferMongoAdapter(
  load: () => Promise<DBAdapter<BetterAuthOptions>>,
  transaction: boolean,
): DBAdapter<BetterAuthOptions> {
  let real: DBAdapter<BetterAuthOptions> | undefined;
  const ready = () => load().then((adapter) => {
    real = adapter;
    return adapter;
  });
  const call = <K extends keyof DBAdapter<BetterAuthOptions>>(method: K) => {
    return (async (...args: unknown[]) => {
      const adapter = await ready();
      const value = adapter[method];
      if (typeof value !== "function") {
        throw new Error("Mongo adapter method is unavailable.");
      }
      return (value as (...inner: unknown[]) => unknown).apply(adapter, args);
    }) as DBAdapter<BetterAuthOptions>[K];
  };

  return {
    id: "mongodb-adapter",
    get options() {
      return real?.options ?? { adapterConfig: { transaction } };
    },
    create: call("create"),
    findOne: call("findOne"),
    findMany: call("findMany"),
    count: call("count"),
    update: call("update"),
    updateMany: call("updateMany"),
    delete: call("delete"),
    deleteMany: call("deleteMany"),
    consumeOne: call("consumeOne"),
    incrementOne: call("incrementOne"),
    transaction: call("transaction"),
  } as DBAdapter<BetterAuthOptions>;
}

export function mongoDatabase(
  client: MongoClient,
  { transaction = true } = {},
) {
  const db = client.db();
  let indexes: Promise<void> | undefined;
  const prepareIndexes = () => {
    indexes ??= client.connect()
      .then(() => ensureAuthIndexes(db))
      .catch((error: unknown) => {
        indexes = undefined;
        console.error("Authentication index setup failed.");
        throw error;
      });
    return indexes;
  };
  void prepareIndexes();

  return ((options: BetterAuthOptions) => {
    let adapter: Promise<DBAdapter<BetterAuthOptions>> | undefined;
    const load = () => adapter ??= prepareIndexes().then(() => (
      mongodbAdapter(db, { client, transaction })(options)
    ));
    void load();
    return deferMongoAdapter(load, transaction);
  }) satisfies NonNullable<BetterAuthOptions["database"]>;
}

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
  const redactTokens = config.redactSessionTokens ?? true;
  const bindPasswordReset = Boolean(config.emailAndPassword && email?.passwordReset && email.changeEmail);
  const previousAddresses = new WeakMap<object, string>();
  const restrictSignUp = typeof config.allowSignUp === "function";
  const passkeysEnabled = config.passkeys === true;
  const twoFactorPath = config.twoFactorPath ?? "/two-factor";
  const created: { auth?: Auth } = {};

  async function remainingSignInMethods(
    ctx: {
      context: {
        adapter: { findMany: (input: { model: string; where: { field: string; value: string }[] }) => Promise<{ id: string }[]> };
        internalAdapter: { findAccounts: (userId: string) => Promise<{ id: string }[]> };
      };
    },
    userId: string,
    ignore: { accountId?: string; passkeyId?: string } = {},
  ) {
    const accounts = await ctx.context.internalAdapter.findAccounts(userId);
    const remainingAccounts = accounts.filter((account) => account.id !== ignore.accountId).length;
    if (!passkeysEnabled) return remainingAccounts;
    const passkeys = await ctx.context.adapter.findMany({
      model: "passkey",
      where: [{ field: "userId", value: userId }],
    });
    return remainingAccounts + passkeys.filter((passkey) => passkey.id !== ignore.passkeyId).length;
  }

  async function assertSignUpAllowed(value: unknown) {
    if (!restrictSignUp) return;
    const allowed = typeof value === "string" && await config.allowSignUp!(value);
    if (!allowed) {
      throw APIError.fromStatus("FORBIDDEN", { message: "Unable to create this account." });
    }
  }

  function assertPassword(password: unknown, email?: string | null) {
    if (typeof password !== "string") {
      throw APIError.fromStatus("BAD_REQUEST", { message: "Use 8 to 64 characters." });
    }
    const issue = passwordIssue(password, email);
    if (issue) throw APIError.fromStatus("BAD_REQUEST", { message: issue });
  }

  async function deliver(to: string, content: AuthEmailContent) {
    if (!email) return;
    // Keep provider failures and their potentially sensitive details out of auth responses.
    const task = Promise.resolve().then(async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await email.deliver({ ...content, to, appName: config.appName });
          return;
        } catch {
          if (attempt === 2) {
            console.error("Authentication email delivery failed.");
            return;
          }
          await wait(100 * (attempt + 1));
        }
      }
    });
    if (email.waitUntil) email.waitUntil(task);
    else await task;
  }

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
          const context = await created.auth.$context;
          await disableUnreadableTwoFactor({ context }, user.id);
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
    databaseHooks: email?.changeEmail || registrationURL || restrictSignUp
      ? {
          verification: bindPasswordReset ? {
            create: {
              before: async (verification, ctx) => {
                if (ctx?.path !== "/request-password-reset" || !verification.identifier.startsWith("reset-password:")) return;
                // Bind to the address originally requested, even if a change
                // completes while Better Auth is creating the reset record.
                return { data: { resetEmail: ctx.body.email.toLowerCase() } };
              },
            },
            delete: {
              before: async (verification, ctx) => {
                if (ctx?.path !== "/reset-password" || !verification.identifier.startsWith("reset-password:")) return;
                const user = await ctx.context.internalAdapter.findUserById(verification.value);
                return Boolean(user && verification.resetEmail === user.email.toLowerCase());
              },
            },
          } : undefined,
          user: {
            create: registrationURL || restrictSignUp ? {
              before: async (user, ctx) => {
                await assertSignUpAllowed(user.email);
                if (!registrationURL || ctx?.path !== "/sign-up/email") return;
                await consumeRegistration(ctx.context.internalAdapter, ctx.headers?.get("x-registration-token"), user.email);
                return { data: { emailVerified: true } };
              },
            } : undefined,
            update: email?.changeEmail ? {
              before: async (update, ctx) => {
                if (ctx?.path !== "/verify-email" || !update.email) return;
                // Better Auth has validated this link. Read the signed previous address
                // here since the link can open on a device without a session.
                const change = await verifyJWT<{
                  requestType?: string;
                  email: string;
                  updateTo?: string;
                }>(ctx.query.token, ctx.context.secret);
                if (change?.requestType !== "change-email-verification" || change.updateTo !== update.email) {
                  throw APIError.fromStatus("BAD_REQUEST", { message: "Invalid email change." });
                }
                await assertSignUpAllowed(update.email);
                // A different account may have claimed the address since the link was sent.
                if (await ctx.context.internalAdapter.findUserByEmail(update.email)) {
                  const callback = ctx.query.callbackURL;
                  if (callback) {
                    const target = new URL(callback, origin);
                    if (target.origin === origin) {
                      target.searchParams.set("error", "INVALID_TOKEN");
                      throw ctx.redirect(target.href);
                    }
                  }
                  throw APIError.fromStatus("BAD_REQUEST", { message: "This email change is no longer available." });
                }
                previousAddresses.set(ctx, change.email);
                return { data: { emailVerified: true } };
              },
              after: async (user, ctx) => {
                const previous = ctx && previousAddresses.get(ctx);
                if (!previous || !ctx) return;
                if (bindPasswordReset) {
                  await ctx.context.adapter.deleteMany({
                    model: "verification",
                    where: [
                      { field: "value", value: user.id },
                      { field: "identifier", operator: "starts_with", value: "reset-password:" },
                      { field: "resetEmail", operator: "ne", value: user.email.toLowerCase() },
                    ],
                  });
                }
                await deliver(previous, { kind: "email-changed" });
              },
            } : undefined,
          },
        }
      : undefined,
    disabledPaths: config.deleteAccount ? ["/delete-user/callback"] : undefined,
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (config.google?.callbackPath) {
          const provider = ctx.context.socialProviders.find((item) => item.id === "google");
          if (provider) provider.callbackPath = config.google.callbackPath;
        }
        if (ctx.path === "/change-email" && email?.changeEmail) {
          await freshSessionMiddleware(ctx);
          await assertSignUpAllowed(ctx.body?.newEmail);
        }
        if (ctx.path === "/sign-up/email") {
          await assertSignUpAllowed(ctx.body?.email);
          assertPassword(ctx.body?.password, typeof ctx.body?.email === "string" ? ctx.body.email : null);
        }
        if (ctx.path === "/change-password") {
          if (ctx.body && typeof ctx.body === "object") ctx.body.revokeOtherSessions = true;
          const session = ctx.context.session ?? await getSessionFromCtx(ctx);
          assertPassword(ctx.body?.newPassword, session?.user.email);
        }
        // setPassword is server-only, so Better Auth reports its path as "/".
        if ((ctx.path === "/set-password" || ctx.path === "/")
          && ctx.body && typeof ctx.body === "object"
          && "newPassword" in ctx.body
          && !("currentPassword" in ctx.body)
          && !("token" in ctx.body)) {
          const session = ctx.context.session ?? await getSessionFromCtx(ctx);
          assertPassword(ctx.body.newPassword, session?.user.email);
        }
        if (ctx.path === "/reset-password") {
          const token = typeof ctx.body?.token === "string" ? ctx.body.token : "";
          const pending = token
            ? await ctx.context.internalAdapter.findVerificationValue("reset-password:" + token)
            : null;
          const user = pending ? await ctx.context.internalAdapter.findUserById(pending.value) : null;
          assertPassword(ctx.body?.newPassword, user?.email);
        }
        if (ctx.path === "/delete-user" && config.deleteAccount) {
          const session = ctx.context.session ?? await getSessionFromCtx(ctx);
          const credential = session
            ? await ctx.context.internalAdapter.findCredentialAccount(session.user.id)
            : null;
          if (credential?.password && !ctx.body?.password) {
            throw APIError.fromStatus("BAD_REQUEST", { message: "Enter your current password." });
          }
        }
        if (ctx.path === "/unlink-account") {
          const session = ctx.context.session ?? await getSessionFromCtx(ctx);
          const accountId = typeof ctx.body?.accountId === "string" ? ctx.body.accountId : "";
          if (session && accountId && await remainingSignInMethods(ctx, session.user.id, { accountId }) < 1) {
            throw APIError.fromStatus("BAD_REQUEST", { message: "Keep at least one sign-in method." });
          }
        }
        if (passkeysEnabled && ctx.path === "/passkey/delete-passkey") {
          await freshSessionMiddleware(ctx);
          const session = ctx.context.session ?? await getSessionFromCtx(ctx);
          const passkeyId = typeof ctx.body?.id === "string" ? ctx.body.id : "";
          if (session && passkeyId && await remainingSignInMethods(ctx, session.user.id, { passkeyId }) < 1) {
            throw APIError.fromStatus("BAD_REQUEST", { message: "Keep at least one sign-in method." });
          }
        }
        if (config.totp && (ctx.path === "/two-factor/send-otp" || ctx.path === "/two-factor/verify-otp")) {
          throw APIError.fromStatus("BAD_REQUEST", { message: "Email codes are not enabled." });
        }
        if (config.totp) await rejectUnreadableTwoFactor(ctx);
        if (config.totp && ctx.path === "/two-factor/enable" && ctx.body && typeof ctx.body === "object") {
          ctx.body.method = "totp";
          delete ctx.body.issuer;
        }
        if (ctx.path === "/sign-up/email" && registrationURL) {
          if (ctx.headers?.get("x-registration-token")?.length !== 40) {
            throw APIError.fromStatus("BAD_REQUEST", { message: "This link is invalid or expired. Request another link." });
          }
        }
        if (ctx.path === "/sign-up/email" || ctx.path === "/update-user") {
          const name = ctx.body?.name;
          if (name !== undefined && (typeof name !== "string" || !name.trim() || name.length > 128)) {
            throw APIError.fromStatus("BAD_REQUEST", { message: "Enter a name of 1 to 128 characters." });
          }
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (config.totp && ctx.path === "/callback/google") {
          const pending = ctx.context.newSession;
          if (pending?.user && "twoFactorEnabled" in pending.user && pending.user.twoFactorEnabled) {
            deleteSessionCookie(ctx, true);
            await ctx.context.internalAdapter.deleteSession(pending.session.token);
            ctx.context.setNewSession(null);
            const maxAge = 600;
            const cookie = ctx.context.createAuthCookie("two_factor", { maxAge });
            const identifier = "2fa-" + generateRandomString(20);
            const expiresAt = new Date(Date.now() + maxAge * 1000);
            if (!await ctx.context.internalAdapter.createVerificationValue({
              value: pending.user.id,
              identifier,
              expiresAt,
            })) {
              throw APIError.fromStatus("INTERNAL_SERVER_ERROR", { message: "Could not start the authenticator check." });
            }
            await ctx.context.internalAdapter.createVerificationValue({
              value: "0",
              identifier: "2fa-attempts-" + identifier,
              expiresAt,
            });
            await ctx.setSignedCookie(cookie.name, identifier, ctx.context.secret, cookie.attributes);
            throw ctx.redirect(new URL(twoFactorPath, origin).href);
          }
        }
        if (!email?.notifications && !redactTokens) return;
        const result = ctx.context.returned;
        if (!result || isAPIError(result)) return;
        const user = ctx.context.session?.user;
        if (email?.notifications && ctx.path === "/change-password" && user) {
          await deliver(user.email, { kind: "password-changed" });
        }
        if (!redactTokens || !ctx.request) return;

        if (ctx.path === "/list-sessions" && Array.isArray(result)) {
          return ctx.json(result.map(withoutToken));
        }
        if (typeof result !== "object") return;
        if (["/get-session", "/passkey/verify-authentication"].includes(ctx.path)
          && "session" in result && result.session && typeof result.session === "object") {
          return ctx.json({ ...result, session: withoutToken(result.session) });
        }
        if ([
          "/sign-in/email",
          "/sign-in/social",
          "/sign-up/email",
          "/change-password",
          "/two-factor/verify-totp",
          "/two-factor/verify-backup-code",
        ].includes(ctx.path)) {
          return ctx.json(withoutToken(result));
        }
      }),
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
    plugins: [
      ...(registrationURL ? [emailRegistration(registrationURL, (to, url) => deliver(to, { kind: "register-email", url }), config.allowSignUp)] : []),
      ...(passkeysEnabled ? [
          passkey({
            rpID: hostname,
            rpName: config.appName,
            origin,
            authenticatorSelection: {
              userVerification: "required",
              residentKey: "required",
            },
          }),
        ] : []),
      ...(config.totp ? [uniqueTwoFactor(config.appName)] : []),
    ],
  });

  created.auth = auth;
  return auth;
}

export type Auth = ReturnType<typeof createAuth>;
