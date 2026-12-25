"use client";
import { useState } from "react";
import { getActiveAdminLocale, tr } from "@/lib/admin-i18n";
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryIconValue,
  categoryPicture,
} from "@/lib/category-icons";

/** The picture of a kind of work, as the app draws it. */
export function CategoryPicture({ value }: { value?: string | null }) {
  const { icon: Picture, hex } = categoryPicture(value);
  return (
    <span className="category-picture" style={{ background: `${hex}22` }}>
      <Picture size={26} color={hex} aria-hidden />
    </span>
  );
}

/** Choose the picture and its colour by looking, instead of typing a name. */
export function IconPicker({ initial }: { initial?: string | null }) {
  const bangla = getActiveAdminLocale() === "bn";
  const start = categoryPicture(initial);
  const [key, setKey] = useState(start.key);
  const [color, setColor] = useState(start.color);
  // An icon this list does not know stays as it is until another is chosen.
  const [chosen, setChosen] = useState(!initial);
  const value = chosen ? categoryIconValue(key, color) : initial!;
  return (
    <fieldset className="icon-picker">
      <legend>{tr("Picture in the app")}</legend>
      <input type="hidden" name="icon" value={value} />
      <div className="icon-options">
        {CATEGORY_ICONS.map(({ key: option, icon: Picture, ...item }) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === key}
            aria-label={bangla ? item.bn : item.en}
            title={bangla ? item.bn : item.en}
            onClick={() => {
              setKey(option);
              setColor(item.color);
              setChosen(true);
            }}
          >
            <Picture
              size={24}
              color={CATEGORY_COLORS[option === key ? color : item.color]!.hex}
              aria-hidden
            />
            <span>{bangla ? item.bn : item.en}</span>
          </button>
        ))}
      </div>
      <div className="color-options">
        <CategoryPicture value={value} />
        {Object.entries(CATEGORY_COLORS).map(([option, item]) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === color}
            aria-label={bangla ? item.bn : item.en}
            title={bangla ? item.bn : item.en}
            style={{ background: item.hex }}
            onClick={() => {
              setColor(option);
              setChosen(true);
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}
