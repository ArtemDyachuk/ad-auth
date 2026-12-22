import { ChangePasswordForm } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { missingAuthSettings, requireUser } from "../../auth";

export const dynamic = "force-dynamic";

export default async function AccountSecurity() {
  if (missingAuthSettings.length) redirect("/");
  await requireUser();
  return (
    <>
      <h1>Security settings</h1>
      <Link href="/account">Back to dashboard</Link>
      <section>
        <h2>Change password</h2>
        <ChangePasswordForm />
      </section>
    </>
  );
}
