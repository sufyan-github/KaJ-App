"use client";
import { tr } from "@/lib/admin-i18n";
import { QUEUES } from "@/lib/inbox";
import { useInbox } from "../inbox";
import { PageLink } from "../pages";
import {
  Badge,
  DataTable,
  formatDate,
  formatNumber,
  formatSince,
  humanize,
  Section,
  State,
  useCan,
  useData,
} from "../ui";
import { SubscriptionMoney } from "./subscription-money";

const TOTALS = ["users", "jobs", "todayJobs"] as const;

export function Dashboard() {
  const can = useCan();
  const { data, loading, error } = useData<{
    counts: Record<string, number>;
    stuckJobs: Array<{
      id: string;
      title: string;
      status: string;
      updated_at: string;
    }>;
  }>("dashboard");
  return (
    <>
      <Waiting />
      {can("GET subscriptions/revenue") && <SubscriptionMoney />}
      <State loading={loading} error={error}>
        <div className="metric-grid">
          {TOTALS.map((key) => (
            <article key={key}>
              <span>{humanize(key)}</span>
              <strong>{formatNumber(data?.counts?.[key] ?? 0)}</strong>
            </article>
          ))}
        </div>
        <Section
          title="Stuck jobs"
          note="Non-terminal jobs unchanged for more than two hours"
        >
          <DataTable
            headers={["Job", "Status", "Last change"]}
            empty={!data?.stuckJobs?.length}
          >
            {(data?.stuckJobs ?? []).map((job) => (
              <tr key={job.id}>
                <td>
                  <PageLink kind="job" id={job.id}>
                    {job.title}
                  </PageLink>
                </td>
                <td>
                  <Badge value={job.status} />
                </td>
                <td>{formatDate(job.updated_at)}</td>
              </tr>
            ))}
          </DataTable>
        </Section>
      </State>
    </>
  );
}

/** Every queue with something in it; a click goes there. */
function Waiting() {
  const { data, open } = useInbox();
  if (!data) return null;
  const queues = data.queues.filter(
    (queue) => queue.count && QUEUES[queue.key],
  );
  return (
    <Section
      title="Waiting for your decision"
      note="People are waiting for these answers"
    >
      {queues.length ? (
        <div className="waiting-list">
          {queues.map((queue) => (
            <button
              key={queue.key}
              onClick={() => open(QUEUES[queue.key]!.module)}
            >
              <span>
                <strong>{tr(QUEUES[queue.key]!.name)}</strong>
                {queue.oldestAt && (
                  <small>
                    {tr("Oldest")}: {formatSince(queue.oldestAt)}
                  </small>
                )}
              </span>
              <span className="waiting-count">{formatNumber(queue.count)}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="panel-state">{tr("Nothing is waiting")}</p>
      )}
    </Section>
  );
}
