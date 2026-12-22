import { MongoClient } from "mongodb";
import { createAuth, mongoDatabase, type Auth } from "@ad-auth/server";
import { nextAuth } from "@ad-auth/nextjs";

function required(key: string) {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Missing ${key} in the playground environment`);
  return value;
}

// Keep one pool per server process, including during Next.js hot reload.
const cache = globalThis as typeof globalThis & {
  playgroundMongo?: MongoClient;
};
let auth: Auth | undefined;
export const { handlers, getSession, requireUser, getSecurityDetails } =
  nextAuth(() => {
    if (auth) return auth;
    const client = (cache.playgroundMongo ??= new MongoClient(
      required("MONGODB_URI"),
    ));
    auth = createAuth(
      {
        appName: "ad-auth Playground",
        origin: required("BETTER_AUTH_URL"),
        secret: required("BETTER_AUTH_SECRET"),
        google: {
          clientId: required("GOOGLE_CLIENT_ID"),
          clientSecret: required("GOOGLE_CLIENT_SECRET"),
        },
      },
      mongoDatabase(client),
    );
    return auth;
  });
