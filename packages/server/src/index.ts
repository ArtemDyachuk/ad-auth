import { betterAuth, type BetterAuthOptions } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { passkey } from "@better-auth/passkey";
import type { MongoClient } from "mongodb";
import { validateConfig, type AuthConfig } from "@ad-auth/core";

export function mongoDatabase(client: MongoClient) {
  return mongodbAdapter(client.db(), { client });
}

export function createAuth(
  config: AuthConfig,
  database: NonNullable<BetterAuthOptions["database"]>,
) {
  const { hostname, origin } = validateConfig(config);
  return betterAuth({
    appName: config.appName,
    baseURL: origin,
    secret: config.secret,
    database,
    socialProviders: { google: config.google },
    account: {
      encryptOAuthTokens: true,
      accountLinking: { enabled: true, disableImplicitLinking: true },
    },
    session: { expiresIn: 7 * 86400, updateAge: 86400 },
    rateLimit: { enabled: true, storage: "database" },
    plugins: [
      passkey({
        rpID: hostname,
        rpName: config.appName,
        origin,
        authenticatorSelection: {
          userVerification: "required",
          residentKey: "required",
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
