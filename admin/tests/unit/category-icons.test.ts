import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryIconValue,
  categoryPicture,
} from "../../lib/category-icons.ts";

test("every picture has its own key and a known colour", () => {
  assert.equal(
    new Set(CATEGORY_ICONS.map((item) => item.key)).size,
    CATEGORY_ICONS.length,
  );
  for (const item of CATEGORY_ICONS)
    assert.ok(CATEGORY_COLORS[item.color], item.key);
});

test("a choice is stored and read back; anything unknown is a briefcase", () => {
  assert.equal(categoryIconValue("camera", "pink"), "camera");
  assert.equal(categoryIconValue("camera", "blue"), "camera:blue");
  assert.equal(categoryPicture("camera:blue").color, "blue");
  assert.equal(categoryPicture("camera:nothing").color, "pink");
  assert.equal(categoryPicture("nothing").key, "work");
  assert.equal(categoryPicture(null).key, "work");
});
