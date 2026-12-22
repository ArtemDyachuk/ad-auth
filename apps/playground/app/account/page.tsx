import { SecuritySettings } from "@ad-auth/react";
import { getSecurityDetails, requireUser } from "../auth";

export const dynamic = "force-dynamic";
export default async function Account() {
  const user = await requireUser();
  const details = await getSecurityDetails();
  return (
    <>
      <h1>{user.name}</h1>
      <p>{user.email}</p>
      <a href="/api/me">View profile JSON</a>
      <SecuritySettings {...details} signOutURL="/" />
    </>
  );
}
