import { AuthCard, RequestAuthEmail } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, getSession, missingAuthSettings } from "../auth";

export const dynamic = "force-dynamic";

export default async function VerifyEmail({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  const { error, result } = await searchParams;
  const session = await getSession();
  return (
    <AuthCard title="Verify email">
      {error && <p className="adAuthAlert" role="alert">This verification link could not be used. Request a new link.</p>}
      {!error && result === "verified" && <p className="adAuthNotice" role="status">Verification complete. You can sign in.</p>}
      {!error && result === "change" && (
        <p className="adAuthNotice" role="status">Email change complete. Use the new address to sign in.</p>
      )}
      {(!session || !session.user.emailVerified) && result !== "verified" && result !== "change" && (
        <RequestAuthEmail
          purpose="verify"
          callbackURL="/verify-email?result=verified"
          email={session?.user.email}
        />
      )}
      {!error && (result === "verified" || result === "change") && (
        <div className="adAuthFooter">
          <Link href="/">Sign in</Link>
        </div>
      )}
    </AuthCard>
  );
}
