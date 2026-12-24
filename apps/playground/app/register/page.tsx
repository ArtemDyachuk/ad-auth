import { AuthCard, RegistrationEmailForm } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, missingAuthSettings } from "../auth";

export const dynamic = "force-dynamic";

export default function Register() {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  return (
    <AuthCard title="Create an account" footer={<Link href="/">Back to sign in</Link>}>
      <RegistrationEmailForm />
    </AuthCard>
  );
}
