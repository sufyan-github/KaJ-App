"use client";
import { tr } from "@/lib/admin-i18n";
import { type Person } from "../pages";
import { Dialog, formatDate, State, useData } from "../ui";

type Chat = {
  reporter: Person;
  subject: Person | null;
  reportedAt: string;
  items: Array<{
    id: string;
    sender: Person | null;
    isReporter: boolean;
    type: string;
    isDeleted: boolean;
    /** The very message the report is about. */
    isReported?: boolean;
    body: string | null;
    createdAt: string;
  }>;
};

const lineClass = (item: Chat["items"][number]) => {
  const side = !item.sender ? "system" : item.isReporter ? "reporter" : "other";
  return item.isReported ? `${side} reported` : side;
};

/** The words before a report. Every look is written to the audit trail. */
export function ReportedChat({
  reportId,
  onClose,
}: {
  reportId: string;
  onClose: () => void;
}) {
  const { data, loading, error } = useData<Chat>(`reports/${reportId}/chat`);
  return (
    <Dialog title="The reported chat" onClose={onClose}>
      <State loading={loading} error={error}>
        {data && !data.items.length && (
          <p className="muted">{tr("No messages before the report")}</p>
        )}
        <ol className="chat-lines">
          {data?.items.map((item) => (
            <li key={item.id} className={lineClass(item)}>
              {item.sender && (
                <small>
                  {item.sender.name}
                  {item.isReporter && ` (${tr("reported")})`} ·{" "}
                  {formatDate(item.createdAt)}
                </small>
              )}
              {item.isDeleted ? (
                <em>{tr("Taken back by the writer")}</em>
              ) : item.type === "IMAGE" ? (
                <em>{tr("A photo")}</em>
              ) : (
                <span>{item.body}</span>
              )}
            </li>
          ))}
        </ol>
      </State>
      <p className="muted">
        {tr(
          "The last 30 messages before the report. That you looked is recorded in the audit trail.",
        )}
      </p>
    </Dialog>
  );
}
