import { passkey } from "@better-auth/passkey";
import { twoFactor } from "better-auth/plugins";
import type { AuthConfig } from "@ad-auth/core";

import type { Deliver } from "./runtime.ts";
import { emailRegistration } from "./registration.ts";

function uniqueTwoFactor(issuer: string) {
  const plugin = twoFactor({ issuer });
  // Better Auth marks userId as indexed, not unique. The adapter names a unique
  // field index twoFactor_userId_uidx, matching the Atlas migration below.
  (plugin.schema.twoFactor.fields.userId as { unique?: boolean }).unique = true;
  return plugin;
}

export function authPlugins(
  config: AuthConfig,
  hostname: string,
  origin: string,
  registrationURL: URL | undefined,
  deliver: Deliver,
) {
  return [
    ...(registrationURL ? [emailRegistration(registrationURL, (to, url) => deliver(to, { kind: "register-email", url }), config.allowSignUp)] : []),
    ...(config.passkeys === true ? [
      passkey({
        rpID: hostname,
        rpName: config.appName,
        origin,
        authenticatorSelection: {
          userVerification: "required",
          residentKey: "required",
        },
      }),
    ] : []),
    ...(config.totp ? [uniqueTwoFactor(config.appName)] : []),
  ];
}
