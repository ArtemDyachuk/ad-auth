import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createResendDelivery, type EmailMessage } from "@ad-auth/email";
import { createAuth, createAuthEmailDelivery, type AuthConfig } from "@ad-auth/server";

const origin = "http://localhost:3000";
const sender = "Test App <mail@example.org>";
const recipient = "reader@example.org";
const apiKey = "re_test_key";

function createFixture(email: AuthConfig["email"]) {
  return createAuth({
    appName: "Civics <Review>",
    origin,
    secret: randomBytes(32).toString("hex"),
    emailAndPassword: true,
    passkeys: false,
    email,
  }, memoryAdapter({ user: [], account: [], session: [], verification: [], rateLimit: [] }));
}

test("passes a Better Auth verification link and both email formats through the official SDK", async (t) => {
  const sent: Array<EmailMessage & { from: string }> = [];
  t.mock.method(globalThis, "fetch", async (_input: unknown, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get("authorization"), `Bearer ${apiKey}`);
    sent.push(JSON.parse(String(options.body)));
    return Response.json({ id: "email-test-id" });
  });
  const auth = createFixture({
    deliver: createAuthEmailDelivery(createResendDelivery({ apiKey, from: sender }), { accentColor: "#123456" }),
    verification: "required",
  });
  const response = await auth.handler(new Request(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ name: "Test reader", email: recipient, password: "example-password1", callbackURL: "/verify-email" }),
  }));
  assert.equal(response.status, 200);
  assert.equal(sent.length, 1);
  const [message] = sent;
  assert.equal(message.from, sender);
  assert.equal(message.to, recipient);
  assert.equal(message.subject, "Verify your email · Civics <Review>");
  assert.match(message.html, /Civics &lt;Review&gt;/);
  assert.match(message.html, /#123456/);
  assert.match(message.html, /&amp;callbackURL=/);

  const link = message.text.match(/https?:\/\/\S+/)?.[0];
  assert.ok(link);
  const target = new URL(link);
  assert.equal(target.origin, origin);
  assert.equal(target.pathname, "/api/auth/verify-email");
  assert.ok(target.searchParams.get("token"));
  const verification = await auth.handler(new Request(link));
  assert.equal(verification.status, 302);
  assert.equal(verification.headers.get("location"), "/verify-email");
});

test("Resend failures expose only a sanitized error, and recovery remains generic", async (t) => {
  const errorLog = t.mock.method(console, "error", () => {});
  const provider = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "Sensitive provider details", name: "rate_limit_exceeded" }, { status: 429 }));
  const send = createResendDelivery({ apiKey, from: sender });
  await assert.rejects(send({ to: recipient, subject: "Test", html: "<p>Test</p>", text: "Test" }), {
    message: "Resend did not accept the email.",
  });

  const auth = createFixture({ deliver: createAuthEmailDelivery(send), passwordReset: true });
  const post = (path: string, body: object) => auth.handler(new Request(`${origin}/api/auth/${path}`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
  assert.equal((await post("sign-up/email", { name: "Test", email: recipient, password: "example-password1" })).status, 200);
  const known = await post("request-password-reset", { email: recipient });
  const unknown = await post("request-password-reset", { email: "missing@example.org" });
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(await known.json(), await unknown.json());
  assert.equal(provider.mock.callCount(), 4);
  assert.deepEqual(errorLog.mock.calls.map(({ arguments: args }) => args), [["Authentication email delivery failed."]]);
});

test("authentication email delivery retries a transient provider failure", async (t) => {
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async () => {
    attempts += 1;
    if (attempts < 3) return Response.json({ message: "temporary" }, { status: 500 });
    return Response.json({ id: "email-test-id" });
  });
  const send = createResendDelivery({ apiKey, from: sender });
  const auth = createFixture({ deliver: createAuthEmailDelivery(send), passwordReset: true });
  assert.equal((await auth.handler(new Request(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ name: "Test", email: recipient, password: "example-password1" }),
  }))).status, 200);
  assert.equal((await auth.handler(new Request(`${origin}/api/auth/request-password-reset`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email: recipient }),
  }))).status, 200);
  assert.equal(attempts, 3);
});

test("email configuration rejects missing sender, credentials, or delivery function", () => {
  assert.throws(() => createResendDelivery({ apiKey: "", from: sender }), /RESEND_API_KEY/);
  assert.throws(() => createResendDelivery({ apiKey, from: "" }), /EMAIL_FROM/);
  assert.throws(() => createFixture({ verification: "required" } as AuthConfig["email"]), /email\.deliver/);
  assert.doesNotThrow(() => createFixture(undefined));
});
