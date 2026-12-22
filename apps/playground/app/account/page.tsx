import { SignOut } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { missingAuthSettings, requireUser } from "../auth";

export const dynamic = "force-dynamic";
export default async function Account() {
  if (missingAuthSettings.length) redirect("/");
  const user = await requireUser();
  return (
    <>
      <h1>{user.name}</h1>
      <p>{user.email}</p>
      <nav aria-label="Account">
        <Link href="/account/settings">Account settings</Link>
        <Link href="/account/security">Security settings</Link>
        <Link href="/account/sessions">Active sessions</Link>
      </nav>
      <a href="/api/me">View profile JSON</a>
      <SignOut callbackURL="/" />
    </>
  );
}
