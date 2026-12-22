import { ChangeEmailForm, DeleteAccountForm, ProfileForm, RequestAuthEmail } from "@ad-auth/react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { emailEnabled, missingAuthSettings, requireUser } from "../../auth";

export const dynamic = "force-dynamic";

export default async function AccountSettings() {
  if (missingAuthSettings.length) redirect("/");
  const user = await requireUser();
  return (
    <>
      <h1>Account settings</h1>
      <Link href="/account">Back to dashboard</Link>
      <section>
        <h2>Profile</h2>
        <ProfileForm name={user.name} image={user.image} />
      </section>
      {emailEnabled && (
        <section>
          <h2>Email address</h2>
          <p>{user.email} · {user.emailVerified ? "Verified" : "Unverified"}</p>
          {!user.emailVerified && (
            <RequestAuthEmail
              purpose="verify"
              callbackURL="/verify-email?result=verified"
              email={user.email}
            />
          )}
          <ChangeEmailForm callbackURL="/verify-email?result=change" />
        </section>
      )}
      <section>
        <h2>Delete account</h2>
        <DeleteAccountForm callbackURL="/" />
      </section>
    </>
  );
}
