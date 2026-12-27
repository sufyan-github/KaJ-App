"use client";
import { useState } from "react";
import { adminApi, json } from "@/lib/admin-api";
import { tr } from "@/lib/admin-i18n";
import { Can, humanize, nextModerationLevel, ReasonDialog } from "../ui";

export type ActionUser = {
  id: string;
  moderationLevel?: string | null;
  reverificationRequired?: boolean;
};

/** What staff can do to an account; each step asks for a reason. */
export function UserActions({
  user,
  onDone,
}: {
  user: ActionUser;
  onDone: () => Promise<void>;
}) {
  const [kind, setKind] = useState<"moderate" | "restore" | "reset" | null>(
    null,
  );
  const next = nextModerationLevel(user.moderationLevel);
  const dialog = {
    moderate: {
      confirm: `Confirm ${humanize(next ?? "")}`,
      path: "moderation",
      title: `${humanize(next ?? "")} moderation step`,
    },
    reset: {
      confirm: "Reset sessions",
      path: "reset-sessions",
      title: "Reset all sessions",
    },
    restore: {
      confirm: "Confirm restore",
      path: "moderation/restore",
      title: "Restore user",
    },
  };
  return (
    <>
      <Can route="POST users/:id/moderation">
        <button onClick={() => setKind("moderate")} disabled={!next}>
          {tr("Next:")} {humanize(next ?? "final")}
        </button>
      </Can>
      <Can route="POST users/:id/moderation/restore">
        <button
          onClick={() => setKind("restore")}
          disabled={
            (user.moderationLevel ?? "NONE") === "NONE" ||
            user.reverificationRequired
          }
        >
          {tr("Restore")}
        </button>
      </Can>
      <Can route="POST users/:id/reset-sessions">
        <button onClick={() => setKind("reset")}>{tr("Reset sessions")}</button>
      </Can>
      {kind && (
        <ReasonDialog
          title={dialog[kind].title}
          confirmLabel={dialog[kind].confirm}
          onClose={() => setKind(null)}
          onConfirm={async (reason) => {
            await adminApi(
              `users/${user.id}/${dialog[kind].path}`,
              json(
                "POST",
                kind === "moderate" ? { action: next, reason } : { reason },
              ),
            );
            setKind(null);
            await onDone();
          }}
        />
      )}
    </>
  );
}
