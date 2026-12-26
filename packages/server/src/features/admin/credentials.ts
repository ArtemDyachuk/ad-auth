import { createHash, timingSafeEqual } from "node:crypto";

const MIN_TOKEN_LENGTH = 32;

export function parseAdminTokens(...values: Array<string | undefined>): string[] {
  const tokens = values
    .flatMap((value) => (value ?? "").split(","))
    .map((value) => value.trim())
    .filter(Boolean);
  for (const token of tokens) {
    if (token.length < MIN_TOKEN_LENGTH) {
      throw new Error("Admin API tokens must be at least 32 characters.");
    }
  }
  return [...new Set(tokens)];
}

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function adminTokenMatches(provided: string, allowed: readonly string[]) {
  if (!provided || allowed.length === 0) return false;
  const candidate = digest(provided);
  let matched = false;
  for (const token of allowed) {
    if (timingSafeEqual(candidate, digest(token))) matched = true;
  }
  return matched;
}

export function bearerToken(header: string | null) {
  if (!header) return "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? "";
}
