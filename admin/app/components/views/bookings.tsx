"use client";
import { useState } from "react";
import { tr } from "@/lib/admin-i18n";
import { Chips, dotted, FromTo, PageLink, type Person } from "../pages";
import {
  Badge,
  DataTable,
  formatDate,
  formatPoisha,
  formatSince,
  ListToolbar,
  State,
  usePagedView,
} from "../ui";

type Booking = {
  id: string;
  jobId: string;
  title: string;
  customer: Person;
  worker: Person;
  pricePoisha: string | null;
  startsAt: string | null;
  status: string;
  noReply: boolean;
  cancelReason: string | null;
  createdAt: string;
};
const STATES = [
  ["all", "All"],
  ["waiting", "Waiting for an answer"],
  ["confirmed", "Confirmed"],
  ["refused", "Did not happen"],
  ["done", "Finished"],
] as const;
type State_ = (typeof STATES)[number][0];

/** Which customer asked which worker directly. Only to look at. */
export function Bookings() {
  const [state, setState] = useState<State_>("all");
  const [search, setSearch] = useState("");
  const { data, loading, error, more } = usePagedView<
    Booking,
    { waiting: number }
  >("bookings", { search, state }, 30);
  return (
    <>
      <Chips
        value={state}
        onChange={setState}
        options={STATES.map(([key, name]) => ({
          count: key === "waiting" ? data.waiting : undefined,
          key,
          name,
        }))}
      />
      <State loading={loading} error={error}>
        <ListToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search name or work"
        />
        <DataTable
          headers={["Who asked whom", "Work", "Price", "Status"]}
          empty={!data.items.length}
        >
          {data.items.map((item) => (
            <tr key={item.id}>
              <td>
                <FromTo from={item.customer} to={item.worker} />
                <small>
                  {tr("Asked")} {formatSince(item.createdAt)}
                </small>
              </td>
              <td>
                <PageLink kind="job" id={item.jobId}>
                  {item.title}
                </PageLink>
                {item.startsAt && <small>{formatDate(item.startsAt)}</small>}
              </td>
              <td>{item.pricePoisha && formatPoisha(item.pricePoisha)}</td>
              <td>
                <Badge
                  value={
                    item.noReply
                      ? "NO_ANSWER"
                      : item.status === "PENDING_CONFIRMATION"
                        ? "WAITING_FOR_AN_ANSWER"
                        : item.status === "DECLINED"
                          ? "WORKER_SAID_NO"
                          : item.status
                  }
                />
                {!item.noReply && item.cancelReason && (
                  <small>{dotted(tr(item.cancelReason))}</small>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
        {more}
      </State>
    </>
  );
}
