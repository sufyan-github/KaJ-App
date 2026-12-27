import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/failure.dart';
import '../../../core/formatting/kaaj_format.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/permissions/permission_gateway.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../jobs/presentation/controllers/jobs_providers.dart';
import '../domain/trust_models.dart';
import 'trust_safety_providers.dart';

class AttendanceScreen extends ConsumerStatefulWidget {
  const AttendanceScreen({
    required this.assignmentId,
    required this.isPoster,
    this.title,
    super.key,
  });
  final String assignmentId;

  /// Absent when opened from a deep link rather than the assignment screen.
  final String? title;
  final bool isPoster;

  @override
  ConsumerState<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends ConsumerState<AttendanceScreen> {
  bool _loading = false;
  bool _consent = false;

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(attendanceProvider(widget.assignmentId));
    return Scaffold(
      appBar: AppBar(title: const KLocalizedText('উপস্থিতি ও কাজের সময়')),
      body: state.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, _) => Center(
          child: Padding(
            padding: const EdgeInsets.all(KSpacing.lg),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                KLocalizedText(_message(error), textAlign: TextAlign.center),
                const SizedBox(height: KSpacing.md),
                FilledButton(
                  onPressed: () =>
                      ref.invalidate(attendanceProvider(widget.assignmentId)),
                  child: const KLocalizedText('আবার চেষ্টা করুন'),
                ),
              ],
            ),
          ),
        ),
        data: (attendance) => _body(attendance),
      ),
    );
  }

  Widget _body(AttendanceState state) {
    final checkedIn = state.checkinAt != null;
    final checkedOut = state.checkoutAt != null;
    // The assignment says who is opening this screen; the route argument is
    // only a hint (a cold deep link has none).
    final isPoster =
        ref
            .watch(assignmentDetailProvider(widget.assignmentId))
            .valueOrNull
            ?.summary
            .isPoster ??
        widget.isPoster;
    if (isPoster) return _posterBody(state, checkedIn, checkedOut);
    return ListView(
      padding: const EdgeInsets.all(KSpacing.lg),
      children: [
        Text(
          widget.title ?? KaajLocalizations.text(context, 'কাজের উপস্থিতি'),
          style: Theme.of(context).textTheme.headlineSmall,
        ),
        const SizedBox(height: KSpacing.md),
        _StatusCard(state: state),
        const SizedBox(height: KSpacing.md),
        const Card(
          child: Padding(
            padding: EdgeInsets.all(KSpacing.md),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.privacy_tip_outlined, color: KColors.primary),
                SizedBox(width: KSpacing.sm),
                Expanded(
                  child: KLocalizedText(
                    'লোকেশন শুধু এই চেক-ইন বা চেক-আউটের মুহূর্তে নেওয়া হবে। KAAJ ব্যাকগ্রাউন্ডে আপনার অবস্থান অনুসরণ করে না।',
                  ),
                ),
              ],
            ),
          ),
        ),
        CheckboxListTile(
          value: _consent,
          onChanged: checkedOut
              ? null
              : (value) => setState(() => _consent = value ?? false),
          controlAffinity: ListTileControlAffinity.leading,
          contentPadding: EdgeInsets.zero,
          title: const KLocalizedText(
            'এই একবার লোকেশন ব্যবহারে আমি সম্মতি দিচ্ছি।',
          ),
        ),
        if (!checkedIn)
          KPrimaryButton(
            label: 'লোকেশন নিয়ে চেক-ইন করুন',
            isLoading: _loading,
            onPressed: !_consent || _loading ? null : () => _act(state, true),
          )
        else if (!checkedOut) ...[
          _ElapsedTimer(startedAt: state.checkinAt!),
          const SizedBox(height: KSpacing.md),
          KPrimaryButton(
            label: 'কাজ শেষ করে চেক-আউট',
            isLoading: _loading,
            onPressed: !_consent || _loading
                ? null
                : () => _confirmCheckout(state),
          ),
        ] else
          Card(
            color: KColors.success.withValues(alpha: .08),
            child: ListTile(
              leading: const Icon(Icons.task_alt, color: KColors.success),
              title: const KLocalizedText('উপস্থিতি সম্পন্ন'),
              subtitle: KLocalizedText(
                'সার্ভার নির্ধারিত কাজের সময়: ${KFormat.count(context, state.minutesWorked ?? 0)} মিনিট',
              ),
            ),
          ),
        const SizedBox(height: KSpacing.sm),
        KLocalizedText(
          'ইন্টারনেট ছাড়া উপস্থিতি জমা হয় না। দূরত্ব ও সময় সার্ভার যাচাই করে; ফোনের দেখানো সময় চূড়ান্ত নয়।',
          style: Theme.of(
            context,
          ).textTheme.bodySmall?.copyWith(color: KColors.textSecondary),
        ),
      ],
    );
  }

  /// The poster never checks in or out: the worker does that on their own
  /// phone. The poster can confirm the start or the end when location fails
  /// or the job has no site pin.
  Widget _posterBody(
    AttendanceState state,
    bool checkedIn,
    bool checkedOut,
  ) => ListView(
    padding: const EdgeInsets.all(KSpacing.lg),
    children: [
      Text(
        widget.title ?? KaajLocalizations.text(context, 'কাজের উপস্থিতি'),
        style: Theme.of(context).textTheme.headlineSmall,
      ),
      const SizedBox(height: KSpacing.md),
      _StatusCard(state: state),
      const SizedBox(height: KSpacing.md),
      const KLocalizedText(
        'কর্মী নিজের ফোন থেকে চেক-ইন ও চেক-আউট করবেন। লোকেশন কাজ না করলে বা কাজের জায়গা পিন করা না থাকলে আপনি এখানে নিশ্চিত করতে পারবেন।',
      ),
      const SizedBox(height: KSpacing.md),
      if (!checkedIn)
        OutlinedButton.icon(
          key: const ValueKey('attendance-confirm-start'),
          onPressed: () => _override(checkout: false),
          icon: const Icon(Icons.fact_check_outlined),
          label: const KLocalizedText(
            'লোকেশন ব্যর্থ হলে উপস্থিতি নিশ্চিত করুন',
          ),
        )
      else if (!checkedOut)
        FilledButton.icon(
          key: const ValueKey('attendance-confirm-end'),
          onPressed: () => _override(checkout: true),
          icon: const Icon(Icons.task_alt),
          label: const KLocalizedText('কাজ শেষ হয়েছে নিশ্চিত করুন'),
        )
      else
        Card(
          color: KColors.success.withValues(alpha: .08),
          child: const ListTile(
            leading: Icon(Icons.task_alt, color: KColors.success),
            title: KLocalizedText('উপস্থিতি সম্পন্ন'),
          ),
        ),
    ],
  );

  Future<void> _confirmCheckout(AttendanceState state) async {
    final notes = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const KLocalizedText('চেক-আউট নিশ্চিত করবেন?'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const KLocalizedText(
              'জমা দেওয়ার পর এটি বদলানো যাবে না। গ্রাহক কাজটি পর্যালোচনা করবেন।',
            ),
            const SizedBox(height: KSpacing.md),
            TextField(
              controller: notes,
              maxLines: 3,
              decoration: InputDecoration(
                labelText: KaajLocalizations.text(
                  context,
                  'সমাপ্তির নোট (ঐচ্ছিক)',
                ),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const KLocalizedText('ফিরে যান'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const KLocalizedText('চেক-আউট'),
          ),
        ],
      ),
    );
    if (confirmed == true) await _act(state, false, notes: notes.text);
  }

  Future<void> _act(
    AttendanceState state,
    bool checkingIn, {
    String? notes,
  }) async {
    setState(() => _loading = true);
    try {
      final permission = await const PermissionGateway().request(
        KPermission.location,
      );
      if (permission != KPermissionStatus.granted) {
        throw const Failure(
          kind: FailureKind.forbidden,
          message:
              'লোকেশন অনুমতি প্রয়োজন। সেটিংস থেকে অনুমতি দিয়ে আবার চেষ্টা করুন।',
        );
      }
      final location = await ref.read(locationGatewayProvider).current();
      if (location.accuracyM > state.maxAccuracyM) {
        throw Failure(
          kind: FailureKind.validation,
          message:
              'লোকেশন যথেষ্ট নির্ভুল নয় (${location.accuracyM.round()} মিটার)। খোলা জায়গায় গিয়ে আবার চেষ্টা করুন।',
        );
      }
      final repository = ref.read(trustSafetyRepositoryProvider);
      if (checkingIn) {
        await repository.checkIn(
          widget.assignmentId,
          location,
          state.consentVersion,
        );
      } else {
        await repository.checkOut(
          widget.assignmentId,
          location,
          state.consentVersion,
          notes: notes,
        );
      }
      ref.invalidate(attendanceProvider(widget.assignmentId));
      if (mounted) {
        _snack(checkingIn ? 'চেক-ইন সফল হয়েছে।' : 'চেক-আউট সফল হয়েছে।');
      }
    } on Object catch (error) {
      if (mounted) _snack(_message(error));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _override({required bool checkout}) async {
    final controller = TextEditingController();
    final accepted = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: KLocalizedText(
          checkout
              ? 'কাজ শেষ হয়েছে নিশ্চিত করুন'
              : 'কর্মীর উপস্থিতি নিশ্চিত করুন',
        ),
        content: TextField(
          controller: controller,
          minLines: 2,
          maxLines: 4,
          decoration: InputDecoration(
            labelText: KaajLocalizations.text(
              context,
              'কারণ (কমপক্ষে ১০ অক্ষর)',
            ),
            hintText: KaajLocalizations.text(
              context,
              'যেমন: লোকেশন সিগন্যাল না থাকলেও কর্মী উপস্থিত ছিলেন',
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const KLocalizedText('বাতিল'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const KLocalizedText('নিশ্চিত করুন'),
          ),
        ],
      ),
    );
    if (accepted != true || controller.text.trim().length < 10) return;
    try {
      final repository = ref.read(trustSafetyRepositoryProvider);
      if (checkout) {
        await repository.checkoutOverride(widget.assignmentId, controller.text);
      } else {
        await repository.attendanceOverride(
          widget.assignmentId,
          controller.text,
        );
      }
      ref.invalidate(attendanceProvider(widget.assignmentId));
      if (mounted) {
        _snack(
          checkout
              ? 'কাজ শেষ নিশ্চিত হয়েছে। এখন কাজটি পর্যালোচনা করে সম্পন্ন করুন।'
              : 'উপস্থিতি নিশ্চিত করা হয়েছে।',
        );
      }
    } on Object catch (error) {
      if (mounted) _snack(_message(error));
    }
  }

  void _snack(String text) => ScaffoldMessenger.of(
    context,
  ).showSnackBar(SnackBar(content: KLocalizedText(text)));
}

class _StatusCard extends StatelessWidget {
  const _StatusCard({required this.state});
  final AttendanceState state;
  @override
  Widget build(BuildContext context) {
    final done = state.checkoutAt != null;
    final active = state.checkinAt != null && !done;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(KSpacing.md),
        child: Row(
          children: [
            CircleAvatar(
              backgroundColor:
                  (done
                          ? KColors.success
                          : active
                          ? KColors.warning
                          : KColors.info)
                      .withValues(alpha: .12),
              child: Icon(
                done
                    ? Icons.done_all
                    : active
                    ? Icons.timelapse
                    : Icons.location_searching,
              ),
            ),
            const SizedBox(width: KSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  KLocalizedText(
                    done
                        ? 'কাজের সময় রেকর্ড হয়েছে'
                        : active
                        ? 'কাজ চলছে'
                        : 'চেক-ইন বাকি',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  KLocalizedText(
                    'অনুমোদিত দূরত্ব ${KFormat.count(context, state.geofenceRadiusM)} মিটার${state.checkinDistanceM == null ? '' : ' · চেক-ইন ${KFormat.count(context, state.checkinDistanceM!)} মিটার দূরে'}',
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ElapsedTimer extends StatefulWidget {
  const _ElapsedTimer({required this.startedAt});
  final DateTime startedAt;
  @override
  State<_ElapsedTimer> createState() => _ElapsedTimerState();
}

class _ElapsedTimerState extends State<_ElapsedTimer> {
  Timer? _timer;
  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(
      const Duration(seconds: 30),
      (_) => setState(() {}),
    );
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final duration = DateTime.now().difference(widget.startedAt.toLocal());
    return Semantics(
      liveRegion: true,
      child: KLocalizedText(
        'চলমান সময় ${KFormat.count(context, duration.inHours)} ঘণ্টা ${KFormat.count(context, duration.inMinutes.remainder(60))} মিনিট',
        textAlign: TextAlign.center,
        style: Theme.of(context).textTheme.titleMedium,
      ),
    );
  }
}

String _message(Object error) =>
    error is Failure ? error.message : 'কাজটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।';
