import type { AuthEmailDelivery, AuthEmailMessage } from "@ad-auth/core";
import type { EmailDelivery } from "@ad-auth/email";

const copy = {
  "register-email": {
    title: "Finish creating your account",
    body: "Verify your email and choose a password. This link expires in 30 minutes.",
    action: "Verify email and continue",
  },
  "verify-email": {
    title: "Verify your email",
    body: "Confirm this email address for your account.",
    action: "Verify email",
  },
  "reset-password": {
    title: "Reset your password",
    body: "Use this link to choose a new password. It expires in 30 minutes.",
    action: "Reset password",
  },
  "verify-email-change": {
    title: "Verify your new email",
    body: "Confirm this address to apply the requested change to your account.",
    action: "Verify new email",
  },
  "password-changed": {
    title: "Your password was changed",
    body: "The password for your account was changed.",
  },
  "email-changed": {
    title: "Your account email was changed",
    body: "Your account now uses a different email address.",
  },
} satisfies Record<AuthEmailMessage["kind"], { title: string; body: string; action?: string }>;

const entities: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function createAuthEmailDelivery(
  send: EmailDelivery,
  { accentColor = "#006e63" }: { accentColor?: string } = {},
): AuthEmailDelivery {
  if (!/^#[0-9a-f]{6}$/i.test(accentColor)) throw new Error("Email accent color must be a six-digit hex color.");

  return async ({ kind, to, url, appName }) => {
    const template = copy[kind];
    const brand = appName.replace(/[\r\n]+/g, " ");
    const subject = `${template.title} · ${brand}`;
    const action = "action" in template ? template.action : undefined;
    let link = "";
    if (action) {
      if (!url) throw new Error("An authentication email link is required.");
      const target = new URL(url);
      const local = target.protocol === "http:" && target.hostname === "localhost";
      if ((!local && target.protocol !== "https:") || target.username || target.password) {
        throw new Error("Invalid authentication email link.");
      }
      link = escapeHtml(url);
    }

    const footer = action
      ? "If you didn't request this, you can ignore this email."
      : "If you didn't make this change, contact the application's support team.";
    const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f2f5f7;color:#152537;font:16px/1.6 Arial,sans-serif">
<div style="max-width:520px;margin:24px auto;padding:24px;background:#fff">
<p style="color:${accentColor};font-weight:bold">${escapeHtml(brand)}</p>
<h1 style="font-size:24px;margin:0 0 12px">${template.title}</h1>
<p>${escapeHtml(template.body)}</p>
${action ? `<p><a href="${link}" style="display:inline-block;padding:10px 16px;background:${accentColor};color:#fff;border-radius:4px;text-decoration:none">${action}</a></p>
<p>If the button doesn't work, copy this link into your browser:</p><p style="overflow-wrap:anywhere">${link}</p>` : ""}
<p style="color:#506070">${escapeHtml(footer)}</p>
</div></body></html>`;
    const text = [brand, template.title, template.body, ...(action ? [`${action}: ${url}`] : []), footer].join("\n\n");
    await send({ to, subject, html, text });
  };
}
