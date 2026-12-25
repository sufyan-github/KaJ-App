import {
  advanceAfterCancel,
  advanceOf,
  checkAnswers,
  dhakaMonth,
  isComingDay,
  KindQuestion,
  kindQuestions,
  orderActions,
  paymentConfig,
} from "../src/modules/homemade/homemade.rules";

const now = new Date("2026-12-26T06:00:00Z");
const order = (status: string, extra = {}) => ({
  status: status as never,
  reviewed: false,
  hasAdvance: false,
  started: false,
  handedOver: false,
  hasProblem: false,
  canPay: false,
  canPayRest: false,
  ...extra,
});

describe("home-made order rules", () => {
  it("says what each side may do", () => {
    const both = (status: string, extra = {}) => [
      orderActions(order(status, extra), "BUYER"),
      orderActions(order(status, extra), "SELLER"),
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

  it("after the hand-over only the buyer, or KAAJ, ends an order", () => {
    const both = (extra = {}) => [
      orderActions(order("READY", extra), "BUYER"),
      orderActions(order("READY", extra), "SELLER"),
    ];
    expect(both()).toEqual([
      ["RECEIVED", "CANCEL"],
      ["HAND_OVER", "CANCEL"],
    ]);
    expect(both({ handedOver: true })).toEqual([["RECEIVED", "PROBLEM"], []]);
    expect(both({ handedOver: true, hasProblem: true })).toEqual([
      ["RECEIVED"],
      [],
    ]);
  });

  it("asks for the advance only while KAAJ takes payments", () => {
    expect(orderActions(order("AGREED"), "BUYER")).toEqual(["CANCEL"]);
    expect(orderActions(order("AGREED", { canPay: true }), "BUYER")).toEqual([
      "PAY_ADVANCE",
      "CANCEL",
    ]);
    expect(orderActions(order("AGREED", { canPay: true }), "SELLER")).toEqual([
      "CANCEL",
    ]);
    const paid = { hasAdvance: true, canPay: true };
    expect(orderActions(order("CONFIRMED", paid), "SELLER")[0]).toBe("START");
    expect(
      orderActions(order("CONFIRMED", { ...paid, started: true }), "SELLER"),
    ).toEqual(["READY", "CANCEL"]);
  });

  it("rounds an advance down to whole taka", () => {
    expect(advanceOf(380000n, 10)).toBe(38000n);
    expect(advanceOf(99900n, 10)).toBe(9900n);
    expect(advanceOf(380000n, 0)).toBe(0n);
    expect(advanceOf(900n, 10)).toBe(0n);
  });

  it("gives the seller the advance only if the buyer leaves after the start", () => {
    const whose = (extra = {}) =>
      advanceAfterCancel({
        by: "BUYER",
        started: true,
        isReady: false,
        readyBy: "2027-01-10",
        today: "2027-01-10",
        ...extra,
      });
    expect(whose()).toBe("SELLER");
    expect(whose({ started: false })).toBe("BUYER");
    expect(whose({ by: "SELLER" })).toBe("BUYER");
    expect(whose({ by: null })).toBe("BUYER");
    // The seller is a day late.
    expect(whose({ today: "2027-01-11" })).toBe("BUYER");
    // Ready in time, the buyer never came.
    expect(whose({ today: "2027-01-11", isReady: true })).toBe("SELLER");
  });

  it("reads broken payment settings as switched off", () => {
    expect(paymentConfig(null)).toEqual({
      bkashNumber: "",
      maxAdvancePercent: 10,
      sendFeeTaka: 0,
    });
    expect(paymentConfig({ maxAdvancePercent: 500 }).maxAdvancePercent).toBe(
      100,
    );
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
