"use client";
import { createContext, ReactNode, useContext, useState } from "react";
import { tr } from "@/lib/admin-i18n";
import type { AdminRoute } from "@/lib/permissions";
import { formatNumber, useCan } from "./ui";

export type PageKind = "job" | "user" | "order";
export type OpenPage = { kind: PageKind; id: string };

const ROUTES: Record<PageKind, AdminRoute> = {
  job: "GET jobs/:id",
  order: "GET homemade-orders/:id/page",
  user: "GET users/:id",
};

type Pages = {
  current: OpenPage | undefined;
  open: (page: OpenPage) => void;
  back: () => void;
  close: () => void;
};
const PagesContext = createContext<Pages>({
  back: () => undefined,
  close: () => undefined,
  current: undefined,
  open: () => undefined,
});
export const usePages = () => useContext(PagesContext);

/**
 * The page of one job, person or order, opened over whatever list it was
 * found in. From one page the next can be opened; Back goes one step back.
 */
export function PagesProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<OpenPage[]>([]);
  const top = () => window.scrollTo({ top: 0 });
  return (
    <PagesContext.Provider
      value={{
        back: () => {
          setStack((pages) => pages.slice(0, -1));
          top();
        },
        close: () => setStack([]),
        current: stack.at(-1),
        open: (page) => {
          setStack((pages) => [...pages, page]);
          top();
        },
      }}
    >
      {children}
    </PagesContext.Provider>
  );
}

/** A name that opens its page; plain words when this role may not. */
export function PageLink({
  kind,
  id,
  children,
  onOpen,
}: {
  kind: PageKind;
  id: string | null | undefined;
  children: ReactNode;
  /** For a link in a dialog, which must close first. */
  onOpen?: () => void;
}) {
  const can = useCan();
  const { open } = usePages();
  if (!id || !can(ROUTES[kind])) return <strong>{children}</strong>;
  return (
    <button
      type="button"
      className="page-link"
      onClick={() => {
        onOpen?.();
        open({ id, kind });
      }}
    >
      {children}
    </button>
  );
}

export type Person = { id: string; name: string };
export const PersonLink = ({
  person,
  onOpen,
}: {
  person: Person;
  onOpen?: () => void;
}) => (
  <PageLink kind="user" id={person.id} onOpen={onOpen}>
    {person.name || tr("No name")}
  </PageLink>
);
/** Who asked whom, who wrote about whom. */
export const FromTo = ({ from, to }: { from: Person; to: Person }) => (
  <span>
    <PersonLink person={from} /> <span aria-label={tr("to")}>→</span>{" "}
    <PersonLink person={to} />
  </span>
);

/** The states of a list, as buttons in a row. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  label = "Show",
}: {
  options: ReadonlyArray<{ key: T; name: string; count?: number }>;
  value: T;
  onChange: (key: T) => void;
  label?: string;
}) {
  return (
    <div className="chips" role="group" aria-label={tr(label)}>
      {options.map(({ key, name, count }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {tr(name)}
          {count ? ` ${formatNumber(count)}` : ""}
        </button>
      ))}
    </div>
  );
}

export function Card({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="page-card" aria-label={title && tr(title)}>
      {title && <h3>{tr(title)}</h3>}
      {children}
    </section>
  );
}
/** One line of a card: what it is, a note under it, and its state. */
export function Row({
  children,
  note,
  end,
}: {
  children: ReactNode;
  note?: ReactNode;
  end?: ReactNode;
}) {
  return (
    <div className="page-row">
      <div>
        {children}
        {note && <small>{note}</small>}
      </div>
      {end && <div className="page-row-end">{end}</div>}
    </div>
  );
}
export const Nothing = ({ text = "Nothing yet" }: { text?: string }) => (
  <p className="muted">{tr(text)}</p>
);
/** Joins what is known with a dot. */
export const dotted = (...parts: Array<string | null | undefined | false>) =>
  parts.filter(Boolean).join(" · ");
