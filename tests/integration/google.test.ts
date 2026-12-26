import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { parseTotpUri } from "@ad-auth/core";
import { createAuth } from "@ad-auth/server";
import { cookieJar, withMockedGoogle } from "./google-oauth.ts";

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

function decodeBase32(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = secret.replace(/=+$/g, "").toUpperCase();
  let bits = "";
  for (const char of cleaned) {
    const value = alphabet.indexOf(char);
    assert.notEqual(value, -1);
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totp(secret: string, at = Date.now()) {
  const counter = Math.floor(at / 1000 / 30);
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", decodeBase32(secret)).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}

test("Google callback challenges TOTP before creating a session", async () => {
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
  const seed = betterAuth({
    ...auth.options,
    plugins: [...auth.options.plugins, testUtils()],
  });
  const email = "reader@example.org";
  const googleSub = "google-reader";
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
  let cookie = cookieJar(await call("sign-in/email", { email, password }));
  const enable = await call("two-factor/enable", { password, method: "totp" }, cookie);
  assert.equal(enable.status, 200);
  const setup = await enable.json() as { totpURI: string };
  cookie = cookieJar(enable, cookie);
  const confirm = await call("two-factor/verify-totp", { code: totp(parseTotpUri(setup.totpURI).secret) }, cookie);
  assert.equal(confirm.status, 200);
  cookie = cookieJar(confirm, cookie);

  const context = await seed.$context;
  const user = db.user.find((row) => row.email === email);
  assert.ok(user && typeof user.id === "string");
  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "google",
    accountId: googleSub,
  });
  assert.equal((await call("sign-out", {}, cookie)).status, 200);

  await withMockedGoogle({ sub: googleSub, email, name: "Reader" }, async () => {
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
    const state = new URL((await start.json() as { url: string }).url).searchParams.get("state");
    assert.ok(state);
    const callback = await auth.handler(new Request(
      origin + "/api/auth/callback/google?code=google-code&state=" + encodeURIComponent(state),
      { headers: { cookie: cookieJar(start) } },
    ));
    assert.equal(callback.status, 302);
    assert.equal(callback.headers.get("location"), origin + "/two-factor");
    const pending = cookieJar(callback);
    assert.equal(await (await call("get-session", undefined, pending)).json(), null);
    assert.equal(pending.includes("two_factor="), true);
    assert.equal(db.user.find((row) => row.email === email)?.lastSignInMethod, "password");

    const verified = await call("two-factor/verify-totp", { code: totp(parseTotpUri(setup.totpURI).secret) }, pending);
    assert.equal(verified.status, 200);
    const sessionCookie = cookieJar(verified, pending);
    const session = await (await call("get-session", undefined, sessionCookie)).json() as {
      user: { email: string; lastSignInMethod?: string | null };
    };
    assert.equal(session.user.email, email);
    assert.equal(session.user.lastSignInMethod, "google");
  });
});
