import { ActiveSessions, SignOut } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { missingAuthSettings, requireSession } from "../../auth";
import { revokeSession } from "./actions";

export const dynamic = "force-dynamic";

export default async function AccountSessions() {
  if (missingAuthSettings.length) redirect("/");
  const { session } = await requireSession();
  return (
    <>
      <h1>Active sessions</h1>
      <Link href="/account">Back to dashboard</Link>
      <ActiveSessions currentSessionId={session.id} revokeSession={revokeSession} />
      <SignOut callbackURL="/" />
    </>
  );
}
