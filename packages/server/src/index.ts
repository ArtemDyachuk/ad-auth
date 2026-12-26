export type {
  AllowSignUp,
  AuthConfig,
  AuthEmailDelivery,
  AuthEmailMessage,
  ClientIpConfig,
  AdminActionResult,
  AdminAuthMethod,
  AdminAuthOverview,
  AdminRegistrationPoint,
  AdminSignInMethod,
  AdminUserDetail,
  AdminUserSummary,
  AdminUsersPage,
} from "@ad-auth/core";
export { ADMIN_API_VERSION } from "@ad-auth/core";
export { isEmailListed, parseEmailList, parseTotpUri, passwordIssue, resolveClientIp } from "@ad-auth/core";
export { createAuthEmailDelivery } from "./email.ts";
export { ensureAuthIndexes, mongoDatabase } from "./mongo.ts";
export { createAuth, type Auth } from "./create-auth.ts";
export { parseAdminTokens } from "./features/admin/credentials.ts";
export { createAdminAuthHandler, type AdminAuthHandlerOptions } from "./features/admin/handler.ts";
export {
  getAdminAuthOverview,
  getAdminUser,
  listAdminUsers,
} from "./features/admin/store.ts";
