import { sameOriginPath } from "@ad-auth/core";

export function safeCallbackURL(value: string | undefined, fallback = "/") {
  return sameOriginPath(value ?? "") ?? fallback;
}
