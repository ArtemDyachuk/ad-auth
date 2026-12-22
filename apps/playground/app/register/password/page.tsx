import { RegistrationPasswordForm } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, missingAuthSettings } from "../../auth";

export const dynamic = "force-dynamic";

export default function RegistrationPassword() {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  return <>
    <h1>Set your password</h1>
    <RegistrationPasswordForm loginURL="/?registered=1" />
    <Link href="/register">Request another link</Link>
  </>;
}
