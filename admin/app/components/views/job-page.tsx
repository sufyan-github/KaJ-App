"use client";
import { localizedEntityName, tr } from "@/lib/admin-i18n";
import { Card, dotted, Nothing, type Person, PersonLink, Row } from "../pages";
import {
  Badge,
  formatDate,
  formatMinutes,
  formatNumber,
  formatPoisha,
  humanize,
  State,
  useData,
} from "../ui";

type JobPageData = {
  title: string;
  description: string;
  status: string;
  categoryBn: string;
  categoryEn: string;
  areaBn: string;
  areaEn: string;
  budgetMinPoisha: string | null;
  budgetMaxPoisha: string | null;
  startsAt: string | null;
  dueAt: string | null;
  viewsCount: number;
  applicationsCount: number;
  workersFilled: number;
  workersRequired: number;
  approvalRequestedAt: string | null;
  approvalNote: string | null;
  poster: Person;
  history: Array<{
    id: string;
    status: string;
    at: string;
    by: Person | null;
    byType: string;
    reason: string | null;
  }>;
  applications: Array<{
    id: string;
    worker: Person;
    status: string;
    pricePoisha: string | null;
    message: string | null;
    createdAt: string;
  }>;
  assignments: Array<{
    id: string;
    worker: Person;
    status: string;
    pricePoisha: string | null;
    cancelReason: string | null;
    checkinAt: string | null;
    checkoutAt: string | null;
    minutesWorked: number | null;
  }>;
  payments: Array<{
    id: string;
    status: string;
    method: string;
    amountPoisha: string;
    recordedAt: string | null;
  }>;
  disputes: Array<{
    id: string;
    status: string;
    reasonCode: string;
    createdAt: string;
  }>;
  reports: Array<{
    id: string;
    status: string;
    reasonCode: string;
    createdAt: string;
  }> | null;
  reviews: Array<{
    id: string;
    from: Person;
    about: Person;
    rating: number;
    comment: string | null;
    isHidden: boolean;
  }>;
};

export function JobPage({ id }: { id: string }) {
  const { data: job, loading, error } = useData<JobPageData>(`jobs/${id}`);
  return (
    <State loading={loading} error={error}>
      {job && <Shown job={job} />}
    </State>
  );
}

function Shown({ job }: { job: JobPageData }) {
  const price =
    job.assignments[0]?.pricePoisha ??
    job.budgetMaxPoisha ??
    job.budgetMinPoisha;
  const when = job.startsAt ?? job.dueAt;
  return (
    <>
      <div className="page-head">
        <div>
          <h2>{job.title}</h2>
          <p>
            {dotted(
              localizedEntityName(job.categoryEn, job.categoryBn),
              localizedEntityName(job.areaEn, job.areaBn),
              when && formatDate(when),
            )}
          </p>
          <p>
            {tr("Customer")}: <PersonLink person={job.poster} />
          </p>
        </div>
        <Badge value={job.approvalRequestedAt ? "PENDING" : job.status} />
      </div>
      <div className="metric-grid money">
        <article>
          <span>{tr("Price")}</span>
          <strong>{price ? formatPoisha(price) : "–"}</strong>
        </article>
        <article>
          <span>{tr("Applications")}</span>
          <strong>{formatNumber(job.applicationsCount)}</strong>
        </article>
        <article>
          <span>{tr("Seen")}</span>
          <strong>{formatNumber(job.viewsCount)}</strong>
        </article>
        <article>
          <span>{tr("Workers")}</span>
          <strong>
            {formatNumber(job.workersFilled)}/
            {formatNumber(job.workersRequired)}
          </strong>
        </article>
      </div>
      <Card title="The work">
        <p className="page-text">{job.description}</p>
        {job.approvalNote && (
          <p>
            {tr("Refused because")}: {job.approvalNote}
          </p>
        )}
      </Card>
      <div className="page-cards">
        <Card title="What happened">
          <ol className="timeline">
            {job.history.map((step) => (
              <li key={step.id}>
                {humanize(step.status)}
                <small>
                  {dotted(
                    formatDate(step.at),
                    step.by?.name ||
                      (step.byType === "SYSTEM" && tr("By itself")),
                  )}
                </small>
                {/* The system's own notes are for the records. */}
                {step.reason && step.byType !== "SYSTEM" && (
                  <small>{step.reason}</small>
                )}
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Who applied">
          {!job.applications.length && <Nothing />}
          {job.applications.map((item) => (
            <Row
              key={item.id}
              note={dotted(
                item.pricePoisha && formatPoisha(item.pricePoisha),
                formatDate(item.createdAt),
                item.message,
              )}
              end={<Badge value={item.status} />}
            >
              <PersonLink person={item.worker} />
            </Row>
          ))}
        </Card>
      </div>
      <div className="page-cards">
        <Card title="Worker and attendance">
          {!job.assignments.length && <Nothing text="Nobody chosen yet" />}
          {job.assignments.map((item) => (
            <Row
              key={item.id}
              note={
                <>
                  {item.checkinAt
                    ? dotted(
                        `${tr("Came")} ${formatDate(item.checkinAt)}`,
                        item.checkoutAt &&
                          `${tr("Left")} ${formatDate(item.checkoutAt)}`,
                        item.minutesWorked !== null &&
                          formatMinutes(item.minutesWorked),
                      )
                    : tr("Has not checked in")}
                  {item.cancelReason && ` · ${tr(item.cancelReason)}`}
                </>
              }
              end={<Badge value={item.status} />}
            >
              <PersonLink person={item.worker} />
            </Row>
          ))}
        </Card>
        <Card title="Payment">
          {!job.payments.length && <Nothing />}
          {job.payments.map((item) => (
            <Row
              key={item.id}
              note={dotted(
                humanize(item.method),
                item.recordedAt && formatDate(item.recordedAt),
              )}
              end={<Badge value={item.status} />}
            >
              <strong>{formatPoisha(item.amountPoisha)}</strong>
            </Row>
          ))}
        </Card>
        <Card title="Reports and disputes">
          {!job.disputes.length && !job.reports?.length && (
            <Nothing text="Nothing reported" />
          )}
          {job.disputes.map((item) => (
            <Row
              key={item.id}
              note={formatDate(item.createdAt)}
              end={<Badge value={item.status} />}
            >
              {tr("Dispute")}: {humanize(item.reasonCode)}
            </Row>
          ))}
          {job.reports?.map((item) => (
            <Row
              key={item.id}
              note={formatDate(item.createdAt)}
              end={<Badge value={item.status} />}
            >
              {tr("Report")}: {humanize(item.reasonCode)}
            </Row>
          ))}
        </Card>
        <Card title="Reviews">
          {!job.reviews.length && <Nothing />}
          {job.reviews.map((item) => (
            <Row
              key={item.id}
              note={item.comment}
              end={
                <>
                  {item.isHidden && <Badge value="HIDDEN" />}
                  <strong>{formatNumber(item.rating)}★</strong>
                </>
              }
            >
              {item.from.name} → {item.about.name}
            </Row>
          ))}
        </Card>
      </div>
    </>
  );
}
