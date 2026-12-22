import { RequestAuthEmail } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, getSession, missingAuthSettings } from "../auth";

export default async function VerifyEmail({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  const { error, result } = await searchParams;
  const session = await getSession();
  return (
    <>
      <h1>Verify email</h1>
      {error && <p role="alert">This verification link could not be used. Request a new link.</p>}
      {!error && result === "verified" && <p role="status">Verification complete. You can sign in.</p>}
      {!error && result === "change" && (
        <p role="status">Email change link accepted. If confirmation is still pending, check the new inbox.</p>
      )}
      {(!session || !session.user.emailVerified) && (
        <RequestAuthEmail
          purpose="verify"
          callbackURL="/verify-email?result=verified"
          email={session?.user.email}
        />
      )}
      <Link href={session ? "/account/settings" : "/"}>
        {session ? "Back to account settings" : "Back to sign in"}
      </Link>
    </>
  );
}
