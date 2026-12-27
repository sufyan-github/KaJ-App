// Bilingual page copy. Bangla is the default language; keep both languages in step.

export const SUPPORT_EMAIL = 'abusufyan.cse20@gmail.com';
export const SUPPORT_PHONE = '01776669345';
export const SUPPORT_PHONE_INTL = '+8801776669345';
export const SMS_SHORTCODE = '21213';
export const APP_URL = './app/';

export const meta = {
  bn: {
    title: 'KAAJ: রাজশাহীতে কাজ আর কাজের মানুষ',
    description: 'রাজশাহীর খোলা কাজগুলো ব্রাউজারেই দেখুন, সাইন আপ ছাড়া। কাজ করতে বা করাতে চাইলে নম্বর দিয়ে শুরু করুন। দিনে ২.৭৮ টাকা, ভ্যাটসহ।',
  },
  en: {
    title: 'KAAJ: local jobs and workers in Rajshahi',
    description: 'See the jobs open in Rajshahi in your browser, no sign-up needed. To work or to hire, start with your number. Tk 2.78 a day, VAT included.',
  },
};

export const copy = {
  bn: {
    skip: 'মূল অংশে যান', homeLabel: 'KAAJ হোম', navLabel: 'প্রধান মেনু',
    nav: [['how', 'যেভাবে চলে'], ['pricing', 'খরচ'], ['safety', 'নিরাপত্তা'], ['faq', 'প্রশ্ন']],
    langSwitch: 'English', langSwitchLabel: 'Switch to English',
    openApp: 'অ্যাপ খুলুন',

    heroTitle: ['কাজ লাগবে?', 'কাজের মানুষ লাগবে?'],
    heroBody: 'রাজশাহীর কাজ আর কাজের মানুষ, দুটোই KAAJ-এ। আগে ঘুরে দেখুন, পছন্দ হলে সাইন আপ করুন।',
    openBrowser: 'ব্রাউজারে খুলুন', getAndroid: 'Android অ্যাপ নামান',
    heroNote: 'সাইন আপ ছাড়াই খোলা কাজগুলো দেখা যায়',
    phoneAlt: 'KAAJ অ্যাপের হোম: সার্চ, কাজ পোস্ট করার বোতাম আর আট ধরনের সেবা।',

    findTitle: 'কাজ খুঁজছেন', hireTitle: 'কাজ করাবেন',
    findSteps: ['এলাকা আর দক্ষতা দিন', 'পরিচয় যাচাই করে নিজের দামে আবেদন করুন', 'কাজ করে হাতে হাতে টাকা নিন'],
    hireSteps: ['কী কাজ, কবে, কত টাকা লিখুন', 'রেটিং দেখে মানুষ বাছুন', 'কাজ শেষে টাকা দিন, রেটিং দিন'],

    moreTitle: 'কাজের বাইরেও',
    more: [
      ['learn', 'শেখা', 'ছোট পাঠ, পরীক্ষা, সার্টিফিকেট'],
      ['business', 'ব্যবসা', 'নিজের ব্যবসার পেজ আর পার্টনার'],
      ['community', 'কমিউনিটি', 'অভিজ্ঞদের সঙ্গে সেশন আর গ্রুপ'],
      ['diary', 'কাজের খাতা', 'কবে কত আয়, নিজের হিসাব'],
    ],

    priceTitle: 'দিনে ২.৭৮ টাকা, ভ্যাটসহ',
    priceBody: 'রবি বা সার্কেলের ব্যালেন্স থেকে রোজ কাটে, আপনি বন্ধ না করা পর্যন্ত। কাজের টাকা থেকে KAAJ কোনো কমিশন নেয় না।',
    stopTitle: 'বন্ধ করা এক চাপে',
    stopBefore: 'অ্যাপের সাবস্ক্রিপশন পেজ থেকে, অথবা', stopAfter: 'লিখে 21213 নম্বরে SMS।',
    stopWarning: 'শুধু অ্যাপ মুছে ফেললে টাকা কাটা বন্ধ হয় না।',
    stopSms: 'বন্ধের SMS লিখুন',

    safeTitle: 'অচেনা মানুষ, চেনা নিয়ম',
    safeBody: 'পরিচয় যাচাই, দুই পক্ষের রেটিং, আর সমস্যা হলে অ্যাপ থেকেই রিপোর্ট। সাইন আপ ছাড়া কাজের তালিকায় কারও নাম, ফোন বা ঠিকানা দেখা যায় না।',

    downloadTitle: 'Android ফোনে নামান',
    download: 'APK নামান', releaseLink: 'রিলিজের বিস্তারিত',
    version: 'ভার্সন', needs: 'Android 8.0 বা নতুন',
    checksum: 'ফাইল যাচাই করবেন? SHA-256',
    installSteps: [
      ['APK নামান', 'ফাইল প্রায় {size} MB, Wi-Fi হলে ভালো।'],
      ['ফাইলটা খুলুন', 'নোটিফিকেশন থেকে, অথবা Files → Downloads।'],
      ['অনুমতি দিন', 'ফোন জিজ্ঞেস করলে “Install unknown apps” চালু করুন।'],
      ['Install চাপুন', 'তারপর KAAJ খুলুন।'],
    ],

    faqTitle: 'যা জানতে চান',
    contactTitle: 'সরাসরি কথা বলুন', location: 'রাজশাহী, বাংলাদেশ',

    privacy: 'গোপনীয়তা', terms: 'শর্ত', deleteAccount: 'অ্যাকাউন্ট মুছুন', contact: 'যোগাযোগ',
    emergency: 'জরুরি বিপদে ৯৯৯', backHome: 'হোমে ফিরুন', updated: 'সর্বশেষ আপডেট: ২৫ ডিসেম্বর ২০২৬',
  },
  en: {
    skip: 'Skip to main content', homeLabel: 'KAAJ home', navLabel: 'Main navigation',
    nav: [['how', 'How it works'], ['pricing', 'Price'], ['safety', 'Safety'], ['faq', 'Questions']],
    langSwitch: 'বাংলা', langSwitchLabel: 'বাংলায় দেখুন',
    openApp: 'Open the app',

    heroTitle: ['Need work?', 'Need a worker?'],
    heroBody: 'Jobs and workers in Rajshahi, both on KAAJ. Look around first and sign up if you like it.',
    openBrowser: 'Open in browser', getAndroid: 'Get the Android app',
    heroNote: 'You can see open jobs without signing up',
    phoneAlt: 'The home screen of the KAAJ app: search, a button to post a job, and eight kinds of service.',

    findTitle: 'Looking for work', hireTitle: 'Hiring someone',
    findSteps: ['Set your area and skills', 'Verify your identity and apply at your own price', 'Do the job and get paid in cash'],
    hireSteps: ['Write the job, the day and the pay', 'Choose a person by their ratings', 'Pay when it is done and leave a rating'],

    moreTitle: 'More than jobs',
    more: [
      ['learn', 'Learn', 'Short lessons, tests and certificates'],
      ['business', 'Business', 'A page for your business, and partners'],
      ['community', 'Community', 'Sessions and groups with experienced people'],
      ['diary', 'Work diary', 'Your own record of what you earned and when'],
    ],

    priceTitle: 'Tk 2.78 a day, VAT included',
    priceBody: 'Taken daily from your Robi or Cirkle balance until you stop it. KAAJ takes no commission from job payments.',
    stopTitle: 'Stop with one tap',
    stopBefore: 'On the subscription page in the app, or send', stopAfter: 'by SMS to 21213.',
    stopWarning: 'Deleting the app alone does not stop the charge.',
    stopSms: 'Write the stop SMS',

    safeTitle: 'New people, clear rules',
    safeBody: 'Identity checks, ratings from both sides, and reporting inside the app. Without an account, nobody sees a name, phone number or address in the job list.',

    downloadTitle: 'Get it on Android',
    download: 'Download APK', releaseLink: 'Release details',
    version: 'Version', needs: 'Android 8.0 or newer',
    checksum: 'Checking the file? SHA-256',
    installSteps: [
      ['Download the APK', 'About {size} MB, so Wi-Fi is better.'],
      ['Open the file', 'From the notification, or Files → Downloads.'],
      ['Allow it', 'If your phone asks, turn on “Install unknown apps”.'],
      ['Tap Install', 'Then open KAAJ.'],
    ],

    faqTitle: 'Good to know',
    contactTitle: 'Talk to us', location: 'Rajshahi, Bangladesh',

    privacy: 'Privacy', terms: 'Terms', deleteAccount: 'Delete account', contact: 'Contact',
    emergency: 'In an emergency call 999', backHome: 'Back to home', updated: 'Last updated: 25 December 2026',
  },
};

export const faqs = {
  bn: [
    ['কোন সিম লাগবে?', 'সাইন আপ করতে রবি (018) বা সার্কেল (016) নম্বর লাগবে। অন্য সিম দিয়ে এখন শুধু খোলা কাজ আর কোর্সের তালিকা দেখা যায়।'],
    ['টাকা কখন থেকে কাটবে?', 'সাইন আপের OTP দিলে সাবস্ক্রিপশন চালু হয়, তখন থেকে রোজ ২.৭৮ টাকা, ভ্যাটসহ। শুধু ঘুরে দেখলে কোনো টাকা কাটে না।'],
    ['বন্ধ করব কীভাবে?', 'অ্যাপে সাবস্ক্রিপশন পেজ থেকে বন্ধ করুন, অথবা STOP kaaj লিখে 21213 নম্বরে SMS পাঠান। শুধু অ্যাপ মুছলে চার্জ বন্ধ হয় না।'],
    ['ব্যবহার না করলেও কি টাকা কাটবে?', 'হ্যাঁ, বন্ধ না করা পর্যন্ত কাটে। তবে টানা ৩০ দিন অ্যাপ না খুললে KAAJ নিজে থেকেই অপারেটরকে চার্জ বন্ধ করতে বলে।'],
    ['কাজের টাকা কীভাবে পাব?', 'যিনি কাজ করান তিনি সরাসরি আপনাকে নগদে দেন। KAAJ মাঝখান থেকে কিছু কাটে না।'],
    ['পরিচয় যাচাই কেন?', 'কাজে আবেদন করার আগে কর্মীদের NID আর সেলফি দিয়ে যাচাই করতে হয়, যাতে দুই পক্ষই নিশ্চিন্ত থাকেন।'],
    ['OTP আসছে না?', '৬০ সেকেন্ড অপেক্ষা করে আবার পাঠান। নম্বরটা রবি বা সার্কেল কি না দেখে নিন।'],
    ['রাজশাহীর বাইরে চলবে?', 'এখন শুধু রাজশাহীতে। অন্য শহর পরে আসবে।'],
  ],
  en: [
    ['Which SIM do I need?', 'You need a Robi (018) or Cirkle (016) number to sign up. With another SIM you can only look at the lists of open jobs and courses for now.'],
    ['When does the charge start?', 'Entering the sign-up OTP starts the subscription, and from then it is Tk 2.78 a day, VAT included. Looking around costs nothing.'],
    ['How do I stop it?', 'Stop it on the subscription page in the app, or send STOP kaaj by SMS to 21213. Deleting the app alone does not stop the charge.'],
    ['Am I charged if I don’t use it?', 'Yes, until you stop it. But if you don’t open the app for 30 days in a row, KAAJ asks the operator to stop the charge by itself.'],
    ['How do I get paid for a job?', 'The person who hires you pays you directly in cash. KAAJ takes nothing in between.'],
    ['Why the identity check?', 'Workers verify with their NID and a selfie before applying, so both sides can feel safe.'],
    ['No OTP?', 'Wait 60 seconds and send it again. Check that the number is Robi or Cirkle.'],
    ['Does it work outside Rajshahi?', 'Only Rajshahi for now. Other cities will follow.'],
  ],
};

/** The pages at /privacy, /terms and /delete-account. */
export const pages = {
  privacy: {
    bn: {
      title: 'গোপনীয়তা', intro: 'KAAJ আপনার কোন তথ্য নেয়, কেন নেয়, আর কে দেখতে পায়।',
      sections: [
        ['যেসব তথ্য নিই', 'মোবাইল নম্বর, নাম, এলাকা, দক্ষতা আর আপনি যা যোগ করেন (ছবি, নিজের সম্পর্কে লেখা)। কাজের পোস্ট, আবেদন, চ্যাট, রেটিং আর কাজের খাতা। কর্মীদের পরিচয় যাচাইয়ের জন্য NID আর সেলফি।'],
        ['লোকেশন আর ক্যামেরা', 'কাজের জায়গায় চেক-ইন করার সময় বা কাজের জায়গা ঠিক করার সময় অনুমতি নিয়ে লোকেশন নিই। আপনি ছবি তুলতে চাইলে তবেই ক্যামেরা চালু হয়।'],
        ['কে কী দেখতে পায়', 'সাইন আপ ছাড়া কেউ কাজের তালিকায় নাম, ফোন বা ঠিকানা দেখতে পায় না। অ্যাপের ভেতরে অন্যরা আপনার সংক্ষিপ্ত নাম দেখে, পুরো নাম দেখাবেন কি না সেটা আপনার সিদ্ধান্ত। কাজের কার্ড আপনি চালু করলে তবেই লিংক দিয়ে সবাই দেখতে পায়। আপনাদের চ্যাট KAAJ টিম পড়ে না। কেউ চ্যাট রিপোর্ট করলে তবেই টিম রিপোর্টের আগের শেষ ৩০টা মেসেজ দেখতে পারে, আর কে দেখল তা লেখা থাকে।'],
        ['কাদের সঙ্গে শেয়ার হয়', 'সেবা চালাতে হোস্টিং আর ফাইল রাখার প্রতিষ্ঠান, আর OTP ও চার্জের জন্য রবি, সার্কেল ও bdapps। AI ফিচার ব্যবহার করলে, আপনার সম্মতি নিয়ে, ওই লেখাটা AI সেবাদাতার কাছে যায়। আমরা কারও কাছে আপনার তথ্য বিক্রি করি না।'],
        ['কতদিন রাখি', 'অ্যাকাউন্ট যতদিন আছে ততদিন। মুছে ফেলতে বললে ৩০ দিন পরে নাম, নম্বর, ছবি, NID আর সেলফি মুছে যায়। তখনও দৈনিক চার্জ চালু থাকলে, অপারেটর সেটা বন্ধ করা নিশ্চিত না করা পর্যন্ত এগুলো থাকে। লেনদেনের হিসাব আর নাম ছাড়া রিভিউ থেকে যেতে পারে।'],
        ['বয়স', 'KAAJ ১৮ বছর বা তার বেশি বয়সীদের জন্য।'],
        ['প্রশ্ন থাকলে', 'নিজের তথ্য দেখতে, ঠিক করতে বা মুছতে অ্যাপের সেটিংস ব্যবহার করুন, অথবা আমাদের লিখুন।'],
      ],
    },
    en: {
      title: 'Privacy', intro: 'What KAAJ collects, why, and who can see it.',
      sections: [
        ['What we collect', 'Your mobile number, name, area, skills and anything you add (photos, a few words about you). Job posts, applications, chats, ratings and your work diary. For workers, an NID and a selfie to verify identity.'],
        ['Location and camera', 'With your permission we read your location when you check in at a job or set where a job is. The camera is used only when you choose to take a photo.'],
        ['Who sees what', 'Without an account, nobody sees a name, phone number or address in the job list. Inside the app others see a short form of your name, and showing the full name is your choice. A work card is public by link only if you turn it on. The KAAJ team does not read your chats. Only when someone reports a chat can the team see the last 30 messages before the report, and who looked is recorded.'],
        ['Who we share with', 'The companies that host the service and store files, and Robi, Cirkle and bdapps for OTPs and charges. If you use an AI feature, that text goes to an AI provider with your consent. We do not sell your information to anyone.'],
        ['How long we keep it', 'For as long as you have an account. Thirty days after you ask to delete it, your name, number, photos, NID and selfie are erased. If the daily charge is still running then, they are kept until the operator confirms it has stopped. Payment records and reviews without your name may remain.'],
        ['Age', 'KAAJ is for people aged 18 or over.'],
        ['Questions', 'Use the settings in the app to see, correct or delete your information, or write to us.'],
      ],
    },
  },
  terms: {
    bn: {
      title: 'শর্ত', intro: 'KAAJ ব্যবহার করলে এই নিয়মগুলো প্রযোজ্য।',
      sections: [
        ['সাবস্ক্রিপশন', 'সাইন আপের OTP দিলে দৈনিক সাবস্ক্রিপশন চালু হয়। দিনে ২.৭৮ টাকা, ভ্যাটসহ, রবি বা সার্কেলের ব্যালেন্স থেকে কাটে। আপনি বন্ধ না করা পর্যন্ত রোজ নবায়ন হয়।'],
        ['বন্ধ করা', 'যেকোনো সময় অ্যাপের সাবস্ক্রিপশন পেজ থেকে, অথবা STOP kaaj লিখে 21213 নম্বরে SMS পাঠিয়ে। শুধু অ্যাপ মুছলে চার্জ বন্ধ হয় না।'],
        ['কাজ আর টাকা', 'কাজের চুক্তি হয় যিনি কাজ করান আর যিনি কাজ করেন, তাঁদের মধ্যে। টাকা সরাসরি নগদে দেওয়া হয়, KAAJ কমিশন নেয় না। কেউ আগাম টাকা চাইলে সতর্ক থাকুন আর রিপোর্ট করুন।'],
        ['যা করা যাবে না', 'ভুয়া পরিচয়, প্রতারণা, হয়রানি, বেআইনি কাজ, বা লিঙ্গ দেখে কাজ থেকে কাউকে বাদ দেওয়া। এমন করলে অ্যাকাউন্ট বন্ধ হতে পারে।'],
        ['পরিচয় যাচাই', 'যাচাই করা মানে আমরা NID আর সেলফি মিলিয়েছি। কাজের মান বা কারও আচরণের গ্যারান্টি এটা নয়, তাই রেটিং দেখে আর কথা বলে সিদ্ধান্ত নিন।'],
        ['জরুরি অবস্থা', 'KAAJ জরুরি সেবা নয়। বিপদে সরাসরি ৯৯৯-এ কল করুন।'],
      ],
    },
    en: {
      title: 'Terms', intro: 'These rules apply when you use KAAJ.',
      sections: [
        ['Subscription', 'Entering the sign-up OTP starts a daily subscription. It costs Tk 2.78 a day, VAT included, taken from your Robi or Cirkle balance, and renews daily until you stop it.'],
        ['Stopping it', 'Any time, on the subscription page in the app or by sending STOP kaaj by SMS to 21213. Deleting the app alone does not stop the charge.'],
        ['Jobs and money', 'A job is an agreement between the person hiring and the person working. Payment is made directly in cash and KAAJ takes no commission. Be careful if someone asks for money in advance, and report it.'],
        ['What is not allowed', 'False identities, fraud, harassment, illegal work, or excluding people from a job because of their gender. Accounts that do this can be closed.'],
        ['Identity checks', 'Verified means we compared an NID with a selfie. It does not guarantee the quality of work or anyone’s behaviour, so look at ratings and talk before you decide.'],
        ['Emergencies', 'KAAJ is not an emergency service. If you are in danger, call 999 directly.'],
      ],
    },
  },
  'delete-account': {
    bn: {
      title: 'অ্যাকাউন্ট মুছুন', intro: 'আগে সাবস্ক্রিপশন বন্ধ করুন, না হলে চার্জ চলতে পারে।',
      sections: [
        ['১. সাবস্ক্রিপশন বন্ধ করুন', 'অ্যাপে সাবস্ক্রিপশন পেজ থেকে, অথবা STOP kaaj লিখে 21213 নম্বরে SMS।'],
        ['২. অ্যাপ থেকে মুছুন', 'সেটিংস খুলে অ্যাকাউন্ট অংশে যান, তারপর “অ্যাকাউন্ট মুছে ফেলুন” চাপুন। সঙ্গে সঙ্গে প্রোফাইল আর দেখা যাবে না।'],
        ['অ্যাপে ঢুকতে না পারলে', 'যে নম্বর দিয়ে অ্যাকাউন্ট, সেটা লিখে আমাদের ইমেইল করুন। নম্বরটা আপনার কি না নিশ্চিত হয়ে তারপর মুছব।'],
        ['কী মুছবে, কী থাকবে', '৩০ দিন পরে নাম, নম্বর, ছবি, NID, সেলফি আর কাজের খাতা মুছে যায়। তখনও দৈনিক চার্জ চালু থাকলে, অপারেটর সেটা বন্ধ করা নিশ্চিত না করা পর্যন্ত এগুলো থাকে। লেনদেনের হিসাব আর নাম ছাড়া রিভিউ থেকে যেতে পারে।'],
      ],
    },
    en: {
      title: 'Delete your account', intro: 'Stop the subscription first, or the charge may continue.',
      sections: [
        ['1. Stop the subscription', 'On the subscription page in the app, or send STOP kaaj by SMS to 21213.'],
        ['2. Delete it in the app', 'Open Settings, go to the account section and tap “Delete account”. Your profile disappears right away.'],
        ['If you can’t get into the app', 'Email us with the number of the account. We check that the number is yours and then delete it.'],
        ['What goes and what stays', 'After 30 days your name, number, photos, NID, selfie and work diary are erased. If the daily charge is still running then, they are kept until the operator confirms it has stopped. Payment records and reviews without your name may remain.'],
      ],
    },
  },
};
