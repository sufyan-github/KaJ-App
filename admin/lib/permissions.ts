import {
  ADMIN_ROUTE_ROLES,
  type AdminRole,
  type AdminRoute,
} from "./admin-route-roles.ts";

export type { AdminRole, AdminRoute };

/**
 * Whether `role` may call `route` ("METHOD path" under /api/v1/admin/).
 * The answer comes from ADMIN_ROUTE_ROLES, which is generated from the
 * backend's @AdminRoles decorators; the server still enforces every call.
 */
export function canCall(
  role: string | null | undefined,
  route: AdminRoute,
): boolean {
  const roles: readonly string[] = ADMIN_ROUTE_ROLES[route];
  return !!role && roles.includes(role);
}

export function canCallAll(
  role: string | null | undefined,
  routes: readonly AdminRoute[],
): boolean {
  return routes.every((route) => canCall(role, route));
}

type Gated<K extends string> = {
  key: K;
  name: string;
  note: string;
  /** The read the view needs; the view is shown only to roles that may. */
  requires: readonly AdminRoute[];
};

export type ModuleKey =
  | "dashboard"
  | "users"
  | "reports"
  | "risk"
  | "jobs"
  | "bookings"
  | "orders"
  | "reviews"
  | "applications"
  | "verification"
  | "categories"
  | "locations"
  | "config"
  | "flags"
  | "notice"
  | "disputes"
  | "subscriptions"
  | "jobPayments"
  | "orderPayments"
  | "notifications"
  | "analytics"
  | "learn"
  | "business"
  | "community"
  | "ideas"
  | "attendance"
  | "staff"
  | "aiUsage"
  | "audit";

export type ModuleGroup =
  "control" | "daily" | "people" | "community" | "system";

/** The sidebar's groups, in order. */
export const MODULE_GROUPS: ReadonlyArray<{ key: ModuleGroup; name: string }> =
  [
    { key: "control", name: "Control centre" },
    { key: "daily", name: "Daily work" },
    { key: "people", name: "People and safety" },
    { key: "community", name: "Community and learning" },
    { key: "system", name: "System" },
  ];

export type ConsoleModule = Gated<ModuleKey> & {
  group: ModuleGroup;
  tabs?: ReadonlyArray<Gated<string>>;
};

export const CONSOLE_MODULES: readonly ConsoleModule[] = [
  {
    key: "flags",
    group: "control",
    name: "Feature switches",
    note: "Turn parts of KAAJ on or off",
    requires: ["GET flags"],
  },
  {
    key: "config",
    group: "control",
    name: "Fees and rules",
    note: "Fees, time limits and matching",
    requires: ["GET config"],
  },
  {
    key: "subscriptions",
    group: "control",
    name: "Plans and access",
    note: "Plans and operator access",
    requires: ["GET subscriptions/overview", "GET subscriptions"],
  },
  {
    key: "categories",
    group: "control",
    name: "Categories and skills",
    note: "Kinds of work and their safety rules",
    requires: [],
    tabs: [
      {
        key: "categories",
        name: "Categories",
        note: "",
        requires: ["GET categories"],
      },
      {
        key: "skills",
        name: "Skills",
        note: "",
        requires: ["GET skills", "GET categories"],
      },
      {
        key: "homemadeKinds",
        name: "Home-made kinds",
        note: "",
        requires: ["GET homemade-kinds"],
      },
      {
        key: "homemadeProducts",
        name: "Home-made products",
        note: "",
        requires: ["GET homemade-products"],
      },
    ],
  },
  {
    key: "locations",
    group: "control",
    name: "Service areas",
    note: "Where KAAJ works",
    requires: ["GET locations"],
  },
  {
    key: "notice",
    group: "control",
    name: "App notice",
    note: "A short message on the app's home screen",
    requires: ["GET config"],
  },
  {
    key: "dashboard",
    group: "daily",
    name: "Dashboard",
    note: "Live marketplace health",
    requires: ["GET dashboard"],
  },
  {
    key: "jobs",
    group: "daily",
    name: "Jobs",
    note: "Lifecycle rescue",
    requires: ["GET jobs"],
  },
  {
    key: "applications",
    group: "daily",
    name: "Applications",
    note: "Unstick applications",
    requires: ["GET applications"],
  },
  {
    key: "bookings",
    group: "daily",
    name: "Direct bookings",
    note: "Which customer asked which worker",
    requires: ["GET bookings"],
  },
  {
    key: "attendance",
    group: "daily",
    name: "Attendance",
    note: "Check-in and check-out overrides",
    requires: ["GET attendance"],
  },
  {
    key: "disputes",
    group: "daily",
    name: "Disputes",
    note: "Evidence and resolution",
    requires: ["GET disputes"],
  },
  {
    key: "jobPayments",
    group: "daily",
    name: "Job payments",
    note: "Offline cash payment oversight",
    requires: ["GET job-payments/overview"],
  },
  {
    key: "orders",
    group: "daily",
    name: "Product orders",
    note: "Every home-made order, problems first",
    requires: ["GET homemade-orders"],
  },
  {
    key: "orderPayments",
    group: "daily",
    name: "Order payments",
    note: "Advances for home-made orders",
    requires: ["GET homemade-payments", "GET homemade-orders/problems"],
  },
  {
    key: "users",
    group: "people",
    name: "Users",
    note: "Support and moderation",
    requires: ["GET users"],
  },
  {
    key: "verification",
    group: "people",
    name: "Verification",
    note: "Document review queue",
    requires: ["GET verification-requests"],
  },
  {
    key: "reports",
    group: "people",
    name: "Safety reports",
    note: "Human review and progressive action",
    requires: ["GET reports"],
  },
  {
    key: "reviews",
    group: "people",
    name: "Reviews",
    note: "What people wrote about each other",
    requires: ["GET reviews"],
  },
  {
    key: "risk",
    group: "people",
    name: "Risk review",
    note: "Deterministic signals, human decisions only",
    requires: ["GET risk/items"],
  },
  {
    key: "learn",
    group: "community",
    name: "Learn",
    note: "Mentors, learning and courses",
    requires: [],
    tabs: [
      {
        key: "mentors",
        name: "Mentor applications",
        note: "",
        requires: ["GET verification-requests"],
      },
      {
        key: "opportunities",
        name: "Learning opportunities",
        note: "",
        requires: ["GET learning-opportunities"],
      },
      {
        key: "courses",
        name: "Courses",
        note: "",
        requires: ["GET training/courses"],
      },
      {
        key: "certificates",
        name: "Completion records",
        note: "",
        requires: ["GET certificates"],
      },
      {
        key: "mentorList",
        name: "Mentors",
        note: "",
        requires: ["GET mentors"],
      },
    ],
  },
  {
    key: "business",
    group: "community",
    name: "Business",
    note: "Sectors, business verification and content",
    requires: [],
    tabs: [
      {
        key: "verification",
        name: "Business verification",
        note: "",
        requires: ["GET verification-requests"],
      },
      {
        key: "directory",
        name: "Businesses",
        note: "",
        requires: ["GET businesses"],
      },
      {
        key: "sectors",
        name: "Sectors",
        note: "",
        requires: ["GET business-categories"],
      },
    ],
  },
  {
    key: "community",
    group: "community",
    name: "Community",
    note: "Groups, sessions, events and ambassadors",
    requires: [],
    tabs: [
      {
        key: "groups",
        name: "Groups",
        note: "",
        requires: ["GET community/groups"],
      },
      {
        key: "sessions",
        name: "Sessions and events",
        note: "",
        requires: ["GET sessions"],
      },
      {
        key: "ambassadors",
        name: "Ambassadors",
        note: "",
        requires: ["GET community/ambassadors"],
      },
    ],
  },
  {
    key: "ideas",
    group: "community",
    name: "Ideas and introductions",
    note: "Shared ideas and introduction requests",
    requires: [],
    tabs: [
      { key: "ideas", name: "Ideas", note: "", requires: ["GET ideas"] },
      {
        key: "introductions",
        name: "Introductions",
        note: "",
        requires: ["GET introductions"],
      },
    ],
  },
  {
    key: "notifications",
    group: "system",
    name: "Notifications",
    note: "Campaign dry-runs",
    requires: ["POST notifications/campaign/dry-run"],
  },
  {
    key: "analytics",
    group: "system",
    name: "Analytics",
    note: "Where people stop, and what is missing",
    requires: [],
    tabs: [
      {
        key: "journey",
        name: "Where people stop",
        note: "",
        requires: ["GET insights/journey"],
      },
      {
        key: "shortage",
        name: "Where workers are missing",
        note: "",
        requires: ["GET insights/shortage"],
      },
      {
        key: "stops",
        name: "Who stops the subscription",
        note: "",
        requires: ["GET insights/stops"],
      },
      {
        key: "week",
        name: "This week",
        note: "",
        requires: ["GET analytics"],
      },
    ],
  },
  {
    key: "aiUsage",
    group: "system",
    name: "AI usage",
    note: "Calls, estimated cost and daily caps",
    requires: ["GET ai/usage"],
  },
  {
    key: "staff",
    group: "system",
    name: "Staff",
    note: "Invite, change roles and deactivate operators",
    requires: ["GET staff"],
  },
  {
    key: "audit",
    group: "system",
    name: "Audit trail",
    note: "Who changed what",
    requires: ["GET audit-logs"],
  },
];

/** Tabs of a module this role can open. */
export function visibleTabs(
  role: string | null | undefined,
  module: ConsoleModule,
): ReadonlyArray<Gated<string>> {
  return (module.tabs ?? []).filter((tab) => canCallAll(role, tab.requires));
}

/** Sidebar modules for this role: its reads are allowed (and, for tabbed
 * modules, at least one tab is). */
export function visibleModules(
  role: string | null | undefined,
): ConsoleModule[] {
  return CONSOLE_MODULES.filter(
    (module) =>
      canCallAll(role, module.requires) &&
      (!module.tabs || visibleTabs(role, module).length > 0),
  );
}
