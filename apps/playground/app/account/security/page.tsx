import { ChangePasswordForm, PasskeySettings, TotpSettings } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { googleEnabled, missingAuthSettings, requireUser } from "../../auth";
import { GoogleLink } from "./google-link";

export const dynamic = "force-dynamic";

export default async function AccountSecurity() {
  if (missingAuthSettings.length) redirect("/");
  const user = await requireUser();
  return (
    <>
      <h1>Security settings</h1>
      <Link href="/account">Back to dashboard</Link>
      {googleEnabled && <GoogleLink />}
      <section>
        <h2>Change password</h2>
        <ChangePasswordForm />
      </section>
      <PasskeySettings />
      <TotpSettings
        enabled={Boolean("twoFactorEnabled" in user && user.twoFactorEnabled)}
        email={user.email}
      />
    </>
  );
}
