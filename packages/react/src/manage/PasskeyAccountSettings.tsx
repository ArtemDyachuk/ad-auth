"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Fingerprint, Pencil } from "lucide-react";
import { authClient } from "../client";
import { useAdAuthI18n } from "../i18n/provider";
import { ConfirmDialog } from "./ConfirmDialog";
import { ReauthDialog } from "./ReauthDialog";
import { SecuritySectionHeader } from "./SecuritySectionHeader";
import { resumePendingReauth, writePendingReauth } from "./pending-reauth";
import styles from "./AuthForm.module.css";

const REAUTH_KEY = "ad-auth.passkey-reauth";

type PasskeyRow = {
  id: string;
  name?: string | null;
  createdAt?: string | Date | null;
};

type PendingAction = { type: "add" } | { type: "remove"; id: string };

function stale(error: { status?: number } | null | undefined) {
  const code = error && "code" in error && typeof error.code === "string" ? error.code : "";
  return code === "SESSION_NOT_FRESH";
}

function cancelled(error: object | null | undefined) {
  const code = error && "code" in error && typeof error.code === "string" ? error.code : "";
  return code === "AUTH_CANCELLED" || code === "REGISTRATION_CANCELLED";
}

function parsePendingAction(value: unknown): PendingAction | null {
  const action = value as PendingAction | null;
  if (action?.type === "add") return { type: "add" };
  if (action?.type === "remove" && typeof action.id === "string") return action;
  return null;
}

function writePending(userId: string, action: PendingAction | null) {
  writePendingReauth(REAUTH_KEY, userId && action ? { userId, action } : null);
}

export function PasskeyAccountSettings({
  otherMethods,
  hasPassword,
  email,
  googleLinked,
  returnTo = "/account/security",
}: {
  otherMethods: boolean;
  hasPassword: boolean;
  email: string;
  googleLinked: boolean;
  returnTo?: string;
}) {
  const i18n = useAdAuthI18n();
  const keys = authClient.useListPasskeys();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [reauth, setReauth] = useState<PendingAction | null>(null);
  const passkeys = (keys.data ?? []) as PasskeyRow[];
  const canRemove = otherMethods || passkeys.length > 1;
  const passkeyDescription = keys.isPending
    ? i18n.t("loading")
    : passkeys.length === 0
      ? i18n.t("noPasskeys")
      : i18n.t("passkeyCount", { count: passkeys.length });

  function askToConfirm(action: PendingAction) {
    setReauth(action);
    setError("");
    setNotice("");
  }

  async function add() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.passkey.addPasskey({ name: i18n.t("passkeyDefaultName") });
      if (result.error) {
        if (stale(result.error)) {
          askToConfirm({ type: "add" });
          return;
        }
        setError(cancelled(result.error)
          ? i18n.t("passkeySetupCancelled")
          : i18n.t("couldNotAddPasskey"));
        return;
      }
      writePending("", null);
      setNotice(i18n.t("passkeyAdded"));
      void keys.refetch();
    } catch {
      setError(i18n.t("couldNotAddPasskey"));
    } finally {
      setBusy(false);
    }
  }

  async function rename(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const name = draftName.trim();
    if (!name) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await authClient.passkey.updatePasskey({ id, name });
      if (result.error) {
        setError(i18n.t("couldNotRenamePasskey"));
        return;
      }
      setEditingId(null);
      setNotice(i18n.t("passkeyRenamed"));
      void keys.refetch();
    } catch {
      setError(i18n.t("couldNotRenamePasskey"));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    setPendingRemove(null);
    try {
      const result = await authClient.passkey.deletePasskey({ id });
      if (result.error) {
        if (stale(result.error)) {
          askToConfirm({ type: "remove", id });
          return;
        }
        setError(i18n.t("couldNotRemovePasskey"));
        return;
      }
      writePending("", null);
      setNotice(i18n.t("passkeyRemoved"));
      void keys.refetch();
    } catch {
      setError(i18n.t("couldNotRemovePasskey"));
    } finally {
      setBusy(false);
    }
  }

  async function resume(action: PendingAction) {
    writePending("", null);
    setReauth(null);
    if (action.type === "add") {
      await add();
      return;
    }
    await remove(action.id);
  }

  useEffect(() => {
    let active = true;
    void resumePendingReauth(REAUTH_KEY, parsePendingAction).then((pending) => {
      if (!active || pending == null) return;
      if (pending === "mismatch") {
        setError(i18n.t("signInSameAccountPasskeys"));
        return;
      }
      if (pending.type === "remove") {
        void remove(pending.id);
        return;
      }
      setNotice(i18n.t("confirmedAddPasskey"));
    });
    return () => {
      active = false;
    };
    // Resume only after Google returns from the reauth redirect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section>
      <SecuritySectionHeader
        icon={<Fingerprint size={18} />}
        title={i18n.t("passkeys")}
        description={passkeyDescription}
        action={(
          <button className={`${styles.secondary} ${styles.cardAction}`} data-variant="ghost" type="button" disabled={busy} onClick={() => void add()}>
            {busy && !reauth ? i18n.t("waiting") : i18n.t("addPasskey")}
          </button>
        )}
      />
      {passkeys.length ? (
        <ul className={styles.passkeyList}>
          {passkeys.map((key) => {
            const date = key.createdAt ? i18n.formatDate(key.createdAt) : "";
            const label = key.name || i18n.t("passkeyDefaultName");
            return (
              <li key={key.id}>
                {editingId === key.id ? (
                  <form className={styles.passkeyRename} onSubmit={(event) => void rename(event, key.id)}>
                    <input
                      value={draftName}
                      maxLength={40}
                      autoFocus
                      aria-label={i18n.t("passkeyName")}
                      onChange={(event) => setDraftName(event.target.value)}
                    />
                    <button className={styles.compactButton} type="submit" disabled={busy || !draftName.trim()}>
                      {i18n.t("save")}
                    </button>
                    <button
                      className={styles.secondary}
                      data-variant="ghost"
                      type="button"
                      disabled={busy}
                      onClick={() => setEditingId(null)}
                    >
                      {i18n.t("cancel")}
                    </button>
                  </form>
                ) : (
                  <>
                    <div className={styles.passkeyMeta}>
                      <span className={styles.passkeyNameRow}>
                        <span className={styles.passkeyName}>{label}</span>
                        <button
                          className={styles.passkeyIconBtn}
                          type="button"
                          disabled={busy}
                          aria-label={i18n.t("renamePasskey", { name: label })}
                          onClick={() => {
                            setEditingId(key.id);
                            setDraftName(label);
                            setError("");
                            setNotice("");
                          }}
                        >
                          <Pencil size={14} aria-hidden />
                        </button>
                      </span>
                      {date ? <span className={styles.passkeyDate}>{i18n.t("addedOn", { date })}</span> : null}
                    </div>
                    {canRemove ? (
                      <button
                        className={styles.removeBtn}
                        type="button"
                        disabled={busy}
                        onClick={() => setPendingRemove(key.id)}
                      >
                        {i18n.t("remove")}
                      </button>
                    ) : (
                      <span className={styles.actionTooltip}>
                        <button
                          className={styles.removeBtn}
                          type="button"
                          aria-disabled="true"
                          aria-label={i18n.t("cannotRemovePasskey")}
                        >
                          {i18n.t("remove")}
                        </button>
                        <span className={styles.actionTooltipText} role="tooltip">{i18n.t("keepPasswordOrGoogleToRemovePasskey")}</span>
                      </span>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {error ? <p className={styles.alert} role="alert">{error}</p> : null}
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      {pendingRemove ? (
        <ConfirmDialog
          title={i18n.t("removePasskeyTitle")}
          message={i18n.t("removePasskeyMessage")}
          confirmLabel={i18n.t("remove")}
          cancelLabel={i18n.t("keep")}
          onConfirm={() => void remove(pendingRemove)}
          onCancel={() => setPendingRemove(null)}
        />
      ) : null}
      {reauth ? (
        <ReauthDialog
          email={email}
          hasPassword={hasPassword}
          googleLinked={googleLinked}
          hasPasskey={passkeys.length > 0}
          returnTo={returnTo}
          onConfirmed={() => void resume(reauth)}
          onGoogleStart={(userId) => writePending(userId, reauth)}
          onGoogleFail={() => writePending("", null)}
          onCancel={() => {
            writePending("", null);
            setReauth(null);
          }}
        />
      ) : null}
    </section>
  );
}
