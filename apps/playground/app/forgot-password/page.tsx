import { RequestAuthEmail } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, missingAuthSettings } from "../auth";

export const dynamic = "force-dynamic";

export default function ForgotPassword() {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  return (
    <>
      <h1>Forgot password</h1>
      <RequestAuthEmail purpose="reset" callbackURL="/reset-password" />
      <Link href="/">Back to sign in</Link>
    </>
  );
}
