"use client";
import { FormEvent, useState } from "react";
import { adminApi, json } from "@/lib/admin-api";
import { friendlyAdminError, localizedEntityName, tr } from "@/lib/admin-i18n";
import { Dialog, ReasonField } from "../ui";

export type CategoryItem = {
  id: string;
  parentId?: string | null;
  slug: string;
  nameEn: string;
  nameBn: string;
  icon?: string | null;
  sortOrder: number;
  isActive: boolean;
  requiresManualApproval: boolean;
  minAge: number;
  requiresCertificate: boolean;
  requiresIdentity: boolean;
  requiresPosterIdentity: boolean;
  requiresReferences: number;
  requiresLicence: boolean;
  safetyNotice?: string | null;
  unsafeForStudents: boolean;
};

const CHECKS = [
  ["isActive", "Shown in the app"],
  ["requiresManualApproval", "Jobs need manual approval"],
  ["requiresIdentity", "Worker needs a verified identity"],
  ["requiresPosterIdentity", "Customer needs a verified identity"],
  ["requiresCertificate", "Worker needs a certificate"],
  ["requiresLicence", "Worker needs a licence"],
  ["unsafeForStudents", "Not for students"],
] as const;

/** Create or edit a kind of work. The whole document is sent. */
export function CategoryDialog({
  category,
  categories,
  onClose,
  onDone,
}: {
  category: CategoryItem | null;
  categories: CategoryItem[];
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    setBusy(true);
    setError("");
    try {
      await adminApi(
        category ? `categories/${category.id}` : "categories",
        json(category ? "PUT" : "POST", {
          parentId: text("parentId") || undefined,
          slug: text("slug"),
          nameEn: text("nameEn"),
          nameBn: text("nameBn"),
          icon: text("icon") || null,
          sortOrder: Number(form.get("sortOrder")),
          minAge: Number(form.get("minAge")),
          requiresReferences: Number(form.get("requiresReferences")),
          safetyNotice: text("safetyNotice") || null,
          ...Object.fromEntries(
            CHECKS.map(([key]) => [key, form.get(key) === "on"]),
          ),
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
    <Dialog
      title={category ? "Edit category" : "Add category"}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          <label>
            {tr("English name")}
            <input
              name="nameEn"
              minLength={2}
              defaultValue={category?.nameEn}
              required
            />
          </label>
          <label>
            {tr("Bangla name")}
            <input
              name="nameBn"
              minLength={2}
              defaultValue={category?.nameBn}
              required
            />
          </label>
          <label>
            {tr("Slug")}
            <input
              name="slug"
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              defaultValue={category?.slug}
              // The app and old links know a category by its slug.
              readOnly={category !== null}
              required
            />
          </label>
          <label>
            {tr("Parent category")}
            <select name="parentId" defaultValue={category?.parentId ?? ""}>
              <option value="">{tr("None")}</option>
              {categories
                .filter((item) => !item.parentId && item.id !== category?.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {localizedEntityName(item.nameEn, item.nameBn)}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {tr("Icon name")}
            <input name="icon" defaultValue={category?.icon ?? ""} />
          </label>
          <label>
            {tr("Order in the list")}
            <input
              name="sortOrder"
              type="number"
              min="0"
              defaultValue={category?.sortOrder ?? 0}
              required
            />
          </label>
          <label>
            {tr("Minimum age")}
            <input
              name="minAge"
              type="number"
              min="16"
              defaultValue={category?.minAge ?? 18}
              required
            />
          </label>
          <label>
            {tr("References needed")}
            <input
              name="requiresReferences"
              type="number"
              min="0"
              defaultValue={category?.requiresReferences ?? 0}
              required
            />
          </label>
        </div>
        <label>
          {tr("Safety notice (optional)")}
          <textarea
            name="safetyNotice"
            defaultValue={category?.safetyNotice ?? ""}
          />
        </label>
        <div className="check-grid">
          {CHECKS.map(([key, label]) => (
            <label key={key}>
              <input
                type="checkbox"
                name={key}
                defaultChecked={category ? category[key] : key === "isActive"}
              />
              {tr(label)}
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
          {tr(busy ? "Applying…" : "Save category")}
        </button>
      </form>
    </Dialog>
  );
}
