"use client";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@cloudflare/kumo";
import { BellIcon } from "@phosphor-icons/react";
import { adminApi } from "@/lib/admin-api";
import { tr } from "@/lib/admin-i18n";
import {
  eventModule,
  eventPage,
  eventText,
  type InboxData,
  QUEUES,
  unseen,
} from "@/lib/inbox";
import type { ModuleKey } from "@/lib/permissions";
import { usePages } from "./pages";
import { formatNumber, formatSince } from "./ui";

const EVERY_MS = 60_000;
/** Asking keeps the session alive, so it stops when nobody is there. */
const AWAY_AFTER_MS = 10 * 60_000;
const SEEN_KEY = "kaaj.admin.inbox.seen";

type Inbox = {
  data: InboxData | null;
  open: (module: ModuleKey) => void;
  refresh: () => void;
};
const InboxContext = createContext<Inbox>({
  data: null,
  open: () => undefined,
  refresh: () => undefined,
});
export const useInbox = () => useContext(InboxContext);

export function InboxProvider({
  onOpen,
  current,
  children,
}: {
  onOpen: (module: ModuleKey) => void;
  /** Changing screens asks again: something was probably just decided. */
  current?: string;
  children: ReactNode;
}) {
  const [data, setData] = useState<InboxData | null>(null);
  const lastUsed = useRef(0);
  const refresh = useCallback(() => {
    adminApi<InboxData>("inbox")
      // An API from before the list answers something else: show no counts.
      .then((next) => {
        if (next?.queues && next.recent) setData(next);
      })
      // The screens themselves say when the connection is gone.
      .catch(() => undefined);
  }, []);
  useEffect(refresh, [refresh, current]);
  useEffect(() => {
    lastUsed.current = Date.now();
    const used = () => {
      const wasAway = Date.now() - lastUsed.current > AWAY_AFTER_MS;
      lastUsed.current = Date.now();
      if (wasAway) refresh();
    };
    const timer = window.setInterval(() => {
      const away = Date.now() - lastUsed.current > AWAY_AFTER_MS;
      if (!document.hidden && !away) refresh();
    }, EVERY_MS);
    const events = ["pointerdown", "keydown", "focus"] as const;
    for (const name of events) window.addEventListener(name, used);
    return () => {
      window.clearInterval(timer);
      for (const name of events) window.removeEventListener(name, used);
    };
  }, [refresh]);
  return (
    <InboxContext.Provider value={{ data, open: onOpen, refresh }}>
      {children}
    </InboxContext.Provider>
  );
}

/** How many decisions wait in these modules; nothing when none do. */
export function WaitingCount({ modules }: { modules: readonly ModuleKey[] }) {
  const { data } = useInbox();
  const count = (data?.queues ?? [])
    .filter((queue) => {
      const found = QUEUES[queue.key];
      return !!found && modules.includes(found.module);
    })
    .reduce((sum, queue) => sum + queue.count, 0);
  if (!count) return null;
  return (
    <span className="waiting-count" aria-label={`${count} ${tr("waiting")}`}>
      {formatNumber(count)}
    </span>
  );
}

function readSeen() {
  try {
    return window.localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
}

/** The bell: what people sent from the app, newest first. */
export function InboxBell() {
  const { data, open } = useInbox();
  const pages = usePages();
  const [shown, setShown] = useState(false);
  const [seen, setSeen] = useState(readSeen);
  const box = useRef<HTMLDivElement>(null);
  const recent = data?.recent ?? [];
  const fresh = unseen(recent, seen);
  useEffect(() => {
    if (!shown) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") setShown(false);
      } else if (!box.current?.contains(event.target as Node)) setShown(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [shown]);
  function toggle() {
    if (!shown && recent[0]) {
      setSeen(recent[0].at);
      try {
        window.localStorage.setItem(SEEN_KEY, recent[0].at);
      } catch {
        // Private browsing: they count as new again next time.
      }
    }
    setShown(!shown);
  }
  return (
    <div className="inbox-bell" ref={box}>
      <Button
        variant="ghost"
        shape="square"
        icon={BellIcon}
        aria-expanded={shown}
        aria-label={`${tr("New from the app")}: ${fresh}`}
        onClick={toggle}
      />
      {fresh > 0 && (
        <span className="waiting-count" aria-hidden="true">
          {formatNumber(fresh)}
        </span>
      )}
      {shown && (
        <div
          className="inbox-list"
          role="dialog"
          aria-label={tr("New from the app")}
        >
          <h2>{tr("New from the app")}</h2>
          {!recent.length && <p className="muted">{tr("Nothing yet")}</p>}
          {recent.map((event) => (
            <button
              key={`${event.type}-${event.id}`}
              onClick={() => {
                setShown(false);
                open(eventModule(event.type));
                const kind = eventPage(event.type);
                if (kind) pages.open({ id: event.id, kind });
              }}
            >
              <span>
                <strong>{event.person || tr("Someone")}</strong>{" "}
                {tr(eventText(event.type))}
                {event.title && <>: {event.title}</>}
              </span>
              <small>{formatSince(event.at)}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
