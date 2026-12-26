import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { MongoClient } from "mongodb";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createAdminAuthHandler, createAuth, parseAdminTokens } from "@ad-auth/server";

const origin = "http://localhost:3000";
const password = "original-test-password1";
const token = randomBytes(32).toString("hex");
const previous = randomBytes(32).toString("hex");

function authFixture() {
  const messages: { kind: string; to: string }[] = [];
  const auth = createAuth({
    appName: "Admin test",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys: false,
    email: {
      deliver: async (message) => { messages.push({ kind: message.kind, to: message.to }); },
      verification: "optional",
      passwordReset: true,
    },
  }, memoryAdapter({ user: [], account: [], session: [], verification: [], rateLimit: [] }));
  return { auth, messages };
}

test("admin tokens must be long and match in constant time", () => {
  assert.throws(() => parseAdminTokens("short"));
  const tokens = parseAdminTokens(token, previous);
  assert.equal(tokens.length, 2);
});

test("successful password sign-in records last sign-in without exposing it as a credential", async () => {
  const { auth } = authFixture();
  const email = "reader@example.org";
  const post = (path: string, body: object) =>
    auth.handler(new Request(`${origin}/api/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify(body),
    }));

  assert.equal((await post("sign-up/email", { email, name: "Reader", password })).status, 200);
  const login = await post("sign-in/email", { email, password });
  assert.equal(login.status, 200);
  const sessionCookie = login.headers.getSetCookie().find((value) => value.includes("session_token="));
  assert.ok(sessionCookie);
  const [cookie] = sessionCookie.split(";");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.equal(session?.user && "lastSignInMethod" in session.user ? session.user.lastSignInMethod : null, "password");
  assert.ok(session?.user && "lastSignInAt" in session.user && session.user.lastSignInAt);
});

test("admin handler stays closed until enabled and never returns credentials", async () => {
  const client = new MongoClient("mongodb://127.0.0.1:27017");
  await client.connect();
  const db = client.db("ad_auth_admin_test");
  await db.dropDatabase();

  const { auth, messages } = authFixture();
  const email = "admin-user@example.org";
  await auth.handler(new Request(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ email, name: "Admin User", password }),
  }));

  const login = await auth.handler(new Request(`${origin}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ email, password }),
  }));
  const sessionCookie = login.headers.getSetCookie().find((value) => value.includes("session_token="));
  assert.ok(sessionCookie);
  const [cookie] = sessionCookie.split(";");
  const memoryUser = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(memoryUser?.user.id);

  await db.collection("user").insertOne({
    _id: memoryUser.user.id,
    name: "Admin User",
    email,
    emailVerified: false,
    createdAt: new Date(),
    twoFactorEnabled: false,
    lastSignInAt: new Date(),
    lastSignInMethod: "password",
  } as never);
  await db.collection("account").insertOne({
    _id: "account-1",
    userId: memoryUser.user.id,
    providerId: "credential",
    accountId: memoryUser.user.id,
    password: "hashed-secret-must-not-leak",
  } as never);
  await db.collection("session").insertOne({
    _id: "session-1",
    userId: memoryUser.user.id,
    token: "session-token-must-not-leak",
    expiresAt: new Date(Date.now() + 86400000),
    createdAt: new Date(),
    updatedAt: new Date(),
  } as never);

  const omitted = createAdminAuthHandler({
    getAuth: () => auth,
    getDb: () => db,
    tokens: () => [token],
  });
  assert.equal((await omitted(new Request(`${origin}/api/admin/v1/auth/overview`, {
    headers: { authorization: `Bearer ${token}` },
  }))).status, 404);

  const disabled = createAdminAuthHandler({
    getAuth: () => auth,
    getDb: () => db,
    tokens: () => [token],
    enabled: () => false,
  });
  assert.equal((await disabled(new Request(`${origin}/api/admin/v1/auth/overview`))).status, 404);

  const handler = createAdminAuthHandler({
    getAuth: () => auth,
    getDb: () => db,
    tokens: () => [token, previous],
    enabled: () => true,
    origin: () => origin,
  });

  const unauthorized = await handler(new Request(`${origin}/api/admin/v1/auth/overview`));
  assert.equal(unauthorized.status, 401);

  const overview = await handler(new Request(`${origin}/api/admin/v1/auth/overview`, {
    headers: { authorization: `Bearer ${previous}` },
  }));
  assert.equal(overview.status, 200);
  const overviewBody = await overview.json() as { totalUsers: number; recentUsers: Array<Record<string, unknown>> };
  assert.equal(overviewBody.totalUsers, 1);
  assert.equal(JSON.stringify(overviewBody).includes("hashed-secret"), false);
  assert.equal(JSON.stringify(overviewBody).includes("session-token"), false);

  const users = await handler(new Request(`${origin}/api/admin/v1/auth/users?q=admin-user`, {
    headers: { authorization: `Bearer ${token}` },
  }));
  assert.equal(users.status, 200);
  const usersBody = await users.json() as { users: Array<{ id: string; methods: Array<{ id: string; linked: boolean }>; lastSignInMethod: string | null }> };
  assert.equal(usersBody.users[0]?.lastSignInMethod, "password");
  assert.equal(usersBody.users[0]?.methods.find((method) => method.id === "password")?.linked, true);

  const detail = await handler(new Request(`${origin}/api/admin/v1/auth/users/${memoryUser.user.id}`, {
    headers: { authorization: `Bearer ${token}` },
  }));
  const detailBody = await detail.json() as Record<string, unknown>;
  assert.equal(detail.status, 200);
  assert.equal("password" in detailBody, false);
  assert.equal(JSON.stringify(detailBody).includes("hashed-secret"), false);

  const reset = await handler(new Request(`${origin}/api/admin/v1/auth/users/${memoryUser.user.id}/password-reset`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  }));
  assert.equal(reset.status, 200);
  assert.equal(messages.some((message) => message.kind === "reset-password" && message.to === email), true);

  const verify = await handler(new Request(`${origin}/api/admin/v1/auth/users/${memoryUser.user.id}/resend-verification`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  }));
  assert.equal(verify.status, 200);

  const revoke = await handler(new Request(`${origin}/api/admin/v1/auth/users/${memoryUser.user.id}/revoke-sessions`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  }));
  assert.equal(revoke.status, 200);
  assert.equal(await db.collection("session").countDocuments(), 0);

  const limited = createAdminAuthHandler({
    getAuth: () => auth,
    getDb: () => db,
    tokens: () => [token],
    enabled: () => true,
    origin: () => origin,
  });
  let lastStatus = 200;
  for (let index = 0; index < 61; index += 1) {
    lastStatus = (await limited(new Request(`${origin}/api/admin/v1/auth/overview`, {
      headers: { authorization: `Bearer ${token}` },
    }))).status;
  }
  assert.equal(lastStatus, 429);

  await db.dropDatabase();
  await client.close();
});
