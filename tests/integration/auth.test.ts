import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { sameOriginPath } from "@ad-auth/core";
import { createAuth, isEmailListed } from "@ad-auth/server";

const baseConfig = {
  appName: "Test",
  origin: "http://localhost:3000",
  secret: randomBytes(32).toString("hex"),
};
const config = {
  ...baseConfig,
  google: { clientId: "example", clientSecret: "example" },
};

function fixture(settings: Parameters<typeof createAuth>[0] = config) {
  const db = memoryAdapter({
    user: [],
    account: [],
    session: [],
    verification: [],
    passkey: [],
    rateLimit: [],
  });
  return createAuth(settings, db);
}

test("same-origin paths reject protocol-relative and absolute URLs", () => {
  assert.equal(sameOriginPath("/account"), "/account");
  assert.equal(sameOriginPath("/verify-email?result=verified"), "/verify-email?result=verified");
  assert.equal(sameOriginPath("//evil.example/account"), null);
  assert.equal(sameOriginPath("https://evil.example/account"), null);
  assert.equal(sameOriginPath("/\\evil.example"), null);
});

test("reject invalid deployment settings", () => {
  for (const overrides of [
    { secret: "short" },
    { origin: "http://example.com" },
    { origin: "https://example.com/path" },
    { google: { clientId: "example", clientSecret: "" } },
    { google: { clientId: "example", clientSecret: "example", callbackPath: "callback/google" } },
    { google: { clientId: "example", clientSecret: "example", callbackPath: "//evil.example/callback" } },
    { twoFactorPath: "https://evil.example/two-factor" },
    { twoFactorPath: "//evil.example/two-factor" },
  ]) {
    assert.throws(() =>
      createAuth({ ...config, ...overrides }, memoryAdapter({})),
    );
  }
  assert.throws(() =>
    createAuth({ ...config, allowSignUp: true as never }, memoryAdapter({})),
  );
});

test("email-only registration, login, persistent session, and logout", async () => {
  const auth = fixture({ ...baseConfig, emailAndPassword: true, passkeys: false });
  const credentials = { email: "reader@example.org", password: "example-password1" };
  const post = (path: string, body: object, cookie = "") =>
    auth.handler(
      new Request(`${baseConfig.origin}/api/auth/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseConfig.origin, cookie },
        body: JSON.stringify(body),
      }),
    );

  assert.deepEqual(auth.options.socialProviders, {});
  assert.deepEqual(auth.options.plugins, []);

  const registration = await post("sign-up/email", { ...credentials, name: "Reader" });
  assert.equal(registration.status, 200);
  assert.equal(registration.headers.get("set-cookie"), null);

  const badLogin = await post("sign-in/email", { ...credentials, password: "incorrect" });
  assert.equal(badLogin.status, 401);
  const login = await post("sign-in/email", credentials);
  assert.equal(login.status, 200);
  const sessionCookie = login.headers.getSetCookie().find((value) => value.includes("session_token="));
  assert.ok(sessionCookie);
  assert.match(sessionCookie, /; HttpOnly/i);
  assert.match(sessionCookie, /; Max-Age=604800/i);
  const [cookie] = sessionCookie.split(";");
  const read = (cookie: string) => auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.equal(await read(""), null);
  assert.equal((await read(cookie))?.user.email, credentials.email);
  assert.equal((await read(cookie))?.user.name, "Reader");

  assert.equal((await post("sign-out", {}, cookie)).status, 200);
  assert.equal(await read(cookie), null);
});

test("allowSignUp blocks new accounts and email changes, and leaves sign-in open", async () => {
  const allowed = "reader@example.org";
  const auth = fixture({
    ...baseConfig,
    emailAndPassword: true,
    passkeys: false,
    allowSignUp: (email) => isEmailListed(email, allowed),
    email: {
      deliver: async () => {},
      verification: "optional",
      changeEmail: true,
    },
  });
  const post = (path: string, body: object, cookie = "") =>
    auth.handler(
      new Request(`${baseConfig.origin}/api/auth/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: baseConfig.origin, cookie },
        body: JSON.stringify(body),
      }),
    );

  assert.equal((await post("sign-up/email", {
    email: "stranger@example.org",
    name: "Stranger",
    password: "example-password1",
  })).status, 403);
  assert.equal((await post("sign-up/email", {
    email: allowed,
    name: "Reader",
    password: "example-password1",
  })).status, 200);

  const login = await post("sign-in/email", { email: allowed, password: "example-password1" });
  assert.equal(login.status, 200);
  const cookie = login.headers.getSetCookie().find((value) => value.includes("session_token="))?.split(";")[0];
  assert.ok(cookie);
  assert.equal((await post("change-email", { newEmail: "other@example.org" }, cookie)).status, 403);
  assert.equal((await auth.api.getSession({ headers: new Headers({ cookie }) }))?.user.email, allowed);
});

test("Google starts with an app-owned callback and no leaked secret", async () => {
  const auth = fixture();
  const result = await auth.handler(
    new Request(config.origin + "/api/auth/sign-in/social", {
      method: "POST",
      headers: { "content-type": "application/json", origin: config.origin },
      body: JSON.stringify({
        provider: "google",
        callbackURL: "/account",
        disableRedirect: true,
      }),
    }),
  );
  assert.equal(result.status, 200);
  const url = new URL((await result.json()).url);
  assert.equal(url.hostname, "accounts.google.com");
  assert.equal(
    url.searchParams.get("redirect_uri"),
    config.origin + "/api/auth/callback/google",
  );
  assert.ok(url.searchParams.get("state"));
  assert.ok(!url.searchParams.has("client_secret"));
});

test("passkeys require verification and enrollment requires a session", async () => {
  const auth = fixture({ ...config, passkeys: true });
  const get = (name: string) =>
    auth.handler(
      new Request(config.origin + "/api/auth/passkey/" + name, {
        headers: { origin: config.origin },
      }),
    );
  assert.equal((await get("generate-register-options")).status, 401);
  const response = await get("generate-authenticate-options");
  assert.equal(response.status, 200);
  const options = await response.json();
  assert.equal(options.rpId, "localhost");
  assert.equal(options.userVerification, "required");
});

test("revocation preserves current session and unrelated users, logout invalidates current session", async () => {
  const auth = fixture();
  const seed = betterAuth({
    ...auth.options,
    plugins: [...auth.options.plugins, testUtils()],
  });
  const helpers = (await seed.$context).test;
  const login = async (email: string) => {
    const user = await helpers.saveUser(helpers.createUser({ email }));
    return helpers.login({ userId: user.id });
  };
  const first = await login("a@example.org");
  const second = await helpers.login({ userId: first.user.id });
  const other = await login("b@example.org");
  const read = (headers: Headers) => auth.api.getSession({ headers });
  assert.equal(await read(new Headers()), null);
  assert.equal((await read(second.headers))?.user.id, first.user.id);
  await auth.api.revokeOtherSessions({ headers: first.headers });
  assert.equal(await read(second.headers), null);
  assert.equal((await read(first.headers))?.user.id, first.user.id);
  assert.equal((await read(other.headers))?.user.id, other.user.id);
  await auth.api.signOut({ headers: first.headers });
  assert.equal(await read(first.headers), null);
});

test("linking Google is restricted to a signed-in user", async () => {
  const auth = fixture();
  const response = await auth.handler(
    new Request(config.origin + "/api/auth/link-social", {
      method: "POST",
      headers: { "content-type": "application/json", origin: config.origin },
      body: JSON.stringify({ provider: "google", callbackURL: "/account" }),
    }),
  );
  assert.equal(response.status, 401);
});
