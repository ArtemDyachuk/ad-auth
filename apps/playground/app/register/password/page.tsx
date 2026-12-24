import { AuthCard, RegistrationPasswordForm } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, missingAuthSettings } from "../../auth";

export const dynamic = "force-dynamic";

export default function RegistrationPassword() {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  return (
    <AuthCard title="Set your password" footer={<Link href="/register">Request another link</Link>}>
      <RegistrationPasswordForm loginURL="/?registered=1" />
    </AuthCard>
  );
}
