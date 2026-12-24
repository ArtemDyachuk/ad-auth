import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { toNextJsHandler } from "better-auth/next-js";
import { isAPIError } from "better-auth/api";
import type { Auth } from "@ad-auth/server";

export function nextAuth(getAuth: () => Auth) {
  const handlers = toNextJsHandler((request: Request) =>
    getAuth().handler(request),
  );

  async function getSession() {
    try {
      return await getAuth().api.getSession({ headers: await headers() });
    } catch {
      console.error("Session lookup failed.");
      return null;
    }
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

  async function revokeSessionById(id: string) {
    const request = { headers: await headers() };
    const api = getAuth().api;
    try {
      const sessions = await api.listSessions(request);
      const session = sessions.find((candidate) => candidate.id === id);
      if (!session) return { error: true };
      const result = await api.revokeSession({ ...request, body: { token: session.token } });
      return { error: !result.status };
    } catch (error) {
      if (isAPIError(error)) return { error: true };
      throw error;
    }
  }

  return { handlers, getSession, requireSession, requireUser, getSecurityDetails, revokeSessionById };
}
