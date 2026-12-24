import { SignInForm, googleCallbackError } from "@ad-auth/react";
import { redirect } from "next/navigation";
import { emailEnabled, getSession, googleEnabled, missingAuthSettings } from "./auth";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ registered?: string; error?: string }>;
}) {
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
  const { registered, error } = await searchParams;
  const googleError = googleCallbackError(error);
  return (
    <SignInForm
      callbackURL="/account"
      errorCallbackURL="/"
      google={googleEnabled}
      passkeys
      forgotPasswordHref={emailEnabled ? "/forgot-password" : undefined}
      signUpHref={emailEnabled ? "/register" : undefined}
      notice={registered === "1" ? "Account created. You can sign in now." : undefined}
      error={googleError || undefined}
    />
  );
}
