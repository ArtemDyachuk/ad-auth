import { EmailPasswordForm, Login } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, getSession, googleEnabled, missingAuthSettings } from "./auth";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ registered?: string }> }) {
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
  const { registered } = await searchParams;
  return (
    <>
      {registered === "1" && <p role="status">Account created. You can sign in now.</p>}
      {googleEnabled && <Login callbackURL="/account" passkeys={false} />}
      <EmailPasswordForm
        callbackURL="/account"
        allowRegistration={false}
      />
      {emailEnabled && (
        <nav aria-label="Account help">
          <Link href="/register">Create an account</Link>
          <Link href="/forgot-password">Forgot password</Link>
          <Link href="/verify-email">Resend verification</Link>
        </nav>
      )}
    </>
  );
}
