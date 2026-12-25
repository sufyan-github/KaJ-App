import assert from "node:assert/strict";
import { test } from "node:test";
import { newQuestionId, splitList } from "../../lib/homemade-form.ts";

test("a typed list becomes its parts", () => {
  assert.deepEqual(splitList(" পিস, সেট ,,পিস\nকেজি"), ["পিস", "সেট", "কেজি"]);
  assert.deepEqual(splitList("  "), []);
});

test("a new question never takes the id of another", () => {
  assert.equal(newQuestionId([]), "q1");
  assert.equal(newQuestionId([{ id: "size" }]), "q2");
  assert.equal(newQuestionId([{ id: "q3" }, { id: "q1" }]), "q4");
});
