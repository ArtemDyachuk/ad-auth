import { createHash } from "node:crypto";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { generateRandomString } from "better-auth/crypto";
import { z } from "zod";

const identifier = (token: string) => "email-registration:" + createHash("sha256").update(token).digest("hex");
const invalidLink = () => APIError.fromStatus("BAD_REQUEST", {
  message: "This link is invalid or expired. Request another link.",
});

export function emailRegistration(
  setupURL: URL,
  send: (email: string, url: string) => Promise<void>,
  allowSignUp?: (email: string) => boolean | Promise<boolean>,
) {
  return {
    id: "email-registration",
    endpoints: {
      requestRegistration: createAuthEndpoint("/registration/request", {
        method: "POST",
        body: z.object({ email: z.email() }),
      }, async (ctx) => {
        const email = ctx.body.email.toLowerCase();
        const adapter = ctx.context.internalAdapter;
        const allowed = !allowSignUp || await allowSignUp(email);
        if (allowed && !(await adapter.findUserByEmail(email))) {
          const token = generateRandomString(40, "a-z", "0-9");
          await adapter.createVerificationValue({
            identifier: identifier(token),
            value: email,
            expiresAt: new Date(Date.now() + 30 * 60_000),
          });
          const link = new URL(setupURL);
          link.searchParams.set("token", token);
          await send(email, link.href);
        }
        return ctx.json({ success: true });
      }),
      verifyRegistration: createAuthEndpoint("/registration/verify", {
        method: "POST",
        body: z.object({ token: z.string().length(40) }),
      }, async (ctx) => {
        const adapter = ctx.context.internalAdapter;
        const pending = await adapter.findVerificationValue(identifier(ctx.body.token));
        if (!pending || pending.expiresAt <= new Date() || await adapter.findUserByEmail(pending.value)) {
          throw invalidLink();
        }
        return ctx.json({ email: pending.value });
      }),
    },
  };
}

export async function consumeRegistration(
  adapter: {
    consumeVerificationValue: (identifier: string) => Promise<{ value: string; expiresAt: Date } | null>;
    findVerificationValue: (identifier: string) => Promise<{ value: string; expiresAt: Date } | null>;
  },
  token: string | null | undefined,
  email: unknown,
) {
  if (token?.length !== 40 || typeof email !== "string") throw invalidLink();
  const key = identifier(token);
  const pending = await adapter.findVerificationValue(key);
  if (!pending || pending.value !== email.toLowerCase() || pending.expiresAt <= new Date()) throw invalidLink();
  if (!await adapter.consumeVerificationValue(key)) throw invalidLink();
}
