import { ResetPasswordForm } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, missingAuthSettings } from "../auth";

export const dynamic = "force-dynamic";

export default async function ResetPassword({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  const { token, error } = await searchParams;
  return (
    <>
      <h1>Reset password</h1>
      {typeof token === "string" && token && !error ? (
        <ResetPasswordForm loginURL="/" />
      ) : (
        <p role="alert">This reset link is missing, invalid, or expired.</p>
      )}
      <Link href="/forgot-password">Request a new reset link</Link>
    </>
  );
}
