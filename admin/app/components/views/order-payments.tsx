"use client";
import { FormEvent, type ReactNode, useState } from "react";
import { Button } from "@cloudflare/kumo";
import { adminApi, json } from "@/lib/admin-api";
import { friendlyAdminError, tr } from "@/lib/admin-i18n";
import {
  Badge,
  Can,
  DataTable,
  Dialog,
  formatDate,
  formatNumber,
  formatPoisha,
  LoadMore,
  State,
  useData,
  usePagedData,
  useReasonPrompt,
} from "../ui";

type Side = "BUYER" | "SELLER";
type Payment = {
  id: string;
  kind: "ADVANCE" | "REST";
  status: string;
  orderNumber: number;
  title: string;
  amountPoisha: string;
  paidPoisha: string;
  trxId: string;
  isRepeated: boolean;
  senderNumber: string;
  buyerName: string;
  sellerName: string;
  sendTo: {
    side: Side;
    bkashNumber: string | null;
    bankDetails: string | null;
    contactNumber: string | null;
  } | null;
  rejectReason: string | null;
  sentReference: string | null;
  createdAt: string;
};
type Problem = {
  id: string;
  number: number;
  title: string;
  totalPoisha: string;
  advancePoisha: string;
  note: string | null;
  buyerName: string;
  sellerName: string;
  problemAt: string;
};
type Counts = { check: number; send: number; problems: number };

const VIEWS = [
  ["CHECK", "To check", "check"],
  ["SEND", "To send", "send"],
  ["PROBLEMS", "Reported problems", "problems"],
  ["DONE", "Finished", null],
] as const;
type View = (typeof VIEWS)[number][0];

/**
 * Advances buyers sent to KAAJ's bKash number. Staff match them with the
 * bKash statement and record what they sent on; nothing is sent from here.
 */
export function OrderPayments() {
  const [view, setView] = useState<View>("CHECK");
  const list = usePagedData<Payment>("homemade-payments", {
    state: view === "PROBLEMS" ? "CHECK" : view,
  });
  const counts = (list.firstPage.counts ?? {}) as Partial<Counts>;
  return (
    <div className="stack">
      <div className="tag-row" role="group" aria-label={tr("Show")}>
        {VIEWS.map(([key, name, count]) => (
          <Button
            key={key}
            variant={view === key ? "primary" : "secondary"}
            aria-pressed={view === key}
            onClick={() => setView(key)}
          >
            {tr(name)}
            {count ? ` ${formatNumber(counts[count] ?? 0)}` : ""}
          </Button>
        ))}
      </div>
      {view === "PROBLEMS" ? (
        <Problems onDone={list.reload} />
      ) : (
        <State loading={list.loading} error={list.error}>
          <PaymentTable view={view} items={list.items} reload={list.reload} />
          <LoadMore
            hasMore={list.hasMore}
            loading={list.loadingMore}
            shown={list.items.length}
            onClick={() => void list.loadMore()}
          />
        </State>
      )}
    </div>
  );
}

const orderName = (number: number) => `KJ${number}`;

function PaymentTable({
  view,
  items,
  reload,
}: {
  view: View;
  items: Payment[];
  reload: () => Promise<void>;
}) {
  const prompt = useReasonPrompt();
  const [sending, setSending] = useState<Payment | null>(null);
  const [checking, setChecking] = useState<Payment | null>(null);
  return (
    <>
      <DataTable
        headers={[
          "Order",
          "Amount",
          view === "SEND" ? "Send to" : "Transaction",
          view === "DONE" ? "Status" : "Action",
        ]}
        empty={!items.length}
      >
        {items.map((item) => (
          <tr key={item.id}>
            <td>
              <strong>
                {orderName(item.orderNumber)} {"\u00B7"} {item.title}
              </strong>
              <small>
                {item.buyerName || tr("Unknown")} {"\u2192"}{" "}
                {item.sellerName || tr("Unknown")}
              </small>
              <small>{formatDate(item.createdAt)}</small>
            </td>
            <td>
              <strong>
                {formatPoisha(
                  view === "CHECK" ? item.paidPoisha : item.amountPoisha,
                )}
              </strong>
              <small>
                {tr(item.kind === "ADVANCE" ? "Advance" : "Rest of the price")}
              </small>
            </td>
            <td>
              {view === "SEND" && item.sendTo ? (
                <SendTo to={item.sendTo} payment={item} />
              ) : (
                <>
                  <strong>{item.trxId}</strong>
                  <small>
                    {tr("From")} {item.senderNumber}
                  </small>
                  {item.isRepeated && view === "CHECK" && (
                    <small className="error" role="note">
                      {tr("This transaction ID was used before.")}
                    </small>
                  )}
                  {item.sentReference && (
                    <small>
                      {tr("Sent with")} {item.sentReference}
                    </small>
                  )}
                  {item.rejectReason && <small>{item.rejectReason}</small>}
                </>
              )}
            </td>
            <td className="actions">
              {view === "CHECK" && (
                <Can route="POST homemade-payments/:id/verify">
                  <button onClick={() => setChecking(item)}>
                    {tr("Money has come")}
                  </button>
                  <button
                    onClick={() =>
                      prompt.ask(
                        `${tr("Not found")}: ${item.trxId}`,
                        "Not found",
                        async (reason) => {
                          await adminApi(
                            `homemade-payments/${item.id}/reject`,
                            json("POST", { trxId: item.trxId, reason }),
                          );
                          await reload();
                        },
                      )
                    }
                  >
                    {tr("Not found")}
                  </button>
                </Can>
              )}
              {view === "SEND" && item.sendTo && (
                <Can route="POST homemade-payments/:id/sent">
                  <button onClick={() => setSending(item)}>
                    {tr("I have sent it")}
                  </button>
                  <button
                    onClick={() => {
                      const to: Side =
                        item.sendTo!.side === "SELLER" ? "BUYER" : "SELLER";
                      const label =
                        to === "BUYER"
                          ? "Give it to the buyer instead"
                          : "Give it to the seller instead";
                      prompt.ask(
                        `${tr(label)}: ${orderName(item.orderNumber)}`,
                        label,
                        async (reason) => {
                          await adminApi(
                            `homemade-payments/${item.id}/redirect`,
                            json("POST", { to, reason }),
                          );
                          await reload();
                        },
                      );
                    }}
                  >
                    {tr(
                      item.sendTo.side === "SELLER"
                        ? "Give it to the buyer instead"
                        : "Give it to the seller instead",
                    )}
                  </button>
                </Can>
              )}
              {view === "DONE" && <Badge value={item.status} />}
            </td>
          </tr>
        ))}
      </DataTable>
      {prompt.dialog}
      {checking && (
        <ActDialog
          title="Money has come"
          confirmLabel="Yes, it is in the account"
          onClose={() => setChecking(null)}
          run={async () => {
            await adminApi(
              `homemade-payments/${checking.id}/verify`,
              json("POST", { trxId: checking.trxId }),
            );
            setChecking(null);
            await reload();
          }}
        >
          <p>
            {tr("Look in the bKash statement for this exact payment.")}{" "}
            <strong>
              {checking.trxId} {"\u00B7"} {formatPoisha(checking.paidPoisha)}{" "}
              {"\u00B7"} {checking.senderNumber}
            </strong>
          </p>
        </ActDialog>
      )}
      {sending?.sendTo && (
        <ActDialog
          title="I have sent it"
          confirmLabel="Save"
          onClose={() => setSending(null)}
          run={async (form) => {
            await adminApi(
              `homemade-payments/${sending.id}/sent`,
              json("POST", {
                to: sending.sendTo!.side,
                reference: String(form.get("reference")).trim(),
              }),
            );
            setSending(null);
            await reload();
          }}
        >
          <p>
            <strong>{formatPoisha(sending.amountPoisha)}</strong>
          </p>
          <SendTo to={sending.sendTo} payment={sending} />
          <label>
            {tr("Transaction ID or bank reference of what you sent")}
            <input name="reference" minLength={4} maxLength={40} required />
          </label>
        </ActDialog>
      )}
    </>
  );
}

function SendTo({
  to,
  payment,
}: {
  to: NonNullable<Payment["sendTo"]>;
  payment: Payment;
}) {
  return (
    <>
      <strong>
        {to.side === "SELLER"
          ? `${tr("Seller")}: ${payment.sellerName}`
          : `${tr("Refund to the buyer")}: ${payment.buyerName}`}
      </strong>
      {to.bkashNumber && (
        <small>
          {tr("bKash")} {to.bkashNumber}
        </small>
      )}
      {to.bankDetails && <small>{to.bankDetails}</small>}
      {!to.bkashNumber && !to.bankDetails && (
        <small className="error">
          {tr("No bKash number or bank account yet.")}
        </small>
      )}
      {to.contactNumber && (
        <small>
          {tr("Contact")} {to.contactNumber}
        </small>
      )}
    </>
  );
}

function Problems({ onDone }: { onDone: () => Promise<void> }) {
  const { data, loading, error, reload } = useData<{ items: Problem[] }>(
    "homemade-orders/problems",
  );
  const prompt = useReasonPrompt();
  const decide = (item: Problem, to: Side, label: string) =>
    prompt.ask(
      `${tr(label)}: ${orderName(item.number)}`,
      label,
      async (reason) => {
        await adminApi(
          `homemade-orders/${item.id}/decide`,
          json("POST", { to, reason }),
        );
        await Promise.all([reload(), onDone()]);
      },
    );
  return (
    <State loading={loading} error={error}>
      <DataTable
        headers={["Order", "Amount", "What the buyer says", "Action"]}
        empty={!data?.items.length}
      >
        {(data?.items ?? []).map((item) => (
          <tr key={item.id}>
            <td>
              <strong>
                {orderName(item.number)} {"\u00B7"} {item.title}
              </strong>
              <small>
                {item.buyerName || tr("Unknown")} {"\u2192"}{" "}
                {item.sellerName || tr("Unknown")}
              </small>
              <small>{formatDate(item.problemAt)}</small>
            </td>
            <td>
              <strong>{formatPoisha(item.totalPoisha)}</strong>
              <small>
                {tr("Advance")} {formatPoisha(item.advancePoisha)}
              </small>
            </td>
            <td>{item.note}</td>
            <td className="actions">
              <Can route="POST homemade-orders/:id/decide">
                <button
                  onClick={() => decide(item, "SELLER", "Order was delivered")}
                >
                  {tr("Order was delivered")}
                </button>
                <button
                  onClick={() => decide(item, "BUYER", "Cancel and refund")}
                >
                  {tr("Cancel and refund")}
                </button>
              </Can>
            </td>
          </tr>
        ))}
      </DataTable>
      {prompt.dialog}
    </State>
  );
}

function ActDialog({
  title,
  confirmLabel,
  onClose,
  run,
  children,
}: {
  title: string;
  confirmLabel: string;
  onClose: () => void;
  run: (form: FormData) => Promise<void>;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setFailure("");
    try {
      await run(form);
    } catch (caught) {
      setFailure(friendlyAdminError(caught));
      setBusy(false);
    }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        {children}
        {failure && (
          <p className="error" role="alert">
            {failure}
          </p>
        )}
        <button disabled={busy}>{tr(confirmLabel)}</button>
      </form>
    </Dialog>
  );
}
