"use client";
import { FormEvent, useEffect, useState } from "react";
import { adminApi, json } from "@/lib/admin-api";
import { friendlyAdminError, localizedEntityName, tr } from "@/lib/admin-i18n";
import type { AdminRoute } from "@/lib/permissions";
import { Can, Dialog, ReasonField, State, humanize, useData } from "../ui";

type Named = { id: string; nameEn: string; nameBn: string; type?: string };
type Lists = {
  categories: Named[];
  /** The KAAJ team's own groups. */
  groups: Named[];
  locations: Named[];
  sectors: Named[];
  skills: Array<Named & { categoryId: string }>;
};
type Values = (name: string) => string;
type Field = {
  name: string;
  label: string;
  type?: "text" | "area" | "number" | "money" | "time" | "url";
  /** Fixed values, or one of the lists the server keeps. */
  options?: readonly string[] | keyof Lists;
  optional?: boolean;
  min?: number;
  max?: number;
  initial?: string | number;
  /** Shown only while another field has one of these values. */
  when?: [string, readonly string[]];
};
type Kind = {
  route: AdminRoute;
  button: string;
  title: string;
  needs: ReadonlyArray<keyof Lists>;
  fields: readonly Field[];
  body: (value: Values) => Record<string, unknown>;
};

const iso = (local: string) => new Date(local).toISOString();
const poisha = (taka: string) => String(Math.round(Number(taka) * 100));
const HOUR = 3_600_000;

const text = (label: string, min: number, max: number): Field => ({
  name: "title",
  label,
  min,
  max,
});
const about = (min: number, max: number, optional = false): Field => ({
  name: "description",
  label: "Details",
  type: "area",
  min,
  max,
  optional,
});
const category: Field = {
  name: "categoryId",
  label: "Category",
  options: "categories",
};
const area: Field = {
  name: "locationId",
  label: "Location",
  options: "locations",
};
const starts: Field = { name: "startsAt", label: "Starts at", type: "time" };

/** What the console can add. The limits are the app's own. */
const KINDS = {
  job: {
    route: "POST jobs",
    button: "Add job",
    title: "Post a job as KAAJ team",
    needs: ["categories", "locations", "skills"],
    fields: [
      text("Job title", 5, 80),
      about(20, 3_000),
      category,
      {
        name: "skillId",
        label: "Skill (optional)",
        options: "skills",
        optional: true,
      },
      area,
      {
        name: "jobType",
        label: "Job type",
        options: [
          "ONE_TIME",
          "HOURLY",
          "DAILY",
          "WEEKLY",
          "MONTHLY_PART_TIME",
          "FULL_TIME",
          "PROJECT",
        ],
      },
      {
        name: "paymentModel",
        label: "Payment type",
        options: ["FIXED", "HOURLY", "DAILY", "MONTHLY", "NEGOTIABLE"],
      },
      { name: "budget", label: "Budget (BDT)", type: "money", min: 1 },
      starts,
      {
        name: "hours",
        label: "How many hours",
        type: "number",
        min: 1,
        max: 24,
        initial: 4,
      },
    ],
    body: (value) => ({
      title: value("title"),
      description: value("description"),
      categoryId: value("categoryId"),
      skillIds: value("skillId") ? [value("skillId")] : [],
      locationId: value("locationId"),
      jobType: value("jobType"),
      paymentModel: value("paymentModel"),
      budgetMinPoisha: poisha(value("budget")),
      budgetMaxPoisha: poisha(value("budget")),
      startsAt: iso(value("startsAt")),
      endsAt: new Date(
        new Date(value("startsAt")).getTime() + Number(value("hours")) * HOUR,
      ).toISOString(),
    }),
  },
  learning: {
    route: "POST learning-opportunities",
    button: "Add learning",
    title: "Add a learning opportunity",
    needs: ["categories", "locations"],
    fields: [
      {
        name: "opportunityType",
        label: "Type",
        options: ["TRAINING", "APPRENTICESHIP"],
      },
      text("Title", 5, 80),
      about(20, 3_000),
      category,
      area,
      {
        name: "participantTerms",
        label: "Fee or stipend",
        options: ["FREE", "PAID_BY_PARTICIPANT", "STIPEND", "UNPAID"],
      },
      {
        name: "amount",
        label: "Amount (BDT)",
        type: "money",
        min: 1,
        when: ["participantTerms", ["PAID_BY_PARTICIPANT", "STIPEND"]],
      },
      {
        name: "seats",
        label: "Seats",
        type: "number",
        min: 1,
        max: 100,
        initial: 10,
      },
      starts,
      { name: "endsAt", label: "Ends at", type: "time" },
    ],
    body: (value) => ({
      opportunityType: value("opportunityType"),
      title: value("title"),
      description: value("description"),
      categoryId: value("categoryId"),
      locationId: value("locationId"),
      skillIds: [],
      participantTerms: value("participantTerms"),
      ...(value("participantTerms") === "PAID_BY_PARTICIPANT"
        ? { participantFeePoisha: poisha(value("amount")) }
        : {}),
      ...(value("participantTerms") === "STIPEND"
        ? { stipendPoisha: poisha(value("amount")) }
        : {}),
      seats: Number(value("seats")),
      startsAt: iso(value("startsAt")),
      endsAt: iso(value("endsAt")),
    }),
  },
  business: {
    route: "POST businesses",
    button: "Add business",
    title: "Add a business",
    needs: ["sectors", "locations"],
    fields: [
      { ...text("Business name", 2, 120), name: "name" },
      about(20, 2_000),
      { ...category, label: "Sector", options: "sectors" },
      area,
      {
        name: "stage",
        label: "Business stage",
        options: ["REGISTERED", "INFORMAL"],
      },
    ],
    body: (value) => ({
      name: value("name"),
      description: value("description"),
      categoryId: value("categoryId"),
      locationId: value("locationId"),
      stage: value("stage"),
      isPublic: true,
    }),
  },
  group: {
    route: "POST community/groups",
    button: "Add group",
    title: "Add a community group",
    needs: ["categories", "locations"],
    fields: [
      { ...text("Group name", 3, 80), name: "name" },
      about(0, 1_000, true),
      { ...category, optional: true },
      { ...area, optional: true },
    ],
    body: (value) => ({
      name: value("name"),
      description: value("description") || undefined,
      categoryId: value("categoryId") || undefined,
      locationId: value("locationId") || undefined,
    }),
  },
  session: {
    route: "POST sessions",
    button: "Add event",
    title: "Add an event or workshop",
    needs: ["groups", "locations"],
    fields: [
      // People see an event inside its group.
      { name: "groupId", label: "KAAJ team group", options: "groups" },
      {
        name: "kind",
        label: "Type",
        options: ["EVENT", "WORKSHOP", "GROUP_DISCUSSION"],
      },
      text("Title", 3, 120),
      about(0, 2_000, true),
      { name: "mode", label: "Where", options: ["IN_PERSON", "ONLINE"] },
      { ...area, when: ["mode", ["IN_PERSON"]] },
      {
        name: "onlineLink",
        label: "Online link (https)",
        type: "url",
        when: ["mode", ["ONLINE"]],
      },
      starts,
      {
        name: "minutes",
        label: "Length in minutes",
        type: "number",
        min: 15,
        max: 720,
        initial: 60,
      },
      {
        name: "capacity",
        label: "Seats",
        type: "number",
        min: 1,
        max: 1_000,
        initial: 30,
      },
      { name: "priceModel", label: "Ticket", options: ["FREE", "CASH"] },
      {
        name: "amount",
        label: "Ticket price (BDT)",
        type: "money",
        min: 1,
        when: ["priceModel", ["CASH"]],
      },
    ],
    body: (value) => ({
      groupId: value("groupId"),
      kind: value("kind"),
      title: value("title"),
      description: value("description") || undefined,
      mode: value("mode"),
      ...(value("mode") === "ONLINE"
        ? { onlineLink: value("onlineLink") }
        : { locationId: value("locationId") }),
      startsAt: iso(value("startsAt")),
      durationMinutes: Number(value("minutes")),
      capacity: Number(value("capacity")),
      priceModel: value("priceModel"),
      ...(value("priceModel") === "CASH"
        ? { pricePoisha: poisha(value("amount")) }
        : {}),
    }),
  },
} satisfies Record<string, Kind>;

/** The "Add …" button of a list, for roles that may add. */
export function AddContent({
  kind,
  onDone,
}: {
  kind: keyof typeof KINDS;
  onDone: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const spec: Kind = KINDS[kind];
  return (
    <Can route={spec.route}>
      <button
        type="button"
        className="primary small-button"
        onClick={() => setOpen(true)}
      >
        {tr(spec.button)}
      </button>
      {open && (
        <AddDialog
          spec={spec}
          onClose={() => setOpen(false)}
          onDone={async () => {
            setOpen(false);
            await onDone();
          }}
        />
      )}
    </Can>
  );
}

type DialogProps = {
  spec: Kind;
  onClose: () => void;
  onDone: () => Promise<void>;
};

function AddDialog(props: DialogProps) {
  const { spec } = props;
  const [lists, setLists] = useState<Partial<Lists>>({});
  const missing = spec.needs.find((name) => !lists[name]);
  return (
    <Dialog title={spec.title} onClose={props.onClose}>
      {missing ? (
        <LoadList
          key={missing}
          name={missing}
          onLoaded={(items) => setLists({ ...lists, [missing]: items })}
        />
      ) : (
        <AddForm {...props} lists={lists as Lists} />
      )}
    </Dialog>
  );
}

const LIST_PATHS: Record<keyof Lists, string> = {
  categories: "categories",
  groups: "community/groups?official=true&status=ACTIVE&limit=100",
  locations: "locations",
  sectors: "business-categories",
  skills: "skills",
};

function LoadList({
  name,
  onLoaded,
}: {
  name: keyof Lists;
  onLoaded: (items: Named[]) => void;
}) {
  const { data, error } = useData<{
    items: Array<Named & { isActive?: boolean; name?: string }>;
  }>(LIST_PATHS[name]);
  useEffect(() => {
    // Only what the app still offers can be chosen.
    if (data)
      onLoaded(
        data.items
          .filter((item) => item.isActive !== false)
          // A group has one name, as its founder wrote it.
          .map((item) =>
            item.name === undefined
              ? item
              : { ...item, nameEn: item.name, nameBn: item.name },
          ),
      );
    // Once per loaded list; `onLoaded` is new on every render.
  }, [data]);
  return (
    <State loading={!error} error={error}>
      {null}
    </State>
  );
}

function AddForm({ spec, lists, onDone }: DialogProps & { lists: Lists }) {
  const first = (field: Field) =>
    field.initial !== undefined
      ? String(field.initial)
      : Array.isArray(field.options)
        ? field.options[0]!
        : "";
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(spec.fields.map((field) => [field.name, first(field)])),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason"));
    setBusy(true);
    setError("");
    try {
      await adminApi(
        spec.route.replace("POST ", ""),
        json("POST", {
          ...spec.body((name) => (values[name] ?? "").trim()),
          reason: reason.trim(),
        }),
      );
      await onDone();
    } catch (caught) {
      setError(friendlyAdminError(caught));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <p className="muted">
        {tr(
          "It goes live in the app at once, in the name of KAAJ team. Applications come to this admin.",
        )}
      </p>
      {spec.needs.includes("groups") && lists.groups.length === 0 && (
        <p className="error" role="alert">
          {tr("Add a KAAJ team group first: people see events inside a group.")}
        </p>
      )}
      <div className="form-grid">
        {spec.fields
          .filter(
            ({ when }) => !when || when[1].includes(values[when[0]] ?? ""),
          )
          .map((field) => (
            <label
              key={field.name}
              className={
                field.type === "area" || ["title", "name"].includes(field.name)
                  ? "wide-field"
                  : undefined
              }
            >
              {tr(field.label)}
              <Control
                field={field}
                value={values[field.name] ?? ""}
                choices={choices(field, lists, values)}
                onChange={(next) =>
                  setValues((current) => ({
                    ...current,
                    [field.name]: next,
                    // A skill belongs to one category.
                    ...(field.name === "categoryId" ? { skillId: "" } : {}),
                  }))
                }
              />
            </label>
          ))}
      </div>
      <ReasonField />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {tr(busy ? "Applying…" : "Publish now")}
      </button>
    </form>
  );
}

function choices(
  field: Field,
  lists: Lists,
  values: Record<string, string>,
): Array<[string, string]> | null {
  if (!field.options) return null;
  if (typeof field.options !== "string")
    return field.options.map((value) => [value, humanize(value)]);
  const items: Named[] =
    field.options === "skills"
      ? lists.skills.filter((skill) => skill.categoryId === values.categoryId)
      : lists[field.options];
  return [
    ["", tr("Choose")],
    ...items.map(
      (item) =>
        [
          item.id,
          // A thana and an area in it can share a name.
          localizedEntityName(item.nameEn, item.nameBn) +
            (item.type && item.type !== "AREA"
              ? ` (${humanize(item.type)})`
              : ""),
        ] as [string, string],
    ),
  ];
}

function Control({
  field,
  value,
  choices: options,
  onChange,
}: {
  field: Field;
  value: string;
  choices: Array<[string, string]> | null;
  onChange: (value: string) => void;
}) {
  const common = {
    name: field.name,
    value,
    required: !field.optional,
    onChange: (event: { target: { value: string } }) =>
      onChange(event.target.value),
  };
  if (options)
    return (
      <select {...common}>
        {options.map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
    );
  if (field.type === "area")
    return <textarea {...common} minLength={field.min} maxLength={field.max} />;
  if (field.type === "number" || field.type === "money")
    return (
      <input
        {...common}
        type="number"
        min={field.min}
        max={field.max}
        step={field.type === "money" ? "0.01" : "1"}
      />
    );
  if (field.type === "time") return <input {...common} type="datetime-local" />;
  return (
    <input
      {...common}
      type={field.type === "url" ? "url" : "text"}
      pattern={field.type === "url" ? "https://.*" : undefined}
      minLength={field.min}
      maxLength={field.max}
    />
  );
}
