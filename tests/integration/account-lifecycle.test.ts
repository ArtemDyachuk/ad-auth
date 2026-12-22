import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createAuth, type AuthEmailMessage } from "@ad-auth/server";

const origin = "http://localhost:3000";
const password = "original-test-password";
const newPassword = "replacement-test-password";
const email = "reader@example.org";

function fixture(verification: "required" | "optional" = "required") {
  const messages: AuthEmailMessage[] = [];
  const auth = createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys: false,
    deleteAccount: true,
    email: {
      deliver: async (message) => { messages.push(message); },
      verification,
      passwordReset: true,
      changeEmail: true,
    },
  }, memoryAdapter({ user: [], account: [], session: [], verification: [], rateLimit: [] }));

  function call(path: string, body?: object, cookie = "", requestOrigin = origin) {
    const headers = new Headers({ origin: requestOrigin, cookie });
    if (body) headers.set("content-type", "application/json");
    const url = path.startsWith("http") ? path : origin + "/api/auth/" + path;
    return auth.handler(new Request(url, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    }));
  }

  async function signUp(address = email) {
    const response = await call("sign-up/email", { email: address, name: "Test reader", password });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("set-cookie"), null);
  }

  async function signIn(address = email, secret = password) {
    const response = await call("sign-in/email", { email: address, password: secret });
    assert.equal(response.status, 200);
    return sessionCookie(response);
  }

  return {
    call, messages, signUp, signIn,
    read: (cookie: string) => auth.api.getSession({ headers: new Headers({ cookie }) }),
  };
}

function sessionCookie(response: Response) {
  const header = response.headers.getSetCookie().find((value) => value.startsWith("better-auth.session_token="));
  assert.ok(header);
  return header.split(";")[0];
}

function link(messages: AuthEmailMessage[], kind: AuthEmailMessage["kind"], to = email) {
  const message = messages.findLast((message) => message.kind === kind && message.to === to);
  assert.ok(message);
  assert.equal(message.appName, "Test app");
  return message.url;
}

test("required verification, generic resend, and valid verification link", async () => {
  const { call, messages, signUp, signIn, read } = fixture();
  await signUp();
  assert.equal((await call("sign-in/email", { email, password })).status, 403);
  const missing = await call("send-verification-email", { email: "missing@example.org" });
  const existing = await call("send-verification-email", { email, callbackURL: "/verify-email" });
  assert.equal(missing.status, 200);
  assert.equal(existing.status, 200);
  assert.deepEqual(await missing.json(), await existing.json());
  assert.equal(messages.length, 2);
  const verified = await call(link(messages, "verify-email"));
  assert.equal(verified.status, 302);
  assert.equal(verified.headers.get("location"), "/verify-email");
  assert.equal((await read(await signIn()))?.user.emailVerified, true);
});

test("expired verification links do not verify users", async (t) => {
  const { call, messages, signUp } = fixture();
  await signUp();
  t.mock.timers.enable({ apis: ["Date"], now: new Date(Date.now() + 61 * 60_000) });
  const response = await call(link(messages, "verify-email"));
  assert.match(response.headers.get("location") ?? "", /[?&]error=/);
  assert.equal((await call("sign-in/email", { email, password })).status, 403);
});

test("password recovery uses generic responses, expires links, and revokes all sessions", async (t) => {
  const { call, messages, signUp, signIn, read } = fixture("optional");
  await signUp();
  const first = await signIn();
  const second = await signIn();
  assert.equal((await read(first))?.user.emailVerified, false);

  const unknown = await call("request-password-reset", { email: "missing@example.org", redirectTo: "/reset-password" });
  const requestReset = () => call("request-password-reset", { email, redirectTo: "/reset-password" });
  const known = await requestReset();
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(await known.json(), await unknown.json());
  const expiredLink = link(messages, "reset-password");
  const expiredToken = new URL(expiredLink).pathname.split("/").at(-1);
  t.mock.timers.enable({ apis: ["Date"], now: new Date(Date.now() + 31 * 60_000) });
  assert.match((await call(expiredLink)).headers.get("location") ?? "", /error=INVALID_TOKEN/);
  assert.equal((await call("reset-password", { newPassword, token: expiredToken })).status, 400);

  assert.equal((await requestReset()).status, 200);
  const redirect = await call(link(messages, "reset-password"));
  const token = new URL(redirect.headers.get("location")!).searchParams.get("token");
  assert.ok(token);
  assert.equal((await call("reset-password", { newPassword, token })).status, 200);
  assert.equal((await call("reset-password", { newPassword, token })).status, 400);
  assert.equal(await read(first), null);
  assert.equal(await read(second), null);
  assert.equal((await call("sign-in/email", { email, password })).status, 401);
  assert.ok(await signIn(email, newPassword));
});

test("verified email changes confirm the current inbox and then verify the new inbox", async () => {
  const { call, messages, signUp, signIn, read } = fixture();
  await signUp();
  await call(link(messages, "verify-email"));
  const cookie = await signIn();
  const newEmail = "updated@example.org";
  const body = { newEmail, callbackURL: "/verify-email?result=change" };
  assert.equal((await call("change-email", body)).status, 401);
  assert.equal((await call("change-email", body, cookie)).status, 200);
  assert.equal(messages.at(-1)?.to, email);
  assert.equal((await read(cookie))?.user.email, email);

  assert.equal((await call(link(messages, "confirm-email-change"), undefined, cookie)).status, 302);
  assert.equal(messages.at(-1)?.to, newEmail);
  assert.equal((await read(cookie))?.user.email, email);
  assert.equal((await call(link(messages, "verify-email", newEmail), undefined, cookie)).status, 302);
  assert.equal((await read(cookie))?.user.email, newEmail);
  assert.equal((await read(cookie))?.user.emailVerified, true);
});

test("profile updates, password changes and deletion enforce authentication", async () => {
  const { call, signUp, signIn, read } = fixture("optional");
  await signUp();
  const cookie = await signIn();
  const other = await signIn();
  const profile = { name: "Updated name", image: "https://example.org/avatar.png" };
  assert.equal((await call("update-user", profile)).status, 401);
  assert.equal((await call("update-user", profile, cookie, "https://other.example")).status, 403);
  assert.equal((await call("update-user", profile, cookie)).status, 200);
  assert.equal((await read(cookie))?.user.name, profile.name);
  assert.equal((await read(cookie))?.user.image, profile.image);
  assert.equal((await call("update-user", { image: null }, cookie)).status, 200);
  assert.equal((await read(cookie))?.user.image, null);

  const change = { currentPassword: password, newPassword, revokeOtherSessions: true };
  assert.equal((await call("change-password", change)).status, 401);
  assert.equal((await call("change-password", { ...change, currentPassword: "wrong" }, cookie)).status, 400);
  const changed = await call("change-password", change, cookie);
  assert.equal(changed.status, 200);
  const current = sessionCookie(changed);
  assert.equal(await read(other), null);
  assert.ok(await read(current));

  assert.equal((await call("delete-user", { password: newPassword })).status, 401);
  assert.equal((await call("delete-user", {}, current)).status, 400);
  assert.equal((await call("delete-user", { password }, current)).status, 400);
  assert.ok(await read(current));
  assert.equal((await call("delete-user", { password: newPassword }, current)).status, 200);
  assert.equal(await read(current), null);
  assert.equal((await call("sign-in/email", { email, password: newPassword })).status, 401);
});

test("individual session revocation is scoped to the signed-in user", async () => {
  const { call, signUp, signIn, read } = fixture("optional");
  await signUp();
  const current = await signIn();
  const target = await signIn();
  const otherEmail = "other@example.org";
  await signUp(otherEmail);
  const unrelated = await signIn(otherEmail);
  const unrelatedToken = (await read(unrelated))?.session.token;

  assert.equal((await call("list-sessions")).status, 401);
  const list = await call("list-sessions", undefined, current);
  assert.equal(list.status, 200);
  assert.equal((await list.json()).length, 2);
  await call("revoke-session", { token: unrelatedToken }, current);
  assert.ok(await read(unrelated));
  const revoked = await call("revoke-session", { token: (await read(target))?.session.token }, current);
  assert.deepEqual(await revoked.json(), { status: true });
  assert.equal(await read(target), null);
  assert.ok(await read(current));
});
