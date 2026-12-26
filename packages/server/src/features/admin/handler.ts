import type { Db } from "mongodb";
import type { Auth } from "../../create-auth.ts";
import { adminTokenMatches, bearerToken, parseAdminTokens } from "./credentials.ts";
import { adminRateLimitKey, consumeAdminRateLimit } from "./rate-limit.ts";
import {
  findAdminUserEmail,
  getAdminAuthOverview,
  getAdminUser,
  listAdminUsers,
  revokeAdminUserSessions,
} from "./store.ts";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_REQUESTS = 60;
const MAX_MAIL_ACTIONS = 5;

export type AdminAuthHandlerOptions = {
  getAuth: () => Auth;
  getDb: () => Db | Promise<Db>;
  tokens: () => string[];
  enabled?: () => boolean;
  origin?: () => string;
  onAction?: (event: { action: string; userId?: string }) => Promise<void> | void;
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: NO_STORE });
}

function requestIsSecure(request: Request) {
  const url = new URL(request.url);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (local && process.env.NODE_ENV !== "production" && !process.env.VERCEL) return true;
  return url.protocol === "https:";
}

function validUserId(value: string) {
  return /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function parsePage(url: URL) {
  const page = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  const pageSize = Number.parseInt(url.searchParams.get("pageSize") ?? "20", 10);
  const query = url.searchParams.get("q") ?? "";
  if (!Number.isFinite(page) || !Number.isFinite(pageSize)) return null;
  return { page, pageSize, query };
}

function routePath(request: Request) {
  const pathname = new URL(request.url).pathname.replace(/\/+$/, "");
  const marker = "/api/admin/v1/auth";
  const index = pathname.indexOf(marker);
  return index === -1 ? pathname : pathname.slice(index + marker.length) || "/";
}

async function readAuthApi(auth: Auth) {
  return auth.api as Auth["api"] & {
    requestPasswordReset: (input: { headers?: Headers; body: { email: string; redirectTo?: string } }) => Promise<unknown>;
    sendVerificationEmail: (input: { headers?: Headers; body: { email: string; callbackURL?: string } }) => Promise<unknown>;
  };
}

export function createAdminAuthHandler(options: AdminAuthHandlerOptions) {
  return async function handleAdminAuth(request: Request) {
    if (!options.enabled?.()) return json({ error: "Not found" }, 404);
    if (!requestIsSecure(request)) return json({ error: "HTTPS is required" }, 403);

    let tokens: string[];
    try {
      tokens = parseAdminTokens(...options.tokens());
    } catch {
      return json({ error: "Admin API is not configured" }, 503);
    }
    if (!tokens.length) return json({ error: "Not found" }, 404);

    const provided = bearerToken(request.headers.get("authorization"));
    if (!adminTokenMatches(provided, tokens)) return json({ error: "Unauthorized" }, 401);

    const path = routePath(request);
    const method = request.method.toUpperCase();
    const db = await options.getDb();
    if (!await consumeAdminRateLimit(db, adminRateLimitKey(provided), MAX_REQUESTS)) {
      return Response.json({ error: "Too many requests" }, {
        status: 429,
        headers: { ...NO_STORE, "Retry-After": "60" },
      });
    }

    try {
      if (method === "GET" && path === "/overview") {
        return json(await getAdminAuthOverview(db));
      }

      if (method === "GET" && path === "/users") {
        const page = parsePage(new URL(request.url));
        if (!page) return json({ error: "Invalid pagination" }, 400);
        return json(await listAdminUsers(db, page));
      }

      const userMatch = /^\/users\/([^/]+)(?:\/(revoke-sessions|password-reset|resend-verification))?$/.exec(path);
      if (!userMatch) return json({ error: "Not found" }, 404);
      const userId = decodeURIComponent(userMatch[1] ?? "");
      if (!validUserId(userId)) return json({ error: "Not found" }, 404);
      const action = userMatch[2];

      if (method === "GET" && !action) {
        const user = await getAdminUser(db, userId);
        return user ? json(user) : json({ error: "Not found" }, 404);
      }

      if (method !== "POST" || !action) return json({ error: "Not found" }, 404);
      const user = await findAdminUserEmail(db, userId);
      if (!user) return json({ error: "Not found" }, 404);

      if (action === "revoke-sessions") {
        await revokeAdminUserSessions(db, userId);
        await options.onAction?.({ action, userId });
        return json({ ok: true });
      }

      const origin = options.origin?.();
      if (!origin) return json({ error: "Admin API is not configured" }, 503);
      const api = await readAuthApi(options.getAuth());

      if (action === "password-reset") {
        if (!user.email) return json({ error: "Not found" }, 404);
        if (!await consumeAdminRateLimit(db, adminRateLimitKey(provided, `password-reset:${userId}`), MAX_MAIL_ACTIONS)) {
          return Response.json({ error: "Too many requests" }, {
            status: 429,
            headers: { ...NO_STORE, "Retry-After": "60" },
          });
        }
        await api.requestPasswordReset({
          headers: new Headers({ origin }),
          body: { email: user.email, redirectTo: `${origin}/reset-password` },
        });
        await options.onAction?.({ action, userId });
        return json({ ok: true });
      }

      if (action === "resend-verification") {
        if (user.emailVerified) return json({ error: "Email is already verified" }, 409);
        if (!await consumeAdminRateLimit(db, adminRateLimitKey(provided, `resend-verification:${userId}`), MAX_MAIL_ACTIONS)) {
          return Response.json({ error: "Too many requests" }, {
            status: 429,
            headers: { ...NO_STORE, "Retry-After": "60" },
          });
        }
        await api.sendVerificationEmail({
          headers: new Headers({ origin }),
          body: { email: user.email, callbackURL: `${origin}/` },
        });
        await options.onAction?.({ action, userId });
        return json({ ok: true });
      }

      return json({ error: "Not found" }, 404);
    } catch {
      console.error("Admin authentication request failed.");
      return json({ error: "Service temporarily unavailable" }, 503);
    }
  };
}
