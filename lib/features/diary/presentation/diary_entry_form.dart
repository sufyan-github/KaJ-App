import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/errors/failure.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/formatting/latin_digits_formatter.dart';
import '../../../core/formatting/money.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_error_message.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../domain/diary_models.dart';
import 'diary_providers.dart';

enum DiaryFormResult { saved, deleted }

Future<DiaryFormResult?> showDiaryEntryForm(
  BuildContext context, {
  required DateTime day,
  required DateTime today,
  DiaryEntry? entry,
}) => showModalBottomSheet<DiaryFormResult>(
  context: context,
  showDragHandle: true,
  isScrollControlled: true,
  useSafeArea: true,
  builder: (_) => _EntryForm(entry: entry, day: day, today: today),
);

class _EntryForm extends ConsumerStatefulWidget {
  const _EntryForm({
    required this.entry,
    required this.day,
    required this.today,
  });

  final DateTime day;
  final DiaryEntry? entry;
  final DateTime today;

  @override
  ConsumerState<_EntryForm> createState() => _EntryFormState();
}

class _EntryFormState extends ConsumerState<_EntryForm> {
  final _formKey = GlobalKey<FormState>();
  // Fixed for the life of the form, so pressing save again after a failure
  // can't write the same work twice.
  late final String _id = widget.entry?.id ?? const Uuid().v4();
  late DateTime _day = widget.day;
  late final _title = TextEditingController(text: widget.entry?.title);
  late final _amount = TextEditingController(text: _taka(widget.entry?.amount));
  late final _received = TextEditingController(
    text: widget.entry == null || widget.entry!.due.isZero
        ? ''
        : _taka(widget.entry!.received, zero: '0'),
  );
  late final _expense = TextEditingController(
    text: _taka(widget.entry?.expense),
  );
  late final _hours = TextEditingController(
    text: _hoursText(widget.entry?.minutesWorked),
  );
  late final _overtime = TextEditingController(
    text: _hoursText(widget.entry?.overtimeMinutes),
  );
  late bool _more = [
    _expense,
    _hours,
    _overtime,
  ].any((field) => field.text.isNotEmpty);
  bool _busy = false;
  Failure? _failure;

  static String _taka(Money? value, {String zero = ''}) =>
      value == null || value.isZero
      ? zero
      : value.fractionalPoisha == 0
      ? '${value.wholeTaka}'
      : (value.poisha / 100).toStringAsFixed(2);

  static String _hoursText(int? minutes) {
    if (minutes == null || minutes == 0) return '';
    final hours = minutes / 60;
    return hours == hours.roundToDouble()
        ? '${hours.round()}'
        : hours.toStringAsFixed(1);
  }

  /// Null when it isn't a number; empty counts as zero.
  static Money? _money(TextEditingController field) {
    final text = field.text.trim();
    if (text.isEmpty) return Money.zero;
    final value = double.tryParse(text);
    return value == null ? null : Money((value * 100).round());
  }

  static int? _minutes(TextEditingController field) {
    final text = field.text.trim();
    if (text.isEmpty) return 0;
    final value = double.tryParse(text);
    return value == null || value > 24 ? null : (value * 60).round();
  }

  @override
  void dispose() {
    for (final field in [
      _title,
      _amount,
      _received,
      _expense,
      _hours,
      _overtime,
    ]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> _run(
    Future<Object?> Function() write,
    DiaryFormResult result,
  ) async {
    setState(() {
      _busy = true;
      _failure = null;
    });
    try {
      await write();
      if (mounted) Navigator.pop(context, result);
    } on Object catch (error) {
      if (mounted) setState(() => _failure = ErrorMapper.from(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _save() {
    if (!_formKey.currentState!.validate()) return;
    final amount = _money(_amount)!;
    final entry = DiaryEntry(
      id: _id,
      title: _title.text.trim(),
      workDate: _day,
      amount: amount,
      received: _received.text.trim().isEmpty ? amount : _money(_received)!,
      expense: _money(_expense)!,
      minutesWorked: _minutes(_hours)!,
      overtimeMinutes: _minutes(_overtime)!,
    );
    _run(
      () => ref.read(diaryRepositoryProvider).save(entry),
      DiaryFormResult.saved,
    );
  }

  Future<void> _pickDay() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _day,
      firstDate: DateTime(2020),
      lastDate: widget.today,
    );
    if (picked != null && mounted) setState(() => _day = picked);
  }

  @override
  Widget build(BuildContext context) {
    String text(String value) => KaajLocalizations.text(context, value);
    final yesterday = DateTime(
      widget.today.year,
      widget.today.month,
      widget.today.day - 1,
    );
    final isToday = dayKey(_day) == dayKey(widget.today);
    final isYesterday = dayKey(_day) == dayKey(yesterday);
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        KSpacing.lg,
        0,
        KSpacing.lg,
        KSpacing.lg + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                Expanded(
                  child: KLocalizedText(
                    widget.entry == null ? 'কাজ লিখুন' : 'কাজ বদলান',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                ),
                if (widget.entry != null)
                  IconButton(
                    tooltip: text('মুছুন'),
                    onPressed: _busy
                        ? null
                        : () => _run(
                            () => ref.read(diaryRepositoryProvider).delete(_id),
                            DiaryFormResult.deleted,
                          ),
                    icon: const Icon(Icons.delete_outline_rounded),
                  ),
              ],
            ),
            const SizedBox(height: KSpacing.sm),
            Wrap(
              spacing: KSpacing.sm,
              children: [
                ChoiceChip(
                  label: const KLocalizedText('আজ'),
                  selected: isToday,
                  onSelected: (_) => setState(() => _day = widget.today),
                ),
                ChoiceChip(
                  label: const KLocalizedText('গতকাল'),
                  selected: isYesterday,
                  onSelected: (_) => setState(() => _day = yesterday),
                ),
                ChoiceChip(
                  avatar: Icon(
                    Icons.calendar_month_outlined,
                    size: 18,
                    color: isToday || isYesterday
                        ? KColors.primary
                        : KColors.onPrimary,
                  ),
                  showCheckmark: false,
                  label: Text(
                    isToday || isYesterday
                        ? text('অন্য দিন')
                        : KFormat.dayOfMonth(context, _day),
                  ),
                  selected: !isToday && !isYesterday,
                  onSelected: (_) => _pickDay(),
                ),
              ],
            ),
            const SizedBox(height: KSpacing.md),
            TextFormField(
              key: const ValueKey('diary-title'),
              controller: _title,
              maxLength: 80,
              textInputAction: TextInputAction.next,
              decoration: InputDecoration(
                labelText: text('কী কাজ করলেন?'),
                prefixIcon: const Icon(Icons.handyman_outlined),
                counterText: '',
              ),
              validator: (value) =>
                  (value ?? '').trim().isEmpty ? text('কাজের নাম লিখুন') : null,
            ),
            const SizedBox(height: KSpacing.md),
            _NumberField(
              key: const ValueKey('diary-amount'),
              controller: _amount,
              icon: Icons.payments_outlined,
              label: 'মোট টাকা',
              validator: (_) {
                final value = _money(_amount);
                return value == null || value.poisha <= 0
                    ? text('টাকার অঙ্ক লিখুন')
                    : null;
              },
            ),
            const SizedBox(height: KSpacing.md),
            _NumberField(
              key: const ValueKey('diary-received'),
              controller: _received,
              icon: Icons.account_balance_wallet_outlined,
              label: 'পেয়েছেন',
              helper: 'অগ্রিমসহ। খালি রাখলে পুরোটা পেয়েছেন ধরা হবে।',
              validator: (_) {
                final value = _money(_received);
                if (value == null) return text('টাকার অঙ্ক লিখুন');
                final total = _money(_amount);
                return total != null && value.compareTo(total) > 0
                    ? text('মোটের চেয়ে বেশি হতে পারে না')
                    : null;
              },
            ),
            if (!_more)
              TextButton.icon(
                onPressed: () => setState(() => _more = true),
                icon: const Icon(Icons.add_circle_outline_rounded),
                label: const KLocalizedText('আরও লিখুন'),
              )
            else ...[
              const SizedBox(height: KSpacing.md),
              _NumberField(
                key: const ValueKey('diary-expense'),
                controller: _expense,
                icon: Icons.shopping_bag_outlined,
                label: 'খরচ',
                validator: (_) =>
                    _money(_expense) == null ? text('টাকার অঙ্ক লিখুন') : null,
              ),
              const SizedBox(height: KSpacing.md),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: _NumberField(
                      key: const ValueKey('diary-hours'),
                      controller: _hours,
                      icon: Icons.schedule_rounded,
                      label: 'কত ঘণ্টা',
                      validator: (_) => _minutes(_hours) == null
                          ? text('২৪ ঘণ্টার মধ্যে লিখুন')
                          : null,
                    ),
                  ),
                  const SizedBox(width: KSpacing.sm),
                  Expanded(
                    child: _NumberField(
                      key: const ValueKey('diary-overtime'),
                      controller: _overtime,
                      icon: Icons.more_time_rounded,
                      label: 'ওভারটাইম',
                      validator: (_) => _minutes(_overtime) == null
                          ? text('২৪ ঘণ্টার মধ্যে লিখুন')
                          : null,
                    ),
                  ),
                ],
              ),
            ],
            const SizedBox(height: KSpacing.md),
            if (_failure case final failure?) ...[
              KErrorMessage(failure: failure),
              const SizedBox(height: KSpacing.md),
            ],
            KPrimaryButton(
              icon: Icons.check_rounded,
              label: 'খাতায় তুলুন',
              isLoading: _busy,
              onPressed: _save,
            ),
          ],
        ),
      ),
    );
  }
}

class _NumberField extends StatelessWidget {
  const _NumberField({
    required this.controller,
    required this.icon,
    required this.label,
    required this.validator,
    this.helper,
    super.key,
  });

  final TextEditingController controller;
  final String? helper;
  final IconData icon;
  final String label;
  final FormFieldValidator<String> validator;

  @override
  Widget build(BuildContext context) => TextFormField(
    controller: controller,
    keyboardType: const TextInputType.numberWithOptions(decimal: true),
    inputFormatters: [
      // Bangla digits from a Bangla keyboard count too.
      const LatinDigitsFormatter(),
      FilteringTextInputFormatter.allow(RegExp(r'^\d*\.?\d{0,2}')),
      LengthLimitingTextInputFormatter(9),
    ],
    decoration: InputDecoration(
      labelText: KaajLocalizations.text(context, label),
      helperText: helper == null
          ? null
          : KaajLocalizations.text(context, helper!),
      helperMaxLines: 3,
      errorMaxLines: 3,
      prefixIcon: Icon(icon),
    ),
    validator: validator,
  );
}
