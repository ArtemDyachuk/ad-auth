import { APIError, createAuthMiddleware, freshSessionMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { deleteSessionCookie } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";

import { assertName, assertPassword, assertSignUpAllowed, remainingSignInMethods } from "./guards.ts";
import type { AuthRuntime } from "./runtime.ts";
import { rejectUnreadableTwoFactor } from "./two-factor-recovery.ts";
import { isCompletedSignInPath, signInMethodFromPath } from "./features/admin/sign-in.ts";

function withoutToken(value: object) {
  return { ...value, token: undefined };
}

function isTwoFactorChallenge(result: unknown) {
  return Boolean(
    result
    && typeof result === "object"
    && "twoFactorRedirect" in result
    && (result as { twoFactorRedirect?: unknown }).twoFactorRedirect,
  );
}

function pendingSignInKey(userId: string) {
  return `pending-signin-method:${userId}`;
}

type VerificationAdapter = {
  createVerificationValue: (input: { identifier: string; value: string; expiresAt: Date }) => Promise<unknown>;
  findVerificationValue: (identifier: string) => Promise<{ value: string } | null>;
  deleteVerificationByIdentifier?: (identifier: string) => Promise<unknown>;
};

async function rememberPendingSignInMethod(runtime: AuthRuntime, userId: string, method: string | null) {
  if (!runtime.created.auth || !userId || !method) return;
  try {
    const context = await runtime.created.auth.$context;
    const adapter = context.internalAdapter as typeof context.internalAdapter & VerificationAdapter;
    await adapter.createVerificationValue({
      identifier: pendingSignInKey(userId),
      value: method,
      expiresAt: new Date(Date.now() + 10 * 60_000),
    });
  } catch {
    console.error("Pending sign-in method could not be recorded.");
  }
}

async function takePendingSignInMethod(runtime: AuthRuntime, userId: string) {
  if (!runtime.created.auth || !userId) return null;
  try {
    const context = await runtime.created.auth.$context;
    const adapter = context.internalAdapter as typeof context.internalAdapter & VerificationAdapter;
    const pending = await adapter.findVerificationValue(pendingSignInKey(userId));
    if (!pending?.value) return null;
    await adapter.deleteVerificationByIdentifier?.(pendingSignInKey(userId));
    return pending.value;
  } catch {
    return null;
  }
}

async function recordLastSignIn(
  runtime: AuthRuntime,
  userId: string,
  method: string | null,
  completed: boolean,
) {
  if (!runtime.created.auth) return;
  try {
    const context = await runtime.created.auth.$context;
    if (!completed) return;
    await context.internalAdapter.updateUser(userId, {
      lastSignInAt: new Date(),
      ...(typeof method === "string" ? { lastSignInMethod: method } : {}),
    });
  } catch {
    console.error("Last sign-in could not be recorded.");
  }
}

export function beforeAuth(runtime: AuthRuntime) {
  const { config, email, registrationURL, passkeysEnabled } = runtime;
  return createAuthMiddleware(async (ctx) => {
    if (config.google?.callbackPath) {
      const provider = ctx.context.socialProviders.find((item) => item.id === "google");
      if (provider) provider.callbackPath = config.google.callbackPath;
    }
    if (ctx.path === "/change-email" && email?.changeEmail) {
      await freshSessionMiddleware(ctx);
      await assertSignUpAllowed(config, ctx.body?.newEmail);
    }
    if (ctx.path === "/sign-up/email") {
      await assertSignUpAllowed(config, ctx.body?.email);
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
      if (session && accountId && await remainingSignInMethods(ctx, session.user.id, passkeysEnabled, { accountId }) < 1) {
        throw APIError.fromStatus("BAD_REQUEST", { message: "Keep at least one sign-in method." });
      }
    }
    if (passkeysEnabled && ctx.path === "/passkey/delete-passkey") {
      await freshSessionMiddleware(ctx);
      const session = ctx.context.session ?? await getSessionFromCtx(ctx);
      const passkeyId = typeof ctx.body?.id === "string" ? ctx.body.id : "";
      if (session && passkeyId && await remainingSignInMethods(ctx, session.user.id, passkeysEnabled, { passkeyId }) < 1) {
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
      assertName(ctx.body?.name);
    }
  });
}

export function afterAuth(runtime: AuthRuntime) {
  const { config, email, origin, redactTokens, twoFactorPath, deliver } = runtime;
  return createAuthMiddleware(async (ctx) => {
    const googleCallback = ctx.path === "/callback/google"
      || (ctx.path === "/callback/:id" && ctx.params?.id === "google");
    if (config.totp && googleCallback) {
      const pending = ctx.context.newSession;
      if (pending?.user && "twoFactorEnabled" in pending.user && pending.user.twoFactorEnabled) {
        await rememberPendingSignInMethod(runtime, pending.user.id, "google");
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
    const result = ctx.context.returned;
    if (result && !isAPIError(result) && isTwoFactorChallenge(result) && isCompletedSignInPath(ctx.path)) {
      const method = signInMethodFromPath(ctx.path, ctx.params?.id);
      const address = ctx.body && typeof ctx.body === "object" && "email" in ctx.body && typeof ctx.body.email === "string"
        ? ctx.body.email
        : "";
      const pendingUser = address ? await ctx.context.internalAdapter.findUserByEmail(address) : null;
      if (pendingUser?.user.id) await rememberPendingSignInMethod(runtime, pendingUser.user.id, method);
    }
    if (result && !isAPIError(result) && !isTwoFactorChallenge(result) && isCompletedSignInPath(ctx.path)) {
      const signedIn = ctx.context.newSession;
      const pendingMethod = signedIn?.user?.id ? await takePendingSignInMethod(runtime, signedIn.user.id) : null;
      const method = signInMethodFromPath(ctx.path, ctx.params?.id)
        ?? pendingMethod
        ?? null;
      if (signedIn?.user?.id) {
        await recordLastSignIn(
          runtime,
          signedIn.user.id,
          typeof method === "string" ? method : null,
          true,
        );
      }
    }
    if (!email?.notifications && !redactTokens) return;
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
  });
}
