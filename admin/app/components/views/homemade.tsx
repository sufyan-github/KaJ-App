"use client";
import { FormEvent, useState } from "react";
import { adminApi, json } from "@/lib/admin-api";
import {
  friendlyAdminError,
  getActiveAdminLocale,
  localizedEntityName,
  tr,
} from "@/lib/admin-i18n";
import {
  type KindQuestion,
  newQuestionId,
  splitList,
} from "@/lib/homemade-form";
import {
  Badge,
  Can,
  DataTable,
  Dialog,
  FilterSelect,
  formatPoisha,
  ListToolbar,
  LoadMore,
  ReasonField,
  State,
  Summary,
  useData,
  usePagedData,
} from "../ui";
import { CategoryOrder } from "./category-order";
import { HideButton, useContentAction } from "./directory";
import { CategoryPicture, IconPicker } from "./icon-picker";

type Kind = {
  id: string;
  slug: string;
  nameEn: string;
  nameBn: string;
  icon: string | null;
  units: string[];
  questions: KindQuestion[];
  isActive: boolean;
  products: number;
};

/** What people can offer as home-made, and what a buyer is asked. */
export function HomemadeKinds() {
  const { data, loading, error, reload } = useData<{ items: Kind[] }>(
    "homemade-kinds",
  );
  const [editing, setEditing] = useState<Kind | "new" | null>(null);
  const [ordering, setOrdering] = useState(false);
  const items = data?.items ?? [];
  const done = async () => {
    setEditing(null);
    setOrdering(false);
    await reload();
  };
  return (
    <State loading={loading} error={error}>
      <div className="toolbar">
        <Summary count={items.length} label="kinds" />
        <Can route="PUT homemade-kinds/order">
          <button className="small-button" onClick={() => setOrdering(true)}>
            {tr("Change order")}
          </button>
        </Can>
        <Can route="POST homemade-kinds">
          <button
            className="primary small-button"
            onClick={() => setEditing("new")}
          >
            {tr("Add kind")}
          </button>
        </Can>
      </div>
      <DataTable
        headers={["Kind", "Units", "Asked with an order", "Products", "Action"]}
      >
        {items.map((item) => {
          const name = localizedEntityName(item.nameEn, item.nameBn);
          return (
            <tr key={item.id}>
              <td>
                <div className="category-name">
                  <CategoryPicture value={item.icon} />
                  <div>
                    <strong>{name}</strong>
                    {!item.isActive && <small>{tr("Hidden in the app")}</small>}
                  </div>
                </div>
              </td>
              <td>{item.units.join(", ")}</td>
              <td>
                {item.questions.length
                  ? item.questions.map((question) => (
                      <small key={question.id}>
                        {getActiveAdminLocale() === "bn"
                          ? question.labelBn
                          : question.labelEn}{" "}
                        {tr(question.required ? "(required)" : "(optional)")}
                      </small>
                    ))
                  : tr("Nothing extra")}
              </td>
              <td>{item.products}</td>
              <td className="actions">
                <Can route="PUT homemade-kinds/:id">
                  <button
                    aria-label={`${tr("Edit")}: ${name}`}
                    onClick={() => setEditing(item)}
                  >
                    {tr("Edit")}
                  </button>
                </Can>
              </td>
            </tr>
          );
        })}
      </DataTable>
      {ordering && (
        <CategoryOrder
          categories={items}
          path="homemade-kinds/order"
          onClose={() => setOrdering(false)}
          onDone={done}
        />
      )}
      {editing && (
        <KindDialog
          kind={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDone={done}
        />
      )}
    </State>
  );
}

function KindDialog({
  kind,
  onClose,
  onDone,
}: {
  kind: Kind | null;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [questions, setQuestions] = useState<
    Array<KindQuestion & { optionText: string }>
  >(() =>
    (kind?.questions ?? []).map((question) => ({
      ...question,
      optionText: question.options.join(", "),
    })),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const change = (
    id: string,
    part: Partial<KindQuestion & { optionText: string }>,
  ) =>
    setQuestions((list) =>
      list.map((item) => (item.id === id ? { ...item, ...part } : item)),
    );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    setBusy(true);
    setError("");
    try {
      await adminApi(
        kind ? `homemade-kinds/${kind.id}` : "homemade-kinds",
        json(kind ? "PUT" : "POST", {
          slug: text("slug"),
          nameEn: text("nameEn"),
          nameBn: text("nameBn"),
          icon: text("icon") || null,
          units: splitList(text("units")),
          questions: questions.map(({ optionText, ...question }) => ({
            ...question,
            options: question.type === "CHOICE" ? splitList(optionText) : [],
          })),
          isActive: form.get("isActive") === "on",
          reason: text("reason"),
        }),
      );
      await onDone();
    } catch (caught) {
      setError(friendlyAdminError(caught));
      setBusy(false);
    }
  }

  return (
    <Dialog title={kind ? "Edit kind" : "Add kind"} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="form-grid">
          <label>
            {tr("Bangla name")}
            <input
              name="nameBn"
              minLength={2}
              maxLength={80}
              defaultValue={kind?.nameBn}
              required
            />
          </label>
          <label>
            {tr("English name")}
            <input
              name="nameEn"
              minLength={2}
              maxLength={80}
              defaultValue={kind?.nameEn}
              required
            />
          </label>
          <label>
            {tr("Slug")}
            <input
              name="slug"
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              maxLength={60}
              defaultValue={kind?.slug}
              readOnly={kind !== null}
              required
            />
          </label>
          <label>
            {tr("Units, with a comma between")}
            <input
              name="units"
              placeholder="পিস, সেট"
              defaultValue={kind?.units.join(", ")}
              required
            />
          </label>
        </div>
        <IconPicker initial={kind?.icon} />
        <fieldset className="question-list">
          <legend>{tr("Asked with every order")}</legend>
          {questions.map((question, index) => (
            <div key={question.id}>
              <label>
                {tr("Question")} {index + 1}
                <input
                  minLength={2}
                  maxLength={80}
                  value={question.labelBn}
                  onChange={(event) =>
                    change(question.id, { labelBn: event.target.value })
                  }
                  required
                />
              </label>
              <label>
                {tr("In English (optional)")}
                <input
                  maxLength={80}
                  value={question.labelEn}
                  onChange={(event) =>
                    change(question.id, { labelEn: event.target.value })
                  }
                />
              </label>
              <label>
                {tr("How it is answered")}
                <select
                  value={question.type}
                  onChange={(event) =>
                    change(question.id, {
                      type: event.target.value as KindQuestion["type"],
                    })
                  }
                >
                  <option value="TEXT">{tr("In a few words")}</option>
                  <option value="CHOICE">{tr("Chosen from a list")}</option>
                </select>
              </label>
              {question.type === "CHOICE" && (
                <label>
                  {tr("The list, with a comma between")}
                  <input
                    placeholder="ছোট, বড়"
                    value={question.optionText}
                    onChange={(event) =>
                      change(question.id, { optionText: event.target.value })
                    }
                    required
                  />
                </label>
              )}
              <div className="question-end">
                <label>
                  <span>
                    <input
                      type="checkbox"
                      checked={question.required}
                      onChange={(event) =>
                        change(question.id, { required: event.target.checked })
                      }
                    />{" "}
                    {tr("Must be answered")}
                  </span>
                </label>
                <button
                  type="button"
                  aria-label={`${tr("Remove question")} ${index + 1}`}
                  onClick={() =>
                    setQuestions((list) =>
                      list.filter((item) => item.id !== question.id),
                    )
                  }
                >
                  {tr("Remove question")}
                </button>
              </div>
            </div>
          ))}
          {questions.length < 6 && (
            <button
              type="button"
              onClick={() =>
                setQuestions((list) => [
                  ...list,
                  {
                    id: newQuestionId(list),
                    labelBn: "",
                    labelEn: "",
                    type: "TEXT",
                    options: [],
                    optionText: "",
                    required: false,
                  },
                ])
              }
            >
              {tr("Add question")}
            </button>
          )}
        </fieldset>
        <div className="check-grid">
          <label>
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={kind?.isActive ?? true}
            />
            {tr("Shown in the app")}
          </label>
        </div>
        <ReasonField />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {tr(busy ? "Applying…" : "Save kind")}
        </button>
      </form>
    </Dialog>
  );
}

type Product = {
  id: string;
  title: string;
  description: string | null;
  kindBn: string;
  kindEn: string;
  icon: string | null;
  areaBn: string;
  areaEn: string;
  sellerName: string;
  pricePoisha: string;
  unit: string;
  orders: number;
  isActive: boolean;
  isHidden: boolean;
  hiddenReason: string | null;
};

/** Everything on offer; staff can hide what does not belong here. */
export function HomemadeProducts() {
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const list = usePagedData<Product>("homemade-products", {
    q: search,
    status,
  });
  const action = useContentAction(list.reload);
  return (
    <>
      <ListToolbar
        search={search}
        onSearch={setSearch}
        placeholder="Search products"
      >
        <FilterSelect
          label="Show"
          value={status}
          options={[
            ["", "All"],
            ["VISIBLE", "Visible"],
            ["HIDDEN", "Hidden"],
          ]}
          onChange={setStatus}
        />
      </ListToolbar>
      <State loading={list.loading} error={list.error}>
        <DataTable
          headers={["Product", "Seller", "Price", "Orders", "Status", "Action"]}
          empty={!list.items.length}
        >
          {list.items.map((item) => (
            <tr key={item.id}>
              <td>
                <div className="category-name">
                  <CategoryPicture value={item.icon} />
                  <div>
                    <strong>{item.title}</strong>
                    <small>
                      {localizedEntityName(item.kindEn, item.kindBn)}
                      {" \u00B7 "}
                      {localizedEntityName(item.areaEn, item.areaBn)}
                    </small>
                    {item.description && <small>{item.description}</small>}
                  </div>
                </div>
              </td>
              <td>{item.sellerName || tr("Unknown")}</td>
              <td>
                {formatPoisha(item.pricePoisha)} / {item.unit}
              </td>
              <td>{item.orders}</td>
              <td>
                <Badge
                  value={
                    item.isHidden
                      ? "HIDDEN"
                      : item.isActive
                        ? "VISIBLE"
                        : "PAUSED"
                  }
                />
                {item.hiddenReason && <small>{item.hiddenReason}</small>}
              </td>
              <td className="actions">
                <HideButton
                  hidden={item.isHidden}
                  onClick={() =>
                    action.open({
                      type: "HOMEMADE_PRODUCT",
                      id: item.id,
                      title: item.title,
                      hidden: item.isHidden,
                    })
                  }
                />
              </td>
            </tr>
          ))}
        </DataTable>
        <LoadMore
          hasMore={list.hasMore}
          loading={list.loadingMore}
          shown={list.items.length}
          onClick={() => void list.loadMore()}
        />
      </State>
      {action.dialog}
    </>
  );
}
