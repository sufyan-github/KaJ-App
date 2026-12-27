"use client";
import { ReactNode, useState } from "react";
import { friendlyAdminError, getActiveAdminLocale, tr } from "@/lib/admin-i18n";
import { REFUSAL_REASONS, type RefusalKind } from "@/lib/refusal-reasons";
import { useInbox } from "./inbox";
import { Dialog } from "./ui";

const OTHER = "OTHER";

/**
 * A no needs a reason: one from the list, or written under "Other". The
 * person reads it in the app, so what is sent is always the Bangla sentence.
 */
export function RefuseDialog({
  title,
  kind,
  confirmLabel = "Reject",
  extra,
  onClose,
  onConfirm,
}: {
  title: string;
  kind: RefusalKind;
  confirmLabel?: string;
  extra?: ReactNode;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [choice, setChoice] = useState("");
  const [written, setWritten] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // The counts in the menu follow each decision at once.
  const { refresh } = useInbox();
  const reasons = REFUSAL_REASONS[kind];
  const bangla = getActiveAdminLocale() === "bn";
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          try {
            await onConfirm(
              choice === OTHER ? written.trim() : reasons[Number(choice)]!.bn,
            );
            refresh();
          } catch (caught) {
            setError(friendlyAdminError(caught));
            setBusy(false);
          }
        }}
      >
        {extra}
        <label>
          {tr("Choose a reason")}
          <select
            value={choice}
            required
            autoFocus
            onChange={(event) => setChoice(event.target.value)}
          >
            <option value="" disabled>
              {tr("Choose")}
            </option>
            {reasons.map((reason, index) => (
              <option key={reason.en} value={index}>
                {bangla ? reason.bn : reason.en}
              </option>
            ))}
            <option value={OTHER}>{tr("Other (write it)")}</option>
          </select>
        </label>
        {choice === OTHER && (
          <label>
            {tr("Write the reason")}
            <textarea
              value={written}
              minLength={3}
              maxLength={500}
              required
              onChange={(event) => setWritten(event.target.value)}
            />
          </label>
        )}
        <small>{tr("The person sees this reason in the app.")}</small>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary danger" disabled={busy}>
          {tr(busy ? "Applying…" : confirmLabel)}
        </button>
      </form>
    </Dialog>
  );
}

/**
 * A yes is one click. `approve(id, done, run)` keeps a second click out while
 * the first is on its way; render `message` once above the list.
 */
export function useApprove() {
  const { refresh } = useInbox();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [result, setResult] = useState<{ text: string; ok: boolean } | null>(
    null,
  );
  return {
    busyId,
    clear: () => setResult(null),
    approve: async (id: string, done: string, run: () => Promise<void>) => {
      if (busyId) return;
      setBusyId(id);
      setResult(null);
      try {
        await run();
        refresh();
        setResult({ ok: true, text: done });
      } catch (caught) {
        setResult({ ok: false, text: friendlyAdminError(caught) });
      } finally {
        setBusyId(null);
      }
    },
    message: result && (
      <p
        className={result.ok ? "done-note" : "done-note error"}
        role={result.ok ? "status" : "alert"}
      >
        {result.text}
      </p>
    ),
  };
}
