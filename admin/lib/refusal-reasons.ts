/**
 * The usual reasons for saying no, by what is refused. The Bangla one is what
 * the person reads, so it says what to do next.
 */
export type RefusalKind =
  | "IDENTITY"
  | "SKILL"
  | "MENTOR"
  | "BUSINESS"
  | "JOB"
  | "APPLICATION"
  | "REVIEW";

type Reason = { en: string; bn: string };

const BLURRED: Reason = {
  en: "The photo is blurred or cut off",
  bn: "ছবি ঝাপসা বা কাটা। পরিষ্কার করে আবার তুলুন।",
};

export const REFUSAL_REASONS: Record<RefusalKind, readonly Reason[]> = {
  IDENTITY: [
    BLURRED,
    {
      en: "The selfie and the NID do not match",
      bn: "সেলফির সঙ্গে NID-এর ছবি মেলেনি। নিজের NID আর নতুন সেলফি দিন।",
    },
    {
      en: "The name or number cannot be read",
      bn: "NID-এর নাম বা নম্বর পড়া যাচ্ছে না। আলোতে আবার তুলুন।",
    },
    {
      en: "This is not an NID",
      bn: "এটা NID নয়। জাতীয় পরিচয়পত্রের সামনের দিক দিন।",
    },
    {
      en: "The NID name differs from the profile",
      bn: "NID-এর নামের সঙ্গে প্রোফাইলের নাম মেলেনি। নাম ঠিক করে আবার দিন।",
    },
    {
      en: "Under 18",
      bn: "বয়স ১৮ বছরের কম, তাই এখন যাচাই করা যাচ্ছে না।",
    },
  ],
  SKILL: [
    BLURRED,
    {
      en: "The paper does not show this skill",
      bn: "কাগজে এই দক্ষতার প্রমাণ নেই। সনদ বা কাজের ছবি দিন।",
    },
    {
      en: "The certificate is someone else's",
      bn: "সনদটা অন্য নামে। নিজের নামের সনদ দিন।",
    },
    { en: "The licence has expired", bn: "লাইসেন্সের মেয়াদ শেষ। নতুনটা দিন।" },
  ],
  MENTOR: [
    BLURRED,
    {
      en: "Not enough proof of experience",
      bn: "অভিজ্ঞতার যথেষ্ট প্রমাণ নেই। আরও কাগজ বা কাজের ছবি দিন।",
    },
    {
      en: "The description is unclear",
      bn: "কী শেখাবেন তা পরিষ্কার নয়। একটু বিস্তারিত লিখে আবার দিন।",
    },
  ],
  BUSINESS: [
    BLURRED,
    {
      en: "The trade licence number does not match",
      bn: "ট্রেড লাইসেন্সের নম্বর মেলেনি। নম্বর দেখে আবার দিন।",
    },
    {
      en: "The trade licence has expired",
      bn: "ট্রেড লাইসেন্সের মেয়াদ শেষ। নবায়ন করা কপি দিন।",
    },
    {
      en: "The licence is for another business",
      bn: "লাইসেন্সটা অন্য ব্যবসার নামে। এই ব্যবসার লাইসেন্স দিন।",
    },
  ],
  JOB: [
    {
      en: "The work is not described clearly",
      bn: "কী কাজ তা পরিষ্কার নয়। বিস্তারিত লিখে আবার দিন।",
    },
    {
      en: "The pay is missing or far too low",
      bn: "টাকার পরিমাণ ঠিক নেই। ঠিক করে আবার দিন।",
    },
    {
      en: "A phone number or link is in the post",
      bn: "পোস্টে ফোন নম্বর বা লিংক দেওয়া যায় না। সরিয়ে আবার দিন।",
    },
    {
      en: "The same post is already there",
      bn: "একই কাজ আগেও পোস্ট করা আছে।",
    },
    {
      en: "Not allowed or unsafe work",
      bn: "এই কাজ KAAJ-এর নিয়মে পোস্ট করা যায় না।",
    },
  ],
  REVIEW: [
    {
      en: "Abusive or insulting words",
      bn: "রিভিউতে গালি বা অপমানজনক কথা আছে।",
    },
    {
      en: "A phone number or address is in it",
      bn: "রিভিউতে কারও ফোন নম্বর বা ঠিকানা আছে।",
    },
    { en: "It is not true", bn: "যাচাই করে দেখা গেছে, কথাটা সত্যি নয়।" },
    {
      en: "It is not about this work",
      bn: "রিভিউটা এই কাজ বা অর্ডার নিয়ে নয়।",
    },
  ],
  APPLICATION: [
    { en: "Someone else was chosen", bn: "অন্য একজনকে বেছে নেওয়া হয়েছে।" },
    { en: "The time does not fit", bn: "সময় মেলেনি।" },
    {
      en: "The experience does not fit",
      bn: "এই কাজের জন্য যে অভিজ্ঞতা লাগে তা মেলেনি।",
    },
  ],
};
