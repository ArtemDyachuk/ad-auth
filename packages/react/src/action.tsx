"use client";
import { useState } from "react";

type ActionProps = {
  label: string;
  run: () => Promise<{ error?: unknown }>;
  onSuccess?: () => void;
};

export function Action({ label, run, onSuccess }: ActionProps) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function perform() {
    setBusy(true);
    setFailed(false);
    try {
      const result = await run();
      if (result.error) setFailed(true);
      else onSuccess?.();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button disabled={busy} type="button" onClick={perform}>
        {busy ? "Working…" : label}
      </button>
      {failed && <p role="alert">{label} didn’t finish. Please try again.</p>}
    </>
  );
}
