import { AuthCard, RequestAuthEmail } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, missingAuthSettings } from "../auth";

export const dynamic = "force-dynamic";

export default function ForgotPassword() {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  return (
    <AuthCard title="Forgot password" footer={<Link href="/">Back to sign in</Link>}>
      <RequestAuthEmail purpose="reset" callbackURL="/reset-password" />
    </AuthCard>
  );
}
