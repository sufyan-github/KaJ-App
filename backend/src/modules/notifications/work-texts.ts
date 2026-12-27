import { DHAKA_OFFSET_MS } from "../../common/time/dhaka";

type Payload = Record<string, unknown>;
type Texts = Record<"bn" | "en", (payload: Payload) => string>;

/**
 * The news of a booking, for people who may never have used an app like
 * this: what happened, the work itself (what, how much, when, where), and
 * what to do now. Kept as facts in the payload and written out when read.
 */

const DAYS = {
  bn: "রবি সোম মঙ্গল বুধ বৃহস্পতি শুক্র শনি".split(" ").map((d) => `${d}বার`),
  en: "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" "),
};
const MONTHS = {
  bn: "জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর".split(
    " ",
  ),
  en: "January February March April May June July August September October November December".split(
    " ",
  ),
};

const digits = (value: string | number) =>
  String(value).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]!);
const str = (value: unknown) => (typeof value === "string" ? value : "");
const local = (iso: unknown) => {
  const at = new Date(str(iso));
  return Number.isNaN(at.getTime())
    ? null
    : new Date(at.getTime() + DHAKA_OFFSET_MS);
};

/** 1,50,000 as people here write it. */
function grouped(amount: number): string {
  return Math.round(amount).toLocaleString("en-IN");
}

export function moneyText(payload: Payload, lang: "bn" | "en"): string {
  const taka = grouped(Number(str(payload.pricePoisha) || 0) / 100);
  const monthly = typeof payload.daysPerWeek === "number";
  if (lang === "en") return `${taka} taka${monthly ? " a month" : ""}`;
  return `${monthly ? "মাসে " : ""}${digits(taka)} টাকা`;
}

export function clockText(iso: unknown, lang: "bn" | "en"): string {
  const at = local(iso);
  if (!at) return "";
  const hour = at.getUTCHours();
  const minute = at.getUTCMinutes();
  const h = hour % 12 || 12;
  if (lang === "en")
    return `${h}${minute ? `:${String(minute).padStart(2, "0")}` : ""} ${hour < 12 ? "am" : "pm"}`;
  const part =
    hour < 4
      ? "রাত"
      : hour < 6
        ? "ভোর"
        : hour < 12
          ? "সকাল"
          : hour < 15
            ? "দুপুর"
            : hour < 18
              ? "বিকেল"
              : hour < 20
                ? "সন্ধ্যা"
                : "রাত";
  return minute
    ? `${part} ${digits(h)}টা ${digits(minute)} মিনিট`
    : `${part} ${digits(h)}টা`;
}

/** "at six" and "by six", as the ending of the word changes with it. */
const clockAt = (iso: unknown) => {
  const clock = clockText(iso, "bn");
  return clock.endsWith("মিনিট") ? `${clock}ে` : `${clock}য়`;
};
const clockBy = (iso: unknown) => {
  const clock = clockText(iso, "bn");
  return clock.endsWith("মিনিট") ? `${clock}ের` : `${clock}র`;
};

export function dayText(iso: unknown, lang: "bn" | "en"): string {
  const at = local(iso);
  if (!at) return "";
  const day = DAYS[lang][at.getUTCDay()]!;
  const month = MONTHS[lang][at.getUTCMonth()]!;
  return lang === "bn"
    ? `${day}, ${digits(at.getUTCDate())} ${month}`
    : `${day}, ${at.getUTCDate()} ${month}`;
}

export function whenText(payload: Payload, lang: "bn" | "en"): string {
  const { daysPerWeek: days, hoursPerDay: hours } = payload;
  if (typeof days === "number")
    return lang === "bn"
      ? `${dayText(payload.startsAt, lang)} থেকে, সপ্তাহে ${digits(days)} দিন, দিনে ${digits(Number(hours))} ঘণ্টা`
      : `from ${dayText(payload.startsAt, lang)}, ${days} days a week, ${Number(hours)} hours a day`;
  if (payload.dueAt)
    return lang === "bn"
      ? `${dayText(payload.dueAt, lang)}, এর মধ্যে শেষ করতে হবে`
      : `finish by ${dayText(payload.dueAt, lang)}`;
  return `${dayText(payload.startsAt, lang)}, ${clockText(payload.startsAt, lang)}`;
}

const whereText = (payload: Payload, lang: "bn" | "en") =>
  payload.isOnline === true
    ? lang === "bn"
      ? "অনলাইনে"
      : "online"
    : str(lang === "bn" ? payload.areaBn : payload.areaEn);

const facts = (payload: Payload, lang: "bn" | "en", pay: "get" | "give") => {
  const place = whereText(payload, lang);
  const lines =
    lang === "bn"
      ? [
          `কাজ: ${str(payload.jobTitle)}`,
          `${pay === "get" ? "পাবেন" : "দেবেন"}: ${moneyText(payload, lang)}`,
          `কবে: ${whenText(payload, lang)}`,
          place && `কোথায়: ${place}`,
        ]
      : [
          `Work: ${str(payload.jobTitle)}`,
          `${pay === "get" ? "You get" : "You pay"}: ${moneyText(payload, lang)}`,
          `When: ${whenText(payload, lang)}`,
          place && `Where: ${place}`,
        ];
  return lines.filter(Boolean).join("\n");
};
const name = (payload: Payload, lang: "bn" | "en") =>
  str(payload.name) || (lang === "bn" ? "অন্যজন" : "the other person");

const text = (
  bn: (name: string, p: Payload) => string,
  en: (name: string, p: Payload) => string,
): Texts => ({
  bn: (p) => bn(name(p, "bn"), p),
  en: (p) => en(name(p, "en"), p),
});

export const WORK_TEXTS: Record<string, Texts> = {
  // To the worker.
  "work.asked.title": text(
    (n, p) =>
      p.isRepeat === true
        ? `${n} আপনাকে আবার একটা কাজে ডাকছেন`
        : `${n} আপনাকে একটা কাজে ডাকছেন`,
    (n, p) =>
      p.isRepeat === true
        ? `${n} is asking you to work again`
        : `${n} is asking you to do a job`,
  ),
  "work.asked.body": text(
    (_, p) =>
      `${facts(p, "bn", "get")}\nকরতে চাইলে “কাজটা করব” চাপুন। ${dayText(p.replyBy, "bn")}, ${clockBy(p.replyBy)} মধ্যে জানান।`,
    (_, p) =>
      `${facts(p, "en", "get")}\nTo take it, tap “I'll do it”. Answer by ${dayText(p.replyBy, "en")}, ${clockText(p.replyBy, "en")}.`,
  ),
  "work.asked.reminder.title": text(
    (n) => `${n} আপনার উত্তরের অপেক্ষায় আছেন`,
    (n) => `${n} is waiting for your answer`,
  ),
  "work.asked.reminder.body": text(
    (_, p) =>
      `${facts(p, "bn", "get")}\nকাজটা করবেন কি না, অ্যাপে এসে জানান। না জানালে কাজটা অন্য কেউ পেয়ে যেতে পারেন।`,
    (_, p) =>
      `${facts(p, "en", "get")}\nOpen the app and say yes or no. Without an answer the job may go to somebody else.`,
  ),
  "work.chosen.title": text(
    () => "কাজটা আপনি পেয়েছেন",
    () => "You got the job",
  ),
  "work.chosen.body": text(
    (n, p) =>
      `${n} আপনাকেই নিয়েছেন।\n${facts(p, "bn", "get")}\n${p.isOnline === true ? "কাজ শুরু করতে" : "ঠিকানা জানতে"} ${n}কে মেসেজ দিন।`,
    (n, p) =>
      `${n} chose you.\n${facts(p, "en", "get")}\nMessage ${n} ${p.isOnline === true ? "to get started" : "for the address"}.`,
  ),
  "work.not_chosen.title": text(
    () => "এই কাজটা অন্য একজন পেয়েছেন",
    () => "Somebody else got this job",
  ),
  "work.not_chosen.body": text(
    (n, p) =>
      `“${str(p.jobTitle)}” কাজে ${n} আরেকজনকে নিয়েছেন। আপনাকে যেতে হবে না। অ্যাপে আপনার জন্য অন্য কাজ দেখুন।`,
    (n, p) =>
      `${n} took somebody else for “${str(p.jobTitle)}”. You do not need to go. See other jobs in the app.`,
  ),
  "work.ended.title": text(
    () => "কাজটা আর হচ্ছে না",
    () => "This job is not going ahead",
  ),
  "work.ended.body": text(
    (n, p) =>
      `“${str(p.jobTitle)}” কাজে ${n} কাউকে নেননি। আপনাকে যেতে হবে না। অ্যাপে আপনার জন্য অন্য কাজ দেখুন।`,
    (n, p) =>
      `${n} did not take anybody for “${str(p.jobTitle)}”. You do not need to go. See other jobs in the app.`,
  ),
  "work.soon.worker.title": text(
    (_, p) => `আজ ${clockAt(p.startsAt)} আপনার কাজ আছে`,
    (_, p) => `You have a job today at ${clockText(p.startsAt, "en")}`,
  ),
  "work.soon.worker.body": text(
    (_, p) => `${facts(p, "bn", "get")}\nকাজ সেরে অ্যাপে এসে “কাজ শেষ” চাপবেন।`,
    (_, p) =>
      `${facts(p, "en", "get")}\nWhen you are done, open the app and tap “Work done”.`,
  ),
  "work.paid.title": text(
    (n, p) => `${n} জানিয়েছেন, আপনাকে ${moneyText(p, "bn")} দিয়েছেন`,
    (n, p) => `${n} says you were paid ${moneyText(p, "en")}`,
  ),
  "work.paid.body": text(
    (_, p) =>
      `“${str(p.jobTitle)}” কাজের টাকা আপনার কাজের খাতায় লেখা হয়ে গেছে। টাকা না পেয়ে থাকলে অ্যাপে এসে “টাকা পাইনি” চাপুন।`,
    (_, p) =>
      `The money for “${str(p.jobTitle)}” is in your work diary. If you were not paid, open the app and tap “I was not paid”.`,
  ),
  // To the customer.
  "work.applied.title": text(
    (n) => `${n} আপনার কাজটা করতে চান`,
    (n) => `${n} wants to do your job`,
  ),
  "work.applied.body": text(
    (n, p) =>
      `কাজ: ${str(p.jobTitle)}\nনেবেন: ${moneyText(p, "bn")}\n${n}কে দেখে পছন্দ হলে “বেছে নিন” চাপুন। আপনি না বাছলে কেউ আসবেন না।`,
    (n, p) =>
      `Work: ${str(p.jobTitle)}\nAsks: ${moneyText(p, "en")}\nLook at ${n} and tap “Choose” if you like. Nobody comes until you choose.`,
  ),
  "work.choose.title": text(
    () => "আপনার কাজের জন্য মানুষ অপেক্ষা করছেন",
    () => "People are waiting to do your job",
  ),
  "work.choose.body": text(
    (_, p) =>
      `“${str(p.jobTitle)}” কাজটা ${digits(Number(p.count ?? 1))} জন করতে চান। একজনকে বেছে নিন। আপনি না বাছলে কেউ আসবেন না।`,
    (_, p) =>
      `${Number(p.count ?? 1)} people want to do “${str(p.jobTitle)}”. Choose one. Nobody comes until you choose.`,
  ),
  "work.agreed.title": text(
    (n) => `${n} রাজি হয়েছেন, কাজটা করবেন`,
    (n) => `${n} said yes and will do the job`,
  ),
  "work.agreed.body": text(
    (n, p) =>
      `${facts(p, "bn", "give")}\nকাজ শেষ হলে ${n}কে টাকা দেবেন।${p.isOnline === true ? "" : ` এখন ${n}কে মেসেজে বাসার ঠিকানা জানিয়ে দিন।`}`,
    (n, p) =>
      `${facts(p, "en", "give")}\nPay ${n} when the work is done.${p.isOnline === true ? "" : ` Message ${n} the address now.`}`,
  ),
  "work.cannot.title": text(
    (n) => `${n} এবার আসতে পারছেন না`,
    (n) => `${n} can't come this time`,
  ),
  "work.cannot.body": text(
    (_, p) =>
      `কাজ: ${str(p.jobTitle)}\nচিন্তা নেই, আপনি যা লিখেছেন সব রাখা আছে। অ্যাপে এসে অন্য কাউকে ডাকুন।`,
    (_, p) =>
      `Work: ${str(p.jobTitle)}\nWhat you wrote is kept. Open the app and ask somebody else.`,
  ),
  "work.no_answer.title": text(
    (n) => `${n} এখনো উত্তর দেননি`,
    (n) => `${n} has not answered`,
  ),
  "work.no_answer.body": text(
    (_, p) =>
      `কাজ: ${str(p.jobTitle)}\nআর অপেক্ষা করতে হবে না। আপনি যা লিখেছেন সব রাখা আছে, অ্যাপে এসে অন্য কাউকে ডাকুন।`,
    (_, p) =>
      `Work: ${str(p.jobTitle)}\nNo need to wait. What you wrote is kept: open the app and ask somebody else.`,
  ),
  "work.reopened.title": text(
    (n) => `${n} কাজটা করতে পারছেন না`,
    (n) => `${n} can't do the job`,
  ),
  "work.reopened.body": text(
    (_, p) =>
      `কাজ: ${str(p.jobTitle)}\nকাজটা আবার সবার জন্য খুলে দেওয়া হয়েছে। অ্যাপে এসে অন্য একজনকে বেছে নিন।`,
    (_, p) =>
      `Work: ${str(p.jobTitle)}\nThe job is open to everybody again. Open the app and choose somebody else.`,
  ),
  "work.soon.customer.title": text(
    (_, p) => `আজ ${clockAt(p.startsAt)} আপনার কাজ`,
    (_, p) => `Your job is today at ${clockText(p.startsAt, "en")}`,
  ),
  "work.soon.customer.body": text(
    (n, p) =>
      `${n} কাজটা করবেন।\n${facts(p, "bn", "give")}\nঠিকানা না জানিয়ে থাকলে এখনই ${n}কে মেসেজ দিন।`,
    (n, p) =>
      `${n} will do the job.\n${facts(p, "en", "give")}\nIf you have not sent the address, message ${n} now.`,
  ),
  "work.finished.title": text(
    (n) => `${n} জানিয়েছেন, আপনার কাজ শেষ হয়েছে`,
    (n) => `${n} says your work is done`,
  ),
  "work.finished.body": text(
    (n, p) =>
      `কাজ: ${str(p.jobTitle)}\nকাজ ঠিক থাকলে ${n}কে ${moneyText(p, "bn")} দিন, তারপর অ্যাপে “কাজ শেষ, টাকা দিয়েছি” চাপুন। কোনো সমস্যা থাকলে সেটাও অ্যাপে জানান।`,
    (n, p) =>
      `Work: ${str(p.jobTitle)}\nIf all is well, pay ${n} ${moneyText(p, "en")} and tap “Done, I have paid” in the app. If something is wrong, tell us there.`,
  ),
  // To either of them.
  "work.taken_back.title": text(
    (n) => `${n} এই কাজে অন্য কাউকে নিচ্ছেন`,
    (n) => `${n} is taking somebody else`,
  ),
  "work.taken_back.body": text(
    (_, p) =>
      `কাজ: ${str(p.jobTitle)}\nআপনাকে এই কাজে যেতে হবে না। অ্যাপে আপনার জন্য অন্য কাজ দেখুন।`,
    (_, p) =>
      `Work: ${str(p.jobTitle)}\nYou do not need to go. See other jobs in the app.`,
  ),
  "work.cancelled.title": text(
    (n) => `${n} কাজটা বাতিল করেছেন`,
    (n) => `${n} cancelled the job`,
  ),
  "work.cancelled.body": text(
    (_, p) =>
      `কাজ: ${str(p.jobTitle)}\nকবে ছিল: ${whenText(p, "bn")}\nএই কাজটা আর হবে না।`,
    (_, p) =>
      `Work: ${str(p.jobTitle)}\nIt was: ${whenText(p, "en")}\nThis job is not going ahead.`,
  ),
};
