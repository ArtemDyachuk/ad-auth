import { TotpChallengeForm } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, missingAuthSettings } from "../auth";

export const dynamic = "force-dynamic";

export default async function TwoFactorPage() {
  if (missingAuthSettings.length) redirect("/");
  if (await getSession()) redirect("/account");
  return (
    <>
      <h1>Authenticator code</h1>
      <p>Enter the 6-digit code from your authenticator app or password manager.</p>
      <TotpChallengeForm callbackURL="/account" />
      <p><Link href="/">Back to sign in</Link></p>
    </>
  );
}
