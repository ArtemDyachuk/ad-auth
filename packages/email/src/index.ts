import { Resend } from "resend";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type EmailDelivery = (message: EmailMessage) => Promise<void>;

export function createResendDelivery({ apiKey, from }: { apiKey: string; from: string }): EmailDelivery {
  const key = apiKey.trim();
  const sender = from.trim();
  if (!key) throw new Error("RESEND_API_KEY is required for email delivery.");
  if (!sender || /[\r\n]/.test(sender)) throw new Error("EMAIL_FROM must contain a valid sender.");
  if (process.env.RESEND_DEBUG === "true") throw new Error("Disable RESEND_DEBUG to protect email details.");

  const resend = new Resend(key);
  return async ({ to, subject, html, text }) => {
    try {
      const { data, error } = await resend.emails.send(
        { from: sender, to, subject, html, text },
        { signal: AbortSignal.timeout(10_000) },
      );
      if (data?.id && !error) return;
    } catch {
      // SDK errors can contain request details. Keep them out of application logs.
    }
    throw new Error("Resend did not accept the email.");
  };
}
