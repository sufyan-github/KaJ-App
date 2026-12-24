import 'package:flutter/material.dart';

import '../../../core/formatting/kaaj_format.dart';
import '../../../core/formatting/money.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../domain/diary_models.dart';

/// Dark ink on white: these leave the app and get printed.
const _paper = Color(0xFFFFFFFF);
const _ink = Color(0xFF10241A);
const _muted = Color(0xFF4B6055);
const _rule = Color(0xFFC4D8CC);
const _green = Color(0xFF076943);
const _due = Color(0xFFB34700);

/// Every text of a month's statement, worked out while the app's language is
/// at hand: the pages are drawn outside the widget tree.
class DiaryStatement {
  DiaryStatement(
    BuildContext context, {
    required DateTime month,
    required DiaryMonth data,
    this.personName,
  }) : title = KFormat.month(context, month),
       fileName = 'kaaj-diary-${monthKey(month)}',
       _language = Localizations.localeOf(context).languageCode,
       days = KFormat.count(context, data.days),
       amount = KFormat.money(context, data.amount),
       due = KFormat.money(context, data.due),
       hasDue = !data.due.isZero,
       expense = KFormat.money(context, data.expense),
       confirmed = KFormat.money(context, _total(data, isConfirmed: true)),
       self = KFormat.money(context, _total(data, isConfirmed: false)),
       rows = [
         // Oldest first, the way an account is read.
         for (final entry in data.entries.reversed)
           (
             day: KFormat.dayOfMonth(context, entry.workDate),
             title: entry.title,
             isConfirmed: entry.isConfirmed,
             amount: KFormat.money(context, entry.amount),
             received: KFormat.money(context, entry.received),
             due: entry.due.isZero ? '' : KFormat.money(context, entry.due),
           ),
       ];

  final String amount;
  final String confirmed;
  final String days;
  final String due;
  final String expense;
  final String fileName;
  final bool hasDue;
  final String? personName;
  final List<StatementRow> rows;
  final String self;
  final String title;
  final String _language;

  static Money _total(DiaryMonth data, {required bool isConfirmed}) => data
      .entries
      .where((entry) => entry.isConfirmed == isConfirmed)
      .fold(Money.zero, (total, entry) => total + entry.amount);

  String text(String value) => KaajLocalizations.forLanguage(_language, value);

  String count(int value) => _language == 'bn'
      ? '$value'.replaceAllMapped(
          RegExp(r'\d'),
          (digit) => String.fromCharCode(0x09E6 + int.parse(digit[0]!)),
        )
      : '$value';

  /// The full month, one widget for each A4 page.
  List<Widget> pages() {
    final parts = <List<StatementRow>>[rows.take(_firstPageRows).toList()];
    for (var at = _firstPageRows; at < rows.length; at += _nextPageRows) {
      parts.add(rows.skip(at).take(_nextPageRows).toList());
    }
    return [
      for (final (index, part) in parts.indexed)
        _StatementPage(
          statement: this,
          rows: part,
          number: index + 1,
          total: parts.length,
        ),
    ];
  }

  static const _firstPageRows = 16;
  static const _nextPageRows = 22;
}

typedef StatementRow = ({
  String day,
  String title,
  bool isConfirmed,
  String amount,
  String received,
  String due,
});

TextStyle _style(
  double size, {
  Color color = _ink,
  FontWeight weight = FontWeight.w400,
}) => TextStyle(
  fontFamily: 'HindSiliguri',
  fontSize: size,
  height: 1.3,
  color: color,
  fontWeight: weight,
  decoration: TextDecoration.none,
);

/// The month in one picture. It names no work and no customer, so it can be
/// sent to anyone.
class DiarySummaryPicture extends StatelessWidget {
  const DiarySummaryPicture({required this.statement, super.key});

  static const size = Size(360, 400);

  final DiaryStatement statement;

  @override
  Widget build(BuildContext context) => SizedBox.fromSize(
    size: size,
    child: ColoredBox(
      color: _green,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(
                        Icons.menu_book_rounded,
                        color: _paper,
                        size: 26,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          statement.text('কাজের খাতা'),
                          style: _style(18, color: _paper),
                        ),
                      ),
                      Text(
                        'KAAJ',
                        style: _style(
                          20,
                          color: _paper,
                          weight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                  const Spacer(),
                  Text(
                    statement.title,
                    style: _style(20, color: const Color(0xFFD5EADF)),
                  ),
                  FittedBox(
                    child: Text(
                      statement.amount,
                      style: _style(58, color: _paper, weight: FontWeight.w700),
                    ),
                  ),
                  Text(
                    statement.text('মোট আয়'),
                    style: _style(18, color: _paper),
                  ),
                  const Spacer(),
                ],
              ),
            ),
          ),
          Container(
            color: const Color(0xFFFF9A45),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 16),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final (icon, value, label) in [
                  (Icons.event_available_rounded, statement.days, 'দিন কাজ'),
                  (Icons.hourglass_bottom_rounded, statement.due, 'বাকি'),
                  (Icons.shopping_bag_outlined, statement.expense, 'খরচ'),
                ])
                  Expanded(
                    child: Column(
                      children: [
                        Icon(icon, color: _ink, size: 24),
                        FittedBox(
                          child: Text(
                            value,
                            style: _style(21, weight: FontWeight.w700),
                          ),
                        ),
                        Text(statement.text(label), style: _style(15)),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class _StatementPage extends StatelessWidget {
  const _StatementPage({
    required this.statement,
    required this.rows,
    required this.number,
    required this.total,
  });

  final int number;
  final List<StatementRow> rows;
  final DiaryStatement statement;
  final int total;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: _paper,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(40, 36, 40, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  '${statement.text('কাজের খাতা')}, ${statement.title}',
                  style: _style(20, weight: FontWeight.w700),
                ),
              ),
              Text(
                'KAAJ',
                style: _style(18, color: _green, weight: FontWeight.w700),
              ),
            ],
          ),
          if (number == 1) ...[
            if (statement.personName case final name?)
              Text(name, style: _style(14, color: _muted)),
            const SizedBox(height: 14),
            _Totals(statement: statement),
          ],
          const SizedBox(height: 14),
          _TableLine(
            cells: [
              for (final label in [
                'তারিখ',
                'কাজ',
                'মোট টাকা',
                'পেয়েছেন',
                'বাকি',
              ])
                Text(
                  statement.text(label),
                  style: _style(11, color: _muted, weight: FontWeight.w600),
                ),
            ],
          ),
          for (final row in rows)
            _TableLine(
              cells: [
                Text(row.day, style: _style(12)),
                Row(
                  children: [
                    if (row.isConfirmed) ...[
                      const Icon(
                        Icons.verified_rounded,
                        size: 14,
                        color: _green,
                      ),
                      const SizedBox(width: 4),
                    ],
                    Expanded(
                      child: Text(
                        row.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: _style(12),
                      ),
                    ),
                  ],
                ),
                Text(row.amount, style: _style(12)),
                Text(row.received, style: _style(12)),
                Text(
                  row.due,
                  style: _style(12, color: _due, weight: FontWeight.w600),
                ),
              ],
            ),
          const Spacer(),
          Row(
            children: [
              const Icon(Icons.verified_rounded, size: 14, color: _green),
              const SizedBox(width: 4),
              Expanded(
                child: Text(
                  statement.text(
                    'KAAJ-এ যাচাই করা কাজ। চিহ্ন ছাড়া কাজ নিজের লেখা, KAAJ মিলিয়ে দেখেনি।',
                  ),
                  style: _style(10.5, color: _muted),
                ),
              ),
              Text(
                '${statement.count(number)}/${statement.count(total)}',
                style: _style(10.5, color: _muted),
              ),
            ],
          ),
        ],
      ),
    ),
  );
}

class _Totals extends StatelessWidget {
  const _Totals({required this.statement});

  final DiaryStatement statement;

  @override
  Widget build(BuildContext context) {
    Widget cell(String label, String value, {Color color = _ink}) => Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(statement.text(label), style: _style(11, color: _muted)),
          Text(
            value,
            style: _style(17, color: color, weight: FontWeight.w700),
          ),
        ],
      ),
    );
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFE6F4EC),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        children: [
          Row(
            children: [
              cell('মোট আয়', statement.amount, color: _green),
              cell('দিন কাজ', statement.days),
              cell(
                'বাকি',
                statement.due,
                color: statement.hasDue ? _due : _ink,
              ),
              cell('খরচ', statement.expense),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              cell('KAAJ-এ যাচাই', statement.confirmed),
              cell('নিজের লেখা', statement.self),
              const Spacer(flex: 2),
            ],
          ),
        ],
      ),
    );
  }
}

class _TableLine extends StatelessWidget {
  const _TableLine({required this.cells});

  static const _flex = [18, 40, 17, 17, 14];

  final List<Widget> cells;

  @override
  Widget build(BuildContext context) => Container(
    height: 29,
    decoration: const BoxDecoration(
      border: Border(bottom: BorderSide(color: _rule, width: .7)),
    ),
    child: Row(
      children: [
        for (final (index, cell) in cells.indexed)
          Expanded(
            flex: _flex[index],
            child: Align(
              alignment: index < 2
                  ? Alignment.centerLeft
                  : Alignment.centerRight,
              child: cell,
            ),
          ),
      ],
    ),
  );
}
