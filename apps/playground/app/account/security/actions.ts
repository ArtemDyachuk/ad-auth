"use server";

import { headers } from "next/headers";
import { getAuth, getSession, revokeSessionById } from "../../auth";

export async function revokeSession(id: string) {
  const session = await getSession();
  if (!session?.user || !id || id === session.session.id) return { error: true };
  return revokeSessionById(id);
}

export async function revokeOtherSessions() {
  const session = await getSession();
  if (!session?.user) return { error: true };
  try {
    await getAuth().api.revokeOtherSessions({ headers: await headers() });
    return { error: false };
  } catch {
    return { error: true };
  }
}
