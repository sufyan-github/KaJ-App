import assert from "node:assert/strict";
import { test } from "node:test";
import { moveItem } from "../../lib/move-item.ts";

test("moves an item up, down, and nowhere", () => {
  const list = ["a", "b", "c", "d"];
  assert.deepEqual(moveItem(list, 3, 0), ["d", "a", "b", "c"]);
  assert.deepEqual(moveItem(list, 0, 2), ["b", "c", "a", "d"]);
  assert.deepEqual(moveItem(list, 1, 9), list);
  assert.deepEqual(moveItem(list, -1, 1), list);
  assert.deepEqual(list, ["a", "b", "c", "d"]);
});
