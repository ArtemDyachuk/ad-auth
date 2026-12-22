import { Login } from "@ad-auth/react";
import { redirect } from "next/navigation";
import { getSession } from "./auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const ready = [
    "BETTER_AUTH_SECRET",
    "BETTER_AUTH_URL",
    "MONGODB_URI",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
  ].every((key) => process.env[key]?.trim());
  if (!ready)
    return (
      <>
        <h1>Set up the playground</h1>
        <p>
          Copy <code>apps/playground/.env.example</code> to{" "}
          <code>.env.local</code> in the same folder. Fill in the five values
          and restart the development server.
        </p>
      </>
    );
  if (await getSession()) redirect("/account");
  return (
    <>
      <h1>Sign in</h1>
      <p>Start with Google. You can add a passkey from your account.</p>
      <Login callbackURL="/account" />
    </>
  );
}
