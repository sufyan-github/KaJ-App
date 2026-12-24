import '../../../core/formatting/money.dart';

/// One piece of work in the diary. [isConfirmed] work was paid through a
/// KAAJ job and confirmed by the customer; the rest is the person's own word.
class DiaryEntry {
  const DiaryEntry({
    required this.id,
    required this.title,
    required this.workDate,
    required this.amount,
    required this.received,
    this.expense = Money.zero,
    this.minutesWorked = 0,
    this.overtimeMinutes = 0,
    this.isConfirmed = false,
    this.assignmentId,
    this.isPending = false,
  });

  factory DiaryEntry.fromJson(Map<String, dynamic> json) => DiaryEntry(
    id: json['id'] as String,
    title: json['title'] as String? ?? '',
    workDate: DateTime.parse(json['workDate'] as String),
    amount: Money.parseOrZero(json['amountPoisha']),
    received: Money.parseOrZero(json['receivedPoisha']),
    expense: Money.parseOrZero(json['expensePoisha']),
    minutesWorked: (json['minutesWorked'] as num?)?.toInt() ?? 0,
    overtimeMinutes: (json['overtimeMinutes'] as num?)?.toInt() ?? 0,
    isConfirmed: json['source'] == 'KAAJ',
    assignmentId: json['assignmentId'] as String?,
  );

  final Money amount;
  final String? assignmentId;
  final Money expense;
  final String id;
  final bool isConfirmed;

  /// Written on this phone and not on the server yet.
  final bool isPending;
  final int minutesWorked;
  final int overtimeMinutes;

  /// Paid so far, advance included.
  final Money received;
  final String title;

  /// A calendar day; the time part means nothing.
  final DateTime workDate;

  Money get due => amount - received;

  DiaryEntry copyWith({Money? received, bool? isPending}) => DiaryEntry(
    id: id,
    title: title,
    workDate: workDate,
    amount: amount,
    received: received ?? this.received,
    expense: expense,
    minutesWorked: minutesWorked,
    overtimeMinutes: overtimeMinutes,
    isConfirmed: isConfirmed,
    assignmentId: assignmentId,
    isPending: isPending ?? this.isPending,
  );

  /// The body of `PUT /me/work-diary/:id`. The API takes money as whole
  /// numbers here, unlike the strings it answers with.
  Map<String, dynamic> toRequest() => {
    'workDate': dayKey(workDate),
    'title': title,
    'amountPoisha': amount.poisha,
    'receivedPoisha': received.poisha,
    'expensePoisha': expense.poisha,
    'minutesWorked': minutesWorked,
    'overtimeMinutes': overtimeMinutes,
  };
}

/// `2026-12-24`
String dayKey(DateTime day) =>
    '${monthKey(day)}-${day.day.toString().padLeft(2, '0')}';

/// `2026-12`
String monthKey(DateTime day) =>
    '${day.year.toString().padLeft(4, '0')}-${day.month.toString().padLeft(2, '0')}';

class DiaryMonth {
  const DiaryMonth({
    required this.entries,
    this.previousAmount = Money.zero,
    this.isOffline = false,
  });

  /// Newest day first.
  final List<DiaryEntry> entries;

  /// The server could not be reached; this is what the phone remembers.
  final bool isOffline;
  final Money previousAmount;

  Money _sum(Money Function(DiaryEntry entry) pick) =>
      entries.fold(Money.zero, (total, entry) => total + pick(entry));

  Money get amount => _sum((entry) => entry.amount);
  Money get due => _sum((entry) => entry.due);
  Money get expense => _sum((entry) => entry.expense);
  int get days => entries.map((entry) => dayKey(entry.workDate)).toSet().length;

  List<DiaryEntry> on(DateTime day) => entries
      .where((entry) => dayKey(entry.workDate) == dayKey(day))
      .toList(growable: false);
}
