import { EmailPasswordForm } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, getSession, missingAuthSettings, requireVerifiedEmail } from "./auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (missingAuthSettings.length)
    return (
      <>
        <h1>Set up the playground</h1>
        <p>
          Copy <code>apps/playground/.env.example</code> to{" "}
          <code>apps/playground/.env.local</code>.
        </p>
        <p>
          Set <code>{missingAuthSettings.join(", ")}</code> and restart the development server.
        </p>
      </>
    );
  if (await getSession()) redirect("/account");
  return (
    <>
      <EmailPasswordForm
        callbackURL="/account"
        verificationURL={emailEnabled ? "/verify-email?result=verified" : undefined}
        requireVerifiedEmail={requireVerifiedEmail}
      />
      {emailEnabled && (
        <nav aria-label="Account help">
          <Link href="/forgot-password">Forgot password</Link>
          <Link href="/verify-email">Resend verification</Link>
        </nav>
      )}
    </>
  );
}
