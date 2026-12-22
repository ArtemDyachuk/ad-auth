import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { createAuth } from "@ad-auth/server";

const config = {
  appName: "Test",
  origin: "http://localhost:3000",
  secret: randomBytes(32).toString("hex"),
  google: { clientId: "example", clientSecret: "example" },
};

function fixture() {
  const db = memoryAdapter({
    user: [],
    account: [],
    session: [],
    verification: [],
    passkey: [],
    rateLimit: [],
  });
  return createAuth(config, db);
}

test("reject invalid deployment settings", () => {
  for (const overrides of [
    { secret: "short" },
    { origin: "http://example.com" },
    { origin: "https://example.com/path" },
  ]) {
    assert.throws(() =>
      createAuth({ ...config, ...overrides }, memoryAdapter({})),
    );
  }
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
  const auth = fixture();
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
