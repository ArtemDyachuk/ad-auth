import { SecurityManage, googleCallbackError } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { googleEnabled, missingAuthSettings, requireSession } from "../../auth";
import { revokeOtherSessions, revokeSession } from "./actions";
import { getLinkedSignInMethods, listActiveSessions } from "./manage";

export const dynamic = "force-dynamic";

export default async function AccountSecurity({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (missingAuthSettings.length) redirect("/");
  const session = await requireSession();
  const user = session.user;
  const [methods, sessionResult] = await Promise.all([
    getLinkedSignInMethods(),
    listActiveSessions().then((sessions) => ({ sessions, error: false })).catch(() => ({ sessions: [], error: true })),
  ]);
  const { error } = await searchParams;

  return (
    <div className="managePage">
      <h1>Security</h1>
      <Link href="/account">Back to dashboard</Link>
      <SecurityManage
        email={user.email}
        twoFactorEnabled={Boolean("twoFactorEnabled" in user && user.twoFactorEnabled)}
        hasPassword={methods.hasPassword}
        googleLinked={Boolean(methods.googleAccountId)}
        googleAccountId={methods.googleAccountId}
        passkeyCount={methods.passkeyCount}
        googleEnabled={googleEnabled}
        banner={googleCallbackError(error)}
        currentSessionId={session.session.id}
        sessions={sessionResult.sessions}
        sessionsError={sessionResult.error}
        onRevokeSession={revokeSession}
        onRevokeOtherSessions={revokeOtherSessions}
        returnTo="/account/security"
      />
    </div>
  );
}
