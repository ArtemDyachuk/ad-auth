import { createSign, generateKeyPairSync } from "node:crypto";

const googleKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const googleKid = "ad-auth-test-google";
const googleJwk = {
  ...googleKeys.publicKey.export({ format: "jwk" }),
  kid: googleKid,
  alg: "RS256",
  use: "sig",
};

function googleIdToken(claims: Record<string, unknown>) {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid: googleKid })).toString("base64url");
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signer = createSign("RSA-SHA256");
  signer.update(header + "." + body);
  return header + "." + body + "." + signer.sign(googleKeys.privateKey).toString("base64url");
}

function requestURL(input: Parameters<typeof fetch>[0]) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

export async function withMockedGoogle<T>(
  profile: { sub: string; email: string; name?: string },
  run: () => Promise<T>,
) {
  const original = globalThis.fetch;
  const now = Math.floor(Date.now() / 1000);
  const idToken = googleIdToken({
    iss: "https://accounts.google.com",
    aud: "example",
    sub: profile.sub,
    email: profile.email,
    email_verified: true,
    name: profile.name ?? "Google Reader",
    picture: "https://example.org/avatar.png",
    iat: now,
    exp: now + 3600,
  });

  globalThis.fetch = (async (input, init) => {
    const url = requestURL(input);
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      return Response.json({
        access_token: "google-access-token",
        id_token: idToken,
        token_type: "Bearer",
        expires_in: 3600,
        scope: "email profile openid",
      });
    }
    if (url.startsWith("https://www.googleapis.com/oauth2/v3/certs")) {
      return Response.json({ keys: [googleJwk] });
    }
    return original(input, init);
  }) as typeof fetch;

  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
}

export function cookieJar(response: Response, previous = "") {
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
