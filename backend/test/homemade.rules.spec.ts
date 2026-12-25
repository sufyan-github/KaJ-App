import {
  checkAnswers,
  dhakaMonth,
  isComingDay,
  KindQuestion,
  kindQuestions,
  orderActions,
} from "../src/modules/homemade/homemade.rules";

const now = new Date("2026-12-26T06:00:00Z");
const order = (status: string, extra = {}) => ({
  status: status as never,
  readyAt: null,
  reviewed: false,
  ...extra,
});

describe("home-made order rules", () => {
  it("says what each side may do", () => {
    const both = (status: string, extra = {}) => [
      orderActions(order(status, extra), "BUYER", now),
      orderActions(order(status, extra), "SELLER", now),
    ];
    expect(both("REQUESTED")).toEqual([["CANCEL"], ["OFFER", "DECLINE"]]);
    expect(both("OFFERED")).toEqual([
      ["AGREE", "CANCEL"],
      ["OFFER", "CANCEL"],
    ]);
    expect(both("CONFIRMED")).toEqual([
      ["RECEIVED", "CANCEL"],
      ["READY", "CANCEL"],
    ]);
    expect(both("RECEIVED")).toEqual([["REVIEW"], []]);
    expect(both("RECEIVED", { reviewed: true })).toEqual([[], []]);
    expect(both("CANCELLED")).toEqual([[], []]);
    expect(both("DECLINED")).toEqual([[], []]);
  });

  it("lets the seller close an order only after three silent days", () => {
    const ready = (at: string) =>
      orderActions(order("READY", { readyAt: new Date(at) }), "SELLER", now);
    expect(ready("2026-12-23T06:00:01Z")).toEqual(["CANCEL"]);
    expect(ready("2026-12-23T06:00:00Z")).toEqual(["HANDED_OVER", "CANCEL"]);
  });

  const size: KindQuestion = {
    id: "size",
    labelBn: "কোন সাইজ?",
    labelEn: "Which size?",
    type: "CHOICE",
    options: ["ছোট", "বড়"],
    required: true,
  };

  it("keeps the answers with the words of the question", () => {
    expect(
      checkAnswers([size, { ...size, id: "extra", required: false }], {
        size: " বড় ",
        unknown: "x",
      }),
    ).toEqual({
      answers: [{ labelBn: "কোন সাইজ?", labelEn: "Which size?", value: "বড়" }],
    });
    expect(checkAnswers([size], {})).toEqual({ invalid: "size" });
    expect(checkAnswers([size], { size: "মাঝারি" })).toEqual({
      invalid: "size",
    });
  });

  it("leaves out stored questions it cannot read", () => {
    expect(kindQuestions("nonsense")).toEqual([]);
    expect(
      kindQuestions([
        null,
        { id: "a" },
        { id: "b", labelBn: "কী?", type: "CHOICE", options: [] },
      ]),
    ).toEqual([
      {
        id: "b",
        labelBn: "কী?",
        labelEn: "কী?",
        type: "TEXT",
        options: [],
        required: false,
      },
    ]);
  });

  it("reads days and months as in Bangladesh", () => {
    // 01:00 on 1 January in Dhaka is still December in UTC.
    const newYear = new Date("2026-12-31T19:00:00Z");
    expect(dhakaMonth(newYear)).toEqual({
      gte: new Date("2026-12-31T18:00:00Z"),
      lt: new Date("2027-01-31T18:00:00Z"),
    });
    expect(isComingDay("2026-12-31", newYear, 10)).toBe(false);
    expect(isComingDay("2027-01-01", newYear, 10)).toBe(true);
    expect(isComingDay("2027-01-12", newYear, 10)).toBe(false);
    expect(isComingDay("2027-02-30", newYear, 100)).toBe(false);
  });
});
