import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import { resolveClientIp } from "@ad-auth/core";
import { createAuth } from "@ad-auth/server";

const origin = "http://localhost:3000";
const password = "example-password1";

function fixture(clientIp?: "vercel" | { ipAddressHeaders?: string[]; trustedProxies?: string[] }) {
  return createAuth(
    {
      appName: "Test",
      origin,
      secret: randomBytes(32).toString("hex"),
      emailAndPassword: true,
      passkeys: false,
      clientIp,
    },
    memoryAdapter({
      user: [],
      account: [],
      session: [],
      verification: [],
      rateLimit: [],
    }),
  );
}

async function post(
  auth: ReturnType<typeof createAuth>,
  path: string,
  body: object,
  headers: Record<string, string> = {},
) {
  return auth.handler(
    new Request(`${origin}/api/auth/${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin,
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );
}

test("vercel client IP trusts only x-vercel-forwarded-for", () => {
  assert.deepEqual(resolveClientIp("vercel"), {
    ipAddressHeaders: ["x-vercel-forwarded-for"],
  });
  assert.deepEqual(resolveClientIp(undefined, "1"), {
    ipAddressHeaders: ["x-vercel-forwarded-for"],
  });
  assert.equal(resolveClientIp(undefined, ""), undefined);
  assert.throws(() =>
    createAuth(
      {
        appName: "Test",
        origin,
        secret: randomBytes(32).toString("hex"),
        clientIp: "cloudflare" as never,
      },
      memoryAdapter({}),
    ),
  );
});

test("vercel sessions record the Vercel client IP and ignore a spoofed forwarded chain", async () => {
  const auth = fixture("vercel");
  assert.deepEqual(auth.options.advanced?.ipAddress, {
    ipAddressHeaders: ["x-vercel-forwarded-for"],
  });

  const email = "reader@example.org";
  assert.equal((await post(auth, "sign-up/email", { email, name: "Reader", password })).status, 200);
  const login = await post(
    auth,
    "sign-in/email",
    { email, password },
    {
      "x-vercel-forwarded-for": "203.0.113.10",
      "x-forwarded-for": "198.51.100.1, 192.0.2.1",
    },
  );
  assert.equal(login.status, 200);
  const cookie = login.headers.getSetCookie().find((value) => value.includes("session_token="))?.split(";")[0];
  assert.ok(cookie);
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.equal(session?.session.ipAddress, "203.0.113.10");
});

test("vercel rate limits follow the Vercel client IP", async () => {
  const auth = fixture("vercel");
  const email = "reader@example.org";
  assert.equal((await post(auth, "sign-up/email", {
    email,
    name: "Reader",
    password,
  }, { "x-vercel-forwarded-for": "203.0.113.10" })).status, 200);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    assert.equal((await post(
      auth,
      "sign-in/email",
      { email, password: "incorrect" },
      { "x-vercel-forwarded-for": "203.0.113.10" },
    )).status, 401);
  }
  assert.equal((await post(
    auth,
    "sign-in/email",
    { email, password: "incorrect" },
    { "x-vercel-forwarded-for": "203.0.113.10" },
  )).status, 429);
  assert.equal((await post(
    auth,
    "sign-in/email",
    { email, password: "incorrect" },
    { "x-vercel-forwarded-for": "198.51.100.20" },
  )).status, 401);
});
