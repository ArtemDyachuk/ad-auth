"use client";

import { authClient } from "../client";
import {
  parsePendingReauth,
  type PendingReauth,
} from "./pending-reauth-state";

export {
  googleReauthCallback,
  parsePendingReauth,
  pendingFlag,
  type PendingReauth,
} from "./pending-reauth-state";

export function hasPendingReauth(key: string) {
  try {
    return Boolean(sessionStorage.getItem(key));
  } catch {
    return false;
  }
}

export function readPendingReauth<T>(key: string, parseAction: (value: unknown) => T | null): PendingReauth<T> | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? parsePendingReauth(raw, parseAction) : null;
  } catch {
    return null;
  }
}

export function writePendingReauth<T>(key: string, pending: PendingReauth<T> | null) {
  try {
    if (!pending) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(pending));
  } catch {
    // Ignore storage failures; the user can start the action again.
  }
}

export async function currentUserId() {
  try {
    const result = await authClient.getSession();
    return result.data?.user.id ?? "";
  } catch {
    return "";
  }
}

export async function samePendingAccount(userId: string) {
  const current = await currentUserId();
  return Boolean(current) && current === userId;
}

export function googleReauthReturned() {
  try {
    return new URLSearchParams(window.location.search).get("reauth") === "google";
  } catch {
    return false;
  }
}

export function clearGoogleReauthQuery() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("reauth")) return;
    url.searchParams.delete("reauth");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Ignore history failures; the pending action is already cleared.
  }
}

export async function resumePendingReauth<T>(
  key: string,
  parseAction: (value: unknown) => T | null,
): Promise<T | "mismatch" | null> {
  const pending = readPendingReauth(key, parseAction);
  if (!pending) return null;
  writePendingReauth(key, null);
  if (!googleReauthReturned()) return null;
  clearGoogleReauthQuery();
  if (!(await samePendingAccount(pending.userId))) return "mismatch";
  return pending.action;
}
