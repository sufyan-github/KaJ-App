"use client";
import { useState } from "react";
import { tr } from "@/lib/admin-i18n";
import {
  Card,
  Chips,
  dotted,
  FromTo,
  Nothing,
  PageLink,
  type Person,
  PersonLink,
  Row,
} from "../pages";
import {
  Badge,
  DataTable,
  formatDate,
  formatDay,
  formatNumber,
  formatPoisha,
  humanize,
  ListToolbar,
  State,
  useData,
  usePagedView,
} from "../ui";

type Order = {
  id: string;
  number: number;
  title: string;
  quantity: number;
  buyer: Person;
  seller: Person;
  status: string;
  hasProblem: boolean;
  totalPoisha: string | null;
  advancePoisha: string | null;
  neededBy: string;
  rating: number | null;
  createdAt: string;
};
const STATES = [
  ["all", "All"],
  ["problem", "Problems"],
  ["open", "Going on"],
  ["done", "Finished"],
  ["cancelled", "Cancelled"],
] as const;

const stateOf = (order: Order) =>
  order.hasProblem ? "BUYER_REPORTED_A_PROBLEM" : `ORDER_${order.status}`;

/** Every home-made order. Its money is settled in Order payments. */
export function Orders() {
  const [state, setState] = useState<(typeof STATES)[number][0]>("all");
  const [search, setSearch] = useState("");
  const { data, loading, error, more } = usePagedView<
    Order,
    { problems: number }
  >("homemade-orders", { search, state }, 30);
  return (
    <>
      <Chips
        value={state}
        onChange={setState}
        options={STATES.map(([key, name]) => ({
          count: key === "problem" ? data.problems : undefined,
          key,
          name,
        }))}
      />
      <State loading={loading} error={error}>
        <ListToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search order number, name or product"
        />
        <DataTable
          headers={["Order", "Buyer and seller", "Price", "Status"]}
          empty={!data.items.length}
        >
          {data.items.map((item) => (
            <tr key={item.id}>
              <td>
                <PageLink kind="order" id={item.id}>
                  #{orderNumber(item.number)} · {item.title}
                </PageLink>
                <small>
                  {dotted(
                    `${formatNumber(item.quantity)} ${tr("pieces")}`,
                    `${tr("Needed by")} ${formatDay(item.neededBy)}`,
                  )}
                </small>
              </td>
              <td>
                <FromTo from={item.buyer} to={item.seller} />
              </td>
              <td>
                {item.totalPoisha
                  ? formatPoisha(item.totalPoisha)
                  : tr("Not settled yet")}
                {Number(item.advancePoisha) > 0 && (
                  <small>
                    {tr("Advance")} {formatPoisha(item.advancePoisha!)}
                  </small>
                )}
              </td>
              <td>
                <Badge value={stateOf(item)} />
                {item.rating !== null && (
                  <small>{formatNumber(item.rating)}★</small>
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

/** As it is said on the phone: no comma in it. */
export const orderNumber = (value: number) =>
  formatNumber(value).replaceAll(/[,\s]/gu, "");

type OrderPageData = Order & {
  unit: string;
  wishes: string | null;
  fulfilment: string;
  offerNote: string | null;
  problemNote: string | null;
  closeReason: string | null;
  closedBy: "BUYER" | "SELLER" | null;
  review: string | null;
  isReviewHidden: boolean;
  steps: Array<{ key: string; at: string }>;
  payments: Array<{
    id: string;
    kind: string;
    status: string;
    amountPoisha: string;
    createdAt: string;
  }> | null;
};

export function OrderPage({ id }: { id: string }) {
  const {
    data: order,
    loading,
    error,
  } = useData<OrderPageData>(`homemade-orders/${id}/page`);
  return (
    <State loading={loading} error={error}>
      {order && (
        <>
          <div className="page-head">
            <div>
              <h2>
                #{orderNumber(order.number)} · {order.title}
              </h2>
              <p>
                {tr("Buyer")}: <PersonLink person={order.buyer} /> ·{" "}
                {tr("Seller")}: <PersonLink person={order.seller} />
              </p>
              <p>
                {dotted(
                  `${formatNumber(order.quantity)} ${order.unit}`,
                  `${tr("Needed by")} ${formatDay(order.neededBy)}`,
                  humanize(order.fulfilment),
                )}
              </p>
            </div>
            <Badge value={stateOf(order)} />
          </div>
          {order.problemNote && (
            <Card title="The buyer's problem">
              <p className="page-text">{order.problemNote}</p>
              {order.hasProblem && (
                <p className="muted">
                  {tr("Decide it in Order payments, under Reported problems.")}
                </p>
              )}
            </Card>
          )}
          <div className="page-cards">
            <Card title="What happened">
              <ol className="timeline">
                {order.steps.map((step) => (
                  <li key={step.key}>
                    {humanize(`ORDER_STEP_${step.key}`)}
                    <small>{formatDate(step.at)}</small>
                  </li>
                ))}
              </ol>
              {order.closeReason && (
                <p>
                  {dotted(
                    order.closedBy && humanize(order.closedBy),
                    tr(order.closeReason),
                  )}
                </p>
              )}
            </Card>
            <Card title="Price">
              <Row
                note={order.offerNote}
                end={
                  <strong>
                    {order.totalPoisha
                      ? formatPoisha(order.totalPoisha)
                      : tr("Not settled yet")}
                  </strong>
                }
              >
                {tr("In all")}
              </Row>
              {order.payments?.map((item) => (
                <Row
                  key={item.id}
                  note={dotted(
                    formatPoisha(item.amountPoisha),
                    formatDate(item.createdAt),
                  )}
                  end={<Badge value={item.status} />}
                >
                  {humanize(item.kind)}
                </Row>
              ))}
            </Card>
            <Card title="What the buyer asked for">
              {order.wishes ? (
                <p className="page-text">{order.wishes}</p>
              ) : (
                <Nothing text="Nothing special" />
              )}
            </Card>
            <Card title="Review">
              {order.rating === null ? (
                <Nothing />
              ) : (
                <Row
                  note={order.review}
                  end={order.isReviewHidden && <Badge value="HIDDEN" />}
                >
                  <strong>{formatNumber(order.rating)}★</strong>
                </Row>
              )}
            </Card>
          </div>
        </>
      )}
    </State>
  );
}
