import type { BetterAuthOptions } from "better-auth";
import { APIError } from "better-auth/api";
import { verifyJWT } from "better-auth/crypto";

import { consumeRegistration } from "./registration.ts";
import { assertSignUpAllowed } from "./guards.ts";
import type { AuthRuntime } from "./runtime.ts";

export function databaseHooks(runtime: AuthRuntime): BetterAuthOptions["databaseHooks"] {
  const { config, email, origin, registrationURL, restrictSignUp, bindPasswordReset, previousAddresses, deliver } = runtime;
  if (!email?.changeEmail && !registrationURL && !restrictSignUp) return undefined;

  return {
    verification: bindPasswordReset ? {
      create: {
        before: async (verification, ctx) => {
          if (ctx?.path !== "/request-password-reset" || !verification.identifier.startsWith("reset-password:")) return;
          // Bind to the address originally requested, even if a change
          // completes while Better Auth is creating the reset record.
          return { data: { resetEmail: ctx.body.email.toLowerCase() } };
        },
      },
      delete: {
        before: async (verification, ctx) => {
          if (ctx?.path !== "/reset-password" || !verification.identifier.startsWith("reset-password:")) return;
          const user = await ctx.context.internalAdapter.findUserById(verification.value);
          return Boolean(user && verification.resetEmail === user.email.toLowerCase());
        },
      },
    } : undefined,
    user: {
      create: registrationURL || restrictSignUp ? {
        before: async (user, ctx) => {
          await assertSignUpAllowed(config, user.email);
          if (!registrationURL || ctx?.path !== "/sign-up/email") return;
          await consumeRegistration(ctx.context.internalAdapter, ctx.headers?.get("x-registration-token"), user.email);
          return { data: { emailVerified: true } };
        },
      } : undefined,
      update: email?.changeEmail ? {
        before: async (update, ctx) => {
          if (ctx?.path !== "/verify-email" || !update.email) return;
          // Better Auth has validated this link. Read the signed previous address
          // here since the link can open on a device without a session.
          const change = await verifyJWT<{
            requestType?: string;
            email: string;
            updateTo?: string;
          }>(ctx.query.token, ctx.context.secret);
          if (change?.requestType !== "change-email-verification" || change.updateTo !== update.email) {
            throw APIError.fromStatus("BAD_REQUEST", { message: "Invalid email change." });
          }
          await assertSignUpAllowed(config, update.email);
          // A different account may have claimed the address since the link was sent.
          if (await ctx.context.internalAdapter.findUserByEmail(update.email)) {
            const callback = ctx.query.callbackURL;
            if (callback) {
              const target = new URL(callback, origin);
              if (target.origin === origin) {
                target.searchParams.set("error", "INVALID_TOKEN");
                throw ctx.redirect(target.href);
              }
            }
            throw APIError.fromStatus("BAD_REQUEST", { message: "This email change is no longer available." });
          }
          previousAddresses.set(ctx, change.email);
          return { data: { emailVerified: true } };
        },
        after: async (user, ctx) => {
          const previous = ctx && previousAddresses.get(ctx);
          if (!previous || !ctx) return;
          if (bindPasswordReset) {
            await ctx.context.adapter.deleteMany({
              model: "verification",
              where: [
                { field: "value", value: user.id },
                { field: "identifier", operator: "starts_with", value: "reset-password:" },
                { field: "resetEmail", operator: "ne", value: user.email.toLowerCase() },
              ],
            });
          }
          await deliver(previous, { kind: "email-changed" });
        },
      } : undefined,
    },
  };
}
