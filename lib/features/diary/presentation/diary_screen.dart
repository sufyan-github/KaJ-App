import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/formatting/money.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_card.dart';
import '../../../core/widgets/k_empty_state.dart';
import '../../../core/widgets/k_error_message.dart';
import '../../../core/widgets/k_error_state.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../l10n/generated/app_localizations.dart';
import '../../auth/presentation/controllers/auth_providers.dart';
import '../domain/diary_models.dart';
import 'diary_calendar.dart';
import 'diary_entry_form.dart';
import 'diary_providers.dart';
import 'diary_reminder_sheet.dart';
import 'diary_share_sheet.dart';

class DiaryScreen extends ConsumerStatefulWidget {
  const DiaryScreen({super.key});

  @override
  ConsumerState<DiaryScreen> createState() => _DiaryScreenState();
}

class _DiaryScreenState extends ConsumerState<DiaryScreen> {
  late DateTime _month;
  DateTime? _day;
  bool _calendar = false;

  DateTime get _today => ref.read(diaryClockProvider)();
  bool get _isCurrentMonth => monthKey(_month) == monthKey(_today);

  @override
  void initState() {
    super.initState();
    _month = DateTime(_today.year, _today.month);
  }

  /// The chosen calendar day, unless it is still to come.
  DateTime get _newDay {
    final day = _day ?? (_isCurrentMonth ? _today : _month);
    return day.isAfter(_today) ? _today : day;
  }

  void _move(int months) => setState(() {
    _month = DateTime(_month.year, _month.month + months);
    _day = null;
  });

  // Every month: an edit can move an entry from one to another, and next
  // month's comparison uses this month's total.
  void _reload() => ref.invalidate(diaryMonthProvider);

  @override
  Widget build(BuildContext context) {
    final month = ref.watch(diaryMonthProvider(_month));
    final canWrite = ref.watch(
      authControllerProvider.select((auth) => auth.subscriptionAccess),
    );
    return Scaffold(
      appBar: AppBar(
        title: const KLocalizedText('কাজের খাতা'),
        actions: [
          if (month.valueOrNull case final data? when data.entries.isNotEmpty)
            IconButton(
              tooltip: KaajLocalizations.text(context, 'হিসাব শেয়ার করুন'),
              onPressed: () =>
                  showDiaryShare(context, month: _month, data: data),
              icon: const Icon(Icons.share_outlined),
            ),
        ],
      ),
      floatingActionButton: canWrite
          ? FloatingActionButton.extended(
              onPressed: () => _edit(null),
              icon: const Icon(Icons.edit_note_rounded),
              label: const KLocalizedText('কাজ লিখুন'),
            )
          : null,
      body: RefreshIndicator(
        onRefresh: () async {
          _reload();
          try {
            await ref.read(diaryMonthProvider(_month).future);
          } on Object {
            // The error state below already explains the failure.
          }
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(
            KSpacing.md,
            0,
            KSpacing.md,
            // Clear of the button.
            96,
          ),
          children: [
            _MonthBar(
              month: _month,
              onPrevious: () => _move(-1),
              onNext: _isCurrentMonth ? null : () => _move(1),
            ),
            if (!canWrite) const _ReadOnlyNote(),
            ...month.when(
              skipLoadingOnReload: true,
              loading: () => const [
                Padding(
                  padding: EdgeInsets.all(KSpacing.xxl),
                  child: Center(child: CircularProgressIndicator()),
                ),
              ],
              error: (error, _) => [
                KErrorState(
                  failure: ErrorMapper.from(error),
                  retryLabel: 'আবার চেষ্টা করুন',
                  onRetry: _reload,
                ),
              ],
              data: (data) => _content(data, canWrite: canWrite),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _content(DiaryMonth data, {required bool canWrite}) {
    final shown = _calendar && _day != null ? data.on(_day!) : data.entries;
    return [
      if (data.isOffline)
        const _Line(
          icon: Icons.cloud_off_rounded,
          color: KColors.warning,
          text: 'নেট নেই। লিখতে থাকুন, পরে জমা হবে।',
        ),
      _Summary(month: data),
      if (!data.previousAmount.isZero && !data.amount.isZero)
        _Comparison(
          month: _month,
          before: data.previousAmount,
          now: data.amount,
        ),
      const SizedBox(height: KSpacing.sm),
      SegmentedButton<bool>(
        segments: const [
          ButtonSegment(
            value: false,
            icon: Icon(Icons.view_agenda_outlined),
            label: KLocalizedText('তালিকা'),
          ),
          ButtonSegment(
            value: true,
            icon: Icon(Icons.calendar_month_outlined),
            label: KLocalizedText('ক্যালেন্ডার'),
          ),
        ],
        showSelectedIcon: false,
        selected: {_calendar},
        onSelectionChanged: (value) => setState(() {
          _calendar = value.single;
          _day = null;
        }),
      ),
      const SizedBox(height: KSpacing.md),
      if (_calendar)
        DiaryCalendar(
          month: _month,
          data: data,
          selected: _day,
          onSelected: (day) => setState(() => _day = day),
        ),
      if (_calendar && _day != null && shown.isEmpty)
        const _Line(
          icon: Icons.event_busy_outlined,
          text: 'এই দিনে কিছু লেখা নেই',
        )
      else if (!_calendar && shown.isEmpty)
        const KEmptyState(
          icon: Icons.menu_book_rounded,
          title: 'এ মাসের খাতা খালি',
          message: 'আজকের কাজটা লিখে শুরু করুন।',
        )
      else if (!_calendar || _day != null)
        for (final entry in shown)
          _EntryCard(
            key: ValueKey(entry.id),
            entry: entry,
            today: _today,
            onTap: entry.isConfirmed
                ? entry.assignmentId == null
                      ? null
                      : () => context.push(
                          AppRoutes.assignmentDetail(entry.assignmentId!),
                        )
                : canWrite
                ? () => _edit(entry)
                : null,
            onPaid: canWrite ? () => _markPaid(entry) : null,
            onRemind: () => showDiaryReminder(context, ref, entry),
          ),
    ];
  }

  Future<void> _edit(DiaryEntry? entry) async {
    final result = await showDiaryEntryForm(
      context,
      entry: entry,
      day: entry?.workDate ?? _newDay,
      today: _today,
    );
    if (result == null || !mounted) return;
    _reload();
    if (result == DiaryFormResult.deleted) _offerUndo(entry!);
  }

  void _offerUndo(DiaryEntry entry) => ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        persist: false,
        duration: const Duration(seconds: 8),
        content: const KLocalizedText('খাতা থেকে মুছেছে'),
        action: SnackBarAction(
          label: KaajLocalizations.text(context, 'ফিরিয়ে আনুন'),
          onPressed: () => _save(entry),
        ),
      ),
    );

  Future<void> _markPaid(DiaryEntry entry) =>
      _save(entry.copyWith(received: entry.amount));

  Future<void> _save(DiaryEntry entry) async {
    try {
      await ref.read(diaryRepositoryProvider).save(entry);
      if (mounted) _reload();
    } on Object catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            content: Text(
              localizedFailureMessage(
                AppLocalizations.of(context),
                ErrorMapper.from(error),
              ),
            ),
          ),
        );
    }
  }
}

class _MonthBar extends StatelessWidget {
  const _MonthBar({
    required this.month,
    required this.onPrevious,
    required this.onNext,
  });

  final DateTime month;
  final VoidCallback? onNext;
  final VoidCallback onPrevious;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      IconButton(
        tooltip: KaajLocalizations.text(context, 'আগের মাস'),
        onPressed: onPrevious,
        icon: const Icon(Icons.chevron_left_rounded),
      ),
      Expanded(
        child: Text(
          KFormat.month(context, month),
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.titleMedium,
        ),
      ),
      IconButton(
        tooltip: KaajLocalizations.text(context, 'পরের মাস'),
        onPressed: onNext,
        icon: const Icon(Icons.chevron_right_rounded),
      ),
    ],
  );
}

class _ReadOnlyNote extends StatelessWidget {
  const _ReadOnlyNote();

  @override
  Widget build(BuildContext context) => Card(
    child: ListTile(
      leading: const Icon(Icons.lock_open_rounded, color: KColors.primary),
      title: const KLocalizedText(
        'খাতা পড়া সবসময় ফ্রি। নতুন লিখতে সাবস্ক্রিপশন অন করুন।',
      ),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => context.push(AppRoutes.subscription),
    ),
  );
}

class _Summary extends StatelessWidget {
  const _Summary({required this.month});

  final DiaryMonth month;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.all(KSpacing.md),
      decoration: BoxDecoration(
        color: KColors.primary,
        borderRadius: BorderRadius.circular(KRadius.lg),
      ),
      child: DefaultTextStyle.merge(
        style: const TextStyle(color: KColors.onPrimary),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const KLocalizedText('মোট আয়', textAlign: TextAlign.center),
            Text(
              KFormat.money(context, month.amount),
              textAlign: TextAlign.center,
              style: style.headlineLarge?.copyWith(
                color: KColors.onPrimary,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: KSpacing.sm),
            Wrap(
              alignment: WrapAlignment.spaceAround,
              spacing: KSpacing.md,
              runSpacing: KSpacing.sm,
              children: [
                _Fact(
                  icon: Icons.event_available_rounded,
                  value: KFormat.count(context, month.days),
                  label: 'দিন কাজ',
                ),
                _Fact(
                  icon: Icons.hourglass_bottom_rounded,
                  value: KFormat.money(context, month.due),
                  label: 'বাকি',
                ),
                _Fact(
                  icon: Icons.shopping_bag_outlined,
                  value: KFormat.money(context, month.expense),
                  label: 'খরচ',
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact({required this.icon, required this.value, required this.label});

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, color: KColors.onPrimary),
        Text(
          value,
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
        ),
        KLocalizedText(label, style: const TextStyle(fontSize: 13)),
      ],
    ),
  );
}

/// The month before against this one, as two bars on one scale.
class _Comparison extends StatelessWidget {
  const _Comparison({
    required this.month,
    required this.before,
    required this.now,
  });

  final Money before;
  final DateTime month;
  final Money now;

  @override
  Widget build(BuildContext context) {
    final most = before.poisha > now.poisha ? before.poisha : now.poisha;
    Widget bar(String label, Money value, Color color) => Padding(
      padding: const EdgeInsets.symmetric(vertical: KSpacing.xs),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(label)),
              Text(
                KFormat.money(context, value),
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
            ],
          ),
          const SizedBox(height: 3),
          FractionallySizedBox(
            widthFactor: value.poisha / most,
            child: Container(
              height: 8,
              decoration: BoxDecoration(
                color: color,
                borderRadius: BorderRadius.circular(KRadius.xs),
              ),
            ),
          ),
        ],
      ),
    );
    return KCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          bar(
            KFormat.month(context, DateTime(month.year, month.month - 1)),
            before,
            KColors.textSecondary,
          ),
          bar(KFormat.month(context, month), now, KColors.primary),
        ],
      ),
    );
  }
}

class _EntryCard extends StatelessWidget {
  const _EntryCard({
    required this.entry,
    required this.today,
    required this.onTap,
    required this.onPaid,
    required this.onRemind,
    super.key,
  });

  final DiaryEntry entry;
  final VoidCallback? onPaid;
  final VoidCallback onRemind;
  final VoidCallback? onTap;
  final DateTime today;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    final yesterday = DateTime(today.year, today.month, today.day - 1);
    final day = switch (dayKey(entry.workDate)) {
      final key when key == dayKey(today) => KaajLocalizations.text(
        context,
        'আজ',
      ),
      final key when key == dayKey(yesterday) => KaajLocalizations.text(
        context,
        'গতকাল',
      ),
      _ => KFormat.dayOfMonth(context, entry.workDate),
    };
    final hasDue = !entry.due.isZero;
    return KCard(
      padding: EdgeInsets.zero,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(KRadius.md),
        child: Padding(
          padding: const EdgeInsets.all(KSpacing.md),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    backgroundColor: KColors.surfaceAlt,
                    foregroundColor: KColors.primary,
                    child: Icon(
                      entry.isConfirmed
                          ? Icons.verified_outlined
                          : Icons.handyman_outlined,
                    ),
                  ),
                  const SizedBox(width: KSpacing.md),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(entry.title, style: style.titleMedium),
                        Text(
                          day,
                          style: const TextStyle(color: KColors.textSecondary),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: KSpacing.sm),
                  Text(
                    KFormat.money(context, entry.amount),
                    style: style.titleMedium,
                  ),
                ],
              ),
              if (entry.isConfirmed)
                const _Line(
                  icon: Icons.verified_outlined,
                  color: KColors.success,
                  text: 'KAAJ-এ যাচাই',
                ),
              if (entry.isPending)
                const _Line(
                  icon: Icons.cloud_upload_outlined,
                  text: 'নেট এলে জমা হবে',
                ),
              if (hasDue) ...[
                const SizedBox(height: KSpacing.sm),
                Row(
                  children: [
                    const Icon(
                      Icons.hourglass_bottom_rounded,
                      size: 20,
                      color: KColors.warning,
                    ),
                    const SizedBox(width: KSpacing.xs),
                    Expanded(
                      child: Text(
                        '${KaajLocalizations.text(context, 'বাকি')} ${KFormat.money(context, entry.due)}',
                        style: const TextStyle(
                          color: KColors.warning,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
                Wrap(
                  spacing: KSpacing.sm,
                  children: [
                    if (onPaid != null)
                      TextButton.icon(
                        onPressed: onPaid,
                        icon: const Icon(Icons.done_all_rounded),
                        label: const KLocalizedText('পুরো টাকা পেয়েছি'),
                      ),
                    TextButton.icon(
                      onPressed: onRemind,
                      icon: const Icon(Icons.chat_outlined),
                      label: const KLocalizedText('তাগাদা'),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _Line extends StatelessWidget {
  const _Line({
    required this.icon,
    required this.text,
    this.color = KColors.textSecondary,
  });

  final Color color;
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: KSpacing.sm),
    child: Row(
      children: [
        Icon(icon, size: 20, color: color),
        const SizedBox(width: KSpacing.sm),
        Expanded(
          child: KLocalizedText(text, style: TextStyle(color: color)),
        ),
      ],
    ),
  );
}
