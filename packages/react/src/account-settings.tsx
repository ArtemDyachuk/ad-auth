"use client";
import { AuthForm, PasswordField } from "./auth-form";
import { authClient } from "./client";
import { safeCallbackURL } from "./callback.ts";

export function ProfileForm({ name, image }: { name: string; image?: string | null }) {
  return (
    <AuthForm
      label="Save profile"
      success="Profile updated."
      resetOnSuccess={false}
      run={async (fields) => {
        const newName = String(fields.get("name")).trim();
        if (!newName) return { error: { message: "Enter your name." } };
        return authClient.updateUser({
          name: newName,
          image: String(fields.get("image")).trim() || null,
        });
      }}
    >
      <label>
        Name
        <input name="name" defaultValue={name} autoComplete="name" required />
      </label>
      <label>
        Profile image URL
        <input name="image" type="url" defaultValue={image ?? ""} />
      </label>
    </AuthForm>
  );
}

export function ChangeEmailForm({ callbackURL }: { callbackURL: string }) {
  return (
    <AuthForm
      label="Request email change"
      success="Check the new address for a verification link."
      run={async (fields) => {
        const result = await authClient.changeEmail({
          newEmail: String(fields.get("email")).trim(),
          callbackURL: safeCallbackURL(callbackURL),
        });
        if (result.error?.code === "SESSION_NOT_FRESH") {
          return { error: { message: "Sign out and sign in again before changing your email." } };
        }
        return result;
      }}
    >
      <label>
        New email address
        <input name="email" type="email" autoComplete="email" required />
      </label>
    </AuthForm>
  );
}

export function ChangePasswordForm() {
  return (
    <AuthForm
      label="Change password"
      success="Password changed. Your other sessions have been signed out."
      run={(fields) => authClient.changePassword({
        currentPassword: String(fields.get("currentPassword")),
        newPassword: String(fields.get("newPassword")),
        revokeOtherSessions: true,
      })}
    >
      <PasswordField current />
      <PasswordField />
    </AuthForm>
  );
}

export function DeleteAccountForm({ callbackURL }: { callbackURL: string }) {
  return (
    <AuthForm
      label="Permanently delete account"
      run={(fields) => authClient.deleteUser({ password: String(fields.get("currentPassword")) })}
      onSuccess={() => window.location.replace(safeCallbackURL(callbackURL))}
    >
      <PasswordField current />
      <label>
        <input type="checkbox" required />
        I confirm that I want to permanently delete my account.
      </label>
    </AuthForm>
  );
}
