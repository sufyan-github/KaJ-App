import { WORK_TEXTS } from "./work-texts";

/**
 * R3 / W14: what each notification says in English, by type. Services store
 * the Bangla text when they send (often with a job or session title in it);
 * where that cannot be translated, the English reader gets this specific
 * line instead of a generic "There is a new update".
 */
export const ENGLISH_BY_TYPE: Record<string, { title: string; body: string }> =
  {
    ADMIN_CAMPAIGN: {
      title: "Message from KAAJ",
      body: "KAAJ sent you a message.",
    },
    APPLICANTS_WAITING: {
      title: "People are waiting to do your job",
      body: "Choose one of them. Nobody comes until you choose.",
    },
    APPLICATION_NOT_CHOSEN: {
      title: "Somebody else got this job",
      body: "You do not need to go. See other jobs in the app.",
    },
    JOB_REMINDER_24H: {
      title: "You have a job today",
      body: "Open the app to see when and where.",
    },
    APPLICATION_ACCEPTED: {
      title: "Application accepted",
      body: "Your application was accepted. Confirm the job to book it.",
    },
    ASSIGNMENT_CANCELLED: {
      title: "Job cancelled",
      body: "A job you were part of was cancelled. See the details.",
    },
    ASSIGNMENT_CONFIRMED: {
      title: "Booking confirmed",
      body: "The worker confirmed the job.",
    },
    ASSIGNMENT_DECLINED: {
      title: "Worker declined the job",
      body: "The worker could not take the job. It is open for applications again.",
    },
    BOOKING_REQUESTED: {
      title: "New booking request",
      body: "Someone wants to book you. Check the time and confirm.",
    },
    BUSINESS_INVITATION: {
      title: "Business invitation",
      body: "You were invited to join a business on KAAJ.",
    },
    BUSINESS_MEMBER_REMOVED: {
      title: "Removed from a business",
      body: "You are no longer a member of a business.",
    },
    CASH_PAYMENT_RECORDED: {
      title: "Cash payment recorded",
      body: "A cash payment was recorded for your job.",
    },
    CERTIFICATE_REVOKED: {
      title: "Certificate withdrawn",
      body: "One of your training certificates was withdrawn.",
    },
    CHAT_MESSAGE: {
      title: "New message",
      body: "You received a new message in a job conversation.",
    },
    COLLABORATION_ACCEPTED: {
      title: "Proposal accepted",
      body: "Your collaboration proposal was accepted. Talk in messages now.",
    },
    COLLABORATION_AGREEMENT: {
      title: "Confirm the agreement",
      body: "The other side confirmed the agreement. Check it and confirm too.",
    },
    COLLABORATION_DECLINED: {
      title: "Proposal declined",
      body: "Your collaboration proposal was not accepted this time.",
    },
    COLLABORATION_ENDED: {
      title: "Collaboration ended",
      body: "A collaboration was ended.",
    },
    COLLABORATION_REQUEST: {
      title: "New collaboration proposal",
      body: "Someone sent you a collaboration proposal.",
    },
    COLLABORATION_WITHDRAWN: {
      title: "Proposal withdrawn",
      body: "A collaboration proposal was withdrawn.",
    },
    COMMUNITY_ANNOUNCEMENT: {
      title: "Group announcement",
      body: "There is a new announcement in your group.",
    },
    COMMUNITY_INVITATION: {
      title: "Group invitation",
      body: "You were invited to join a group.",
    },
    COMMUNITY_JOIN_APPROVED: {
      title: "Welcome to the group",
      body: "Your request to join the group was approved.",
    },
    COMMUNITY_JOIN_REQUEST: {
      title: "Request to join",
      body: "Someone asked to join your group.",
    },
    CONTENT_HIDDEN: {
      title: "Content hidden",
      body: "Something you posted was hidden after a review.",
    },
    CONTENT_RESTORED: {
      title: "Content restored",
      body: "Something you posted is visible again.",
    },
    DISPUTE_APPEALED: {
      title: "Dispute appealed",
      body: "A dispute decision was appealed.",
    },
    DISPUTE_EVIDENCE_ADDED: {
      title: "New dispute evidence",
      body: "New evidence was added to a dispute.",
    },
    DISPUTE_OPENED: {
      title: "Dispute opened",
      body: "Your dispute was submitted. Updates will appear here.",
    },
    DISPUTE_RESOLVED: {
      title: "Dispute resolved",
      body: "A dispute you are part of was resolved. See the decision.",
    },
    GROUP_CHAT_MESSAGE: {
      title: "New group message",
      body: "There is a new message in a group chat.",
    },
    HOMEMADE_ORDER_CANCELLED: {
      title: "Order cancelled",
      body: "A home-made order was cancelled. Open it to see why.",
    },
    HOMEMADE_ORDER_CONFIRMED: {
      title: "Order confirmed",
      body: "The buyer agreed to your price. You can start making it.",
    },
    HOMEMADE_ORDER_DECLINED: {
      title: "Not this time",
      body: "The seller can't take this order. Look at similar products.",
    },
    HOMEMADE_ORDER_AGREED: {
      title: "The buyer agreed",
      body: "The advance is on its way to KAAJ. Wait for it before you begin.",
    },
    HOMEMADE_ORDER_CLOSED: {
      title: "Order finished",
      body: "Three days passed without word from you, so the order was closed.",
    },
    HOMEMADE_ORDER_DECIDED: {
      title: "KAAJ settled the order",
      body: "Open the order to see what the team decided.",
    },
    HOMEMADE_ORDER_HANDED_OVER: {
      title: "Do you have it?",
      body: "The seller says it was handed over. Confirm it, or report a problem.",
    },
    HOMEMADE_ORDER_PROBLEM: {
      title: "The buyer reports a problem",
      body: "Talk it over in the chat. The KAAJ team steps in if you can't agree.",
    },
    HOMEMADE_ORDER_STARTED: {
      title: "Work has begun",
      body: "The seller has started. If you cancel now, the advance is theirs.",
    },
    HOMEMADE_PAYMENT_REJECTED: {
      title: "Payment not found",
      body: "Your transaction could not be matched. Check the ID and send it again.",
    },
    HOMEMADE_PAYMENT_SENT: {
      title: "Money sent",
      body: "KAAJ sent your money. The order shows the reference.",
    },
    HOMEMADE_PAYMENT_VERIFIED: {
      title: "Payment received",
      body: "KAAJ has your payment. The order is confirmed.",
    },
    HOMEMADE_ORDER_NEW: {
      title: "New order",
      body: "Someone wants something you make. Answer with a price and a day.",
    },
    HOMEMADE_ORDER_OFFERED: {
      title: "The seller said yes",
      body: "See the price and the day, and agree if they suit you.",
    },
    HOMEMADE_ORDER_READY: {
      title: "Your order is ready",
      body: "Check it when you get it, then pay the seller.",
    },
    HOMEMADE_ORDER_RECEIVED: {
      title: "The buyer has it",
      body: "The order is finished and is in your work diary.",
    },
    HOMEMADE_ORDER_REVIEWED: {
      title: "New review",
      body: "A buyer reviewed something you made.",
    },
    IDEA_ACCESS_APPROVED: {
      title: "Idea access approved",
      body: "You can now see the full idea.",
    },
    IDEA_ACCESS_DECLINED: {
      title: "Idea access declined",
      body: "Your request to see an idea was not approved.",
    },
    IDEA_ACCESS_REQUESTED: {
      title: "Request to see your idea",
      body: "Someone asked to see your idea.",
    },
    IDEA_TEAM_ADDED: {
      title: "Added to an idea team",
      body: "You were added to an idea's team.",
    },
    INTRODUCTION_ACCEPTED: {
      title: "Introduction accepted",
      body: "The expert accepted your introduction. You can talk now.",
    },
    INTRODUCTION_DECLINED: {
      title: "Introduction declined",
      body: "The expert could not accept your introduction.",
    },
    INTRODUCTION_EXPIRED: {
      title: "Introduction expired",
      body: "Your introduction got no answer in 7 days. You can ask another expert.",
    },
    INTRODUCTION_REQUEST: {
      title: "New introduction request",
      body: "Someone wants to be introduced to you. Answer within 7 days.",
    },
    JOB_ALERT_MATCH: {
      title: "New job for you",
      body: "A new job matches your job alert.",
    },
    JOB_APPLICATION_RECEIVED: {
      title: "New application",
      body: "A worker applied to your job. Review the application.",
    },
    LEARNING_ACCEPTED: {
      title: "You're enrolled",
      body: "The mentor accepted you for a learning opportunity.",
    },
    LEARNING_APPLICATION: {
      title: "New learner application",
      body: "Someone applied to your learning opportunity.",
    },
    LEARNING_COMPLETED: {
      title: "Learning completed",
      body: "A learning enrolment was completed.",
    },
    LEARNING_DECLINED: {
      title: "Application not accepted",
      body: "Your learning application was not accepted this time.",
    },
    LEARNING_RESTORED: {
      title: "Opportunity visible again",
      body: "Your learning opportunity is visible again.",
    },
    LEARNING_SESSION_RECORDED: {
      title: "Session recorded",
      body: "A learning session was recorded. Confirm it if it happened.",
    },
    LEARNING_SUSPENDED: {
      title: "Opportunity hidden",
      body: "Your learning opportunity is hidden while KAAJ reviews it.",
    },
    LEARNING_WITHDRAWN: {
      title: "Learner withdrew",
      body: "A learner left your learning opportunity.",
    },
    MENTOR_REINSTATED: {
      title: "Mentoring restored",
      body: "You are a mentor again; your opportunities are visible.",
    },
    MENTOR_SUSPENDED: {
      title: "Mentoring suspended",
      body: "While KAAJ reviews your account, your opportunities are hidden and take no applications.",
    },
    MODERATION_ACTION: {
      title: "Account notice",
      body: "KAAJ took action on your account.",
    },
    MODERATION_RESTORED: {
      title: "Account restored",
      body: "Your account is fully active again.",
    },
    REVIEW_HIDDEN: {
      title: "A review of yours was hidden",
      body: "KAAJ hid a review you wrote because it breaks the rules.",
    },
    REVIEW_RESTORED: {
      title: "Your review is back",
      body: "Everyone can see the review you wrote again.",
    },
    REVIEW_RECEIVED: {
      title: "New review",
      body: "You received a new review.",
    },
    SESSION_ANNOUNCED: {
      title: "New group session",
      body: "Your group has a new session. RSVP if you want a place.",
    },
    SESSION_CANCELLED: {
      title: "Session cancelled",
      body: "A session you were part of was cancelled.",
    },
    SESSION_COMPLETED: {
      title: "Session completed",
      body: "A session you attended was completed. You can leave feedback.",
    },
    SESSION_CONFIRMED: {
      title: "Consultation confirmed",
      body: "The expert confirmed your consultation.",
    },
    SESSION_DECLINED: {
      title: "Consultation declined",
      body: "The expert cannot take this consultation.",
    },
    SESSION_INVITE: {
      title: "Session invitation",
      body: "You were invited to a session. Accept or decline.",
    },
    SESSION_REMINDER: {
      title: "Session starts soon",
      body: "Your session starts within an hour.",
    },
    SESSION_UPDATED: {
      title: "Session updated",
      body: "A session you are part of changed. Check the details.",
    },
    SESSION_WAITLIST_PROMOTED: {
      title: "You got a place",
      body: "A place opened up and you moved off the waitlist.",
    },
    TRAINING_CERTIFICATE_ISSUED: {
      title: "Test passed",
      body: "You passed a KAAJ knowledge test.",
    },
    VERIFICATION_DECIDED: {
      title: "Verification decided",
      body: "Your verification request was decided. See the result.",
    },
    VERIFICATION_SUBMITTED: {
      title: "Verification submitted",
      body: "Your identity verification request was submitted for review.",
    },
    WORKER_CHECKED_IN: {
      title: "Worker checked in",
      body: "The worker arrived and checked in.",
    },
    WORK_REVIEW_REMINDER: {
      title: "Job awaiting review",
      body: "Please review and confirm the job.",
    },
    WORK_SUBMITTED: {
      title: "Work submitted",
      body: "The worker submitted the work. Review it.",
    },
  };

type Payload = Record<string, unknown>;
type Texts = {
  bn: (payload: Payload) => string;
  en: (payload: Payload) => string;
};

const LEVEL: Record<string, { bn: string; en: string }> = {
  WARN: { bn: "সতর্কতা", en: "a warning" },
  RESTRICT: { bn: "সীমিত করা হয়েছে", en: "restricted" },
  SUSPEND: { bn: "সাময়িকভাবে স্থগিত", en: "suspended" },
  BAN: { bn: "স্থায়ীভাবে বন্ধ", en: "banned" },
};
const TARGET: Record<string, { bn: string; en: string }> = {
  GROUP: { bn: "দল", en: "group" },
  SESSION: { bn: "সেশন", en: "session" },
  INTRODUCTION: { bn: "পরিচয়ের অনুরোধ", en: "introduction" },
  BUSINESS: { bn: "ব্যবসা", en: "business" },
  BUSINESS_OFFERING: { bn: "অফার", en: "offering" },
  HOMEMADE_PRODUCT: { bn: "পণ্য", en: "product" },
  IDEA: { bn: "আইডিয়া", en: "idea" },
  IDEA_ROLE: { bn: "আইডিয়ার ভূমিকা", en: "idea role" },
  COLLABORATION_REQUEST: {
    bn: "সহযোগিতার প্রস্তাব",
    en: "collaboration proposal",
  },
};
const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const until = (payload: Payload) => {
  const at = text(payload.expiresAt);
  return at ? at.slice(0, 10) : null;
};
const named = (payload: Payload, lang: "bn" | "en") => {
  const kind =
    TARGET[String(payload.targetType)]?.[lang] ??
    (lang === "bn" ? "বিষয়" : "content");
  const title = text(payload.title);
  return title
    ? `${kind} “${title}”`
    : lang === "bn"
      ? `আপনার ${kind}`
      : `your ${kind}`;
};

/**
 * R3 / W14: notices stored with a message key (moderation, hidden
 * content, verification) are written out from their payload in both
 * languages, so a warned person knows it is a warning, and why.
 */
export const TEXT_BY_KEY: Record<string, Texts> = {
  ...WORK_TEXTS,
  "booking.repeat.title": {
    bn: () => "আবার ডাক এসেছে",
    en: () => "A customer wants you back",
  },
  "booking.repeat.body": {
    bn: (p) =>
      `আগের গ্রাহক আপনাকে আবার চান: ${String(p.jobTitle)}। সময় দেখে জানান।`,
    en: (p) =>
      `A customer you worked for wants you again: ${String(p.jobTitle)}. Check the time and answer.`,
  },
  "dispute.resolved.title": {
    bn: () => "কাজের সমস্যাটার সিদ্ধান্ত হয়েছে",
    en: () => "The problem with the job was decided",
  },
  "dispute.resolved.body": {
    bn: (p) =>
      "কাজ নিয়ে যে সমস্যা জানানো হয়েছিল, KAAJ সেটা দেখে সিদ্ধান্ত দিয়েছে। কী সিদ্ধান্ত হলো, এখানে চাপ দিয়ে দেখুন।" +
      (p.canAppeal === true
        ? " একমত না হলে ৭২ ঘণ্টার মধ্যে আপিল করতে পারবেন।"
        : ""),
    en: (p) =>
      "KAAJ looked at the problem reported about the job and decided. Tap here to see the decision." +
      (p.canAppeal === true
        ? " If you disagree, you can appeal within 72 hours."
        : ""),
  },
  "moderation.action.title": {
    bn: (p) =>
      p.level === "WARN"
        ? "অ্যাকাউন্টের জন্য সতর্কতা"
        : `অ্যাকাউন্ট ${LEVEL[String(p.level)]?.bn ?? "নিয়ন্ত্রিত"}`,
    en: (p) =>
      p.level === "WARN"
        ? "A warning on your account"
        : `Your account was ${LEVEL[String(p.level)]?.en ?? "limited"}`,
  },
  "moderation.action.body": {
    bn: (p) =>
      `KAAJ নিয়ম ভাঙার কারণে আপনার অ্যাকাউন্টে ${LEVEL[String(p.level)]?.bn ?? "ব্যবস্থা"} দেওয়া হয়েছে` +
      (until(p) ? ` (${until(p)} পর্যন্ত)` : "") +
      "। প্রশ্ন থাকলে সাপোর্টে যোগাযোগ করুন।",
    en: (p) =>
      `For breaking KAAJ rules your account got ${LEVEL[String(p.level)]?.en ?? "an action"}` +
      (until(p) ? ` (until ${until(p)})` : "") +
      ". Contact support if you have questions.",
  },
  "moderation.restored.title": {
    bn: () => "অ্যাকাউন্ট আবার সক্রিয়",
    en: () => "Account restored",
  },
  "moderation.restored.body": {
    bn: () => "আপনার অ্যাকাউন্টের সব সীমাবদ্ধতা তুলে নেওয়া হয়েছে।",
    en: () => "All restrictions on your account were lifted.",
  },
  "moderation.content_hidden.title": {
    bn: () => "আপনার পোস্ট লুকানো হয়েছে",
    en: () => "Your content was hidden",
  },
  "moderation.content_hidden.body": {
    bn: (p) =>
      `পর্যালোচনার পর ${named(p, "bn")} লুকানো হয়েছে।` +
      (text(p.reason) ? ` কারণ: ${text(p.reason)}` : ""),
    en: (p) =>
      `After a review, ${named(p, "en")} was hidden.` +
      (text(p.reason) ? ` Reason: ${text(p.reason)}` : ""),
  },
  "moderation.content_restored.title": {
    bn: () => "আপনার পোস্ট আবার দেখা যাচ্ছে",
    en: () => "Your content is visible again",
  },
  "moderation.content_restored.body": {
    bn: (p) => `${named(p, "bn")} আবার সবাই দেখতে পাচ্ছেন।`,
    en: (p) => `${named(p, "en")} is visible again.`,
  },
  "verification.submitted.title": {
    bn: () => "যাচাইয়ের অনুরোধ জমা হয়েছে",
    en: () => "Verification submitted",
  },
  "verification.submitted.identity.body": {
    bn: () =>
      "আপনার NID ও সেলফি যাচাই চলছে। ফল এখানেই জানাব। ততক্ষণ অ্যাপ ব্যবহার করুন, আবেদনও করুন; শুধু কাজ কনফার্ম যাচাইয়ের পর।",
    en: () =>
      "We are checking your NID and selfie and will tell you here. Keep using the app and applying; only confirming work waits for it.",
  },
  "verification.submitted.body": {
    bn: () => "আপনার কাগজ দেখা হচ্ছে। ফল এখানেই জানাব।",
    en: () => "We are checking your documents and will tell you here.",
  },
  "verification.approved.identity.body": {
    bn: () => "আপনার পরিচয় যাচাই হয়েছে। এখন কাজ কনফার্ম করতে পারবেন।",
    en: () => "Your identity is verified. You can confirm work now.",
  },
  "verification.approved.title": {
    bn: () => "যাচাই সম্পন্ন",
    en: () => "Verification approved",
  },
  "verification.approved.body": {
    bn: () => "আপনার যাচাইয়ের অনুরোধ অনুমোদিত হয়েছে।",
    en: () => "Your verification request was approved.",
  },
  "verification.rejected.title": {
    bn: () => "যাচাই অনুমোদিত হয়নি",
    en: () => "Verification not approved",
  },
  "verification.rejected.body": {
    bn: () => "আপনার যাচাইয়ের অনুরোধ অনুমোদিত হয়নি। কারণ দেখে আবার জমা দিন।",
    en: () =>
      "Your verification request was not approved. Check the reason and submit again.",
  },
};
