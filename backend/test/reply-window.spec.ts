import { isNight, replyDeadline } from "../src/modules/jobs/reply-window";
import { callName } from "../src/modules/users/call-name";
import {
  clockText,
  whenText,
  WORK_TEXTS,
} from "../src/modules/notifications/work-texts";

/** A Bangladesh time on 5 January 2027 (a Tuesday), or `day`. */
const bd = (time: string, day = "05") =>
  new Date(`2027-01-${day}T${time}+06:00`);

describe("the time to answer", () => {
  it("counts two hours in the daytime", () =>
    expect(replyDeadline(bd("16:20:00"), 120)).toEqual(bd("18:20:00")));
  it("stops at ten at night and goes on at eight", () => {
    expect(replyDeadline(bd("21:00:00"), 120)).toEqual(bd("09:00:00", "06"));
    expect(replyDeadline(bd("23:30:00"), 120)).toEqual(bd("10:00:00", "06"));
    expect(replyDeadline(bd("03:00:00"), 120)).toEqual(bd("10:00:00"));
  });
  it("never passes the start of the work", () =>
    expect(replyDeadline(bd("16:00:00"), 120, bd("17:00:00"))).toEqual(
      bd("17:00:00"),
    ));
  it("knows the night", () =>
    expect(
      ["07:59:00", "08:00:00", "21:59:00", "22:00:00"].map((t) =>
        isNight(bd(t)),
      ),
    ).toEqual([true, false, false, true]));
});

describe("what people are told", () => {
  it("calls people by their name and not by a title", () =>
    expect(
      [
        "Mst. Rahima Khatun",
        "মোঃ কামাল হোসেন",
        "Md Abu Sufyan",
        "Kamal",
        "Md.",
        "",
        null,
      ].map(callName),
    ).toEqual(["Rahima", "কামাল", "Abu", "Kamal", "Md.", "", ""]));
  it("says the time as people do", () =>
    expect(
      ["00:30", "05:00", "09:00", "12:00", "16:00", "18:00", "21:15"].map((t) =>
        clockText(bd(`${t}:00`).toISOString(), "bn"),
      ),
    ).toEqual([
      "রাত ১২টা ৩০ মিনিট",
      "ভোর ৫টা",
      "সকাল ৯টা",
      "দুপুর ১২টা",
      "বিকেল ৪টা",
      "সন্ধ্যা ৬টা",
      "রাত ৯টা ১৫ মিনিট",
    ]));
  const p = {
    name: "রহিমা",
    jobTitle: "লাইট-ফ্যান মোবাইলে চালানো",
    pricePoisha: "150000",
    startsAt: bd("18:00:00").toISOString(),
    replyBy: bd("18:30:00").toISOString(),
    areaBn: "তালাইমারী",
    areaEn: "Talaimari",
  };
  it("writes the whole request out", () => {
    expect(WORK_TEXTS["work.asked.title"]!.bn(p)).toBe(
      "রহিমা আপনাকে একটা কাজে ডাকছেন",
    );
    expect(WORK_TEXTS["work.asked.body"]!.bn(p)).toBe(
      "কাজ: লাইট-ফ্যান মোবাইলে চালানো\nপাবেন: ১,৫০০ টাকা\nকবে: মঙ্গলবার, ৫ জানুয়ারি, সন্ধ্যা ৬টা\nকোথায়: তালাইমারী\nকরতে চাইলে “কাজটা করব” চাপুন। মঙ্গলবার, ৫ জানুয়ারি, সন্ধ্যা ৬টা ৩০ মিনিটের মধ্যে জানান।",
    );
    expect(WORK_TEXTS["work.soon.worker.title"]!.bn(p)).toBe(
      "আজ সন্ধ্যা ৬টায় আপনার কাজ আছে",
    );
  });
  it("says weekly work and deadlines", () => {
    expect(whenText({ ...p, daysPerWeek: 4, hoursPerDay: 2 }, "bn")).toBe(
      "মঙ্গলবার, ৫ জানুয়ারি থেকে, সপ্তাহে ৪ দিন, দিনে ২ ঘণ্টা",
    );
    expect(whenText({ ...p, dueAt: p.startsAt }, "bn")).toBe(
      "মঙ্গলবার, ৫ জানুয়ারি, এর মধ্যে শেষ করতে হবে",
    );
  });
  it("has no gap in any text, even without facts", () => {
    for (const [key, text] of Object.entries(WORK_TEXTS))
      for (const lang of ["bn", "en"] as const)
        for (const facts of [p, {}])
          expect([key, text[lang](facts)]).toEqual([
            key,
            expect.not.stringMatching(/undefined|null|NaN|Invalid/),
          ]);
  });
});
