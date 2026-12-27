"use client";
import { useState } from "react";
import { adminApi, json } from "@/lib/admin-api";
import { friendlyAdminError, tr } from "@/lib/admin-i18n";
import type { RefusalKind } from "@/lib/refusal-reasons";
import { RefuseDialog, useApprove } from "../decision";
import { PersonLink } from "../pages";
import {
  Badge,
  Can,
  DataTable,
  Dialog,
  FilterSelect,
  formatDate,
  humanize,
  ListToolbar,
  State,
  usePagedView,
} from "../ui";

export type VerificationItem = {
  id: string;
  kind: string;
  status: string;
  createdAt: string;
  declaredGender?: string | null;
  business?: {
    id: string;
    name: string;
    stage: string;
    tradeLicenceNo: string | null;
    address: string | null;
  } | null;
  user: { id: string; name: string; trustLevel: string };
  documents: Array<{
    id: string;
    kind: string;
    mime: string;
    side?: "NID" | "SELFIE" | null;
  }>;
};

const KIND_NAMES: Record<string, string> = {
  IDENTITY: "NID and selfie",
  SKILL: "Skill papers",
  MENTOR: "Mentor application",
  BUSINESS: "Trade licence",
};

/**
 * People may send every document at once. The API refuses to approve a skill,
 * mentor or business request before the person's identity.
 */
export function needsIdentityFirst(item: VerificationItem) {
  return (
    item.status === "PENDING" &&
    item.kind !== "IDENTITY" &&
    ["NONE", "PHONE"].includes(item.user.trustLevel)
  );
}

const DECIDE = "POST verification-requests/:id/decision";
const decide = (id: string, body: object) =>
  adminApi(`verification-requests/${id}/decision`, json("POST", body));

/** Approve and reject for one request, the same in every list. */
export function useVerificationDecision(reload: () => Promise<void>) {
  const [refusing, setRefusing] = useState<VerificationItem | null>(null);
  const { approve, busyId, clear, message } = useApprove();
  return {
    message,
    buttons: (item: VerificationItem, after?: () => void) =>
      item.status === "PENDING" && (
        <Can route={DECIDE}>
          <button
            className="small-button primary"
            disabled={needsIdentityFirst(item) || busyId === item.id}
            onClick={() =>
              void approve(
                item.id,
                `${tr("Approved")}: ${item.user.name}`,
                async () => {
                  await decide(item.id, { status: "APPROVED" });
                  after?.();
                  await reload();
                },
              )
            }
          >
            {tr("Approve")}
          </button>
          <button
            onClick={() => {
              after?.();
              clear();
              setRefusing(item);
            }}
          >
            {tr("Reject")}
          </button>
          {needsIdentityFirst(item) && (
            <small>{tr("Approve the NID first")}</small>
          )}
        </Can>
      ),
    dialog: refusing && (
      <RefuseDialog
        title={`${tr("Reject")}: ${refusing.user.name}`}
        kind={refusing.kind as RefusalKind}
        onClose={() => setRefusing(null)}
        onConfirm={async (reason) => {
          await decide(refusing.id, { reason, status: "REJECTED" });
          setRefusing(null);
          await reload();
        }}
      />
    ),
  };
}

type OpenDocument = {
  id: string;
  downloadUrl: string;
  mime: string;
  name: string;
  watermark: string;
};

/** One button; it opens the request's papers side by side. */
export function DocumentsButton({
  item,
  onOpen,
}: {
  item: VerificationItem;
  onOpen: (item: VerificationItem) => void;
}) {
  if (!item.documents.length) return <>{tr("None")}</>;
  return (
    <Can route="GET verification-documents/:id">
      <button onClick={() => onOpen(item)}>
        {tr(item.kind === "IDENTITY" ? "See NID and selfie" : "See the papers")}
      </button>
    </Can>
  );
}

export function useDocuments() {
  const [open, setOpen] = useState<{
    item: VerificationItem;
    documents: OpenDocument[];
  } | null>(null);
  const [error, setError] = useState("");
  return {
    error,
    open,
    close: () => setOpen(null),
    show: async (item: VerificationItem) => {
      setError("");
      try {
        const documents = await Promise.all(
          item.documents.map(async (document) => ({
            ...(await adminApi<Omit<OpenDocument, "id" | "name">>(
              `verification-documents/${document.id}`,
            )),
            id: document.id,
            name:
              document.side === "NID"
                ? "NID"
                : document.side === "SELFIE"
                  ? "Selfie"
                  : "Paper",
          })),
        );
        setOpen({ documents, item });
      } catch (caught) {
        setError(friendlyAdminError(caught));
      }
    },
  };
}

export function Verification({ kind }: { kind?: string } = {}) {
  const [status, setStatus] = useState("");
  const { data, loading, error, reload, more } = usePagedView<VerificationItem>(
    "verification-requests",
    { kind, status },
  );
  const decision = useVerificationDecision(reload);
  const papers = useDocuments();
  return (
    <>
      {decision.message}
      {papers.error && (
        <p className="done-note error" role="alert">
          {papers.error}
        </p>
      )}
      <State loading={loading} error={error}>
        <ListToolbar>
          <FilterSelect
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              ["", "Needs a decision"],
              ["APPROVED", "Approved"],
              ["REJECTED", "Rejected"],
              ["EXPIRED", "Expired"],
            ]}
          />
        </ListToolbar>
        <DataTable
          headers={["Person", "What was sent", "Documents", "Decision"]}
          empty={!data.items.length}
        >
          {data.items.map((item) => (
            <tr key={item.id}>
              <td>
                <PersonLink person={item.user} />
                <small>{formatDate(item.createdAt)}</small>
                {item.business && (
                  <small>
                    {item.business.name} {"\u00B7"}{" "}
                    {humanize(item.business.stage)} {"\u00B7"}{" "}
                    {tr("Trade licence")}{" "}
                    {item.business.tradeLicenceNo ?? tr("None")}
                  </small>
                )}
              </td>
              <td>
                {tr(KIND_NAMES[item.kind] ?? item.kind)}{" "}
                <Badge value={item.status} />
              </td>
              <td>
                <div className="actions">
                  <DocumentsButton
                    item={item}
                    onOpen={(next) => void papers.show(next)}
                  />
                </div>
              </td>
              <td>
                <div className="actions">{decision.buttons(item)}</div>
              </td>
            </tr>
          ))}
        </DataTable>
        {more}
      </State>
      {decision.dialog}
      {papers.open && (
        <Papers
          item={papers.open.item}
          documents={papers.open.documents}
          onClose={papers.close}
          buttons={decision.buttons(papers.open.item, papers.close)}
        />
      )}
    </>
  );
}

export function Papers({
  item,
  documents,
  buttons,
  onClose,
}: {
  item: VerificationItem;
  documents: OpenDocument[];
  buttons: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog title={item.user.name} onClose={onClose}>
      {item.kind === "IDENTITY" && (
        <p>
          {tr("Is it the same person in both photos?")}
          {item.declaredGender && (
            <>
              {" "}
              {tr("Gender given")}: {humanize(item.declaredGender)}
            </>
          )}
        </p>
      )}
      <div className="papers">
        {documents.map((document) => (
          <figure key={document.id}>
            <figcaption>{tr(document.name)}</figcaption>
            <div className="document-viewer">
              {document.mime.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={document.downloadUrl} alt={tr(document.name)} />
              ) : (
                <iframe src={document.downloadUrl} title={tr(document.name)} />
              )}
              <span>{document.watermark}</span>
            </div>
          </figure>
        ))}
      </div>
      <div className="actions papers-actions">{buttons}</div>
      <p className="muted">
        {tr("This view is time-limited and recorded in the audit trail.")}
      </p>
    </Dialog>
  );
}
