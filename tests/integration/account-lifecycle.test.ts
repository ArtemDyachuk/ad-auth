import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createAuth, type AuthEmailMessage } from "@ad-auth/server";

const origin = "http://localhost:3000";
const password = "original-test-password1";
const newPassword = "replacement-test-password1";
const email = "reader@example.org";

function fixture(verification: "required" | "optional" = "required", redactSessionTokens = false, registrationPath?: string) {
  const messages: AuthEmailMessage[] = [];
  const auth = createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys: false,
    deleteAccount: true,
    redactSessionTokens,
    email: {
      deliver: async (message) => { messages.push(message); },
      verification,
      registrationPath,
      passwordReset: true,
      changeEmail: true,
      notifications: true,
    },
  }, memoryAdapter({ user: [], account: [], session: [], verification: [], rateLimit: [] }));

  function call(path: string, body?: object, cookie = "", requestOrigin = origin, registrationToken?: string) {
    const headers = new Headers({ origin: requestOrigin, cookie });
    if (registrationToken) headers.set("x-registration-token", registrationToken);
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
    list: (cookie: string) => auth.api.listSessions({ headers: new Headers({ cookie }) }),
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
  assert.ok(message.url);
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
  assert.deepEqual(messages.filter(({ kind }) => kind === "password-changed"), [
    { kind: "password-changed", appName: "Test app", to: email },
  ]);
  assert.equal(await read(first), null);
  assert.equal(await read(second), null);
  assert.equal((await call("sign-in/email", { email, password })).status, 401);
  assert.ok(await signIn(email, newPassword));
});

test("email changes require new inbox verification and notify the previous address", async () => {
  const { call, messages, signUp, signIn, read } = fixture();
  await signUp();
  await call(link(messages, "verify-email"));
  const cookie = await signIn();
  const newEmail = "updated@example.org";
  const body = { newEmail, callbackURL: "/verify-email?result=change" };
  assert.equal((await call("change-email", body)).status, 401);
  assert.equal((await call("change-email", body, cookie)).status, 200);
  assert.equal(messages.at(-1)?.to, newEmail);
  assert.equal((await read(cookie))?.user.email, email);
  const changeLink = link(messages, "verify-email-change", newEmail);
  assert.equal((await call(changeLink)).status, 302);
  assert.equal((await read(cookie))?.user.email, newEmail);
  assert.equal((await read(cookie))?.user.emailVerified, true);
  assert.deepEqual(messages.at(-1), { kind: "email-changed", appName: "Test app", to: email });
  const replay = await call(changeLink);
  assert.match(replay.headers.get("location") ?? "", /error=INVALID_TOKEN/);
  assert.equal(messages.filter(({ kind }) => kind === "email-changed").length, 1);
});

test("profile updates, password changes and deletion enforce authentication", async () => {
  const { call, messages, signUp, signIn, read } = fixture("optional");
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
  assert.equal(messages.some(({ kind }) => kind === "password-changed"), false);
  const changed = await call("change-password", change, cookie);
  assert.equal(changed.status, 200);
  assert.deepEqual(messages.at(-1), { kind: "password-changed", appName: "Test app", to: email });
  const current = sessionCookie(changed);
  assert.equal(await read(other), null);
  assert.ok(await read(current));

  assert.equal((await call("delete-user", { password: newPassword })).status, 401);
  assert.equal((await call("delete-user", {}, current)).status, 400);
  assert.equal((await call("delete-user", { password }, current)).status, 400);
  const sentBeforeDeletion = messages.length;
  assert.ok(await read(current));
  assert.equal((await call("delete-user", { password: newPassword }, current)).status, 200);
  assert.equal(messages.length, sentBeforeDeletion);
  assert.equal(await read(current), null);
  assert.equal((await call("sign-in/email", { email, password: newPassword })).status, 401);
  await signUp();
  assert.equal(messages.at(-1)?.kind, "verify-email");
  assert.equal(messages.length, sentBeforeDeletion + 1);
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

test("browser session responses can omit tokens while server-side revocation retains access", async () => {
  const { call, signUp, read, list } = fixture("optional", true);
  await signUp();
  const signedIn = await call("sign-in/email", { email, password });
  assert.equal(signedIn.status, 200);
  assert.equal((await signedIn.json()).token, undefined);
  const cookie = sessionCookie(signedIn);
  assert.ok((await read(cookie))?.session.token);

  const browserSession = await call("get-session", undefined, cookie);
  assert.equal((await browserSession.json()).session.token, undefined);
  const sessions = await call("list-sessions", undefined, cookie);
  const [browser] = await sessions.json();
  const [server] = await list(cookie);
  assert.equal(browser.id, server.id);
  assert.equal(browser.token, undefined);
  assert.ok(server.token);

  const changed = await call("change-password", { currentPassword: password, newPassword, revokeOtherSessions: true }, cookie);
  assert.equal(changed.status, 200);
  assert.equal((await changed.json()).token, undefined);
  assert.equal(await read(cookie), null);
  const rotated = sessionCookie(changed);
  assert.ok(await read(rotated));
  assert.equal((await call("sign-out", {}, rotated)).status, 200);
  assert.equal(await read(rotated), null);
});

test("registration validates inputs before sending mail and enforces rate limits", async () => {
  const { call, messages } = fixture();
  for (const invalid of [{ name: " " }, { email: "invalid" }, { password: "short" }]) {
    const response = await call("sign-up/email", { name: "Reader", email, password, ...invalid });
    assert.ok(response.status >= 400 && response.status < 500);
  }
  assert.equal(messages.length, 0);
  assert.equal((await call("sign-up/email", { name: "Reader", email, password })).status, 429);
});

test("registration hides duplicates and verifies idempotently", async () => {
  const { call, signUp, messages, signIn, read } = fixture();
  await signUp();
  const duplicate = await call("sign-up/email", { name: "Other", email, password: newPassword });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.headers.get("set-cookie"), null);
  assert.equal(messages.length, 1);
  const verification = link(messages, "verify-email");
  assert.equal((await call("verify-email?token=invalid")).status, 401);
  assert.equal((await call(verification)).status, 302);
  assert.equal((await call(verification)).status, 302);
  assert.equal((await read(await signIn()))?.user.name, "Test reader");
  assert.equal(messages.length, 1);
});

test("stale sessions require a new sign-in for email changes and expired sessions lose access", async (t) => {
  const { call, signUp, signIn, read, messages } = fixture("optional");
  await signUp();
  const cookie = await signIn();
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 16 * 60_000 });
  const stale = await call("change-email", { newEmail: "updated@example.org" }, cookie);
  assert.equal(stale.status, 403);
  assert.equal((await stale.json()).code, "SESSION_NOT_FRESH");
  assert.equal(messages.length, 1);
  t.mock.timers.tick(8 * 86400_000);
  assert.equal(await read(cookie), null);
  assert.equal((await call("update-user", { name: "Expired" }, cookie)).status, 401);
});

test("email changes reject expired links and addresses claimed while verification is pending", async (t) => {
  const { call, signUp, signIn, read, messages } = fixture("optional");
  await signUp();
  const cookie = await signIn();
  const newEmail = "taken@example.org";
  const request = () => call("change-email", { newEmail, callbackURL: "/verify-email" }, cookie);
  assert.equal((await request()).status, 200);
  const pending = link(messages, "verify-email-change", newEmail);
  await signUp(newEmail);
  const count = messages.length;
  assert.equal((await request()).status, 200);
  assert.equal(messages.length, count);
  assert.match((await call(pending)).headers.get("location") ?? "", /error=INVALID_TOKEN/);
  assert.equal((await read(cookie))?.user.email, email);
  assert.equal((await call("change-email", { newEmail: "valid@example.org" }, cookie)).status, 200);
  const expiring = link(messages, "verify-email-change", "valid@example.org");
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 61 * 60_000 });
  assert.match((await call(expiring)).headers.get("location") ?? "", /error=TOKEN_EXPIRED/);
  assert.equal((await read(cookie))?.user.email, email);
  assert.equal(messages.some(({ kind }) => kind === "email-changed"), false);
});

test("deletion invalidates all sessions and allows a new identity at the same address", async () => {
  const { call, signUp, signIn, read, messages } = fixture("optional");
  await signUp();
  const first = await signIn();
  const second = await signIn();
  const oldId = (await read(first))?.user.id;
  assert.ok(oldId);
  const oldLink = link(messages, "verify-email");
  assert.equal((await call("delete-user", { password }, first)).status, 200);
  assert.equal(await read(second), null);
  assert.equal((await call("update-user", { name: "Deleted" }, second)).status, 401);
  assert.equal(messages.length, 1);
  await signUp();
  const replacement = await signIn();
  assert.notEqual((await read(replacement))?.user.id, oldId);
  assert.match((await call(oldLink)).headers.get("location") ?? "", /error=INVALID_TOKEN/);
  assert.equal((await read(replacement))?.user.emailVerified, false);
});

test("closed signup keeps registration generic and does not mail a rejected address", async () => {
  const messages: AuthEmailMessage[] = [];
  const auth = createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys: false,
    allowSignUp: (address) => address === email,
    email: {
      deliver: async (message) => { messages.push(message); },
      verification: "required",
      registrationPath: "/register/password",
    },
  }, memoryAdapter({ user: [], account: [], session: [], verification: [], rateLimit: [] }));
  const call = (path: string, body: object) => auth.handler(new Request(origin + "/api/auth/" + path, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  }));

  assert.equal((await call("registration/request", { email: "stranger@example.org" })).status, 200);
  assert.equal(messages.length, 0);
  assert.equal((await call("registration/request", { email })).status, 200);
  assert.equal(messages.length, 1);
  assert.equal(messages[0]?.to, email);
});

test("email-first registration requires mailbox verification before password setup", async (t) => {
  const { call, messages, signIn, read } = fixture("required", true, "/register/password");
  const body = { email, name: "Reader", password };
  assert.equal((await call("sign-up/email", body)).status, 400);
  assert.equal((await call("registration/request", { email })).status, 200);
  assert.equal((await call("sign-in/email", { email, password })).status, 401);
  const token = new URL(link(messages, "register-email")).searchParams.get("token")!;
  const verified = await call("registration/verify", { token });
  assert.deepEqual(await verified.json(), { email });
  assert.equal((await call("sign-up/email", { ...body, email: "other@example.org" }, "", origin, token)).status, 400);
  const created = await call("sign-up/email", body, "", origin, token);
  assert.equal(created.status, 200);
  assert.equal(created.headers.get("set-cookie"), null);
  assert.equal((await call("registration/verify", { token })).status, 400);
  assert.equal((await read(await signIn()))?.user.emailVerified, true);
  assert.equal((await call("registration/request", { email })).status, 200);
  assert.equal(messages.length, 1);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  assert.equal((await call("registration/request", { email: "expired@example.org" })).status, 200);
  const expired = new URL(link(messages, "register-email", "expired@example.org")).searchParams.get("token")!;
  t.mock.timers.tick(31 * 60_000);
  assert.equal((await call("registration/verify", { token: expired })).status, 400);
});

test("verified address changes invalidate old reset links without affecting other accounts", async () => {
  const { call, messages, signUp, signIn, read } = fixture("optional");
  const newEmail = "updated@example.org";
  const otherEmail = "other@example.org";
  await signUp();
  await signUp(otherEmail);
  const cookie = await signIn();
  const requestReset = (address: string) => call("request-password-reset", {
    email: address,
    redirectTo: "/reset-password",
  });

  assert.equal((await requestReset(email)).status, 200);
  const previousLink = link(messages, "reset-password");
  const previousToken = new URL(previousLink).pathname.split("/").at(-1);
  assert.ok(previousToken);
  assert.equal((await requestReset(otherEmail)).status, 200);
  const otherLink = link(messages, "reset-password", otherEmail);
  assert.equal((await call("change-email", { newEmail, callbackURL: "/verify-email" }, cookie)).status, 200);
  assert.equal((await call(link(messages, "verify-email-change", newEmail))).status, 302);

  assert.match((await call(previousLink)).headers.get("location") ?? "", /error=INVALID_TOKEN/);
  assert.equal((await call("reset-password", { token: previousToken, newPassword })).status, 400);
  assert.ok(new URL((await call(otherLink)).headers.get("location")!).searchParams.get("token"));
  assert.equal((await read(cookie))?.user.email, newEmail);

  assert.equal((await requestReset(newEmail)).status, 200);
  const newLink = link(messages, "reset-password", newEmail);
  const token = new URL((await call(newLink)).headers.get("location")!).searchParams.get("token");
  assert.ok(token);
  assert.equal((await call("reset-password", { token, newPassword })).status, 200);
  assert.equal(await read(cookie), null);
  assert.ok(await signIn(newEmail, newPassword));
});

test("new passwords need a letter, a number, and must not match the email", async () => {
  for (const weak of ["password", "12345678", "reader1@example.org", `a1${"x".repeat(63)}`]) {
    const { call } = fixture("optional");
    assert.equal((await call("sign-up/email", {
      name: "Reader",
      email: "reader1@example.org",
      password: weak,
    })).status, 400);
  }
  {
    const { call } = fixture("optional");
    assert.equal((await call("sign-up/email", {
      name: "Reader",
      email: "reader12@example.org",
      password: "reader12",
    })).status, 400);
  }
  const { call } = fixture("optional");
  assert.equal((await call("sign-up/email", { name: "Reader", email, password })).status, 200);
});

test("beforeDeleteAccount runs after password confirmation", async () => {
  const deleted: string[] = [];
  const auth = createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys: false,
    deleteAccount: true,
    beforeDeleteAccount: async (user) => { deleted.push(user.id); },
  }, memoryAdapter({ user: [], account: [], session: [], verification: [], rateLimit: [] }));

  const call = (path: string, body?: object, cookie = "") => auth.handler(new Request(origin + "/api/auth/" + path, {
    method: "POST",
    headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  }));

  assert.equal((await call("sign-up/email", { email, name: "Test reader", password })).status, 200);
  const signedIn = await call("sign-in/email", { email, password });
  const cookie = signedIn.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  assert.equal((await call("delete-user", { password: "wrong-password1" }, cookie)).status, 400);
  assert.deepEqual(deleted, []);
  assert.equal((await call("delete-user", { password }, cookie)).status, 200);
  assert.equal(deleted.length, 1);
});
