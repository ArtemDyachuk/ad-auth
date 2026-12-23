"use client";
import { authClient } from "@ad-auth/react";
import { useEffect, useState } from "react";

export function GoogleLink() {
  const [linked, setLinked] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void authClient.listAccounts().then((result) => {
      setLinked(Boolean(result.data?.some((account) => account.providerId === "google")));
    });
  }, []);

  async function link() {
    setError("");
    const result = await authClient.linkSocial({
      provider: "google",
      callbackURL: "/account/security",
      errorCallbackURL: "/account/security",
    });
    if (result.error) setError("Could not link Google.");
  }

  if (linked === null) return <p>Loading Google…</p>;
  return (
    <section>
      <h2>Google</h2>
      {linked ? <p>Google is connected.</p> : (
        <button type="button" onClick={() => void link()}>Link Google</button>
      )}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
