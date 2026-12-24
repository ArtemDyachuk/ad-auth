import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { createAuth } from "@ad-auth/server";

const origin = "http://localhost:3000";
const password = "example-password1";

function fixture() {
  const db = memoryAdapter({
    user: [],
    account: [],
    session: [],
    verification: [],
    rateLimit: [],
  });
  const auth = createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys: false,
    deleteAccount: true,
    google: { clientId: "example", clientSecret: "example" },
    allowSignUp: (email) => email === "allowed@example.org",
  }, db);
  const seed = betterAuth({
    ...auth.options,
    plugins: [...auth.options.plugins, testUtils()],
  });
  return { auth, seed };
}

async function googleUser(email: string) {
  const { auth, seed } = fixture();
  const context = await seed.$context;
  const helpers = context.test;
  const user = await helpers.saveUser(helpers.createUser({ email, emailVerified: true }));
  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "google",
    accountId: "google-" + user.id,
  });
  const login = await helpers.login({ userId: user.id });
  return { auth, login };
}

test("Google signup still honors allowSignUp and explicit linking", async () => {
  const { auth } = fixture();
  assert.equal(auth.options.account?.accountLinking?.disableImplicitLinking, true);
  const start = await auth.handler(new Request(origin + "/api/auth/sign-in/social", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({
      provider: "google",
      callbackURL: "/account",
      errorCallbackURL: "/login",
      disableRedirect: true,
    }),
  }));
  assert.equal(start.status, 200);
  const url = new URL((await start.json() as { url: string }).url);
  assert.equal(url.searchParams.get("redirect_uri"), origin + "/api/auth/callback/google");
});

test("Google can reuse a registered callback path", async () => {
  const db = memoryAdapter({
    user: [],
    account: [],
    session: [],
    verification: [],
    rateLimit: [],
  });
  const auth = createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    passkeys: false,
    google: {
      clientId: "example",
      clientSecret: "example",
      callbackPath: "/google/callback",
    },
  }, db);
  const start = await auth.handler(new Request(origin + "/api/auth/sign-in/social", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({
      provider: "google",
      callbackURL: "/account",
      disableRedirect: true,
    }),
  }));
  assert.equal(start.status, 200);
  const url = new URL((await start.json() as { url: string }).url);
  assert.equal(url.searchParams.get("redirect_uri"), origin + "/api/auth/google/callback");
});

test("a Google-only account can set a password and unlink Google afterward", async () => {
  const { auth, login } = await googleUser("allowed@example.org");
  const headers = login.headers;

  const accounts = await auth.api.listUserAccounts({ headers });
  assert.equal(accounts.some((account) => account.providerId === "google"), true);
  assert.equal(accounts.some((account) => account.providerId === "credential"), false);

  await assert.rejects(
    () => auth.api.unlinkAccount({ headers, body: { accountId: accounts[0]!.id } }),
  );

  await assert.rejects(
    () => auth.api.setPassword({ headers, body: { newPassword: "password" } }),
  );
  await auth.api.setPassword({ headers, body: { newPassword: password } });
  const signedIn = await auth.handler(new Request(origin + "/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ email: "allowed@example.org", password }),
  }));
  assert.equal(signedIn.status, 200);

  const linked = await auth.api.listUserAccounts({ headers });
  const google = linked.find((account) => account.providerId === "google");
  assert.ok(google);
  assert.equal((await auth.api.unlinkAccount({ headers, body: { accountId: google.id } })).status, true);

  const remaining = await auth.api.listUserAccounts({ headers });
  assert.equal(remaining.some((account) => account.providerId === "google"), false);
  assert.equal(remaining.some((account) => account.providerId === "credential"), true);
});

test("password accounts still need the current password to delete", async () => {
  const { auth } = fixture();
  const email = "allowed@example.org";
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
  assert.equal((await auth.handler(new Request(origin + "/api/auth/delete-user", {
    method: "POST",
    headers: { "content-type": "application/json", origin, cookie },
    body: JSON.stringify({}),
  }))).status, 400);
});

test("a fresh Google-only session can delete the account without a password", async () => {
  const { auth, login } = await googleUser("allowed@example.org");
  const deleted = await auth.api.deleteUser({ headers: login.headers, body: {} });
  assert.equal(deleted.success, true);
  assert.equal(await auth.api.getSession({ headers: login.headers }), null);
});

test("Google configuration still allows TOTP enrollment", async () => {
  const db = {
    user: [] as Record<string, unknown>[],
    account: [] as Record<string, unknown>[],
    session: [] as Record<string, unknown>[],
    verification: [] as Record<string, unknown>[],
    twoFactor: [] as Record<string, unknown>[],
    rateLimit: [] as Record<string, unknown>[],
  };
  const auth = createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys: false,
    totp: true,
    google: { clientId: "example", clientSecret: "example" },
  }, memoryAdapter(db));
  const email = "reader@example.org";
  function call(path: string, body?: object, cookie = "") {
    const headers = new Headers({ origin, cookie });
    if (body) headers.set("content-type", "application/json");
    return auth.handler(new Request(origin + "/api/auth/" + path, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    }));
  }
  assert.equal((await call("sign-up/email", { email, name: "Reader", password })).status, 200);
  const login = await call("sign-in/email", { email, password });
  const cookie = login.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  assert.equal((await call("two-factor/enable", { password, method: "totp" }, cookie)).status, 200);
  assert.equal(auth.options.account?.accountLinking?.disableImplicitLinking, true);
});
