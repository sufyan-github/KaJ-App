import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/errors/failure_copy.dart';
import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/formatting/money.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../../core/widgets/k_primary_button.dart';
import '../../../../core/widgets/k_text_field.dart';
import '../../../catalog/presentation/category_icon.dart';
import '../../../catalog/presentation/widgets/area_picker.dart';
import '../../../diary/domain/diary_models.dart';
import '../../../diary/presentation/diary_providers.dart';
import '../../../trust_safety/presentation/identity_gate.dart';
import '../../domain/job_models.dart';
import '../../domain/past_worker.dart';
import '../controllers/jobs_providers.dart';
import '../widgets/opportunity_listing.dart';
import '../widgets/past_worker_avatar.dart';
import 'jobs_screens.dart';

/// Books a worker who has finished a job for this person before: everything
/// is filled in from that job, so only the time is left to choose.
class BookAgainScreen extends ConsumerWidget {
  const BookAgainScreen({required this.workerId, super.key});

  final String workerId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final past = ref.watch(pastWorkersProvider);
    return past.when(
      skipLoadingOnRefresh: true,
      loading: () => Scaffold(
        appBar: AppBar(title: const KLocalizedText('আবার ডাকুন')),
        body: const Center(child: CircularProgressIndicator()),
      ),
      // Without last time's job the ordinary booking screen still works.
      error: (_, _) => WorkerBookingScreen(workerId: workerId),
      data: (workers) {
        final worker = workers
            .where((item) => item.workerId == workerId)
            .firstOrNull;
        return worker == null
            ? WorkerBookingScreen(workerId: workerId)
            : _BookAgainForm(key: ValueKey(workerId), worker: worker);
      },
    );
  }
}

class _BookAgainForm extends ConsumerStatefulWidget {
  const _BookAgainForm({required this.worker, super.key});

  final PastWorker worker;

  @override
  ConsumerState<_BookAgainForm> createState() => _BookAgainFormState();
}

class _BookAgainFormState extends ConsumerState<_BookAgainForm> {
  late String _title = _last.title;
  late Money? _price = _last.price;
  late int _hours = visitHoursFor(_last.duration);
  late ({String id, String nameBn, String nameEn}) _area = (
    id: _last.locationId,
    nameBn: _last.locationNameBn,
    nameEn: _last.locationNameEn,
  );
  String? _day;
  DateTime? _start;
  bool _sending = false;

  PastJob get _last => widget.worker.lastJob;
  Duration get _length => Duration(hours: _hours);

  @override
  Widget build(BuildContext context) {
    final worker = widget.worker;
    final language = Localizations.localeOf(context).languageCode;
    final slots = ref.watch(bookingSlotsProvider(worker.workerId));
    final price = _price;
    return Scaffold(
      appBar: AppBar(title: const KLocalizedText('আবার ডাকুন')),
      body: ListView(
        padding: const EdgeInsets.all(KSpacing.md),
        children: [
          Card(
            margin: EdgeInsets.zero,
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: [
                ListTile(
                  leading: PastWorkerAvatar(worker: worker),
                  title: Text(
                    worker.displayName,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                const Divider(height: 1),
                _Row(
                  key: const ValueKey('again-title'),
                  icon: categoryIcon(_last.categoryIcon),
                  label: 'কাজের নাম',
                  value: _title,
                  onTap: _editTitle,
                ),
                _Row(
                  key: const ValueKey('again-area'),
                  icon: Icons.place_outlined,
                  label: 'এলাকা',
                  value: language == 'en' ? _area.nameEn : _area.nameBn,
                  onTap: _editArea,
                ),
                _Row(
                  key: const ValueKey('again-price'),
                  icon: Icons.payments_outlined,
                  label: price != null && price == _last.price
                      ? 'আগের দাম'
                      : 'আপনার দাম',
                  value: price == null
                      ? KaajLocalizations.text(context, 'দাম দিন')
                      : KFormat.money(context, price),
                  onTap: _editPrice,
                ),
                _Row(
                  key: const ValueKey('again-hours'),
                  icon: Icons.timelapse_rounded,
                  label: 'কত সময় লাগবে',
                  value: KFormat.hours(context, _hours),
                  onTap: _editHours,
                ),
              ],
            ),
          ),
          const SizedBox(height: KSpacing.lg),
          Row(
            children: [
              const Icon(Icons.schedule_rounded, color: KColors.primary),
              const SizedBox(width: KSpacing.sm),
              Expanded(
                child: KLocalizedText(
                  'খালি সময়',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
            ],
          ),
          const SizedBox(height: KSpacing.sm),
          ...slots.when(
            skipLoadingOnRefresh: true,
            loading: () => [const LinearProgressIndicator()],
            error: (error, _) => [
              RetryPanel(
                error: error,
                label: 'সময়সূচি লোড করা যায়নি।',
                onRetry: () =>
                    ref.invalidate(bookingSlotsProvider(worker.workerId)),
              ),
            ],
            data: (windows) => _times(context, windows),
          ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        minimum: const EdgeInsets.all(KSpacing.md),
        child: KPrimaryButton(
          label: 'ডাক পাঠান',
          icon: Icons.send_rounded,
          isLoading: _sending,
          onPressed: _start == null ? null : _send,
        ),
      ),
    );
  }

  List<Widget> _times(BuildContext context, List<WorkerSlot> windows) {
    final now = ref.watch(diaryClockProvider)();
    final days = <String, List<DateTime>>{};
    for (final start in visitStarts(windows, _length, now)) {
      days.putIfAbsent(dayKey(start), () => []).add(start);
    }
    if (days.isEmpty) {
      return [
        const KLocalizedText(
          '১৪ দিনে এত লম্বা খালি সময় নেই। কম সময় বেছে দেখুন।',
        ),
      ];
    }
    final day = days.containsKey(_day) ? _day! : days.keys.first;
    String dayLabel(DateTime date) {
      final near = switch (dayKey(date)) {
        final key when key == dayKey(now) => 'আজ',
        final key
            when key == dayKey(DateTime(now.year, now.month, now.day + 1)) =>
          'আগামীকাল',
        _ => null,
      };
      return near == null
          ? KFormat.weekdayAndDay(context, date)
          : KaajLocalizations.text(context, near);
    }

    return [
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            for (final MapEntry(:key, :value) in days.entries)
              Padding(
                padding: const EdgeInsets.only(right: KSpacing.sm),
                child: ChoiceChip(
                  key: ValueKey('again-day-$key'),
                  selected: key == day,
                  onSelected: (_) => setState(() {
                    _day = key;
                    _start = null;
                  }),
                  label: Text(dayLabel(value.first)),
                ),
              ),
          ],
        ),
      ),
      const SizedBox(height: KSpacing.sm),
      Wrap(
        spacing: KSpacing.sm,
        runSpacing: KSpacing.xs,
        children: [
          for (final start in days[day]!)
            ChoiceChip(
              selected: _start == start,
              onSelected: (_) => setState(() => _start = start),
              label: Text(KFormat.time(context, start)),
            ),
        ],
      ),
      if (_start case final start?) ...[
        const SizedBox(height: KSpacing.md),
        Semantics(
          liveRegion: true,
          child: Text(
            '${dayLabel(start)}, ${KFormat.time(context, start)}–${KFormat.time(context, start.add(_length))}',
            style: Theme.of(context).textTheme.titleMedium,
          ),
        ),
      ],
    ];
  }

  Future<void> _editTitle() async {
    final value = await _askText(
      label: 'কাজের নাম',
      initial: _title,
      parse: (text) => text.length >= 3 && text.length <= 120 ? text : null,
      problem: 'কাজের নাম ৩ থেকে ১২০ অক্ষরে লিখুন।',
    );
    if (value != null && mounted) setState(() => _title = value);
  }

  Future<bool> _editPrice() async {
    final value = await _askText<Money>(
      label: 'দাম (টাকা)',
      initial: _price == null ? '' : '${_price!.wholeTaka}',
      isNumber: true,
      parse: (text) {
        final taka = int.tryParse(text);
        return taka == null || taka <= 0 || taka > 10000000
            ? null
            : Money(taka * 100);
      },
      problem: 'সঠিক টাকার অঙ্ক লিখুন।',
    );
    if (value == null || !mounted) return false;
    setState(() => _price = value);
    return true;
  }

  Future<T?> _askText<T>({
    required String label,
    required String initial,
    required T? Function(String text) parse,
    required String problem,
    bool isNumber = false,
  }) => showDialog<T>(
    context: context,
    builder: (_) => _TextDialog<T>(
      label: label,
      initial: initial,
      parse: parse,
      problem: problem,
      isNumber: isNumber,
    ),
  );

  Future<void> _editArea() async {
    final place = await showAreaPickerSheet(context, selectedId: _area.id);
    if (place == null || !mounted) return;
    setState(
      () => _area = (id: place.id, nameBn: place.nameBn, nameEn: place.nameEn),
    );
  }

  Future<void> _editHours() async {
    final value = await showDialog<int>(
      context: context,
      builder: (dialogContext) => SimpleDialog(
        title: const KLocalizedText('কত সময় লাগবে'),
        children: [
          for (final hours in visitHours)
            SimpleDialogOption(
              padding: const EdgeInsets.symmetric(
                horizontal: KSpacing.lg,
                vertical: 14,
              ),
              onPressed: () => Navigator.pop(dialogContext, hours),
              child: Row(
                children: [
                  Expanded(child: Text(KFormat.hours(context, hours))),
                  if (hours == _hours)
                    const Icon(Icons.check_rounded, color: KColors.primary),
                ],
              ),
            ),
        ],
      ),
    );
    if (value == null || !mounted) return;
    setState(() {
      _hours = value;
      // The chosen start may not fit a longer visit.
      _start = null;
    });
  }

  Future<void> _send() async {
    if (_price == null && !await _editPrice()) return;
    if (!mounted) return;
    final start = _start!;
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _sending = true);
    try {
      await ref
          .read(jobsRepositoryProvider)
          .requestBooking(
            workerId: widget.worker.workerId,
            title: _title,
            description: KaajLocalizations.text(
              context,
              'আগের মতো একই কাজ, নতুন সময়ে।',
            ),
            categoryId: _last.categoryId,
            skillId: _last.skillId,
            locationId: _area.id,
            slot: WorkerSlot(startsAt: start, endsAt: start.add(_length)),
            offeredPricePoisha: _price!.poisha,
            repeatOfAssignmentId: _last.assignmentId,
          );
      ref
        ..invalidate(assignmentsProvider)
        ..invalidate(workerSlotsProvider(widget.worker.workerId));
      if (!mounted) return;
      context.pushReplacement(AppRoutes.assignments);
      messenger
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(
            content: KLocalizedText('ডাক পাঠানো হয়েছে। এবার কর্মী জানাবেন।'),
          ),
        );
    } on Object catch (error) {
      if (!mounted) return;
      if (!await showIdentityRefusal(context, ref, error) && mounted) {
        showFailureSnack(
          context,
          error,
          'ডাক পাঠানো যায়নি। আবার চেষ্টা করুন।',
        );
      }
      if (!mounted) return;
      // The time may have gone to somebody else.
      ref.invalidate(bookingSlotsProvider(widget.worker.workerId));
      setState(() {
        _sending = false;
        _start = null;
      });
    }
  }
}

class _Row extends StatelessWidget {
  const _Row({
    required this.icon,
    required this.label,
    required this.value,
    required this.onTap,
    super.key,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final String value;

  @override
  Widget build(BuildContext context) => ListTile(
    leading: Icon(icon, color: KColors.primary),
    title: Text(value),
    subtitle: KLocalizedText(label),
    trailing: Icon(
      Icons.edit_outlined,
      size: 20,
      semanticLabel: KaajLocalizations.text(context, 'বদলান'),
    ),
    onTap: onTap,
  );
}

/// Owns its text controller, so the field is not disposed while the dialog is
/// still closing.
class _TextDialog<T> extends StatefulWidget {
  const _TextDialog({
    required this.label,
    required this.initial,
    required this.parse,
    required this.problem,
    required this.isNumber,
  });

  final String initial;
  final bool isNumber;
  final String label;
  final T? Function(String text) parse;
  final String problem;

  @override
  State<_TextDialog<T>> createState() => _TextDialogState<T>();
}

class _TextDialogState<T> extends State<_TextDialog<T>> {
  final _form = GlobalKey<FormState>();
  late final _text = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    content: Form(
      key: _form,
      child: KTextField(
        label: widget.label,
        controller: _text,
        keyboardType: widget.isNumber ? TextInputType.number : null,
        validator: (value) =>
            widget.parse((value ?? '').trim()) == null ? widget.problem : null,
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const KLocalizedText('ফিরুন'),
      ),
      FilledButton(
        onPressed: () {
          if (_form.currentState!.validate()) {
            Navigator.pop(context, widget.parse(_text.text.trim()));
          }
        },
        child: const KLocalizedText('ঠিক আছে'),
      ),
    ],
  );
}
