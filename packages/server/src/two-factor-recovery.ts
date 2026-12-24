import { APIError } from "better-auth/api";
import { symmetricDecrypt } from "better-auth/crypto";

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
  };
}, userId: string) {
  return ctx.context.adapter.findOne({
    model: "twoFactor",
    where: [{ field: "userId", value: userId }],
  });
}

export async function twoFactorSecretsReadable(
  secretConfig: unknown,
  row: { secret?: string; backupCodes?: string } | null,
) {
  const secretOk = await readable(secretConfig, row?.secret);
  const backupOk = await readable(secretConfig, row?.backupCodes);
  return { secretOk, backupOk, any: secretOk || backupOk };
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
  const { secretOk, backupOk } = await twoFactorSecretsReadable(ctx.context.secretConfig, row);
  if (ctx.path === "/two-factor/verify-totp" && secretOk) return;
  if (ctx.path === "/two-factor/verify-backup-code" && backupOk) return;
  if (secretOk || backupOk) {
    throw APIError.fromStatus("BAD_REQUEST", {
      message: backupOk && ctx.path === "/two-factor/verify-totp"
        ? "This authenticator can no longer be read. Use a backup code."
        : "This authenticator can no longer be read. Reset your password to recover this account.",
      code: "TWO_FACTOR_UNREADABLE",
    });
  }
  throw APIError.fromStatus("BAD_REQUEST", {
    message: "This authenticator can no longer be read. Reset your password to recover this account.",
    code: "TWO_FACTOR_UNREADABLE",
  });
}

export async function disableUnreadableTwoFactor(
  ctx: {
    context: {
      secretConfig: unknown;
      adapter: {
        findOne: (input: { model: string; where: { field: string; value: string }[] }) => Promise<{
          secret?: string;
          backupCodes?: string;
        } | null>;
        delete: (input: { model: string; where: { field: string; value: string }[] }) => Promise<unknown>;
      };
      internalAdapter: {
        updateUser: (id: string, data: { twoFactorEnabled: boolean }) => Promise<unknown>;
      };
    };
  },
  userId: string,
) {
  const row = await twoFactorRow(ctx, userId);
  const { any } = await twoFactorSecretsReadable(ctx.context.secretConfig, row);
  if (any) return false;
  await ctx.context.internalAdapter.updateUser(userId, { twoFactorEnabled: false });
  if (row) {
    await ctx.context.adapter.delete({
      model: "twoFactor",
      where: [{ field: "userId", value: userId }],
    });
  }
  return true;
}
