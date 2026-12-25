import assert from "node:assert/strict";
import { test } from "node:test";

import {
  type StoredTier,
  formToTier,
  tierToForm,
} from "../../lib/cancellation-policy.ts";
import {
  SETTING_FORMS,
  fieldIsValid,
  fromFormValue,
  toFormValue,
} from "../../lib/setting-forms.ts";

const fee = SETTING_FORMS[0]!.fields;

test("shown values go back to exactly what was stored", () => {
  for (const [index, stored] of [
    [0, 825],
    [1, 1_050],
    [2, 99_999],
  ] as const)
    assert.equal(
      fromFormValue(fee[index]!, toFormValue(fee[index]!, stored)),
      stored,
    );
  assert.equal(toFormValue(fee[0]!, 800), "8");
  const skill = SETTING_FORMS.at(-1)!.fields[0]!;
  assert.equal(fromFormValue(skill, toFormValue(skill, 0.15)), 0.15);
});

test("an empty highest fee means no limit; other fields are needed", () => {
  assert.equal(fromFormValue(fee[2]!, ""), null);
  assert.equal(fieldIsValid(fee[2]!, ""), true);
  assert.equal(fieldIsValid(fee[0]!, ""), false);
});

test("out-of-range and over-precise values are refused", () => {
  assert.equal(fieldIsValid(fee[0]!, "101"), false);
  assert.equal(fieldIsValid(fee[0]!, "7.555"), false);
  assert.equal(fieldIsValid(fee[0]!, "7.55"), true);
  assert.equal(fieldIsValid(fee[0]!, "abc"), false);
});

test("cancellation tiers survive the form unchanged", () => {
  const tiers: StoredTier[] = [
    {
      minHoursBefore: 24,
      customerPenalty: "none",
      workerPenalty: "none",
      refund: "full",
    },
    {
      minHoursBefore: 6,
      customerPenalty: "warning",
      workerPenalty: "reliability_-2",
      refund: "full",
    },
    {
      minHoursBefore: 0,
      customerPenalty: "fee_50pct",
      workerPenalty: "reliability_-10,strike",
      refund: "partial_50",
    },
  ];
  for (const tier of tiers)
    assert.deepEqual(formToTier(tierToForm(tier), tier), tier);
});

test("KAAJ's bKash number is a phone number, or empty for none", () => {
  const number = SETTING_FORMS.find((form) => form.key === "homemade.payment")!
    .fields[0]!;
  assert.equal(fieldIsValid(number, "01700000000"), true);
  assert.equal(fieldIsValid(number, ""), true);
  assert.equal(fieldIsValid(number, "0170000000"), false);
  // The leading zero stays.
  assert.equal(fromFormValue(number, " 01700000000 "), "01700000000");
  assert.equal(fromFormValue(number, ""), "");
});
