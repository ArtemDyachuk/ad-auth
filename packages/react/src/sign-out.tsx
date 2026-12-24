"use client";
import { Action } from "./action";
import { authClient } from "./client";
import { safeCallbackURL } from "./callback.ts";

export function SignOut({ callbackURL }: { callbackURL: string }) {
  return (
    <Action
      label="Sign out"
      run={() => authClient.signOut()}
      onSuccess={() => window.location.replace(safeCallbackURL(callbackURL))}
    />
  );
}
