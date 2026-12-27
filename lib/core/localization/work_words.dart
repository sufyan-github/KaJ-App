import 'package:flutter/widgets.dart';

import '../formatting/kaaj_format.dart';
import '../formatting/money.dart';

/// Everything the booking cards and pages say, in whole sentences for people
/// who may never have used an app like this. Names stand in the middle of
/// the sentences, so both languages are written here, side by side.
class WorkWords {
  WorkWords.of(BuildContext context)
    : english = Localizations.localeOf(context).languageCode == 'en',
      _context = context;

  final bool english;
  final BuildContext _context;

  String pick(String bn, String en) => english ? en : bn;

  /// "Rahima's": রহিমার, but কামালের.
  static String _of(String name) =>
      RegExp(r'[\u0995-\u09B9\u09BC\u09CE\u09DC-\u09DF]$').hasMatch(name)
      ? '$nameের'
      : RegExp(r'[A-Za-z.]$').hasMatch(name)
      ? '$name-এর'
      : '$nameর';

  String _count(num value) => KFormat.count(_context, value);

  // ------------------------------------------------------------- the facts --

  static const _days = [
    'সোমবার',
    'মঙ্গলবার',
    'বুধবার',
    'বৃহস্পতিবার',
    'শুক্রবার',
    'শনিবার',
    'রবিবার',
  ];
  static const _daysEn = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ];

  /// "Today", "tomorrow", or "Friday, 1 January".
  String day(DateTime at) {
    final local = at.toLocal();
    final now = DateTime.now();
    final days = DateTime.utc(
      local.year,
      local.month,
      local.day,
    ).difference(DateTime.utc(now.year, now.month, now.day)).inDays;
    if (days == 0) return pick('আজ', 'today');
    if (days == 1) return pick('আগামীকাল', 'tomorrow');
    final name = (english ? _daysEn : _days)[local.weekday - 1];
    final date = KFormat.dayOfMonth(_context, local)
        // As people write it now.
        .replaceFirst('জানুয়ারী', 'জানুয়ারি')
        .replaceFirst('ফেব্রুয়ারী', 'ফেব্রুয়ারি');
    return '$name, $date';
  }

  /// "today at six" / "Friday, 1 January, six".
  String dayAnd(DateTime at, String clock) {
    final text = day(at);
    return '$text${text.contains(',') ? ',' : ''} $clock';
  }

  String clock(DateTime at) {
    final local = at.toLocal();
    final hour = local.hour % 12 == 0 ? 12 : local.hour % 12;
    final minute = local.minute;
    if (english) {
      return '$hour${minute == 0 ? '' : ':${'$minute'.padLeft(2, '0')}'} '
          '${local.hour < 12 ? 'am' : 'pm'}';
    }
    final part = switch (local.hour) {
      < 4 => 'রাত',
      < 6 => 'ভোর',
      < 12 => 'সকাল',
      < 15 => 'দুপুর',
      < 18 => 'বিকেল',
      < 20 => 'সন্ধ্যা',
      _ => 'রাত',
    };
    return '$part ${_count(hour)}টা'
        '${minute == 0 ? '' : ' ${_count(minute)} মিনিট'}';
  }

  /// "by six": the ending follows the last word.
  String clockBy(DateTime at) {
    final text = clock(at);
    if (english) return text;
    return text.endsWith('মিনিট') ? '$textের' : '$textর';
  }

  String when({
    required DateTime startsAt,
    DateTime? dueAt,
    int? daysPerWeek,
    int? hoursPerDay,
  }) {
    if (daysPerWeek != null) {
      return pick(
        '${day(startsAt)} থেকে, সপ্তাহে ${_count(daysPerWeek)} দিন, দিনে ${_count(hoursPerDay ?? 1)} ঘণ্টা',
        'From ${day(startsAt)}, $daysPerWeek days a week, ${hoursPerDay ?? 1} hours a day',
      );
    }
    if (dueAt != null) {
      return pick(
        '${day(dueAt)}, এর মধ্যে শেষ করতে হবে',
        'Finish by ${day(dueAt)}',
      );
    }
    return dayAnd(startsAt, clock(startsAt));
  }

  String money(Money amount, {bool monthly = false}) => english
      ? '${_count(amount.wholeTaka)} taka${monthly ? ' a month' : ''}'
      : '${monthly ? 'মাসে ' : ''}${_count(amount.wholeTaka)} টাকা';

  String get what => pick('কী কাজ', 'What');
  String get youGet => pick('কত পাবেন', 'You get');
  String get youPay => pick('কত দেবেন', 'You pay');
  String get whenLabel => pick('কবে', 'When');
  String get where => pick('কোথায়', 'Where');
  String get online => pick('অনলাইনে', 'Online');
  String get details => pick('কী করতে হবে', 'What to do');
  String get nowWhat => pick('এখন কী করবেন?', 'What to do now');
  String get nothingNow => pick(
    'এখন আপনার কিছু করতে হবে না।',
    'You do not have to do anything now.',
  );
  String get allowNews => pick(
    'অ্যাপ বন্ধ থাকলেও ফোনে খবর পেতে অনুমতি দিন। না দিলে কাজের খবর দেরিতে পাবেন।',
    'Allow news on your phone while the app is closed. Without it you hear about work late.',
  );
  String get allowNewsButton => pick('ফোনে খবর চাই', 'Send me news');
  String get listen => pick('পড়তে না চাইলে শুনুন', 'Listen instead');
  String get stopListening => pick('থামান', 'Stop');
  String get work => pick('কাজ', 'Work');
  String get myWork => pick('আমার কাজ', 'My work');

  // --------------------------------------------------------------- buttons --

  String get willDo => pick('কাজটা করব', "I'll do it");
  String get notNow => pick('এবার না', 'Not this time');
  String get otherPrice => pick('অন্য দাম বলুন', 'Ask for another price');
  String get takeBack => pick('ফিরিয়ে নিন', 'Take it back');
  String get otherWork => pick('অন্য কাজ দেখুন', 'See other jobs');
  String get cannotGo => pick('যেতে পারছি না', "I can't go");
  String get done => pick('কাজ শেষ', 'Work done');
  String get notDone => pick('ভুলে চেপেছি, কাজ শেষ হয়নি', 'Tapped by mistake');
  String get notPaid => pick('টাকা পাইনি', 'I was not paid');
  String get choose => pick('বেছে নিন', 'Choose');
  String get cancelRequest => pick('ডাক বাতিল করুন', 'Take the request back');
  String get askAnother => pick('অন্য কাউকে ডাকুন', 'Ask somebody else');
  String get postForAll =>
      pick('সবার জন্য পোস্ট করুন', 'Post it for everybody');
  String get noLonger => pick('আর লাগবে না', 'No longer needed');
  String get takeAnother => pick('অন্য কাউকে নিন', 'Take somebody else');
  String get cancel => pick('কাজ বাতিল করুন', 'Cancel the job');
  String get donePaid => pick('কাজ শেষ, টাকা দিয়েছি', 'Done, I have paid');
  String get payLater => pick('টাকা পরে দেব', "I'll pay later");
  String get paid => pick('টাকা দিয়েছি', 'I have paid');
  String get problem => pick('সমস্যা হয়েছে', 'Something is wrong');
  String get seeJob => pick('কাজটা দেখুন', 'See the job');
  String get message => pick('মেসেজ', 'Message');
  String get full => pick('পুরো বিবরণ', 'All details');
  String get report => pick('সমস্যা রিপোর্ট করুন', 'Report a problem');
  String get allRight => pick('ঠিক আছে', 'OK');
  String messageTo(String name) => pick('$nameকে মেসেজ দিন', 'Message $name');
  String seeApplicants(int count) =>
      pick('${_count(count)} জনকে দেখুন', 'See $count people');
  String howWas(String name) => pick(
    '${_of(name)} কাজ কেমন হলো? না বললেও চলবে',
    'How was the work? You may skip this',
  );
  String notCome(String name) => pick('$name আসেননি', '$name did not come');

  // ------------------------------------------------------- worker, by state --

  String asked(String name) =>
      pick('$name আপনাকে একটা কাজে ডাকছেন', '$name is asking you to do a job');
  String askedNow(DateTime? by) => pick(
    'করতে চাইলে সবুজ বাটনে চাপুন।${by == null ? '' : ' ${dayAnd(by, clockBy(by))} মধ্যে জানান।'}',
    'To take it, tap the green button.${by == null ? '' : ' Answer by ${dayAnd(by, clock(by))}.'}',
  );
  String waiting(String name) =>
      pick('$nameকে জানানো হয়েছে', '$name has been told');
  String waitingNow(String name) => pick(
    '$name ঠিক করবেন কাকে নেবেন। আপনাকে নিলে খবর আসবে। খবর আসার আগে কাজে যাবেন না। এর মধ্যে অন্য কাজও নিতে পারেন।',
    '$name decides whom to take. You will hear if it is you. Do not go before that. You may take other jobs meanwhile.',
  );
  String get notChosen =>
      pick('এই কাজটা অন্য একজন পেয়েছেন', 'Somebody else got this job');
  String get notChosenNow => pick(
    'আপনাকে এই কাজে যেতে হবে না। আপনার জন্য আরও কাজ আছে।',
    'You do not need to go. There are other jobs for you.',
  );
  String get got => pick('কাজটা আপনি পেয়েছেন', 'You got the job');
  String gotNow(String name, {required bool online, required String when}) =>
      online
      ? pick(
          'কাজ শুরু করতে $nameকে মেসেজ দিন। কাজ সেরে এখানে এসে “কাজ শেষ” চাপবেন।',
          'Message $name to get started. When you are done, tap “Work done” here.',
        )
      : pick(
          '$when, এই সময়ে যাবেন। ঠিকানা জানতে $nameকে মেসেজ দিন।',
          'Go at this time: $when. Message $name for the address.',
        );
  String get working => pick('এখন কাজের সময়', 'It is time to work');
  String get workingNow => pick(
    'কাজ সেরে নিচের “কাজ শেষ” বাটনে চাপুন। তাহলে কাস্টমার জানবেন, টাকাও দেবেন।',
    'When you are done, tap “Work done” below. The customer is told, and pays you.',
  );
  String get workingWeeklyNow => pick(
    'রোজ কিছু চাপতে হবে না। কাজটা একেবারে শেষ হলে তবেই “কাজ শেষ” চাপুন।',
    'You do not have to tap anything each day. Tap “Work done” only when all of it is over.',
  );
  String sent(String name) =>
      pick('$nameকে জানানো হয়েছে, কাজ শেষ', '$name knows the work is done');
  String sentNow(String name) => pick(
    '$name কাজ দেখে টাকা দেবেন। তিনি কিছু না বললে দুই দিন পর কাজটা নিজে থেকেই শেষ ধরা হবে।',
    '$name checks the work and pays you. If they say nothing, it closes by itself after two days.',
  );
  String get unpaid => pick('কাজ শেষ, টাকা বাকি', 'Done, not yet paid');
  String unpaidNow(String name) => pick(
    '$name এখনো জানাননি যে টাকা দিয়েছেন। টাকা না পেয়ে থাকলে $nameকে মেসেজ দিন।',
    '$name has not said that you were paid. If you were not, message $name.',
  );
  String gotPaid(String name) => pick(
    '$name জানিয়েছেন, আপনাকে টাকা দিয়েছেন',
    '$name says you were paid',
  );
  String get gotPaidNow => pick(
    'টাকাটা আপনার কাজের খাতায় লেখা হয়ে গেছে। টাকা না পেয়ে থাকলে “টাকা পাইনি” চাপুন।',
    'It is in your work diary. If you were not paid, tap “I was not paid”.',
  );

  // ----------------------------------------------------- customer, by state --

  String get checking =>
      pick('KAAJ আপনার পোস্ট দেখছে', 'KAAJ is reading your post');
  String get checkingNow => pick(
    'দেখা হলেই সবাই কাজটা দেখতে পাবেন। তখন আপনাকে জানাব।',
    'Everybody sees it once it is read. We will tell you then.',
  );
  String get open => pick('এখনো কেউ সাড়া দেননি', 'Nobody has answered yet');
  String get openNow => pick(
    'কেউ কাজটা করতে চাইলে আপনাকে জানাব। আপনি না বাছলে কেউ আসবেন না।',
    'We tell you when somebody wants the job. Nobody comes until you choose.',
  );
  String wantToDo(int count) => pick(
    '${_count(count)} জন কাজটা করতে চান',
    count == 1 ? '1 person wants the job' : '$count people want the job',
  );
  String get wantToDoNow => pick(
    'দেখে একজনকে বেছে নিন। আপনি না বাছলে কেউ আসবেন না।',
    'Look at them and choose one. Nobody comes until you choose.',
  );
  String asking(String name) =>
      pick('${_of(name)} উত্তরের অপেক্ষা', 'Waiting for $name');
  String askingNow(String name, DateTime? by) => pick(
    '$nameকে জানানো হয়েছে।${by == null ? '' : ' ${dayAnd(by, clockBy(by))} মধ্যে উত্তর পাবেন।'} না পেলে আমরাই জানাব।',
    '$name has been told.${by == null ? '' : ' You get an answer by ${dayAnd(by, clock(by))}.'} If not, we tell you.',
  );
  String cannot(String name) =>
      pick('$name এবার আসতে পারছেন না', "$name can't come this time");
  String noAnswer(String name) =>
      pick('$name উত্তর দেননি', '$name did not answer');
  String get cannotNow => pick(
    'চিন্তা নেই। আপনি যা লিখেছেন সব রাখা আছে, আবার লিখতে হবে না। অন্য কাউকে ডাকুন।',
    'What you wrote is kept, you do not have to write it again. Ask somebody else.',
  );
  String willCome(String name) =>
      pick('$name কাজটা করবেন', '$name will do the job');
  String willComeNow(String name, {required bool online}) => online
      ? pick(
          'কাজ শুরু করতে $nameকে মেসেজ দিন। কাজ শেষ হলে টাকা দেবেন।',
          'Message $name to get started. Pay when the work is done.',
        )
      : pick(
          'বাসার ঠিকানা মেসেজে $nameকে জানিয়ে দিন। কাজ শেষ হলে টাকা দেবেন।',
          'Message $name the address. Pay when the work is done.',
        );
  String seen(String name) =>
      pick('$name খবরটা দেখেছেন', '$name has seen the news');
  String unseen(String name) =>
      pick('$name খবরটা এখনো দেখেননি', '$name has not seen the news yet');
  String get today => pick('এখন কাজের সময়', 'It is time for the work');
  String todayNow(String name) => pick(
    'কাজ শেষ হলে $nameকে টাকা দিন, তারপর “কাজ শেষ, টাকা দিয়েছি” চাপুন।',
    'When the work is done, pay $name and tap “Done, I have paid”.',
  );
  String finished(String name) =>
      pick('$name জানিয়েছেন, কাজ শেষ হয়েছে', '$name says the work is done');
  String finishedNow(String name) => pick(
    'কাজ ঠিক থাকলে $nameকে টাকা দিন, তারপর সবুজ বাটনে চাপুন। কোনো সমস্যা থাকলে সেটাও জানান।',
    'If all is well, pay $name and tap the green button. If something is wrong, tell us.',
  );
  String owe(String name) =>
      pick('${_of(name)} টাকা বাকি আছে', '$name is not yet paid');
  String oweNow(String name) => pick(
    '$nameকে টাকা দেওয়ার পর “টাকা দিয়েছি” চাপুন।',
    'Tap “I have paid” once you have paid $name.',
  );
  String get allDone => pick('কাজ শেষ, টাকাও দেওয়া হয়েছে', 'Done and paid');
  String allDoneNow(String name) => pick(
    'সব ঠিকঠাক হয়ে গেছে। $nameকে আবার লাগলে প্রোফাইল থেকে ডাকতে পারবেন।',
    'All is settled. You can ask $name again from the profile.',
  );

  // ------------------------------------------------------------- questions --

  String get surelyDone => pick('কাজটা কি একেবারে শেষ?', 'Is all of it over?');
  String get surelyDoneText => pick(
    'এটা নিয়মিত কাজ। শুধু আজকের কাজ শেষ হলে চাপবেন না। “হ্যাঁ” চাপলে পুরো কাজটাই শেষ হয়ে যাবে।',
    'This is regular work. Do not tap for one day: “Yes” ends all of it.',
  );
  String get yesOver => pick('হ্যাঁ, একেবারে শেষ', 'Yes, all of it');
  String get no => pick('না', 'No');
  String surelyLeave(String name) => pick(
    'কাজটা কি সত্যিই ছেড়ে দেবেন?',
    'Do you really want to leave the job?',
  );
  String leaveText(String name) => pick(
    '$nameকে জানানো হবে যে আপনি যাচ্ছেন না। এখন ছাড়লে কোনো ফি লাগবে না।',
    '$name will be told that you are not going. There is no fee now.',
  );
  String get yesLeave => pick('হ্যাঁ, যেতে পারছি না', "Yes, I can't go");
  String get couldNot =>
      pick('কাজটা হয়নি। আবার চাপুন।', 'That did not work. Tap again.');

  // ------------------------------------------------------------ the worker's
  // home and the customer's form --

  String get newForYou => pick('আপনার জন্য নতুন কাজ', 'New jobs for you');
  String allJobs(int count) => pick(
    'সব কাজ দেখুন${count == 0 ? '' : ' (${_count(count)})'}',
    'See all jobs${count == 0 ? '' : ' ($count)'}',
  );
  String get noNewWork => pick(
    'এই মুহূর্তে আপনার দক্ষতার সঙ্গে মেলে এমন নতুন কাজ নেই। এলে জানাব।',
    'No new job fits your skills right now. We tell you when one comes.',
  );
  String callPerson(String name) => pick('$nameকে ডাকুন', 'Ask $name');
  String get whatNeeded => pick('কী করতে হবে?', 'What needs doing?');
  String get whatNeededHint => pick(
    'যেমন: ঘরের দুটো লাইট আর একটা ফ্যান লাগাতে হবে',
    'For example: put up two lights and a fan',
  );
  String get writeMore =>
      pick('আর একটু লিখুন, যাতে কর্মী বোঝেন', 'Write a little more');
  String get whichWork => pick('কোন কাজে লাগবে?', 'For which work?');
  String whichDay(String name) =>
      pick('কবে? $name এই সময়গুলোতে ফাঁকা', 'When? $name is free then');
  String get moreTimes => pick('আরও সময় দেখুন', 'More times');
  String get howMuch => pick('কত টাকা দেবেন?', 'How much will you pay?');
  String get writeMoney => pick('টাকার পরিমাণ লিখুন', 'Write the amount');
  String get change => pick('বদলান', 'Change');
  String get andMore => pick('সব দেখুন', 'See all');
  String get earlier => pick('আগের কাজ', 'Earlier work');
  String get noWorkYet => pick('এখন কোনো কাজ চলছে না', 'No work going on now');
}
