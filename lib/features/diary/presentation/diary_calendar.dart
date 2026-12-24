import 'package:flutter/material.dart';

import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../domain/diary_models.dart';

/// The month at a glance, like a paper attendance book: filled days were
/// worked, and a dot says that money is still owed for that day.
class DiaryCalendar extends StatelessWidget {
  const DiaryCalendar({
    required this.month,
    required this.data,
    required this.selected,
    required this.onSelected,
    super.key,
  });

  final DiaryMonth data;
  final DateTime month;
  final ValueChanged<DateTime> onSelected;
  final DateTime? selected;

  @override
  Widget build(BuildContext context) {
    final length = DateTime(month.year, month.month + 1, 0).day;
    // The week starts on Saturday here.
    final lead = (month.weekday + 1) % 7;
    final cells = <Widget>[
      // 3 January 2026 was a Saturday.
      for (var i = 0; i < 7; i++)
        ExcludeSemantics(
          child: Center(
            child: FittedBox(
              child: Text(
                KFormat.weekdayShort(context, DateTime(2026, 1, 3 + i)),
                style: const TextStyle(
                  color: KColors.textSecondary,
                  fontSize: 12,
                ),
              ),
            ),
          ),
        ),
      for (var i = 0; i < lead; i++) const SizedBox.shrink(),
      for (var day = 1; day <= length; day++)
        _DayCell(
          day: DateTime(month.year, month.month, day),
          entries: data.on(DateTime(month.year, month.month, day)),
          isSelected: selected?.day == day,
          onTap: onSelected,
        ),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        GridView.count(
          crossAxisCount: 7,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: KSpacing.xs,
          crossAxisSpacing: KSpacing.xs,
          children: cells,
        ),
        const SizedBox(height: KSpacing.sm),
        const Wrap(
          spacing: KSpacing.md,
          children: [
            _Key(color: KColors.primary, label: 'কাজ হয়েছে'),
            _Key(color: KColors.warning, label: 'টাকা বাকি'),
          ],
        ),
        const SizedBox(height: KSpacing.sm),
      ],
    );
  }
}

class _DayCell extends StatelessWidget {
  const _DayCell({
    required this.day,
    required this.entries,
    required this.isSelected,
    required this.onTap,
  });

  final DateTime day;
  final List<DiaryEntry> entries;
  final bool isSelected;
  final ValueChanged<DateTime> onTap;

  @override
  Widget build(BuildContext context) {
    final worked = entries.isNotEmpty;
    final due = entries.any((entry) => !entry.due.isZero);
    String text(String value) => KaajLocalizations.text(context, value);
    return Semantics(
      button: true,
      selected: isSelected,
      label: [
        KFormat.dayOfMonth(context, day),
        if (worked) text('কাজ হয়েছে'),
        if (due) text('টাকা বাকি'),
      ].join(', '),
      excludeSemantics: true,
      onTap: () => onTap(day),
      child: Material(
        color: worked ? KColors.primary : KColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(KRadius.sm),
          side: isSelected
              ? const BorderSide(color: KColors.textPrimary, width: 2)
              : BorderSide.none,
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => onTap(day),
          child: Stack(
            children: [
              Center(
                child: FittedBox(
                  child: Text(
                    KFormat.count(context, day.day),
                    style: TextStyle(
                      color: worked ? KColors.onPrimary : KColors.textPrimary,
                      fontWeight: worked ? FontWeight.w700 : FontWeight.w400,
                    ),
                  ),
                ),
              ),
              if (due)
                Positioned(
                  right: 4,
                  top: 4,
                  child: Container(
                    width: 11,
                    height: 11,
                    decoration: BoxDecoration(
                      color: KColors.warning,
                      shape: BoxShape.circle,
                      border: Border.all(color: KColors.onPrimary, width: 1.5),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Key extends StatelessWidget {
  const _Key({required this.color, required this.label});

  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(Icons.circle, size: 12, color: color),
      const SizedBox(width: 6),
      Flexible(child: KLocalizedText(label)),
    ],
  );
}
