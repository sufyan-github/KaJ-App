"use client";
import { Button, Sidebar, useSidebar } from "@cloudflare/kumo";
import {
  BellIcon,
  BriefcaseIcon,
  CaretDownIcon,
  ChartBarIcon,
  ClockCounterClockwiseIcon,
  CreditCardIcon,
  FileTextIcon,
  FingerprintIcon,
  GraduationCapIcon,
  HandCoinsIcon,
  IdentificationBadgeIcon,
  LightbulbIcon,
  MapPinIcon,
  MegaphoneIcon,
  ScalesIcon,
  ShieldCheckIcon,
  SignOutIcon,
  SlidersHorizontalIcon,
  SparkleIcon,
  SquaresFourIcon,
  StorefrontIcon,
  TagIcon,
  ToggleRightIcon,
  UserGearIcon,
  UsersIcon,
  UsersThreeIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { ReactNode, useState } from "react";
import { type AdminLocale, tr } from "@/lib/admin-i18n";
import {
  type ConsoleModule,
  MODULE_GROUPS,
  type ModuleKey,
} from "@/lib/permissions";
import { humanize } from "./ui";
import { KumoWords } from "./console-providers";

const MENU_KEY = "kaaj.admin.menu";
const GROUPS_KEY = "kaaj.admin.menu.closed";

const ICONS: Record<ModuleKey, typeof TagIcon> = {
  flags: ToggleRightIcon,
  config: SlidersHorizontalIcon,
  subscriptions: CreditCardIcon,
  categories: TagIcon,
  locations: MapPinIcon,
  notice: MegaphoneIcon,
  dashboard: SquaresFourIcon,
  jobs: BriefcaseIcon,
  applications: FileTextIcon,
  attendance: FingerprintIcon,
  disputes: ScalesIcon,
  jobPayments: HandCoinsIcon,
  users: UsersIcon,
  verification: ShieldCheckIcon,
  reports: WarningIcon,
  risk: IdentificationBadgeIcon,
  learn: GraduationCapIcon,
  business: StorefrontIcon,
  community: UsersThreeIcon,
  ideas: LightbulbIcon,
  notifications: BellIcon,
  analytics: ChartBarIcon,
  aiUsage: SparkleIcon,
  staff: UserGearIcon,
  audit: ClockCounterClockwiseIcon,
};

/**
 * The desktop menu's state, kept in this browser. Kumo owns the live state:
 * given `open`, it would use the same value for the phone drawer, which must
 * start closed and never change what is remembered here.
 */
function savedMenuOpen() {
  try {
    return window.localStorage.getItem(MENU_KEY) !== "collapsed";
  } catch {
    return true;
  }
}
function saveMenuOpen(open: boolean) {
  try {
    window.localStorage.setItem(MENU_KEY, open ? "open" : "collapsed");
  } catch {
    // Private browsing: the menu still works, it is just not remembered.
  }
}

/** The menu groups this browser keeps closed. */
function savedClosedGroups(): string[] {
  try {
    const saved: unknown = JSON.parse(
      window.localStorage.getItem(GROUPS_KEY) ?? "[]",
    );
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    return [];
  }
}

type ShellProps = {
  admin: { email: string; role: string };
  modules: ConsoleModule[];
  current?: ConsoleModule;
  onSelect: (key: ModuleKey) => void;
  busy: boolean;
  logout: () => Promise<void>;
  locale: AdminLocale;
  onLocaleChange: (locale: AdminLocale) => void;
  children: ReactNode;
};

/** The console's frame: a grouped, collapsible menu and the page header. */
export function ConsoleShell(props: ShellProps) {
  const [defaultOpen] = useState(savedMenuOpen);
  return (
    <KumoWords bangla={props.locale === "bn"}>
      <Sidebar.Provider
        defaultOpen={defaultOpen}
        onOpenChange={saveMenuOpen}
        collapsible="icon"
        mobileBreakpoint={768}
        defaultWidth={264}
      >
        <Menu {...props} />
        <main className="console-main">
          <header className="console-header">
            <span className="only-narrow">
              <Sidebar.Trigger aria-label={tr("Open menu")} />
            </span>
            <div className="grow">
              <h1>{tr(props.current?.name ?? "")}</h1>
              <p className="only-wide">{tr(props.current?.note ?? "")}</p>
            </div>
            <div className="locale-switch" aria-label={tr("Language")}>
              <button
                className={props.locale === "en" ? "active" : ""}
                aria-pressed={props.locale === "en"}
                onClick={() => props.onLocaleChange("en")}
              >
                EN
              </button>
              <button
                className={props.locale === "bn" ? "active" : ""}
                aria-pressed={props.locale === "bn"}
                onClick={() => props.onLocaleChange("bn")}
              >
                বাংলা
              </button>
            </div>
          </header>
          <div className="console-body">{props.children}</div>
        </main>
      </Sidebar.Provider>
    </KumoWords>
  );
}

function Menu({ admin, modules, current, onSelect, busy, logout }: ShellProps) {
  const { state, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed" && !isMobile;
  const [closed, setClosed] = useState(savedClosedGroups);
  function toggle(key: string) {
    const next = closed.includes(key)
      ? closed.filter((item) => item !== key)
      : [...closed, key];
    setClosed(next);
    try {
      window.localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
    } catch {
      // Not remembered in private browsing.
    }
  }
  return (
    <Sidebar>
      <Sidebar.Header>
        <div className="console-brand">
          <span aria-hidden="true">ক</span>
          <strong>{tr("KAAJ admin")}</strong>
        </div>
      </Sidebar.Header>
      <Sidebar.Content>
        {/* Kumo's phone drawer is a <nav> already; the desktop rail is not. */}
        <Landmark nav={!isMobile}>
          {MODULE_GROUPS.map((group) => {
            const items = modules.filter((item) => item.group === group.key);
            if (!items.length) return null;
            // The icon-only rail has no headings to open, so it shows all.
            const open = collapsed || !closed.includes(group.key);
            const listId = `menu-${group.key}`;
            return (
              <Sidebar.Group key={group.key}>
                <Sidebar.GroupLabel>
                  <button
                    type="button"
                    className="menu-heading"
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => toggle(group.key)}
                  >
                    <span>{tr(group.name)}</span>
                    <CaretDownIcon aria-hidden="true" />
                  </button>
                </Sidebar.GroupLabel>
                <Sidebar.Menu id={listId}>
                  {items
                    // A closed group still shows the screen you are on.
                    .filter(({ key }) => open || key === current?.key)
                    .map(({ key, name }) => (
                      <Sidebar.MenuButton
                        key={key}
                        icon={ICONS[key]}
                        active={current?.key === key}
                        aria-current={current?.key === key ? "page" : undefined}
                        aria-label={tr(name)}
                        tooltip={tr(name)}
                        onClick={() => {
                          onSelect(key);
                          setOpenMobile(false);
                        }}
                      >
                        {tr(name)}
                      </Sidebar.MenuButton>
                    ))}
                </Sidebar.Menu>
              </Sidebar.Group>
            );
          })}
        </Landmark>
      </Sidebar.Content>
      <Sidebar.Footer>
        {!collapsed && (
          <div className="console-account">
            <div className="grow">
              <strong title={admin.email}>{admin.email}</strong>
              <span>{humanize(admin.role)}</span>
            </div>
            <Button
              variant="ghost"
              shape="square"
              icon={SignOutIcon}
              aria-label={tr("Sign out")}
              disabled={busy}
              onClick={() => void logout()}
            />
          </div>
        )}
        <Sidebar.Trigger
          className="only-wide"
          aria-label={tr(collapsed ? "Expand menu" : "Collapse menu")}
        />
      </Sidebar.Footer>
    </Sidebar>
  );
}

function Landmark({ nav, children }: { nav: boolean; children: ReactNode }) {
  return nav ? <nav aria-label={tr("Main menu")}>{children}</nav> : children;
}
