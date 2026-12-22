import { RegistrationEmailForm } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, missingAuthSettings } from "../auth";

export const dynamic = "force-dynamic";

export default function Register() {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  return <>
    <h1>Create an account</h1>
    <RegistrationEmailForm />
    <Link href="/">Back to sign in</Link>
  </>;
}
