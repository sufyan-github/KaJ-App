// ignore_for_file: prefer_single_quotes

// Generated from the backend docs/api/error-codes.md (all sections, at
// e3d6428) plus a few Work codes the doc does not list. Bangla and English
// for stable server codes that have no hand-written copy in
// serverCodeMessage.

/// Code to (Bangla, English).
const serverCodeCopy = <String, ({String bn, String en})>{
  "AREA_REQUIRED": (
    bn: "পণ্য দেওয়ার আগে আপনার এলাকা দিন।",
    en: "Set your area before offering a product.",
  ),
  "HOMEMADE_PRODUCT_LIMIT": (
    bn: "এক দোকানে সর্বোচ্চ ৫০টা পণ্য রাখা যায়।",
    en: "A shop can have at most 50 products.",
  ),
  "HOMEMADE_PHOTO_UNAVAILABLE": (
    bn: "একটা ছবি ব্যবহার করা যাচ্ছে না। আবার আপলোড করুন।",
    en: "One of the photos can't be used. Upload it again.",
  ),
  "HOMEMADE_ANSWER_REQUIRED": (
    bn: "অর্ডারের আগে প্রশ্নের উত্তর দিন।",
    en: "Answer the question before ordering.",
  ),
  "OWN_PRODUCT": (
    bn: "নিজের পণ্য নিজে অর্ডার করা যায় না।",
    en: "You can't order your own product.",
  ),
  "SHOP_PAUSED": (
    bn: "এই দোকান এখন অর্ডার নিচ্ছে না।",
    en: "This shop is not taking orders right now.",
  ),
  "WOMEN_BUYERS_ONLY": (
    bn: "এই দোকান শুধু নারী ক্রেতার অর্ডার নেয়।",
    en: "This shop only takes orders from women.",
  ),
  "BUYER_IDENTITY_REQUIRED": (
    bn: "শুধু নারী ক্রেতার দোকানে অর্ডার করতে একবার পরিচয় যাচাই করুন।",
    en: "Verify your identity once to order from shops for women buyers only.",
  ),
  "HOMEMADE_ORDER_LIMIT": (
    bn: "আজ অনেক অর্ডার পাঠিয়েছেন। কাল আবার চেষ্টা করুন।",
    en: "You sent many orders today. Try again tomorrow.",
  ),
  "HOMEMADE_ORDER_CHANGED": (
    bn: "অর্ডারটা এর মধ্যে বদলে গেছে। আবার দেখুন।",
    en: "The order has moved on. Look at it again.",
  ),
  "HOMEMADE_OFFER_CHANGED": (
    bn: "বিক্রেতা দাম বা দিন বদলেছেন। আবার দেখুন।",
    en: "The seller changed the offer. Look at it again.",
  ),
  "HOMEMADE_PAYOUT_NUMBER_REQUIRED": (
    bn: "অগ্রিম নিতে আগে বিকাশ নম্বর বা ব্যাংক হিসাব দিন।",
    en: "Add your bKash number or bank account before asking an advance.",
  ),
  "HOMEMADE_ADVANCE_TOO_HIGH": (
    bn: "অগ্রিম এত বেশি নেওয়া যায় না।",
    en: "The advance can't be that high.",
  ),
  "HOMEMADE_PAYMENTS_OFF": (
    bn: "KAAJ এখন পেমেন্ট নিচ্ছে না। বিক্রেতাকে সরাসরি দিন।",
    en: "KAAJ is not taking payments right now. Pay the seller directly.",
  ),
  "HOMEMADE_TRX_USED": (
    bn: "এই TrxID আগেই ব্যবহার হয়েছে। মিলিয়ে আবার দিন।",
    en: "This transaction ID was already used. Check it and try again.",
  ),
  "HOMEMADE_PAYMENT_CHANGED": (
    bn: "পেমেন্টটা এর মধ্যে বদলে গেছে। আবার লোড করুন।",
    en: "This payment has moved on. Load the list again.",
  ),
  "HOMEMADE_KIND_SLUG_TAKEN": (
    bn: "এই slug দিয়ে একটা ধরন আগেই আছে।",
    en: "A kind with this slug already exists.",
  ),
  "OPERATOR_LOW_BALANCE": (
    bn: "এই নম্বরে যথেষ্ট ব্যালেন্স নেই। রিচার্জ করে আবার চেষ্টা করুন।",
    en: "This number does not have enough balance. Recharge it and try again.",
  ),
  "ACCOUNT_USES_PASSWORD": (
    bn: "এই নম্বরে অ্যাকাউন্ট আছে। পাসওয়ার্ড দিয়ে লগইন করুন।",
    en: "This number already has an account. Sign in with your password.",
  ),
  "OPERATOR_NUMBER_BLOCKED": (
    bn: "এই নম্বরে অপারেটর OTP পাঠাচ্ছে না। অন্য রবি বা সার্কেল নম্বর দিয়ে চেষ্টা করুন।",
    en: "The operator does not send codes to this number. Try another Robi or Cirkle number.",
  ),
  "FEATURE_DISABLED": (
    bn: "এই সুবিধাটি এখন বন্ধ আছে।",
    en: "This feature is turned off right now.",
  ),
  "error.feature.disabled": (
    bn: "এই সুবিধাটি এখন বন্ধ আছে।",
    en: "This feature is turned off right now.",
  ),
  "LESSON_LOCKED": (
    bn: "এই পাঠ এখনো বন্ধ। আগের পাঠের প্রশ্নগুলো শেষ করুন।",
    en: "This lesson is still locked. Finish the previous lesson's questions first.",
  ),
  "CHECKPOINT_UNAVAILABLE": (
    bn: "এই পাঠে কোনো প্রশ্ন নেই।",
    en: "This lesson has no questions.",
  ),
  "CHECKPOINT_ANSWERS_INVALID": (
    bn: "উত্তরগুলো পড়া যায়নি। প্রশ্নগুলো আবার খুলে উত্তর দিন।",
    en: "The answers could not be read. Open the questions again and answer them.",
  ),
  "TEST_LOCKED": (
    bn: "প্রতিটি পাঠের প্রশ্ন শেষ করলে পরীক্ষা খুলবে। অ্যাপ হালনাগাদ রাখুন।",
    en: "The test opens once you finish each lesson's questions. Keep the app updated.",
  ),
  "IDEMPOTENCY_KEY_REUSED": (
    bn: "এই অনুরোধটি আগের একটি অনুরোধের সাথে মিলে গেছে। পাতাটি হালনাগাদ করে আবার চেষ্টা করুন।",
    en: "This request clashed with an earlier one. Refresh and try again.",
  ),
  "IDEMPOTENCY_IN_PROGRESS": (
    bn: "আগের অনুরোধটি এখনও চলছে। একটু পরে আবার চেষ্টা করুন।",
    en: "Your earlier request is still being processed. Try again in a moment.",
  ),
  "IDEMPOTENCY_KEY_INVALID": (
    bn: "অনুরোধটি পাঠানো যায়নি। আবার চেষ্টা করুন।",
    en: "The request could not be sent. Try again.",
  ),
  "GENDER_REQUIRED": (
    bn: "পরিচয় যাচাইয়ের সাথে আপনার লিঙ্গ বেছে নিন।",
    en: "Choose your gender with the identity verification.",
  ),
  "INVALID_REFERENCE": (
    bn: "বেছে নেওয়া একটি তথ্য আর নেই। হালনাগাদ করে আবার বেছে নিন।",
    en: "Something you chose no longer exists. Refresh and choose again.",
  ),
  "JOB_STATE_CHANGED": (
    bn: "কাজটি এইমাত্র বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
    en: "This job was just updated. Refresh and try again.",
  ),
  "JOB_EXPIRED": (
    bn: "এই কাজে আর আবেদন নেওয়া হচ্ছে না।",
    en: "This job is no longer taking applications.",
  ),
  "WORKER_NOT_VERIFIED": (
    bn: "এই কর্মীর পরিচয় এখনও যাচাই হয়নি, তাই বুক করা যাবে না।",
    en: "This worker hasn't verified their identity yet, so they can't be booked.",
  ),
  "SESSION_BEFORE_ENROLMENT": (
    bn: "শিক্ষার্থী ভর্তি হওয়ার আগের তারিখে সেশন লেখা যায় না।",
    en: "A learning session can't be dated more than a week before the learner was enrolled.",
  ),
  "JOB_ALERT_DUPLICATE": (
    bn: "এই ফিল্টারে আপনার আগেই একটি সতর্কতা আছে।",
    en: "You already have an alert for these filters.",
  ),
  "JOB_ALERT_LIMIT": (
    bn: "সর্বোচ্চ সংখ্যক কাজের সতর্কতা আছে। আগে একটি মুছুন।",
    en: "You have the most job alerts allowed. Delete one first.",
  ),
  "BUSINESS_OWNER_REQUIRED": (
    bn: "শুধু মালিক এটি করতে পারেন।",
    en: "Only an owner can do this.",
  ),
  "JOB_NOT_CLOSABLE": (
    bn: "শুধু খসড়া বা কেউ বুক না করা খোলা পোস্ট বন্ধ করা যায়। আগে বুকিংটি বাতিল করুন।",
    en: "Only a draft or an open post nobody is booked for can be closed. Cancel the booking first.",
  ),
  "BOOKING_ALREADY_PENDING": (
    bn: "এই সময়ের জন্য এই কর্মীর কাছে একটি বুকিং অনুরোধ অপেক্ষায় আছে।",
    en: "This worker already has a booking request waiting for this time.",
  ),
  "GENDER_LOCKED": (
    bn: "পরিচয় যাচাইয়ের পর লিঙ্গ বদলানো যায় না। সংশোধনের জন্য সাপোর্টে যোগাযোগ করুন।",
    en: "Gender cannot be changed after identity verification. Contact support to correct it.",
  ),
  "CONSULTATION_NOT_ACCEPTED": (
    bn: "বিশেষজ্ঞ পরামর্শটি গ্রহণ করলে চ্যাট খুলবে।",
    en: "The chat opens once the expert accepts the consultation.",
  ),
  "AI_DISABLED": (
    bn: "এই মুহূর্তে AI সুবিধা পাওয়া যাচ্ছে না।",
    en: "AI features are not available right now.",
  ),
  "AI_UNAVAILABLE": (
    bn: "AI সহকারী এখন ব্যস্ত। কয়েক মিনিট পরে আবার চেষ্টা করুন।",
    en: "The AI assistant is busy. Please try again in a few minutes.",
  ),
  "AI_CONSENT_REQUIRED": (
    bn: "আগে আপনার তথ্য দিয়ে AI ব্যবহারের অনুমতি দিন।",
    en: "Allow KAAJ to use AI with your information first.",
  ),
  "AI_CONSENT_VERSION_MISMATCH": (
    bn: "অনুমতির লেখা বদলেছে। অ্যাপ হালনাগাদ করে নতুন লেখাটি দেখুন।",
    en: "The consent text has changed. Update the app to see the latest version.",
  ),
  "AI_IDEA_CONSENT_REQUIRED": (
    bn: "আগে এই আইডিয়ার জন্য AI বিশ্লেষণ চালু করুন।",
    en: "Turn on AI analysis for this idea first.",
  ),
  "AI_DECLINED": (
    bn: "AI সহকারী এটি বিশ্লেষণ করতে পারেনি। লেখা বদলে আবার চেষ্টা করুন।",
    en: "The AI assistant could not analyse this. Edit the text and try again.",
  ),
  "AI_QUOTA_EXCEEDED": (
    bn: "আজকের AI অনুরোধ শেষ।",
    en: "You have used today's AI requests for this feature.",
  ),
  "ACCOUNT_RESTRICTED": (
    bn: "আপনার অ্যাকাউন্টে কাজের সুবিধা সাময়িকভাবে সীমিত।",
    en: "Marketplace actions are temporarily restricted.",
  ),
  "ACCOUNT_SUSPENDED": (
    bn: "এই অ্যাকাউন্ট স্থগিত আছে।",
    en: "This account is suspended.",
  ),
  "ACCOUNT_UNAVAILABLE": (
    bn: "এই অ্যাকাউন্ট ব্যবহার করা যাচ্ছে না।",
    en: "This account is unavailable.",
  ),
  "ALREADY_MEMBER": (
    bn: "এই ব্যক্তি ইতিমধ্যে সদস্য বা আমন্ত্রিত।",
    en: "This person is already a member or invited.",
  ),
  "APPLICATION_NOT_WITHDRAWABLE": (
    bn: "এই আবেদন আর প্রত্যাহার করা যায় না।",
    en: "This application can no longer be withdrawn (declined or expired).",
  ),
  "BUSINESS_ALREADY_VERIFIED": (
    bn: "এই ব্যবসাটি ইতিমধ্যে যাচাই করা।",
    en: "This business is already verified.",
  ),
  "BUSINESS_CATEGORY_SLUG_TAKEN": (
    bn: "এই স্লাগে আগেই একটি খাত আছে।",
    en: "A sector with this slug already exists.",
  ),
  "BUSINESS_LIMIT_REACHED": (
    bn: "আপনি সর্বোচ্চ ৫টি ব্যবসার মালিক হতে পারেন।",
    en: "You can own at most 5 businesses.",
  ),
  "BUSINESS_NOT_REGISTERED": (
    bn: "শুধু ট্রেড লাইসেন্স নম্বরসহ নিবন্ধিত ব্যবসা যাচাই করা যায়।",
    en: "Only a registered business with a trade licence number can be verified.",
  ),
  "BUSINESS_PROFILE_INCOMPLETE": (
    bn: "ব্যবসা সবার জন্য প্রকাশের আগে খাত ও এলাকা যোগ করুন।",
    en: "Add a sector and an area before making the business public.",
  ),
  "BUSINESS_SUSPENDED": (
    bn: "এই ব্যবসাটি KAAJ মডারেশন স্থগিত করেছে।",
    en: "This business is suspended by KAAJ moderation.",
  ),
  "CATEGORY_POLICY_UNMET": (
    bn: "এই ধরনের কাজের শর্ত পূরণ হয়নি। প্রয়োজনীয় যাচাই শেষ করে আবার চেষ্টা করুন।",
    en: "The rules for this type of work are not met. Finish the required verification and try again.",
  ),
  "COLLABORATION_ALREADY_OPEN": (
    bn: "এ বিষয়ে আপনার একটি প্রস্তাব এখনো চলমান।",
    en: "You already have an open request about this.",
  ),
  "COLLABORATION_NOT_AGREED": (
    bn: "দুজনে সম্মত হওয়া প্রস্তাব থেকে দলের সদস্য যোগ করুন।",
    en: "Add a team member from a collaboration request you both agreed.",
  ),
  "COLLABORATION_SUBJECT_UNSUPPORTED": (
    bn: "এই ধরনের বিষয়ে প্রস্তাব এখনো চালু হয়নি।",
    en: "Requests about this kind of subject are not available yet.",
  ),
  "COLLABORATION_TRANSITION_NOT_ALLOWED": (
    bn: "এই ধাপ এখন সম্ভব নয়।",
    en: "That step isn't possible now.",
  ),
  "CONFIDENTIALITY_NOT_ACCEPTED": (
    bn: "বিস্তারিত চাইতে গোপনীয়তার শর্ত মেনে নিন।",
    en: "Accept the confidentiality notice to ask for the details.",
  ),
  "COURSE_SLUG_IMMUTABLE": (
    bn: "কোর্সের স্লাগ বদলানো যায় না।",
    en: "A course's slug can't change.",
  ),
  "COURSE_SLUG_TAKEN": (
    bn: "এই স্লাগে আগেই একটি কোর্স আছে।",
    en: "A course with this slug already exists.",
  ),
  "ENROLMENT_NOT_ACTIVE": (
    bn: "শুধু চলমান ভর্তির জন্য ক্লাস নথিভুক্ত করা যায়।",
    en: "Sessions can be recorded only for an active enrolment.",
  ),
  "GENDER_RESTRICTION_NOT_ALLOWED": (
    bn: "কাজ কোনো এক লিঙ্গের জন্য সীমিত করা যায় না। কাজ ও শর্তগুলো লিখুন।",
    en: "Jobs can't be limited to one gender. Describe the work and the conditions instead.",
  ),
  "GROUP_LIMIT_REACHED": (
    bn: "আপনি সর্বোচ্চ ৫টি দল শুরু করতে পারেন।",
    en: "You can start at most 5 groups.",
  ),
  "GROUP_MEMBERSHIP_TRANSITION_NOT_ALLOWED": (
    bn: "এই সদস্যপদে এখন এটি সম্ভব নয়।",
    en: "That isn't possible for this membership now.",
  ),
  "HIRING_UNAVAILABLE": (
    bn: "এই কাজে এই কর্মীকে নেওয়া যাবে না।",
    en: "This worker can't be hired for this job.",
  ),
  "IDEA_ACCESS_ALREADY_GRANTED": (
    bn: "আপনি ইতিমধ্যে এই আইডিয়ার বিস্তারিত দেখতে পারেন।",
    en: "You can already see this idea's details.",
  ),
  "IDEA_ACCESS_ALREADY_REQUESTED": (
    bn: "আপনি আগেই অনুরোধ করেছেন; মালিক এখনো উত্তর দেননি।",
    en: "You already asked; the owner hasn't answered yet.",
  ),
  "IDEA_ACCESS_OWNER_ONLY": (
    bn: "শুধু আইডিয়ার মালিক বিস্তারিত দেখার অনুমতি দিতে পারেন।",
    en: "Only the idea's owner can offer access to its details.",
  ),
  "IDEA_ACCESS_TRANSITION_NOT_ALLOWED": (
    bn: "এই অনুরোধটি এভাবে বদলানো যায় না।",
    en: "That access request can't be changed this way.",
  ),
  "IDEA_ALREADY_CONVERTED": (
    bn: "এই আইডিয়া ইতিমধ্যে একটি ব্যবসা।",
    en: "This idea is already a business.",
  ),
  "IDEA_LIMIT_REACHED": (
    bn: "আপনি সর্বোচ্চ ২০টি আইডিয়া রাখতে পারেন।",
    en: "You can have at most 20 ideas.",
  ),
  "IDEA_ROLE_LIMIT_REACHED": (
    bn: "একটি আইডিয়ায় সর্বোচ্চ ১০টি ভূমিকা চাওয়া যায়।",
    en: "An idea can seek at most 10 roles.",
  ),
  "IDEA_ROLE_NOT_OPEN": (
    bn: "এই ভূমিকাটি আর খোলা নেই।",
    en: "This role is no longer open.",
  ),
  "IDENTITY_REQUIRED": (
    bn: "আগে আপনার পরিচয় (এনআইডি ও সেলফি) যাচাই করুন।",
    en: "Verify your identity (NID and selfie) first.",
  ),
  "INTRODUCTION_ALREADY_PENDING": (
    bn: "এই বিশেষজ্ঞের কাছে আপনার একটি অনুরোধ এখনো অপেক্ষমাণ।",
    en: "You already have a pending request to this expert.",
  ),
  "INTRODUCTION_TRANSITION_NOT_ALLOWED": (
    bn: "এই ধাপ এখন সম্ভব নয়।",
    en: "That step isn't possible now.",
  ),
  "JOB_ALERT_FILTER_UNAVAILABLE": (
    bn: "এই ফিল্টার দিয়ে সতর্কবার্তা রাখা যায় না। অন্য এলাকা বা দক্ষতা বেছে নিন।",
    en: "An alert cannot use this filter. Pick another area or skill.",
  ),
  "LAST_MODERATOR": (
    bn: "দলে অন্তত একজন মডারেটর থাকতে হবে। আগে আরেকজন যোগ করুন।",
    en: "A group needs at least one moderator. Add another first.",
  ),
  "LAST_OWNER": (
    bn: "ব্যবসার অন্তত একজন মালিক থাকতে হবে। আগে আরেকজন মালিক যোগ করুন।",
    en: "A business needs at least one owner. Add another owner first.",
  ),
  "LEARNING_TERMS_INVALID": (
    bn: "শর্তের সাথে ফি বা ভাতা মিলছে না।",
    en: "The fee or stipend doesn't match the terms.",
  ),
  "MEMBER_LIMIT_REACHED": (
    bn: "একটি ব্যবসায় সর্বোচ্চ ৫০ জন সদস্য থাকতে পারে।",
    en: "A business can have at most 50 members.",
  ),
  "MENTOR_ALREADY_APPROVED": (
    bn: "আপনি ইতিমধ্যে অনুমোদিত মেন্টর।",
    en: "You are already an approved mentor.",
  ),
  "MENTOR_APPLICATION_PENDING": (
    bn: "আপনার মেন্টর আবেদন যাচাই করা হচ্ছে।",
    en: "Your mentor application is being reviewed.",
  ),
  "MENTOR_APPROVAL_REQUIRED": (
    bn: "শুধু অনুমোদিত মেন্টর এটি করতে পারেন। আগে মেন্টর হওয়ার আবেদন করুন।",
    en: "Only approved mentors can do this. Apply to become a mentor first.",
  ),
  "MENTOR_SUSPENDED": (
    bn: "আপনার মেন্টর প্রোফাইল স্থগিত আছে।",
    en: "Your mentor profile is suspended.",
  ),
  "MESSAGES_NOT_ALLOWED": (
    bn: "এই ব্যক্তি কাজে নিয়োগের পরেই বার্তা গ্রহণ করেন।",
    en: "This person accepts messages only after a hire.",
  ),
  "MULTI_WORKER_NOT_SUPPORTED": (
    bn: "এই কাজে এখন একজন কর্মীই নেওয়া যায়।",
    en: "This job can take only one worker for now.",
  ),
  "NOT_A_WORK_JOB": (
    bn: "এটি একটি শেখার সুযোগ। শেখার অংশ থেকে ব্যবহার করুন।",
    en: "This is a learning opportunity. Use the learning routes instead.",
  ),
  "NO_CONFIRMED_SESSIONS": (
    bn: "সমাপ্তির আগে শিক্ষার্থীকে অন্তত একটি ক্লাসে উপস্থিতি নিশ্চিত করতে হবে।",
    en: "The learner must confirm at least one session before completion.",
  ),
  "OFFERING_LIMIT_REACHED": (
    bn: "একটি ব্যবসা সর্বোচ্চ ১০০টি অফার রাখতে পারে।",
    en: "A business can list at most 100 offerings.",
  ),
  "OFFERING_PRICE_INVALID": (
    bn: "সর্বনিম্ন দাম সর্বোচ্চ দামের চেয়ে বেশি হতে পারে না।",
    en: "The lowest price can't be more than the highest.",
  ),
  "OFFERING_TITLE_REQUIRED": (
    bn: "অফারের একটি বাংলা বা ইংরেজি নাম দিন।",
    en: "Give the offering a title in Bangla or English.",
  ),
  "OPPORTUNITY_CLOSED": (
    bn: "এই সুযোগে এখন আবেদন নেওয়া হচ্ছে না।",
    en: "This opportunity is not taking applications.",
  ),
  "OWN_OPPORTUNITY": (
    bn: "নিজের সুযোগে আবেদন করা যায় না।",
    en: "You can't apply to your own opportunity.",
  ),
  "OWN_SUBJECT": (
    bn: "নিজের বা নিজের ব্যবসায় সহযোগিতার প্রস্তাব পাঠানো যায় না।",
    en: "You can't send a collaboration request to yourself or your own business.",
  ),
  "RATE_LIMITED": (
    bn: "দিনে ১০টি সহযোগিতার প্রস্তাব পাঠানো যায়। পরে আবার চেষ্টা করুন।",
    en: "You can send 10 collaboration requests a day. Try again later.",
  ),
  "REAPPLY_NOT_ALLOWED": (
    bn: "ভর্তির পর সরে যাওয়ায় এই সুযোগে আবার আবেদন করা যায় না।",
    en: "You left this opportunity after being accepted.",
  ),
  "REMOVED_FROM_GROUP": (
    bn: "একজন মডারেটর আপনাকে এই দল থেকে সরিয়েছেন।",
    en: "A moderator removed you from this group.",
  ),
  "REVERIFICATION_REQUIRED": (
    bn: "কাজ চালিয়ে যেতে আবার পরিচয় যাচাই করুন।",
    en: "Identity re-verification is required before marketplace actions.",
  ),
  "REVIEW_NOT_ALLOWED": (
    bn: "সেশন শেষ হলে উপস্থিত অংশগ্রহণকারীরা মতামত দিতে পারেন।",
    en: "Feedback opens for people who attended, once the session is completed.",
  ),
  "REVIEW_SUBJECT_UNSUPPORTED": (
    bn: "এই ধরনের রিভিউ এখনো চালু হয়নি।",
    en: "Reviews of this kind are not available yet.",
  ),
  "ROLE_REQUIRED": (
    bn: "এই কাজের অনুমতি আপনার অ্যাকাউন্টে এখনো চালু হয়নি। নতুন অনুমোদন হলে কয়েক মিনিট পরে আবার চেষ্টা করুন।",
    en: "Your account does not have this permission yet. If it was just approved, try again in a few minutes.",
  ),
  "SEATS_FULL": (bn: "সব আসন পূর্ণ হয়ে গেছে।", en: "Every seat is taken."),
  "SESSION_DETAILS_INVALID": (
    bn: "একটি তথ্য নেই বা ভুল (`field` দেখুন)।",
    en: "A detail is missing or invalid.",
  ),
  "SESSION_FULL": (
    bn: "এই সেশনের সব জায়গা পূর্ণ।",
    en: "Every place in this session is taken.",
  ),
  "SESSION_IN_FUTURE": (
    bn: "ক্লাস হয়ে যাওয়ার পরে নথিভুক্ত করুন।",
    en: "Record a session after it has happened.",
  ),
  "SESSION_NOT_STARTED": (
    bn: "সেশন শুরু হওয়ার পর উপস্থিতি বা সমাপ্তি দিন।",
    en: "Mark attendance or complete the session once it has started.",
  ),
  "SESSION_TRANSITION_NOT_ALLOWED": (
    bn: "সেশনের বর্তমান অবস্থায় এটি সম্ভব নয়।",
    en: "Not possible in the session's current state.",
  ),
  "SLOT_IN_PAST": (
    bn: "এই সময় পেরিয়ে গেছে। পরের কোনো সময় বেছে নিন।",
    en: "That time has passed. Pick a later time.",
  ),
  "SLOT_UNAVAILABLE": (
    bn: "বিশেষজ্ঞ ওই সময়ে ফাঁকা নেই।",
    en: "The expert isn't available at that time.",
  ),
  "SUBSCRIPTION_REQUIRED": (
    bn: "আপনার সাবস্ক্রিপশন চালু নেই বা মেয়াদ শেষ। চালিয়ে যেতে নবায়ন করুন।",
    en: "Your subscription is inactive or expired. Renew it to continue using this feature.",
  ),
  "TRAINING_ANSWER_INVALID": (
    bn: "কিছু উত্তর বোঝা যায়নি। প্রশ্নগুলো আবার দেখুন।",
    en: "Some answers could not be read. Check the questions again.",
  ),
  "TRAINING_ATTEMPT_EXPIRED": (
    bn: "পরীক্ষার সময় শেষ হয়ে গেছে। নতুন করে শুরু করুন।",
    en: "The test time is over. Start again.",
  ),
  "TRAINING_ATTEMPT_SUBMITTED": (
    bn: "এই পরীক্ষা আগেই জমা হয়েছে।",
    en: "This test was already submitted.",
  ),
  "TRAINING_TEST_UNAVAILABLE": (
    bn: "এই কোর্সের পরীক্ষা এখন নেওয়া যাচ্ছে না।",
    en: "The test for this course is not available now.",
  ),
  "UPLOAD_CONTENT_INVALID": (
    bn: "ফাইলটি ছবি হিসেবে পড়া যায়নি। অন্য ছবি দিন।",
    en: "The file could not be read as an image. Use another photo.",
  ),
  "UPLOAD_KEY_INVALID": (
    bn: "আপলোড সম্পূর্ণ হয়নি। আবার চেষ্টা করুন।",
    en: "The upload did not finish. Try again.",
  ),
  "UPLOAD_METADATA_MISMATCH": (
    bn: "আপলোড সম্পূর্ণ হয়নি। আবার চেষ্টা করুন।",
    en: "The upload did not finish. Try again.",
  ),
  "UPLOAD_REQUEST_INVALID": (
    bn: "এই ধরনের ফাইল আপলোড করা যায় না।",
    en: "This type of file cannot be uploaded.",
  ),
  "UPLOAD_SIZE_MISMATCH": (
    bn: "আপলোড সম্পূর্ণ হয়নি। আবার চেষ্টা করুন।",
    en: "The upload did not finish. Try again.",
  ),
  "USER_BLOCKED": (
    bn: "এই ব্যক্তির সাথে যোগাযোগ করা যাবে না।",
    en: "You can't interact with this person.",
  ),
  "USE_BUSINESS_VERIFICATION": (
    bn: "ব্যবসার পাতা থেকে ব্যবসা যাচাই করুন (শুধু মালিক)।",
    en: "Verify a business from its page.",
  ),
  "USE_MENTOR_APPLICATION": (
    bn: "মেন্টর হতে মেন্টর আবেদন ফর্ম ব্যবহার করুন।",
    en: "Apply to become a mentor with POST /me/mentor/application.",
  ),
  "WOMEN_ONLY": (
    bn: "এটি শুধু নারীদের সেশন।",
    en: "This is a women-only session (open to profiles marked female).",
  ),
  "WORKER_ROLE_REQUIRED": (
    bn: "এটি করতে কাজের মোড চালু করুন।",
    en: "Turn on work mode to do this.",
  ),
};

/// Server `messageKey` to (Bangla, English), from the same doc (backend
/// integration 37f29e5). One code can mean different things by context
/// (IDENTITY_REQUIRED for mentors, ideas, groups or women-only spaces), so
/// the key wins over the code when both are known.
const serverMessageKeyCopy = <String, ({String bn, String en})>{
  "error.common.idempotency_key_reused": (
    bn: "এই অনুরোধটি আগের একটি অনুরোধের সাথে মিলে গেছে। পাতাটি হালনাগাদ করে আবার চেষ্টা করুন।",
    en: "This request clashed with an earlier one. Refresh and try again.",
  ),
  "error.common.idempotency_in_progress": (
    bn: "আগের অনুরোধটি এখনও চলছে। একটু পরে আবার চেষ্টা করুন।",
    en: "Your earlier request is still being processed. Try again in a moment.",
  ),
  "error.common.idempotency_key_invalid": (
    bn: "অনুরোধটি পাঠানো যায়নি। আবার চেষ্টা করুন।",
    en: "The request could not be sent. Try again.",
  ),
  "error.common.invalid_reference": (
    bn: "বেছে নেওয়া একটি তথ্য আর নেই। হালনাগাদ করে আবার বেছে নিন।",
    en: "Something you chose no longer exists. Refresh and choose again.",
  ),
  "error.job.state_changed": (
    bn: "কাজটি এইমাত্র বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।",
    en: "This job was just updated. Refresh and try again.",
  ),
  "error.job.expired": (
    bn: "এই কাজে আর আবেদন নেওয়া হচ্ছে না।",
    en: "This job is no longer taking applications.",
  ),
  "error.job.multi_worker_not_supported": (
    bn: "একাধিক কর্মীর কাজ এখনও চালু হয়নি। প্রতিজন কর্মীর জন্য আলাদা কাজ দিন।",
    en: "Jobs for more than one worker are not available yet. Post one job per worker.",
  ),
  "error.job.slot_in_past": (
    bn: "প্রস্তাবিত সময় পেরিয়ে গেছে।",
    en: "The proposed time has already passed.",
  ),
  "error.job.category_policy_unmet": (
    bn: "এই ধরনের কাজের কিছু শর্ত এখনও পূরণ হয়নি।",
    en: "Some requirements for this kind of work are not met yet.",
  ),
  "error.job.worker_role_required": (
    bn: "এই অ্যাকাউন্টে কাজ নেওয়ার ব্যবস্থা চালু নেই।",
    en: "This account is not set up to take work.",
  ),
  "error.jobs.identity_required": (
    bn: "কাজে আবেদন বা নিশ্চিত করার আগে পরিচয় (এনআইডি ও সেলফি) যাচাই করুন।",
    en: "Verify your identity (NID and selfie) before applying for or confirming work.",
  ),
  "error.jobs.worker_not_verified": (
    bn: "এই কর্মীর পরিচয় এখনও যাচাই হয়নি, তাই বুক করা যাবে না।",
    en: "This worker hasn't verified their identity yet, so they can't be booked.",
  ),
  "error.learning.session_before_enrolment": (
    bn: "শিক্ষার্থী ভর্তি হওয়ার আগের তারিখে সেশন লেখা যায় না।",
    en: "A learning session can't be dated more than a week before the learner was enrolled.",
  ),
  "error.job_alert.duplicate": (
    bn: "এই ফিল্টারে আপনার আগেই একটি সতর্কতা আছে।",
    en: "You already have an alert for these filters.",
  ),
  "error.job_alert.limit": (
    bn: "সর্বোচ্চ সংখ্যক কাজের সতর্কতা আছে। আগে একটি মুছুন।",
    en: "You have the most job alerts allowed. Delete one first.",
  ),
  "error.job_alert.filter_unavailable": (
    bn: "বেছে নেওয়া ক্যাটাগরি, দক্ষতা বা এলাকা পাওয়া যাচ্ছে না।",
    en: "A chosen category, skill or area is not available.",
  ),
  "error.business.owner_required": (
    bn: "শুধু মালিক এটি করতে পারেন।",
    en: "Only an owner can do this.",
  ),
  "error.job.not_closable": (
    bn: "শুধু খসড়া বা কেউ বুক না করা খোলা পোস্ট বন্ধ করা যায়। আগে বুকিংটি বাতিল করুন।",
    en: "Only a draft or an open post nobody is booked for can be closed. Cancel the booking first.",
  ),
  "error.jobs.booking_already_pending": (
    bn: "এই সময়ের জন্য এই কর্মীর কাছে একটি বুকিং অনুরোধ অপেক্ষায় আছে।",
    en: "This worker already has a booking request waiting for this time.",
  ),
  "error.account.restricted": (
    bn: "আপনার অ্যাকাউন্টে কাজের সুবিধা সাময়িকভাবে সীমিত।",
    en: "Marketplace actions are temporarily restricted.",
  ),
  "error.account.reverification_required": (
    bn: "কাজ চালিয়ে যেতে আবার পরিচয় যাচাই করুন।",
    en: "Identity re-verification is required before marketplace actions.",
  ),
  "error.account.suspended": (
    bn: "এই অ্যাকাউন্ট স্থগিত আছে।",
    en: "This account is suspended.",
  ),
  "error.account.unavailable": (
    bn: "এই অ্যাকাউন্ট ব্যবহার করা যাচ্ছে না।",
    en: "This account is unavailable.",
  ),
  "error.ai.consent_required": (
    bn: "আগে আপনার তথ্য দিয়ে AI ব্যবহারের অনুমতি দিন।",
    en: "Allow KAAJ to use AI with your information first.",
  ),
  "error.ai.consent_version": (
    bn: "অনুমতির লেখা বদলেছে। সর্বশেষ সংস্করণটি দেখান।",
    en: "The consent text has changed. Show the latest version.",
  ),
  "error.ai.declined": (
    bn: "AI সহকারী এটি বিশ্লেষণ করতে পারেনি। লেখা বদলে আবার চেষ্টা করুন।",
    en: "The AI assistant couldn't analyse this. Edit the text and try again.",
  ),
  "error.ai.disabled": (
    bn: "এই মুহূর্তে AI সুবিধা পাওয়া যাচ্ছে না।",
    en: "AI features are not available right now.",
  ),
  "error.ai.idea_consent_required": (
    bn: "আগে এই আইডিয়ার জন্য AI বিশ্লেষণ চালু করুন।",
    en: "Turn on AI analysis for this idea first.",
  ),
  "error.ai.quota_exceeded": (
    bn: "আজকের AI অনুরোধ শেষ। আগামীকাল আবার চেষ্টা করুন।",
    en: "You have used today's AI requests for this feature.",
  ),
  "error.ai.unavailable": (
    bn: "AI সহকারী এখন ব্যস্ত। কয়েক মিনিট পরে আবার চেষ্টা করুন।",
    en: "The AI assistant is busy. Please try again in a few minutes.",
  ),
  "error.business.already_member": (
    bn: "এই ব্যক্তি ইতিমধ্যে সদস্য বা আমন্ত্রিত।",
    en: "This person is already a member or invited.",
  ),
  "error.business.already_verified": (
    bn: "এই ব্যবসাটি ইতিমধ্যে যাচাই করা।",
    en: "This business is already verified.",
  ),
  "error.business.category_slug_taken": (
    bn: "এই স্লাগে আগেই একটি খাত আছে।",
    en: "A sector with this slug already exists.",
  ),
  "error.business.last_owner": (
    bn: "ব্যবসার অন্তত একজন মালিক থাকতে হবে। আগে আরেকজন মালিক যোগ করুন।",
    en: "A business needs at least one owner. Add another owner first.",
  ),
  "error.business.limit_reached": (
    bn: "আপনি সর্বোচ্চ ৫টি ব্যবসার মালিক হতে পারেন।",
    en: "You can own at most 5 businesses.",
  ),
  "error.business.member_limit": (
    bn: "একটি ব্যবসায় সর্বোচ্চ ৫০ জন সদস্য থাকতে পারে।",
    en: "A business can have at most 50 members.",
  ),
  "error.business.not_registered": (
    bn: "শুধু ট্রেড লাইসেন্স নম্বরসহ নিবন্ধিত ব্যবসা যাচাই করা যায়।",
    en: "Only a registered business with a trade licence number can be verified.",
  ),
  "error.business.offering_limit": (
    bn: "একটি ব্যবসা সর্বোচ্চ ১০০টি অফার রাখতে পারে।",
    en: "A business can list at most 100 offerings.",
  ),
  "error.business.offering_price_invalid": (
    bn: "সর্বনিম্ন দাম সর্বোচ্চ দামের চেয়ে বেশি হতে পারে না।",
    en: "The lowest price can't be more than the highest.",
  ),
  "error.business.offering_title_required": (
    bn: "অফারের একটি বাংলা বা ইংরেজি নাম দিন।",
    en: "Give the offering a title in Bangla or English.",
  ),
  "error.business.profile_incomplete": (
    bn: "ব্যবসা সবার জন্য প্রকাশের আগে খাত ও এলাকা যোগ করুন।",
    en: "Add a sector and an area before making the business public.",
  ),
  "error.business.suspended": (
    bn: "এই ব্যবসাটি KAAJ মডারেশন স্থগিত করেছে।",
    en: "This business is suspended by KAAJ moderation.",
  ),
  "error.business.use_verification": (
    bn: "ব্যবসার পাতা থেকে ব্যবসা যাচাই করুন (শুধু মালিক)।",
    en: "Verify a business from its page.",
  ),
  "error.chat.messages_after_hire_only": (
    bn: "এই ব্যক্তি কাজে নিয়োগের পরেই বার্তা গ্রহণ করেন।",
    en: "This person accepts messages only after a hire.",
  ),
  "error.collaboration.already_open": (
    bn: "এ বিষয়ে আপনার একটি প্রস্তাব এখনো চলমান।",
    en: "You already have an open request about this.",
  ),
  "error.collaboration.daily_limit": (
    bn: "দিনে ১০টি সহযোগিতার প্রস্তাব পাঠানো যায়। পরে আবার চেষ্টা করুন।",
    en: "You can send 10 collaboration requests a day. Try again later.",
  ),
  "error.collaboration.own_subject": (
    bn: "নিজের বা নিজের ব্যবসায় সহযোগিতার প্রস্তাব পাঠানো যায় না।",
    en: "You can't send a collaboration request to yourself or your own business.",
  ),
  "error.collaboration.subject_unsupported": (
    bn: "এই ধরনের বিষয়ে প্রস্তাব এখনো চালু হয়নি।",
    en: "Requests about this kind of subject are not available yet.",
  ),
  "error.collaboration.transition_not_allowed": (
    bn: "এই ধাপ এখন সম্ভব নয়।",
    en: "That step isn't possible now.",
  ),
  "error.community.group_limit": (
    bn: "আপনি সর্বোচ্চ ৫টি দল শুরু করতে পারেন।",
    en: "You can start at most 5 groups.",
  ),
  "error.community.identity_required": (
    bn: "দল শুরু করার আগে পরিচয় যাচাই করুন।",
    en: "Verify your identity (NID and selfie) before starting a group.",
  ),
  "error.community.last_moderator": (
    bn: "দলে অন্তত একজন মডারেটর থাকতে হবে। আগে আরেকজন যোগ করুন।",
    en: "A group needs at least one moderator. Add another first.",
  ),
  "error.community.removed": (
    bn: "একজন মডারেটর আপনাকে এই দল থেকে সরিয়েছেন।",
    en: "A moderator removed you from this group.",
  ),
  "error.community.transition_not_allowed": (
    bn: "এই সদস্যপদে এখন এটি সম্ভব নয়।",
    en: "That isn't possible for this membership now.",
  ),
  "error.community.women_only": (
    bn: "এটি শুধু নারীদের দল।",
    en: "This is a women-only group (open to profiles marked female).",
  ),
  "error.idea.access_already_granted": (
    bn: "আপনি ইতিমধ্যে এই আইডিয়ার বিস্তারিত দেখতে পারেন।",
    en: "You can already see this idea's details.",
  ),
  "error.idea.access_already_requested": (
    bn: "আপনি আগেই অনুরোধ করেছেন; মালিক এখনো উত্তর দেননি।",
    en: "You already asked; the owner hasn't answered yet.",
  ),
  "error.idea.access_transition_not_allowed": (
    bn: "এই অনুরোধটি এভাবে বদলানো যায় না।",
    en: "That access request can't be changed this way.",
  ),
  "error.idea.already_converted": (
    bn: "এই আইডিয়া ইতিমধ্যে একটি ব্যবসা।",
    en: "This idea is already a business.",
  ),
  "error.idea.collaboration_not_agreed": (
    bn: "দুজনে সম্মত হওয়া প্রস্তাব থেকে দলের সদস্য যোগ করুন।",
    en: "Add a team member from a collaboration request you both agreed.",
  ),
  "error.idea.confidentiality_required": (
    bn: "বিস্তারিত চাইতে গোপনীয়তার শর্ত মেনে নিন।",
    en: "Accept the confidentiality notice to ask for the details.",
  ),
  "error.idea.daily_limit": (
    bn: "দিনে ১০টি আইডিয়ার বিস্তারিত চাওয়া যায়। পরে আবার চেষ্টা করুন।",
    en: "You can ask about 10 ideas a day. Try again later.",
  ),
  "error.idea.identity_required": (
    bn: "আইডিয়া সবার জন্য প্রকাশের আগে পরিচয় (এনআইডি ও সেলফি) যাচাই করুন।",
    en: "Verify your identity (NID and selfie) before making an idea public.",
  ),
  "error.idea.limit_reached": (
    bn: "আপনি সর্বোচ্চ ২০টি আইডিয়া রাখতে পারেন।",
    en: "You can have at most 20 ideas.",
  ),
  "error.idea.role_limit": (
    bn: "একটি আইডিয়ায় সর্বোচ্চ ১০টি ভূমিকা চাওয়া যায়।",
    en: "An idea can seek at most 10 roles.",
  ),
  "error.idea.role_not_open": (
    bn: "এই ভূমিকাটি আর খোলা নেই।",
    en: "This role is no longer open.",
  ),
  "error.introduction.already_pending": (
    bn: "এই বিশেষজ্ঞের কাছে আপনার একটি অনুরোধ এখনো অপেক্ষমাণ।",
    en: "You already have a pending request to this expert.",
  ),
  "error.introduction.daily_limit": (
    bn: "দিনে ৫টি পরিচয়ের অনুরোধ পাঠানো যায়। পরে আবার চেষ্টা করুন।",
    en: "You can send 5 introduction requests a day. Try again later.",
  ),
  "error.introduction.idea_access_owner_only": (
    bn: "শুধু আইডিয়ার মালিক বিস্তারিত দেখার অনুমতি দিতে পারেন।",
    en: "Only the idea's owner can offer access to its details.",
  ),
  "error.introduction.transition_not_allowed": (
    bn: "এই ধাপ এখন সম্ভব নয়।",
    en: "That step isn't possible now.",
  ),
  "error.job.gender_restriction": (
    bn: "কাজ কোনো এক লিঙ্গের জন্য সীমিত করা যায় না। কাজ ও শর্তগুলো লিখুন।",
    en: "Jobs can't be limited to one gender. Describe the work and the conditions instead.",
  ),
  "error.job.hiring_unavailable": (
    bn: "এই কাজে এই কর্মীকে নেওয়া যাবে না।",
    en: "This worker can't be hired for this job.",
  ),
  "error.job.not_work": (
    bn: "এটি একটি শেখার সুযোগ। শেখার অংশ থেকে ব্যবহার করুন।",
    en: "This is a learning opportunity. Use the learning routes instead.",
  ),
  "error.jobs.slot_unavailable": (
    bn: "বিশেষজ্ঞ ওই সময়ে ফাঁকা নেই।",
    en: "The expert is not available at that time. Pick another time.",
  ),
  "error.learning.application_not_withdrawable": (
    bn: "এই আবেদন আর প্রত্যাহার করা যায় না।",
    en: "This application can no longer be withdrawn (declined or expired).",
  ),
  "error.learning.closed": (
    bn: "এই সুযোগে এখন আবেদন নেওয়া হচ্ছে না।",
    en: "This opportunity is not taking applications.",
  ),
  "error.learning.enrolment_not_active": (
    bn: "শুধু চলমান ভর্তির জন্য ক্লাস নথিভুক্ত করা যায়।",
    en: "Sessions can be recorded only for an active enrolment.",
  ),
  "error.learning.no_confirmed_sessions": (
    bn: "সমাপ্তির আগে শিক্ষার্থীকে অন্তত একটি ক্লাসে উপস্থিতি নিশ্চিত করতে হবে।",
    en: "The learner must confirm at least one session before completion.",
  ),
  "error.learning.own_opportunity": (
    bn: "নিজের সুযোগে আবেদন করা যায় না।",
    en: "You can't apply to your own opportunity.",
  ),
  "error.learning.reapply_not_allowed": (
    bn: "ভর্তির পর সরে যাওয়ায় এই সুযোগে আবার আবেদন করা যায় না।",
    en: "You left this opportunity after being accepted.",
  ),
  "error.learning.seats_full": (
    bn: "সব আসন পূর্ণ হয়ে গেছে।",
    en: "Every seat is taken.",
  ),
  "error.learning.session_in_future": (
    bn: "ক্লাস হয়ে যাওয়ার পরে নথিভুক্ত করুন।",
    en: "Record a session after it has happened.",
  ),
  "error.learning.terms_invalid": (
    bn: "শর্তের সাথে ফি বা ভাতা মিলছে না।",
    en: "The fee or stipend doesn't match the terms.",
  ),
  "error.mentor.already_approved": (
    bn: "আপনি ইতিমধ্যে অনুমোদিত মেন্টর।",
    en: "You are already an approved mentor.",
  ),
  "error.mentor.application_pending": (
    bn: "আপনার মেন্টর আবেদন যাচাই করা হচ্ছে।",
    en: "Your mentor application is being reviewed.",
  ),
  "error.mentor.approval_required": (
    bn: "শুধু অনুমোদিত মেন্টর এটি করতে পারেন। আগে মেন্টর হওয়ার আবেদন করুন।",
    en: "Only approved mentors can do this. Apply to become a mentor first.",
  ),
  "error.mentor.identity_required": (
    bn: "মেন্টর হওয়ার আবেদনের আগে পরিচয় (এনআইডি ও সেলফি) যাচাই করুন।",
    en: "Verify your identity (NID and selfie) before applying to mentor.",
  ),
  "error.mentor.suspended": (
    bn: "আপনার মেন্টর প্রোফাইল স্থগিত আছে।",
    en: "Your mentor profile is suspended.",
  ),
  "error.mentor.use_application": (
    bn: "মেন্টর হতে মেন্টর আবেদন ফর্ম ব্যবহার করুন।",
    en: "Apply to become a mentor with POST /me/mentor/application.",
  ),
  "error.profile.gender_locked": (
    bn: "পরিচয় যাচাইয়ের পর লিঙ্গ বদলানো যায় না। সংশোধনের জন্য সাপোর্টে যোগাযোগ করুন।",
    en: "Gender cannot be changed after identity verification. Contact support to correct it.",
  ),
  "error.review.not_allowed": (
    bn: "সেশন শেষ হলে উপস্থিত অংশগ্রহণকারীরা মতামত দিতে পারেন।",
    en: "Feedback opens for people who attended, once the session is completed.",
  ),
  "error.review.subject_unsupported": (
    bn: "এই ধরনের রিভিউ এখনো চালু হয়নি।",
    en: "Reviews of this kind are not available yet.",
  ),
  "error.safety.blocked": (
    bn: "এই ব্যক্তির সাথে যোগাযোগ করা যাবে না।",
    en: "You can't interact with this person.",
  ),
  "error.session.consultation_not_accepted": (
    bn: "বিশেষজ্ঞ পরামর্শটি গ্রহণ করলে চ্যাট খুলবে।",
    en: "The chat opens once the expert accepts the consultation.",
  ),
  "error.session.details_invalid": (
    bn: "একটি তথ্য নেই বা ভুল (`field` দেখুন)।",
    en: "A detail is missing or invalid.",
  ),
  "error.session.full": (
    bn: "এই সেশনের সব জায়গা পূর্ণ।",
    en: "Every place in this session is taken.",
  ),
  "error.session.not_started": (
    bn: "সেশন শুরু হওয়ার পর উপস্থিতি বা সমাপ্তি দিন।",
    en: "Mark attendance or complete the session once it has started.",
  ),
  "error.session.transition_not_allowed": (
    bn: "সেশনের বর্তমান অবস্থায় এটি সম্ভব নয়।",
    en: "Not possible in the session's current state.",
  ),
  "error.session.women_only": (
    bn: "এটি শুধু নারীদের সেশন।",
    en: "This is a women-only session (open to profiles marked female).",
  ),
  "error.subscription.required": (
    bn: "আপনার সাবস্ক্রিপশন চালু নেই বা মেয়াদ শেষ। চালিয়ে যেতে নবায়ন করুন।",
    en: "Your subscription is inactive or expired. Renew it to continue using this feature.",
  ),
  "error.training.slug_immutable": (
    bn: "কোর্সের স্লাগ বদলানো যায় না।",
    en: "A course's slug can't change.",
  ),
  "error.training.slug_taken": (
    bn: "এই স্লাগে আগেই একটি কোর্স আছে।",
    en: "A course with this slug already exists.",
  ),
  "error.women_only.identity_required": (
    bn: "নারীদের দল ও সেশনে যোগ দিতে পরিচয় (এনআইডি ও সেলফি) যাচাই করুন।",
    en: "Verify your identity (NID and selfie) to join women-only groups and sessions.",
  ),
};
