"use client";
import { useState } from "react";
import { localizedEntityName, tr } from "@/lib/admin-i18n";
import {
  Card,
  Chips,
  dotted,
  Nothing,
  PageLink,
  type Person,
  PersonLink,
  Row,
} from "../pages";
import {
  Badge,
  formatDate,
  formatDay,
  formatNumber,
  formatPoisha,
  humanize,
  State,
  useData,
} from "../ui";
import { orderNumber } from "./orders";
import { UserActions } from "./user-actions";

type Item = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
};
type Rating = { average: string; count: number } | null;
type UserPageData = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  status: string;
  roles: string[];
  trustLevel: string;
  areaBn: string | null;
  areaEn: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  appVersion: string | null;
  moderationLevel: string;
  moderationReason: string | null;
  reverificationRequired: boolean;
  counts: {
    completedJobs: number;
    cancelled: number;
    reports: number | null;
    posted: number;
    worked: number;
    applications: number;
    bookings: number;
    orders: number;
    reviews: number;
  };
  workerRating: Rating;
  customerRating: Rating;
  subscription: {
    status: string | null;
    planBn: string | null;
    planEn: string | null;
    cancelledAt: string | null;
    paidDays: number;
    paidPoisha: string;
    lastPaidDay: string | null;
  } | null;
  verifications: Array<{
    id: string;
    kind: string;
    status: string;
    sentAt: string;
    rejectionReason: string | null;
  }> | null;
  reports: Array<{
    id: string;
    from: Person;
    reasonCode: string;
    description: string | null;
    status: string;
    createdAt: string;
  }> | null;
  decisions: Array<{
    id: string;
    action: string;
    reason: string;
    createdAt: string;
  }> | null;
  posted: Item[];
  worked: Array<
    Item & { jobId: string; other: Person; pricePoisha: string | null }
  >;
  applications: Array<Item & { jobId: string; pricePoisha: string | null }>;
  bookings: Array<
    Item & {
      jobId: string;
      asWorker: boolean;
      other: Person;
      pricePoisha: string | null;
    }
  >;
  orders: Array<
    Item & {
      number: number;
      asSeller: boolean;
      other: Person;
      totalPoisha: string | null;
    }
  >;
  reviews: Array<{
    id: string;
    jobId: string | null;
    from: Person;
    rating: number;
    comment: string | null;
    isHidden: boolean;
    createdAt: string;
  }>;
};

const PAPERS: Record<string, string> = {
  BUSINESS: "Trade licence",
  IDENTITY: "NID and selfie",
  MENTOR: "Mentor application",
  SKILL: "Skill papers",
};

export function UserPage({ id }: { id: string }) {
  const { data, loading, error, reload } = useData<UserPageData>(`users/${id}`);
  return (
    <State loading={loading} error={error}>
      {data && <Shown user={data} reload={reload} />}
    </State>
  );
}

function Shown({
  user,
  reload,
}: {
  user: UserPageData;
  reload: () => Promise<void>;
}) {
  const { counts, subscription } = user;
  const rating = user.workerRating ?? user.customerRating;
  return (
    <>
      <div className="page-head">
        <div>
          <h2>{user.name || tr("No name")}</h2>
          <p>
            {dotted(
              user.roles.map(humanize).join(", "),
              user.phone ?? user.email,
              localizedEntityName(user.areaEn ?? "", user.areaBn),
            )}
          </p>
          <p>
            {dotted(
              `${tr("Joined")} ${formatDate(user.createdAt)}`,
              user.lastSeenAt &&
                `${tr("Last seen")} ${formatDate(user.lastSeenAt)}`,
              user.appVersion && `${tr("App")} ${user.appVersion}`,
            )}
          </p>
        </div>
        <div className="page-badges">
          <Badge value={user.trustLevel} />
          <Badge value={user.status} />
        </div>
      </div>
      <div className="metric-grid money">
        <article>
          <span>{tr("Finished jobs")}</span>
          <strong>{formatNumber(counts.completedJobs)}</strong>
        </article>
        <article>
          <span>{tr("Rating")}</span>
          <strong>
            {rating
              ? formatNumber(Math.round(Number(rating.average) * 10) / 10)
              : "–"}
          </strong>
          {rating && (
            <small>
              {formatNumber(rating.count)} {tr("reviews")}
            </small>
          )}
        </article>
        <article>
          <span>{tr("Cancelled by them")}</span>
          <strong>{formatNumber(counts.cancelled)}</strong>
        </article>
        {counts.reports !== null && (
          <article>
            <span>{tr("Reports about them")}</span>
            <strong>{formatNumber(counts.reports)}</strong>
          </article>
        )}
      </div>
      <div className="page-cards">
        {subscription && (
          <Card title="Subscription">
            <Row
              end={
                subscription.status ? (
                  <Badge value={subscription.status} />
                ) : (
                  tr("Never subscribed")
                )
              }
            >
              {tr("State")}
            </Row>
            <Row
              note={
                subscription.lastPaidDay &&
                `${tr("Last")} ${formatDay(subscription.lastPaidDay)}`
              }
              end={
                <strong>
                  {formatNumber(subscription.paidDays)} {tr("days")}
                </strong>
              }
            >
              {tr("Paid for")}
            </Row>
            <Row end={<strong>{formatPoisha(subscription.paidPoisha)}</strong>}>
              {tr("In all")}
            </Row>
          </Card>
        )}
        {user.verifications && (
          <Card title="Verification">
            {!user.verifications.length && <Nothing text="Nothing sent yet" />}
            {user.verifications.map((item) => (
              <Row
                key={item.id}
                note={dotted(formatDate(item.sentAt), item.rejectionReason)}
                end={<Badge value={item.status} />}
              >
                {tr(PAPERS[item.kind] ?? humanize(item.kind))}
              </Row>
            ))}
          </Card>
        )}
      </div>
      <Doings user={user} />
      <Card title="This account">
        {user.moderationLevel !== "NONE" && (
          <p>{dotted(humanize(user.moderationLevel), user.moderationReason)}</p>
        )}
        <div className="actions">
          <UserActions user={user} onDone={reload} />
        </div>
      </Card>
    </>
  );
}

type Tab =
  | "worked"
  | "posted"
  | "applications"
  | "bookings"
  | "orders"
  | "reviews"
  | "reports"
  | "decisions";

function Doings({ user }: { user: UserPageData }) {
  const { counts } = user;
  const tabs: Array<{ key: Tab; name: string; count: number }> = [
    { count: counts.worked, key: "worked", name: "Work done for others" },
    { count: counts.posted, key: "posted", name: "Jobs posted" },
    { count: counts.applications, key: "applications", name: "Applications" },
    { count: counts.bookings, key: "bookings", name: "Bookings" },
    { count: counts.orders, key: "orders", name: "Orders" },
    { count: counts.reviews, key: "reviews", name: "Reviews" },
    ...(user.reports
      ? [
          {
            count: counts.reports ?? 0,
            key: "reports" as const,
            name: "Reports",
          },
        ]
      : []),
    ...(user.decisions
      ? [
          {
            count: user.decisions.length,
            key: "decisions" as const,
            name: "Staff decisions",
          },
        ]
      : []),
  ];
  // Open where there is something to read.
  const [tab, setTab] = useState<Tab>(
    tabs.find((item) => item.count > 0)?.key ?? "worked",
  );
  const count = tabs.find((item) => item.key === tab)!.count;
  const shown = user[tab]?.length ?? 0;
  return (
    <Card>
      <Chips options={tabs} value={tab} onChange={setTab} />
      {!shown && <Nothing />}
      {tab === "posted" &&
        user.posted.map((item) => (
          <Row
            key={item.id}
            note={formatDate(item.createdAt)}
            end={<Badge value={item.status} />}
          >
            <PageLink kind="job" id={item.id}>
              {item.title}
            </PageLink>
          </Row>
        ))}
      {tab === "applications" &&
        user.applications.map((item) => (
          <Row
            key={item.id}
            note={dotted(
              item.pricePoisha && formatPoisha(item.pricePoisha),
              formatDate(item.createdAt),
            )}
            end={<Badge value={item.status} />}
          >
            <PageLink kind="job" id={item.jobId}>
              {item.title}
            </PageLink>
          </Row>
        ))}
      {(tab === "worked" || tab === "bookings") &&
        user[tab].map((item) => (
          <Row
            key={item.id}
            note={dotted(
              item.other.name,
              item.pricePoisha && formatPoisha(item.pricePoisha),
              formatDate(item.createdAt),
            )}
            end={<Badge value={item.status} />}
          >
            <PageLink kind="job" id={item.jobId}>
              {item.title}
            </PageLink>
          </Row>
        ))}
      {tab === "orders" &&
        user.orders.map((item) => (
          <Row
            key={item.id}
            note={dotted(
              `${tr(item.asSeller ? "Sells to" : "Buys from")} ${item.other.name}`,
              item.totalPoisha && formatPoisha(item.totalPoisha),
              formatDate(item.createdAt),
            )}
            end={<Badge value={`ORDER_${item.status}`} />}
          >
            <PageLink kind="order" id={item.id}>
              #{orderNumber(item.number)} · {item.title}
            </PageLink>
          </Row>
        ))}
      {tab === "reviews" &&
        user.reviews.map((item) => (
          <Row
            key={item.id}
            note={dotted(item.comment, formatDate(item.createdAt))}
            end={
              <>
                {item.isHidden && <Badge value="HIDDEN" />}
                <strong>{formatNumber(item.rating)}★</strong>
              </>
            }
          >
            <PersonLink person={item.from} />
          </Row>
        ))}
      {tab === "reports" &&
        user.reports?.map((item) => (
          <Row
            key={item.id}
            note={dotted(
              item.description,
              `${tr("Reported by")} ${item.from.name}`,
              formatDate(item.createdAt),
            )}
            end={<Badge value={item.status} />}
          >
            {humanize(item.reasonCode)}
          </Row>
        ))}
      {tab === "decisions" &&
        user.decisions?.map((item) => (
          <Row
            key={item.id}
            note={dotted(item.reason, formatDate(item.createdAt))}
          >
            {humanize(item.action)}
          </Row>
        ))}
      {count > shown && (
        <p className="muted">
          {tr("The newest are shown")}: {formatNumber(shown)}
        </p>
      )}
    </Card>
  );
}
