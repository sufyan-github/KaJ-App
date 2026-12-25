"use client";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  DotsSixVerticalIcon,
} from "@phosphor-icons/react";
import { FormEvent, useState } from "react";
import { adminApi, json } from "@/lib/admin-api";
import { friendlyAdminError, localizedEntityName, tr } from "@/lib/admin-i18n";
import { moveItem } from "@/lib/move-item";
import { Dialog, ReasonField } from "../ui";
import { CategoryPicture } from "./icon-picker";

type OrderItem = {
  id: string;
  nameEn: string;
  nameBn: string;
  icon?: string | null;
  isActive: boolean;
};

/**
 * Put a list in the order the app shows it: drag, or arrows. `path` takes
 * all the ids in their new order.
 */
export function CategoryOrder({
  categories,
  path = "categories/order",
  onClose,
  onDone,
}: {
  /** In the order they are in now. */
  categories: OrderItem[];
  path?: string;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [items, setItems] = useState(categories);
  const [dragged, setDragged] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function move(from: number, to: number) {
    setItems((list) => moveItem(list, from, to));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason"));
    setBusy(true);
    setError("");
    try {
      await adminApi(
        path,
        json("PUT", { ids: items.map((item) => item.id), reason }),
      );
      await onDone();
    } catch (caught) {
      setError(friendlyAdminError(caught));
      setBusy(false);
    }
  }

  return (
    <Dialog title="Order in the app" onClose={onClose}>
      <form onSubmit={save}>
        <p>
          {tr("Drag a row, or use the arrows. The first one is shown first.")}
        </p>
        <ol className="order-list">
          {items.map((item, index) => {
            const name = localizedEntityName(item.nameEn, item.nameBn);
            return (
              <li
                key={item.id}
                draggable
                className={dragged === item.id ? "dragged" : ""}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", item.id);
                  setDragged(item.id);
                }}
                onDragOver={(event) => {
                  if (!dragged) return;
                  event.preventDefault();
                  const from = items.findIndex((row) => row.id === dragged);
                  if (from !== index) move(from, index);
                }}
                onDrop={(event) => event.preventDefault()}
                onDragEnd={() => setDragged(null)}
              >
                <DotsSixVerticalIcon size={22} aria-hidden />
                <CategoryPicture value={item.icon} />
                <span>
                  {name}
                  {!item.isActive && <small> {tr("Hidden in the app")}</small>}
                </span>
                <button
                  type="button"
                  aria-label={`${tr("Move up")}: ${name}`}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  <ArrowUpIcon size={18} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`${tr("Move down")}: ${name}`}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  <ArrowDownIcon size={18} aria-hidden />
                </button>
              </li>
            );
          })}
        </ol>
        <ReasonField />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {tr("Save order")}
        </button>
      </form>
    </Dialog>
  );
}
