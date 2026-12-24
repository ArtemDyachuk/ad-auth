import { AuthCard, ResetPasswordForm } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, missingAuthSettings } from "../auth";

export const dynamic = "force-dynamic";

export default async function ResetPassword({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!emailEnabled || missingAuthSettings.length) redirect("/");
  const { token, error } = await searchParams;
  const valid = typeof token === "string" && Boolean(token) && !error;
  return (
    <AuthCard title="Reset password">
      {valid ? (
        <ResetPasswordForm loginURL="/" />
      ) : (
        <>
          <p className="adAuthAlert" role="alert">This reset link is missing, invalid, or expired.</p>
          <div className="adAuthFooter">
            <Link href="/forgot-password">Request a new reset link</Link>
          </div>
        </>
      )}
    </AuthCard>
  );
}
