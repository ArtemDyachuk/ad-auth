import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { parseTotpUri } from "@ad-auth/core";
import { createAuth } from "@ad-auth/server";

const origin = "http://localhost:3000";
const password = "example-password1";
const email = "reader@example.org";

function fixture(totp = true, mail = false) {
  const db = {
    user: [] as Record<string, unknown>[],
    account: [] as Record<string, unknown>[],
    session: [] as Record<string, unknown>[],
    verification: [] as Record<string, unknown>[],
    twoFactor: [] as Record<string, unknown>[],
    rateLimit: [] as Record<string, unknown>[],
  };
  const messages: { kind: string; url?: string }[] = [];
  const auth = createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys: false,
    totp,
    deleteAccount: true,
    redactSessionTokens: true,
    email: mail ? {
      deliver: async (message) => {
        messages.push(message);
      },
      passwordReset: true,
      notifications: true,
    } : undefined,
  }, memoryAdapter(db));

  function call(path: string, body?: object, cookie = "") {
    const headers = new Headers({ origin, cookie });
    if (body) headers.set("content-type", "application/json");
    const url = path.startsWith("http") ? path : origin + "/api/auth/" + path;
    return auth.handler(new Request(url, {
      method: body ? "POST" : "GET",
      headers,
      body: body ? JSON.stringify(body) : undefined,
    }));
  }

  return { auth, db, call, messages };
}

function cookieJar(response: Response, previous = "") {
  const jar = new Map<string, string>();
  for (const part of previous.split(";").map((value) => value.trim()).filter(Boolean)) {
    const index = part.indexOf("=");
    if (index > 0) jar.set(part.slice(0, index), part.slice(index + 1));
  }
  for (const header of response.headers.getSetCookie()) {
    const [pair, ...attrs] = header.split(";");
    const index = pair.indexOf("=");
    const name = pair.slice(0, index);
    const value = pair.slice(index + 1);
    const expired = attrs.some((attr) => /^\s*max-age=0\s*$/i.test(attr) || /^\s*expires=.*1970/i.test(attr));
    if (!value || expired) jar.delete(name);
    else jar.set(name, value);
  }
  return [...jar.entries()].map(([name, value]) => name + "=" + value).join("; ");
}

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

async function registerAndSignIn(call: ReturnType<typeof fixture>["call"]) {
  assert.equal((await call("sign-up/email", { email, name: "Reader", password })).status, 200);
  const login = await call("sign-in/email", { email, password });
  assert.equal(login.status, 200);
  return cookieJar(login);
}

async function enroll(call: ReturnType<typeof fixture>["call"], cookie: string) {
  const enable = await call("two-factor/enable", { password, method: "totp", issuer: "Wrong App" }, cookie);
  assert.equal(enable.status, 200);
  const setup = await enable.json() as { totpURI: string; backupCodes: string[]; method: string };
  assert.equal(setup.method, "totp");
  const parsed = parseTotpUri(setup.totpURI);
  assert.equal(parsed.issuer, "Test app");
  assert.equal(parsed.account, email);
  cookie = cookieJar(enable, cookie);
  const confirm = await call("two-factor/verify-totp", { code: totp(parsed.secret) }, cookie);
  assert.equal(confirm.status, 200);
  assert.equal((await confirm.json() as { token?: string }).token, undefined);
  return { cookie: cookieJar(confirm, cookie), secret: parsed.secret, backupCodes: setup.backupCodes };
}

test("TOTP requires email and password", () => {
  assert.throws(() => createAuth({
    appName: "Test app",
    origin,
    secret: randomBytes(32).toString("hex"),
    totp: true,
  }, memoryAdapter({})));
});

test("parseTotpUri reads issuer, account, and secret", () => {
  const parsed = parseTotpUri("otpauth://totp/US%20Civics:user%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=US+Civics&digits=6&period=30");
  assert.equal(parsed.secret, "JBSWY3DPEHPK3PXP");
  assert.equal(parsed.issuer, "US Civics");
  assert.equal(parsed.account, "user@example.com");
});

test("enroll TOTP and challenge the next password sign-in", async () => {
  const { call, db } = fixture();
  let cookie = await registerAndSignIn(call);
  const enrolled = await enroll(call, cookie);
  cookie = enrolled.cookie;
  const sessionAfter = await call("get-session", undefined, cookie);
  assert.equal((await sessionAfter.json() as { user: { twoFactorEnabled?: boolean } }).user.twoFactorEnabled, true);
  const beforeChallenge = db.user.find((row) => row.email === email);
  assert.ok(beforeChallenge?.lastSignInAt);

  assert.equal((await call("sign-out", {}, cookie)).status, 200);
  const challenged = await call("sign-in/email", { email, password });
  assert.equal(challenged.status, 200);
  const challengeBody = await challenged.json() as { twoFactorRedirect?: boolean; token?: string; twoFactorMethods?: string[] };
  assert.equal(challengeBody.twoFactorRedirect, true);
  assert.deepEqual(challengeBody.twoFactorMethods, ["totp"]);
  assert.equal(challengeBody.token, undefined);
  const pending = cookieJar(challenged);
  assert.equal(await (await call("get-session", undefined, pending)).json(), null);
  const afterChallenge = db.user.find((row) => row.email === email);
  assert.equal(String(afterChallenge?.lastSignInAt ?? ""), String(beforeChallenge.lastSignInAt));
  assert.equal(afterChallenge?.lastSignInMethod ?? null, beforeChallenge.lastSignInMethod ?? null);

  const verified = await call("two-factor/verify-totp", { code: totp(enrolled.secret) }, pending);
  assert.equal(verified.status, 200);
  assert.equal((await verified.json() as { token?: string }).token, undefined);
  cookie = cookieJar(verified, pending);
  const session = await (await call("get-session", undefined, cookie)).json() as {
    user: { email: string; lastSignInAt?: string | Date | null; lastSignInMethod?: string | null };
  };
  assert.equal(session.user.email, email);
  assert.equal(session.user.lastSignInMethod, "password");
  assert.ok(session.user.lastSignInAt);
  assert.notEqual(String(session.user.lastSignInAt), String(beforeChallenge.lastSignInAt));
});

test("backup codes sign in once", async () => {
  const { call } = fixture();
  const enrolled = await enroll(call, await registerAndSignIn(call));
  assert.equal(enrolled.backupCodes.length, 10);
  assert.equal((await call("sign-out", {}, enrolled.cookie)).status, 200);

  const pending = cookieJar(await call("sign-in/email", { email, password }));
  const backup = await call("two-factor/verify-backup-code", { code: enrolled.backupCodes[0] }, pending);
  assert.equal(backup.status, 200);
  const cookie = cookieJar(backup, pending);
  assert.ok(await (await call("get-session", undefined, cookie)).json());

  assert.equal((await call("sign-out", {}, cookie)).status, 200);
  const again = cookieJar(await call("sign-in/email", { email, password }));
  assert.equal((await call("two-factor/verify-backup-code", { code: enrolled.backupCodes[0] }, again)).status, 401);
});

test("disable TOTP and delete leftover authenticator rows", async () => {
  const { db, call } = fixture();
  const enrolled = await enroll(call, await registerAndSignIn(call));
  const disable = await call("two-factor/disable", { password }, enrolled.cookie);
  assert.equal(disable.status, 200);
  let cookie = cookieJar(disable, enrolled.cookie);
  assert.equal((await call("sign-out", {}, cookie)).status, 200);

  const afterDisable = await call("sign-in/email", { email, password });
  assert.equal(afterDisable.status, 200);
  assert.equal((await afterDisable.json() as { twoFactorRedirect?: boolean }).twoFactorRedirect, undefined);
  cookie = cookieJar(afterDisable);

  const again = await enroll(call, cookie);
  const session = await (await call("get-session", undefined, again.cookie)).json() as { user: { id: string } };
  assert.equal((await call("delete-user", { password }, again.cookie)).status, 200);
  assert.equal(db.twoFactor.length, 0);
  assert.equal(db.user.some((user) => user.id === session.user.id), false);
});

test("unreadable TOTP secrets fail closed and recover only after password reset", async () => {
  const { db, call, messages } = fixture(true, true);
  const enrolled = await enroll(call, await registerAndSignIn(call));
  assert.equal((await call("sign-out", {}, enrolled.cookie)).status, 200);

  const row = db.twoFactor[0];
  assert.ok(row);
  row.secret = "unreadable-secret";
  row.backupCodes = "unreadable-backup-codes";

  const pending = cookieJar(await call("sign-in/email", { email, password }));
  const rejected = await call("two-factor/verify-totp", { code: "000000" }, pending);
  assert.equal(rejected.status, 400);
  const rejectedBody = await rejected.json() as { code?: string; message?: string };
  assert.equal(rejectedBody.code, "TWO_FACTOR_UNREADABLE");
  assert.match(rejectedBody.message ?? "", /reset your password/i);
  assert.equal(await (await call("get-session", undefined, pending)).json(), null);
  assert.equal((await call("two-factor/recover-unreadable", {}, pending)).status, 404);
  assert.equal(db.twoFactor.length, 1);
  assert.equal(db.user[0]?.twoFactorEnabled, true);

  assert.equal((await call("request-password-reset", { email, redirectTo: "/reset-password" })).status, 200);
  const resetMail = messages.find((message) => message.kind === "reset-password");
  assert.ok(resetMail?.url);
  const redirect = await call(resetMail.url);
  const token = new URL(redirect.headers.get("location") ?? "", origin).searchParams.get("token");
  assert.ok(token);
  const nextPassword = "example-password2";
  assert.equal((await call("reset-password", { newPassword: nextPassword, token })).status, 200);
  assert.equal(db.twoFactor.length, 0);
  assert.equal(db.user[0]?.twoFactorEnabled, false);

  const signedIn = await call("sign-in/email", { email, password: nextPassword });
  assert.equal(signedIn.status, 200);
  assert.equal((await signedIn.json() as { twoFactorRedirect?: boolean }).twoFactorRedirect, undefined);
});

test("password reset keeps readable TOTP enabled", async () => {
  const { db, call, messages } = fixture(true, true);
  const enrolled = await enroll(call, await registerAndSignIn(call));
  assert.equal((await call("sign-out", {}, enrolled.cookie)).status, 200);
  assert.equal((await call("request-password-reset", { email, redirectTo: "/reset-password" })).status, 200);
  const resetMail = messages.find((message) => message.kind === "reset-password");
  assert.ok(resetMail?.url);
  const redirect = await call(resetMail.url);
  const token = new URL(redirect.headers.get("location") ?? "", origin).searchParams.get("token");
  assert.ok(token);
  assert.equal((await call("reset-password", { newPassword: "example-password2", token })).status, 200);
  assert.equal(db.twoFactor.length, 1);
  assert.equal(db.user[0]?.twoFactorEnabled, true);
});

test("email OTP endpoints stay closed when only TOTP is enabled", async () => {
  const { call } = fixture();
  const cookie = await registerAndSignIn(call);
  assert.equal((await call("two-factor/enable", { password, method: "otp" }, cookie)).status, 200);
  const enabled = await (await call("get-session", undefined, cookie)).json() as { user: { twoFactorEnabled?: boolean } };
  assert.equal(enabled.user.twoFactorEnabled, false);
  assert.equal((await call("two-factor/send-otp", {}, cookie)).status, 400);
});

test("TOTP stays unavailable until the consumer enables it", async () => {
  const { call } = fixture(false);
  const cookie = await registerAndSignIn(call);
  assert.equal((await call("two-factor/enable", { password }, cookie)).status, 404);
});
