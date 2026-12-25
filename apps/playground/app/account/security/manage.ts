import "server-only";
import { ObjectId } from "mongodb";
import { headers } from "next/headers";
import type { SessionRow } from "@ad-auth/react";
import { getAuth, getMongo, getSession } from "../../auth";

const unavailable = {
  hasPassword: false,
  googleAccountId: null as string | null,
  passkeyCount: 0,
};

function userIds(userId: string) {
  return ObjectId.isValid(userId) ? [userId, new ObjectId(userId)] : [userId];
}

export async function getLinkedSignInMethods() {
  try {
    const requestHeaders = await headers();
    const accounts = await getAuth().api.listUserAccounts({ headers: requestHeaders });
    const passkeys = await getAuth().api.listPasskeys({ headers: requestHeaders });
    const google = accounts.find((account) => account.providerId === "google") ?? null;
    return {
      hasPassword: accounts.some((account) => account.providerId === "credential"),
      googleAccountId: google?.id ?? null,
      passkeyCount: passkeys.length,
    };
  } catch {
    console.error("Sign-in methods could not be loaded.");
    return unavailable;
  }
}

export async function listActiveSessions(): Promise<SessionRow[]> {
  const session = await getSession();
  const userId = session?.user.id;
  if (!userId) return [];

  try {
    const client = getMongo();
    await client.connect();
    const rows = await client.db().collection("session").find(
      { userId: { $in: userIds(userId) }, expiresAt: { $gt: new Date() } },
      { projection: { createdAt: 1, userAgent: 1 } },
    ).sort({ createdAt: -1 }).toArray();

    return rows.map((row) => ({
      id: String(row._id),
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt ?? ""),
      userAgent: typeof row.userAgent === "string" ? row.userAgent : "",
      city: "",
      region: "",
      country: "",
      countryCode: "",
    }));
  } catch (error) {
    console.error("Sessions could not be loaded.");
    throw error;
  }
}
