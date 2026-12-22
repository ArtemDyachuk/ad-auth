import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { toNextJsHandler } from "better-auth/next-js";
import type { Auth } from "@ad-auth/server";

export function nextAuth(getAuth: () => Auth) {
  const handlers = toNextJsHandler((request: Request) =>
    getAuth().handler(request),
  );

  async function getSession() {
    return getAuth().api.getSession({ headers: await headers() });
  }

  async function requireSession(loginPath = "/") {
    const session = await getSession();
    if (!session) redirect(loginPath);
    return session;
  }

  async function requireUser(loginPath = "/") {
    return (await requireSession(loginPath)).user;
  }

  async function getSecurityDetails() {
    const request = { headers: await headers() };
    const api = getAuth().api;
    const [accounts, sessions] = await Promise.all([
      api.listUserAccounts(request),
      api.listSessions(request),
    ]);
    return {
      providers: accounts.map((account) => account.providerId),
      sessionCount: sessions.length,
    };
  }

  return { handlers, getSession, requireSession, requireUser, getSecurityDetails };
}
