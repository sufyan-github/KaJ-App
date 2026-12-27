"use client";
import { useState } from "react";
import { adminApi, json } from "@/lib/admin-api";
import { tr } from "@/lib/admin-i18n";
import { RefuseDialog, useApprove } from "../decision";
import { Chips, FromTo, PageLink, type Person } from "../pages";
import {
  Badge,
  Can,
  DataTable,
  FilterSelect,
  formatDate,
  formatNumber,
  ListToolbar,
  State,
  usePagedView,
} from "../ui";

type Review = {
  id: string;
  jobId: string | null;
  orderId: string | null;
  title: string | null;
  from: Person;
  about: Person;
  rating: number;
  comment: string | null;
  isHidden: boolean;
  createdAt: string;
};
const STATES = [
  { key: "all", name: "All" },
  { key: "low", name: "1-2 stars" },
  { key: "hidden", name: "Hidden" },
] as const;

export function Reviews() {
  const [state, setState] = useState<(typeof STATES)[number]["key"]>("all");
  const [source, setSource] = useState("work");
  const [search, setSearch] = useState("");
  const { data, loading, error, reload, more } = usePagedView<Review>(
    "reviews",
    { search, source, state },
    30,
  );
  const [hiding, setHiding] = useState<Review | null>(null);
  const { approve, busyId, clear, message } = useApprove();
  const send = async (item: Review, visible: boolean, reason?: string) => {
    await adminApi(
      `reviews/${item.id}/visibility`,
      json("POST", { reason, source, visible }),
    );
    await reload();
  };
  return (
    <>
      {message}
      <Chips value={state} onChange={setState} options={STATES} />
      <State loading={loading} error={error}>
        <ListToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search name or words"
        >
          <FilterSelect
            label="Reviews of"
            value={source}
            onChange={setSource}
            options={[
              ["work", "Jobs"],
              ["homemade", "Home-made products"],
            ]}
          />
        </ListToolbar>
        <p className="muted">
          {tr(
            "Hide abuse, private details or lies. A low rating alone is no reason: people trust the stars only when the bad ones stay.",
          )}
        </p>
        <DataTable
          headers={["Review", "Who about whom", "Action"]}
          empty={!data.items.length}
        >
          {data.items.map((item) => (
            <tr key={item.id}>
              <td>
                <strong>{formatNumber(item.rating)}★</strong>{" "}
                {item.isHidden && <Badge value="HIDDEN" />}
                {item.comment && <p className="page-text">{item.comment}</p>}
                <small>{formatDate(item.createdAt)}</small>
              </td>
              <td>
                <FromTo from={item.from} to={item.about} />
                <div>
                  <PageLink
                    kind={item.orderId ? "order" : "job"}
                    id={item.orderId ?? item.jobId}
                  >
                    {item.title ?? ""}
                  </PageLink>
                </div>
              </td>
              <td className="actions">
                <Can route="POST reviews/:id/visibility">
                  {item.isHidden ? (
                    <button
                      disabled={busyId === item.id}
                      onClick={() =>
                        void approve(
                          item.id,
                          tr("Everyone can see the review again"),
                          () => send(item, true),
                        )
                      }
                    >
                      {tr("Show again")}
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        clear();
                        setHiding(item);
                      }}
                    >
                      {tr("Hide")}
                    </button>
                  )}
                </Can>
              </td>
            </tr>
          ))}
        </DataTable>
        {more}
      </State>
      {hiding && (
        <RefuseDialog
          title="Hide the review"
          kind="REVIEW"
          confirmLabel="Hide"
          extra={
            <p>
              {hiding.from.name}: {hiding.comment || tr("No words, only stars")}
            </p>
          }
          onClose={() => setHiding(null)}
          onConfirm={async (reason) => {
            await send(hiding, false, reason);
            setHiding(null);
          }}
        />
      )}
    </>
  );
}
