import { APIError } from "better-auth/api";
import { passwordIssue, type AuthConfig } from "@ad-auth/core";

type MethodContext = {
  context: {
    adapter: { findMany: (input: { model: string; where: { field: string; value: string }[] }) => Promise<{ id: string }[]> };
    internalAdapter: { findAccounts: (userId: string) => Promise<{ id: string }[]> };
  };
};

export async function remainingSignInMethods(
  ctx: MethodContext,
  userId: string,
  passkeysEnabled: boolean,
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

export async function assertSignUpAllowed(config: AuthConfig, value: unknown) {
  if (typeof config.allowSignUp !== "function") return;
  const allowed = typeof value === "string" && await config.allowSignUp(value);
  if (!allowed) {
    throw APIError.fromStatus("FORBIDDEN", { message: "Unable to create this account." });
  }
}

export function assertPassword(password: unknown, email?: string | null) {
  if (typeof password !== "string") {
    throw APIError.fromStatus("BAD_REQUEST", { message: "Use 8 to 64 characters." });
  }
  const issue = passwordIssue(password, email);
  if (issue) throw APIError.fromStatus("BAD_REQUEST", { message: issue });
}

export function assertName(name: unknown) {
  if (name !== undefined && (typeof name !== "string" || !name.trim() || name.length > 128)) {
    throw APIError.fromStatus("BAD_REQUEST", { message: "Enter a name of 1 to 128 characters." });
  }
}
