import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { createAuth } from "@ad-auth/server";

const origin = "http://localhost:3000";
const password = "example-password1";

function fixture(passkeys = true) {
  const store = {
    user: [] as Record<string, unknown>[],
    account: [] as Record<string, unknown>[],
    session: [] as Record<string, unknown>[],
    verification: [] as Record<string, unknown>[],
    passkey: [] as Record<string, unknown>[],
    rateLimit: [] as Record<string, unknown>[],
  };
  const auth = createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys,
    deleteAccount: true,
    google: { clientId: "example", clientSecret: "example" },
    allowSignUp: (email) => email.endsWith("@example.org"),
  }, memoryAdapter(store));
  const seed = betterAuth({
    ...auth.options,
    plugins: [...auth.options.plugins, testUtils()],
  });
  return { auth, seed, db: store };
}

async function passwordUser(email: string) {
  const { auth, seed, db } = fixture();
  assert.equal((await auth.handler(new Request(origin + "/api/auth/sign-up/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ email, name: "Reader", password }),
  }))).status, 200);
  const login = await auth.handler(new Request(origin + "/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ email, password }),
  }));
  const cookie = login.headers.getSetCookie().find((value) => value.includes("session_token="))?.split(";")[0];
  assert.ok(cookie);
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(session);
  return { auth, seed, db, cookie, userId: session.user.id };
}

async function googleUser(email: string) {
  const { auth, seed, db } = fixture();
  const context = await seed.$context;
  const helpers = context.test;
  const user = await helpers.saveUser(helpers.createUser({ email, emailVerified: true }));
  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "google",
    accountId: "google-" + user.id,
  });
  const login = await helpers.login({ userId: user.id });
  return { auth, db, login, userId: user.id };
}

async function addPasskeyRow(auth: ReturnType<typeof createAuth>, userId: string, credentialID: string) {
  const context = await auth.$context;
  const created = await context.adapter.create({
    model: "passkey",
    data: {
      name: "Test passkey",
      publicKey: "cHVibGlj",
      userId,
      credentialID,
      counter: 0,
      deviceType: "singleDevice",
      backedUp: false,
    },
  }) as { id: string };
  return created.id;
}

test("passkeys stay unavailable until the consumer enables them", async () => {
  for (const passkeys of [false, undefined] as const) {
    const store = {
      user: [] as Record<string, unknown>[],
      account: [] as Record<string, unknown>[],
      session: [] as Record<string, unknown>[],
      verification: [] as Record<string, unknown>[],
      rateLimit: [] as Record<string, unknown>[],
    };
    const auth = createAuth({
      appName: "Test app",
      origin,
      secret: randomBytes(32).toString("hex"),
      emailAndPassword: true,
      ...(passkeys === undefined ? {} : { passkeys }),
    }, memoryAdapter(store));
    const response = await auth.handler(new Request(origin + "/api/auth/passkey/generate-authenticate-options", {
      headers: { origin },
    }));
    assert.equal(response.status, 404);
  }
});

test("passkey enrollment requires a session and authentication stays available", async () => {
  const { auth } = fixture();
  const get = (name: string) =>
    auth.handler(new Request(origin + "/api/auth/passkey/" + name, { headers: { origin } }));
  assert.equal((await get("generate-register-options")).status, 401);
  const response = await get("generate-authenticate-options");
  assert.equal(response.status, 200);
  const options = await response.json() as { rpId?: string; userVerification?: string };
  assert.equal(options.rpId, "localhost");
  assert.equal(options.userVerification, "required");
});

test("a password account can remove a passkey", async () => {
  const { auth, cookie, userId } = await passwordUser("reader@example.org");
  const passkeyId = await addPasskeyRow(auth, userId, "cred-password");
  const removed = await auth.handler(new Request(origin + "/api/auth/passkey/delete-passkey", {
    method: "POST",
    headers: { "content-type": "application/json", origin, cookie },
    body: JSON.stringify({ id: passkeyId }),
  }));
  assert.equal(removed.status, 200);
  const listed = await auth.api.listPasskeys({ headers: new Headers({ cookie }) });
  assert.equal(listed.length, 0);
});

test("the last passkey cannot be removed when it is the only sign-in method", async () => {
  const { auth, db, login, userId } = await googleUser("passkey@example.org");
  const passkeyId = await addPasskeyRow(auth, userId, "cred-only");
  const accounts = await auth.api.listUserAccounts({ headers: login.headers });
  const google = accounts.find((account) => account.providerId === "google");
  assert.ok(google);
  assert.equal((await auth.api.unlinkAccount({ headers: login.headers, body: { accountId: google.id } })).status, true);

  const cookie = login.headers.get("cookie") ?? "";
  const blocked = await auth.handler(new Request(origin + "/api/auth/passkey/delete-passkey", {
    method: "POST",
    headers: { "content-type": "application/json", origin, cookie },
    body: JSON.stringify({ id: passkeyId }),
  }));
  assert.equal(blocked.status, 400);
  assert.equal((await db.passkey).length, 1);
});

test("Google-only unlink stays blocked until another method exists", async () => {
  const { auth, login } = await googleUser("google-only@example.org");
  const accounts = await auth.api.listUserAccounts({ headers: login.headers });
  await assert.rejects(
    () => auth.api.unlinkAccount({ headers: login.headers, body: { accountId: accounts[0]!.id } }),
  );
});

test("Google can be unlinked after a passkey is added", async () => {
  const { auth, login, userId } = await googleUser("google-passkey@example.org");
  await addPasskeyRow(auth, userId, "cred-keep");
  const accounts = await auth.api.listUserAccounts({ headers: login.headers });
  const google = accounts.find((account) => account.providerId === "google");
  assert.ok(google);
  assert.equal((await auth.api.unlinkAccount({ headers: login.headers, body: { accountId: google.id } })).status, true);
  const remaining = await auth.api.listUserAccounts({ headers: login.headers });
  assert.equal(remaining.length, 0);
  const passkeys = await auth.api.listPasskeys({ headers: login.headers });
  assert.equal(passkeys.length, 1);
});

test("account deletion removes leftover passkey rows", async () => {
  const { auth, cookie, userId, db } = await passwordUser("delete@example.org");
  await addPasskeyRow(auth, userId, "cred-delete");
  assert.equal((await auth.handler(new Request(origin + "/api/auth/delete-user", {
    method: "POST",
    headers: { "content-type": "application/json", origin, cookie },
    body: JSON.stringify({ password }),
  }))).status, 200);
  assert.equal(db.passkey.length, 0);
});
