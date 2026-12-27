"use client";
import { FormEvent, useState } from "react";
import { adminApi, json } from "@/lib/admin-api";
import { friendlyAdminError, tr } from "@/lib/admin-i18n";
import {
  Can,
  DataTable,
  Dialog,
  formatDay,
  formatNumber,
  formatPoisha,
  Section,
  useData,
} from "../ui";

export type Revenue = {
  activeNow: number;
  waitingForBalance: number;
  payersEver: number;
  startedThisWeek: number;
  stoppedThisWeek: number;
  countedSince: string | null;
  todayPoisha: string;
  todayPeople: number;
  monthPoisha: string;
  totalPoisha: string;
  targetMonthPoisha: string;
  reportedPoisha: string;
  reportedUntil: string | null;
  days: Array<{ day: string; people: number; poisha: string }>;
  statements: Array<{
    id: string;
    fromDay: string;
    toDay: string;
    amountPoisha: string;
    note: string | null;
  }>;
};

/** Two sums side by side and never added: KAAJ's count, and the real report. */
export function SubscriptionMoney({ withReports }: { withReports?: boolean }) {
  const { data, error, reload } = useData<Revenue>("subscriptions/revenue");
  if (error)
    return (
      <div className="panel-state error" role="alert">
        {error}
      </div>
    );
  if (!data?.days)
    return <div className="panel-state">{tr("Loading secure data\u2026")}</div>;
  const target = Number(data.targetMonthPoisha);
  const reached = target
    ? Math.floor((Number(data.monthPoisha) / target) * 100)
    : null;
  return (
    <Section
      title="Money from subscriptions"
      note="Counted from the days a subscription was running. The operator does not tell KAAJ each charge, so its own report is the real figure."
    >
      <div className="metric-grid money">
        <Figure name="Today" value={formatPoisha(data.todayPoisha)}>
          {formatNumber(data.todayPeople)} {tr("people")}
        </Figure>
        <Figure name="This month" value={formatPoisha(data.monthPoisha)}>
          {reached === null ? (
            tr("No target set. Set one in Fees and rules.")
          ) : (
            <>
              <progress
                max={100}
                value={Math.min(reached, 100)}
                aria-label={tr("Share of the target")}
              />
              {tr("Target")} {formatPoisha(data.targetMonthPoisha)} {"\u00B7"}{" "}
              {formatNumber(reached)}%
            </>
          )}
        </Figure>
        <Figure name="Since the start" value={formatPoisha(data.totalPoisha)}>
          {data.countedSince
            ? `${tr("Counted since")} ${formatDay(data.countedSince)}`
            : tr("No charge counted yet")}
        </Figure>
        <Figure
          name="In the operator's report"
          value={formatPoisha(data.reportedPoisha)}
        >
          {data.reportedUntil
            ? `${formatDay(data.reportedUntil)} ${tr("is the last day in it")}`
            : tr("Not entered yet")}
        </Figure>
        <Figure name="Running now" value={formatNumber(data.activeNow)}>
          {formatNumber(data.waitingForBalance)}{" "}
          {tr("waiting for phone balance")}
        </Figure>
        <Figure name="Paid at least once" value={formatNumber(data.payersEver)}>
          {tr("people")}
        </Figure>
        <Figure
          name="New this week"
          value={formatNumber(data.startedThisWeek)}
        />
        <Figure
          name="Stopped this week"
          value={formatNumber(data.stoppedThisWeek)}
        />
      </div>
      <Bars days={data.days} />
      {withReports && <Reports data={data} reload={reload} />}
    </Section>
  );
}

function Figure({
  name,
  value,
  children,
}: {
  name: string;
  value: string;
  children?: React.ReactNode;
}) {
  return (
    <article>
      <span>{tr(name)}</span>
      <strong>{value}</strong>
      {children && <small>{children}</small>}
    </article>
  );
}

function Bars({ days }: { days: Revenue["days"] }) {
  const most = Math.max(...days.map((item) => item.people), 1);
  if (!days.some((item) => item.people)) return null;
  return (
    <figure className="day-bars">
      <figcaption>{tr("People charged each day, last 30 days")}</figcaption>
      <ol>
        {days.map((item) => {
          const text = `${formatDay(item.day)}: ${formatNumber(item.people)} ${tr("people")}, ${formatPoisha(item.poisha)}`;
          return (
            <li key={item.day} title={text}>
              <span style={{ height: `${(item.people / most) * 100}%` }} />
              <span className="sr-only">{text}</span>
            </li>
          );
        })}
      </ol>
      <div className="day-ends" aria-hidden="true">
        <span>{formatDay(days[0]!.day)}</span>
        <span>{formatDay(days.at(-1)!.day)}</span>
      </div>
    </figure>
  );
}

function Reports({
  data,
  reload,
}: {
  data: Revenue;
  reload: () => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<
    Revenue["statements"][number] | null
  >(null);
  return (
    <>
      <div className="summary">
        <span>{tr("Copy each period from the operator's report")}</span>
        <Can route="POST subscriptions/statements">
          <button className="small-button" onClick={() => setAdding(true)}>
            {tr("Add a report")}
          </button>
        </Can>
      </div>
      <DataTable
        headers={["Period", "Amount", "Note", "Action"]}
        empty={!data.statements.length}
      >
        {data.statements.map((item) => (
          <tr key={item.id}>
            <td>
              {formatDay(item.fromDay)} {"\u2013"} {formatDay(item.toDay)}
            </td>
            <td>{formatPoisha(item.amountPoisha)}</td>
            <td>{item.note}</td>
            <td className="actions">
              <Can route="DELETE subscriptions/statements/:id">
                <button onClick={() => setRemoving(item)}>
                  {tr("Remove")}
                </button>
              </Can>
            </td>
          </tr>
        ))}
      </DataTable>
      {adding && (
        <SaveDialog
          title="Add a report"
          confirmLabel="Save"
          onClose={() => setAdding(false)}
          run={async (form) => {
            await adminApi(
              "subscriptions/statements",
              json("POST", {
                amountPoisha: String(
                  Math.round(Number(form.get("taka")) * 100),
                ),
                fromDay: form.get("fromDay"),
                note: String(form.get("note") ?? "").trim() || undefined,
                toDay: form.get("toDay"),
              }),
            );
            setAdding(false);
            await reload();
          }}
        >
          <label>
            {tr("First day")}
            <input name="fromDay" type="date" required />
          </label>
          <label>
            {tr("Last day")}
            <input name="toDay" type="date" required />
          </label>
          <label>
            {tr("Amount in the report (BDT)")}
            <input name="taka" type="number" min="0" step="0.01" required />
          </label>
          <label>
            {tr("Note (optional)")}
            <input name="note" maxLength={200} />
          </label>
        </SaveDialog>
      )}
      {removing && (
        <SaveDialog
          title="Remove this report?"
          confirmLabel="Remove"
          onClose={() => setRemoving(null)}
          run={async () => {
            await adminApi(`subscriptions/statements/${removing.id}`, {
              method: "DELETE",
            });
            setRemoving(null);
            await reload();
          }}
        >
          <p>
            {formatDay(removing.fromDay)} {"\u2013"} {formatDay(removing.toDay)}
            : <strong>{formatPoisha(removing.amountPoisha)}</strong>
          </p>
        </SaveDialog>
      )}
    </>
  );
}

function SaveDialog({
  title,
  confirmLabel,
  children,
  onClose,
  run,
}: {
  title: string;
  confirmLabel: string;
  children: React.ReactNode;
  onClose: () => void;
  run: (form: FormData) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await run(form);
    } catch (caught) {
      setError(friendlyAdminError(caught));
      setBusy(false);
    }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit}>
        {children}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {tr(confirmLabel)}
        </button>
      </form>
    </Dialog>
  );
}
