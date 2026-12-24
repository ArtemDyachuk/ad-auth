import { APIError, createAuthEndpoint } from "better-auth/api";
import { expireCookie, setSessionCookie } from "better-auth/cookies";
import { symmetricDecrypt } from "better-auth/crypto";

const expired = () => APIError.fromStatus("UNAUTHORIZED", {
  message: "This sign-in step expired. Sign in again.",
  code: "INVALID_TWO_FACTOR_COOKIE",
});

async function readable(key: unknown, data: unknown) {
  if (typeof data !== "string" || !data) return false;
  try {
    await symmetricDecrypt({ key: key as string, data });
    return true;
  } catch {
    return false;
  }
}

async function pendingUser(ctx: {
  getSignedCookie: (name: string, secret: string) => Promise<string | false | null | undefined>;
  context: {
    secret: string;
    createAuthCookie: (name: string) => { name: string; attributes: object };
    internalAdapter: {
      findVerificationValue: (id: string) => Promise<{ value: string; expiresAt: Date | string } | null>;
      findUserById: (id: string) => Promise<{ id: string } | null>;
    };
  };
}) {
  const cookie = ctx.context.createAuthCookie("two_factor");
  const identifier = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
  if (!identifier || typeof identifier !== "string") return null;
  const verification = await ctx.context.internalAdapter.findVerificationValue(identifier);
  if (!verification || new Date(verification.expiresAt).getTime() <= Date.now()) return null;
  const user = await ctx.context.internalAdapter.findUserById(verification.value);
  if (!user) return null;
  return { cookie, identifier, user };
}

async function twoFactorRow(ctx: {
  context: {
    adapter: {
      findOne: (input: { model: string; where: { field: string; value: string }[] }) => Promise<{
        secret?: string;
        backupCodes?: string;
      } | null>;
    };
    secretConfig: unknown;
  };
}, userId: string) {
  return ctx.context.adapter.findOne({
    model: "twoFactor",
    where: [{ field: "userId", value: userId }],
  });
}

export async function rejectUnreadableTwoFactor(ctx: {
  path: string;
  getSignedCookie: (name: string, secret: string) => Promise<string | false | null | undefined>;
  context: {
    secret: string;
    secretConfig: unknown;
    session?: { user?: { id: string } } | null;
    createAuthCookie: (name: string) => { name: string; attributes: object };
    adapter: {
      findOne: (input: { model: string; where: { field: string; value: string }[] }) => Promise<{
        secret?: string;
        backupCodes?: string;
      } | null>;
    };
    internalAdapter: {
      findVerificationValue: (id: string) => Promise<{ value: string; expiresAt: Date | string } | null>;
      findUserById: (id: string) => Promise<{ id: string } | null>;
    };
  };
}) {
  if (ctx.path !== "/two-factor/verify-totp" && ctx.path !== "/two-factor/verify-backup-code") return;
  const sessionUserId = ctx.context.session?.user?.id;
  const pending = sessionUserId ? null : await pendingUser(ctx);
  const userId = sessionUserId ?? pending?.user.id;
  if (!userId) return;
  const row = await twoFactorRow(ctx, userId);
  if (!row) return;
  const secretOk = await readable(ctx.context.secretConfig, row.secret);
  const backupOk = await readable(ctx.context.secretConfig, row.backupCodes);
  if (ctx.path === "/two-factor/verify-totp" && secretOk) return;
  if (ctx.path === "/two-factor/verify-backup-code" && backupOk) return;
  throw APIError.fromStatus("BAD_REQUEST", {
    message: backupOk && ctx.path === "/two-factor/verify-totp"
      ? "This authenticator can no longer be read. Use a backup code."
      : "This authenticator can no longer be read. Reset it to continue.",
    code: "TWO_FACTOR_UNREADABLE",
  });
}

export function unreadableTwoFactorRecovery() {
  return {
    id: "unreadable-two-factor",
    endpoints: {
      recoverUnreadableTwoFactor: createAuthEndpoint("/two-factor/recover-unreadable", {
        method: "POST",
      }, async (ctx) => {
        const pending = await pendingUser(ctx);
        if (!pending) throw expired();
        const row = await twoFactorRow(ctx, pending.user.id);
        const secretOk = await readable(ctx.context.secretConfig, row?.secret);
        const backupOk = await readable(ctx.context.secretConfig, row?.backupCodes);
        if (secretOk || backupOk) {
          throw APIError.fromStatus("BAD_REQUEST", {
            message: "Use your authenticator or a backup code.",
            code: "TWO_FACTOR_STILL_READABLE",
          });
        }
        await ctx.context.internalAdapter.updateUser(pending.user.id, { twoFactorEnabled: false });
        if (row) {
          await ctx.context.adapter.delete({
            model: "twoFactor",
            where: [{ field: "userId", value: pending.user.id }],
          });
        }
        const consumed = await ctx.context.internalAdapter.consumeVerificationValue(pending.identifier);
        if (!consumed || consumed.value !== pending.user.id) {
          expireCookie(ctx, pending.cookie);
          throw expired();
        }
        const dontRemember = await ctx.getSignedCookie(
          ctx.context.authCookies.dontRememberToken.name,
          ctx.context.secret,
        );
        const remember = typeof dontRemember === "string" && dontRemember.length > 0;
        const session = await ctx.context.internalAdapter.createSession(pending.user.id, remember);
        if (!session) {
          throw APIError.fromStatus("INTERNAL_SERVER_ERROR", { message: "Could not finish sign-in." });
        }
        const user = await ctx.context.internalAdapter.findUserById(pending.user.id);
        if (!user) throw expired();
        await setSessionCookie(ctx, { session, user });
        expireCookie(ctx, pending.cookie);
        return ctx.json({ status: true });
      }),
    },
  };
}
