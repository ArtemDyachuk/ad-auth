export type PendingReauth<T> = {
  userId: string;
  action: T;
};

export function parsePendingReauth<T>(raw: string, parseAction: (value: unknown) => T | null): PendingReauth<T> | null {
  try {
    const value = JSON.parse(raw) as { userId?: unknown; action?: unknown };
    if (typeof value?.userId !== "string" || !value.userId) return null;
    const action = parseAction(value.action);
    if (action == null) return null;
    return { userId: value.userId, action };
  } catch {
    return null;
  }
}

export function googleReauthCallback(returnTo: string) {
  const path = returnTo.startsWith("/") ? returnTo : "/account";
  const url = new URL(path, "https://ad-auth.invalid");
  url.searchParams.set("reauth", "google");
  return `${url.pathname}${url.search}${url.hash}`;
}

export function pendingFlag(value: unknown) {
  return value === true ? true : null;
}
