"use client";
import { useState } from "react";
import { localizedEntityName, tr } from "@/lib/admin-i18n";
import {
  Card,
  Chips,
  dotted,
  Nothing,
  PageLink,
  PersonLink,
  Row,
} from "../pages";
import {
  Badge,
  DataTable,
  Dialog,
  formatDate,
  formatNumber,
  formatSince,
  humanize,
  State,
  useCan,
  useData,
} from "../ui";

/** Below this, one person more or less turns the picture around. */
const FEW = 20;

const PERIODS = [
  { key: "7", name: "7 days" },
  { key: "30", name: "30 days" },
  { key: "0", name: "Since the beginning" },
] as const;
type Period = (typeof PERIODS)[number]["key"];

function Few({ count }: { count: number }) {
  if (count >= FEW) return null;
  return (
    <p className="few-note" role="note">
      {tr("Few people yet: take this as a hint, not a fact.")}
    </p>
  );
}

/** Bars of one colour; `worst` is the one to look at first. */
function Bars({
  items,
  worst,
}: {
  items: ReadonlyArray<{
    key: string;
    name: string;
    note?: string;
    count: number;
  }>;
  worst?: string;
}) {
  const most = Math.max(1, ...items.map((item) => item.count));
  return (
    <ul className="bars">
      {items.map((item) => (
        <li key={item.key} className={item.key === worst ? "worst" : undefined}>
          <span>
            {item.name}
            {item.note && <small>{item.note}</small>}
          </span>
          <span className="bar" aria-hidden="true">
            <i style={{ width: `${(item.count / most) * 100}%` }} />
          </span>
          <strong>{formatNumber(item.count)}</strong>
        </li>
      ))}
    </ul>
  );
}

type Side = "worker" | "customer";
type SideData = {
  steps: Array<{ key: string; count: number }>;
  nidSent: number;
  nidApproved: number;
  waitsForNid: number;
};
const STEP_NAMES: Record<Side, Record<string, string>> = {
  customer: {
    answered: "Somebody applied",
    confirmed: "Has a worker",
    finished: "The work is done",
    joined: "Signed up",
    tried: "Posted work or booked",
  },
  worker: {
    chosen: "A customer chose them",
    confirmed: "Confirmed the work",
    finished: "Finished the work",
    joined: "Signed up",
    tried: "Applied or was asked",
  },
};
type Asked = { side: Side; step: string; title: string };

export function Journey() {
  const [days, setDays] = useState<Period>("30");
  const { data, loading, error } = useData<Record<Side, SideData>>(
    `insights/journey?days=${days}`,
  );
  const [asked, setAsked] = useState<Asked | null>(null);
  return (
    <>
      <Chips value={days} onChange={setDays} options={PERIODS} />
      <p className="muted">{tr("People who joined in this time")}</p>
      <State loading={loading} error={error}>
        {data &&
          (["worker", "customer"] as const).map((side) => (
            <JourneyCard
              key={side}
              side={side}
              data={data[side]}
              onAsk={setAsked}
            />
          ))}
      </State>
      {asked && (
        <StoppedPeople
          asked={asked}
          days={days}
          onClose={() => setAsked(null)}
        />
      )}
    </>
  );
}

function JourneyCard({
  side,
  data,
  onAsk,
}: {
  side: Side;
  data: SideData;
  onAsk: (asked: Asked) => void;
}) {
  const can = useCan();
  const names = STEP_NAMES[side];
  const steps = data.steps.map((step, index) => ({
    ...step,
    lost: index ? data.steps[index - 1]!.count - step.count : 0,
    name: tr(names[step.key] ?? humanize(step.key)),
  }));
  const worst = steps.reduce((most, step) =>
    step.lost > most.lost ? step : most,
  );
  const joined = steps[0]?.count ?? 0;
  const mayOpen = can("GET insights/journey/people");
  return (
    <Card title={side === "worker" ? "Workers" : "Customers"}>
      {!joined ? (
        <Nothing text="Nobody joined in this time" />
      ) : (
        <>
          <Few count={joined} />
          <Bars
            worst={worst.lost ? worst.key : undefined}
            items={steps.map((step) => ({
              count: step.count,
              key: step.key,
              name: step.name,
              note: step.lost
                ? `${formatNumber(step.lost)} ${tr("stopped here")}`
                : undefined,
            }))}
          />
          {worst.lost > 0 && (
            <div className="tip">
              {tr("Most people stop before")}: <strong>{worst.name}</strong>{" "}
              {mayOpen && (
                <button
                  type="button"
                  className="page-link"
                  onClick={() =>
                    onAsk({ side, step: worst.key, title: worst.name })
                  }
                >
                  {tr("See these people")} ({formatNumber(worst.lost)})
                </button>
              )}
            </div>
          )}
          {side === "worker" && (
            <p className="muted">
              {tr("NID sent")}: {formatNumber(data.nidSent)} ·{" "}
              {tr("NID approved")}: {formatNumber(data.nidApproved)}
              {data.waitsForNid > 0 && (
                <>
                  {" "}
                  ·{" "}
                  <strong>
                    {tr("Chosen, but the NID is missing")}:{" "}
                    {formatNumber(data.waitsForNid)}
                  </strong>{" "}
                  {mayOpen && (
                    <button
                      type="button"
                      className="page-link"
                      onClick={() =>
                        onAsk({
                          side,
                          step: "identity",
                          title: tr("Chosen, but the NID is missing"),
                        })
                      }
                    >
                      {tr("See them")}
                    </button>
                  )}
                </>
              )}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

function StoppedPeople({
  asked,
  days,
  onClose,
}: {
  asked: Asked;
  days: Period;
  onClose: () => void;
}) {
  const { data, loading, error } = useData<{
    items: Array<{
      id: string;
      name: string;
      phone: string | null;
      joinedAt: string;
      lastSeenAt: string | null;
    }>;
  }>(
    `insights/journey/people?side=${asked.side}&step=${asked.step}&days=${days}`,
  );
  return (
    <Dialog title="People who stopped here" onClose={onClose}>
      <p className="muted">
        {asked.step === "identity"
          ? asked.title
          : `${tr("They have not reached")}: ${asked.title}`}
      </p>
      <State loading={loading} error={error}>
        {!data?.items.length && <Nothing text="Nobody" />}
        {data?.items.map((item) => (
          <Row
            key={item.id}
            note={dotted(
              item.phone,
              `${tr("Joined")} ${formatSince(item.joinedAt)}`,
              item.lastSeenAt &&
                `${tr("Last seen")} ${formatSince(item.lastSeenAt)}`,
            )}
          >
            <PersonLink person={item} onOpen={onClose} />
          </Row>
        ))}
      </State>
    </Dialog>
  );
}

type ShortageItem = {
  id: string;
  nameBn: string;
  nameEn: string;
  posts: number;
  silent: number;
  workers: number;
  level: string;
  groupBn?: string;
  groupEn?: string;
  isWhole?: boolean;
};

export function Shortage() {
  const [by, setBy] = useState<"work" | "area">("work");
  const [all, setAll] = useState(false);
  const { data, loading, error } = useData<{
    items: ShortageItem[];
    open: Array<{
      id: string;
      title: string;
      areaBn: string;
      areaEn: string;
      since: string;
    }>;
  }>(`insights/shortage?by=${by}`);
  const withPosts = data?.items.filter((item) => item.posts > 0) ?? [];
  const shown = all ? (data?.items ?? []) : withPosts;
  const hidden = (data?.items.length ?? 0) - withPosts.length;
  return (
    <>
      <Chips
        value={by}
        onChange={setBy}
        options={[
          { key: "work", name: "By kind of work" },
          { key: "area", name: "By area" },
        ]}
      />
      <State loading={loading} error={error}>
        <DataTable
          headers={[
            by === "work" ? "Work" : "Area",
            "Posts in 30 days",
            "No application",
            "Workers here",
            "State",
          ]}
          empty={!shown.length}
        >
          {shown.map((item) => (
            <tr key={item.id}>
              <td>
                <strong>{localizedEntityName(item.nameEn, item.nameBn)}</strong>
                {item.isWhole ? (
                  <small>{tr("The post did not say which work")}</small>
                ) : (
                  item.groupEn && (
                    <small>
                      {localizedEntityName(item.groupEn, item.groupBn)}
                    </small>
                  )
                )}
              </td>
              <td data-label={tr("Posts in 30 days")}>
                {formatNumber(item.posts)}
              </td>
              <td data-label={tr("No application")}>
                {formatNumber(item.silent)}
              </td>
              <td data-label={tr("Workers here")}>
                {formatNumber(item.workers)}
              </td>
              <td>
                <Badge value={`SHORTAGE_${item.level}`} />
              </td>
            </tr>
          ))}
        </DataTable>
        {hidden > 0 && (
          <div className="load-more">
            <button type="button" onClick={() => setAll(!all)}>
              {all
                ? tr("Only those with posts")
                : `${tr("Also those without posts")} (${formatNumber(hidden)})`}
            </button>
          </div>
        )}
        <Card title="Posts nobody has answered">
          {!data?.open.length && (
            <Nothing text="None. Every post has somebody." />
          )}
          {data?.open.map((job) => (
            <Row
              key={job.id}
              note={localizedEntityName(job.areaEn, job.areaBn)}
              end={formatSince(job.since)}
            >
              <PageLink kind="job" id={job.id}>
                {job.title}
              </PageLink>
            </Row>
          ))}
        </Card>
      </State>
    </>
  );
}

type Counted = Array<{ key: string; count: number }>;

export function Stops() {
  const [days, setDays] = useState<Period>("30");
  const { data, loading, error } = useData<{
    total: number;
    how: Counted;
    after: Counted;
    why: Counted;
    answered: number;
    people: Array<{
      id: string;
      name: string;
      role: string;
      hasDeletedAccount: boolean;
      how: string;
      reason: string | null;
      days: number;
      stoppedAt: string;
    }>;
  }>(`insights/stops?days=${days}`);
  const named = (items: Counted, prefix: string) =>
    items.map((item) => ({ ...item, name: humanize(`${prefix}_${item.key}`) }));
  return (
    <>
      <Chips value={days} onChange={setDays} options={PERIODS} />
      <State loading={loading} error={error}>
        {data && !data.total && (
          <Card>
            <Nothing text="Nobody stopped in this time" />
          </Card>
        )}
        {data && data.total > 0 && (
          <>
            <Few count={data.total} />
            <div className="page-cards">
              <Card title="How it stopped">
                <Bars items={named(data.how, "STOPPED")} />
              </Card>
              <Card title="After how long">
                <Bars items={named(data.after, "AFTER")} />
              </Card>
            </div>
            <Card title="Why">
              <p className="muted">
                {tr("Said why")}: {formatNumber(data.answered)}/
                {formatNumber(data.total)}
              </p>
              {data.answered > 0 && <Bars items={named(data.why, "WHY")} />}
            </Card>
            <Card title="Who">
              {data.people.map((item) => (
                <Row
                  key={item.id}
                  note={dotted(
                    humanize(item.role),
                    item.days
                      ? `${formatNumber(item.days)} ${tr("days on")}`
                      : tr("Less than a day"),
                    `${tr("Stopped")} ${formatDate(item.stoppedAt)}`,
                    item.hasDeletedAccount && tr("Deleted the account"),
                  )}
                  end={
                    <span className="page-row-words">
                      {humanize(`STOPPED_${item.how}`)}
                      <small>
                        {item.reason
                          ? humanize(`WHY_${item.reason}`)
                          : tr("Reason not known")}
                      </small>
                    </span>
                  }
                >
                  <PersonLink person={item} />
                </Row>
              ))}
            </Card>
          </>
        )}
      </State>
    </>
  );
}
