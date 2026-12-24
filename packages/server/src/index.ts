export type { AllowSignUp, AuthConfig, AuthEmailDelivery, AuthEmailMessage, ClientIpConfig } from "@ad-auth/core";
export { isEmailListed, parseEmailList, parseTotpUri, passwordIssue, resolveClientIp } from "@ad-auth/core";
export { createAuthEmailDelivery } from "./email.ts";
export { ensureAuthIndexes, mongoDatabase } from "./mongo.ts";
export { createAuth, type Auth } from "./create-auth.ts";
