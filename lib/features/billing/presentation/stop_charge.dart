import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/errors/failure.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/k_error_message.dart';
import '../../../core/widgets/k_icon_facts.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../../../core/widgets/k_primary_button.dart';
import '../../../l10n/generated/app_localizations.dart';
import '../../auth/presentation/controllers/auth_controller.dart';
import '../../auth/presentation/controllers/auth_providers.dart';
import '../domain/billing_models.dart';
import 'billing_providers.dart';
import 'stop_reason_question.dart';

/// Stops at once: a paid service must be as easy to leave as to join. The
/// button names what it does and the sheet afterwards says what happened.
///
/// [onAnswer] runs when the operator has answered, before any sheet opens, so
/// that no spinner keeps turning behind it. The widget that called this may be
/// gone by the end (its notice disappears with the charge), so everything is
/// read from the container.
Future<void> stopDailyCharge(
  BuildContext context, {
  required CancelInstructions fallback,
  required VoidCallback onAnswer,
}) async {
  final container = ProviderScope.containerOf(context, listen: false);
  try {
    final updated = await container
        .read(billingRepositoryProvider)
        .cancelSubscription();
    container.invalidate(subscriptionOverviewProvider);
    onAnswer();
    if (!context.mounted) return;
    await _showStopped(
      context,
      onReason: container.read(billingRepositoryProvider).sendStopReason,
    );
    final auth = container.read(authControllerProvider);
    if (updated != null &&
        !updated.accessActive &&
        auth.status == AuthStatus.authenticated &&
        auth.subscriptionAccess) {
      container.read(authControllerProvider.notifier).recheckAccess();
    }
  } on Object catch (error) {
    onAnswer();
    if (!context.mounted) return;
    final failure = error is Failure ? error : ErrorMapper.from(error);
    if (failure.code == 'OPERATOR_UNSUBSCRIBE_FAILED') {
      await showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        isScrollControlled: true,
        builder: (_) => SmsCancelSheet(
          instructions:
              CancelInstructions.fromDetails(failure.details) ?? fallback,
          launcher: container.read(externalUriLauncherProvider),
        ),
      );
    } else {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            content: Text(
              localizedFailureMessage(AppLocalizations.of(context), failure),
            ),
          ),
        );
    }
  }
}

Future<void> _showStopped(
  BuildContext context, {
  required Future<void> Function(String code) onReason,
}) => showModalBottomSheet<void>(
  context: context,
  showDragHandle: true,
  isScrollControlled: true,
  builder: (context) => SafeArea(
    child: SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        KSpacing.lg,
        0,
        KSpacing.lg,
        KSpacing.lg,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Icon(
            Icons.check_circle_rounded,
            size: 64,
            color: KColors.success,
          ),
          const SizedBox(height: KSpacing.sm),
          Semantics(
            liveRegion: true,
            child: KLocalizedText(
              'চার্জ বন্ধ হয়েছে',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleLarge,
            ),
          ),
          const SizedBox(height: KSpacing.lg),
          const KIconFacts(
            facts: [
              (
                icon: Icons.account_balance_wallet_outlined,
                label: 'আর টাকা কাটবে না',
              ),
              (icon: Icons.restart_alt_rounded, label: 'আবার চালু করা যাবে'),
            ],
          ),
          const SizedBox(height: KSpacing.lg),
          StopReasonQuestion(onAnswer: onReason),
          const SizedBox(height: KSpacing.sm),
          KPrimaryButton(
            label: 'ঠিক আছে',
            onPressed: () => Navigator.pop(context),
          ),
        ],
      ),
    ),
  ),
);

/// Shown when the operator could not process an in-app cancellation. The
/// user can still stop billing by sending the keyword to the short code.
class SmsCancelSheet extends StatefulWidget {
  const SmsCancelSheet({
    required this.instructions,
    required this.launcher,
    super.key,
  });

  final CancelInstructions instructions;
  final ExternalUriLauncher launcher;

  @override
  State<SmsCancelSheet> createState() => _SmsCancelSheetState();
}

class _SmsCancelSheetState extends State<SmsCancelSheet> {
  String? _notice;
  bool _noticeIsWarning = false;

  Future<void> _openSms() async {
    var opened = false;
    try {
      opened = await widget.launcher(widget.instructions.smsUri);
    } on Object {
      opened = false;
    }
    if (!mounted || opened) return;
    setState(() {
      _notice = 'SMS অ্যাপ খোলা যায়নি। বার্তাটি কপি করে নিজে পাঠান।';
      _noticeIsWarning = true;
    });
  }

  Future<void> _copy() async {
    await Clipboard.setData(
      ClipboardData(text: widget.instructions.smsKeyword),
    );
    if (!mounted) return;
    setState(() {
      _notice = 'বার্তা কপি হয়েছে।';
      _noticeIsWarning = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final instructions = widget.instructions;
    final textTheme = Theme.of(context).textTheme;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          KSpacing.md,
          0,
          KSpacing.md,
          KSpacing.lg,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            KLocalizedText('SMS দিয়ে বাতিল করুন', style: textTheme.titleLarge),
            const SizedBox(height: KSpacing.sm),
            const KLocalizedText(
              'অপারেটর এখন বাতিলের অনুরোধ গ্রহণ করেনি। নিচের বার্তাটি SMS করে পাঠান, তারপর এই পেজ রিফ্রেশ করুন।',
            ),
            const SizedBox(height: KSpacing.md),
            Container(
              padding: const EdgeInsets.all(KSpacing.md),
              decoration: BoxDecoration(
                color: KColors.surfaceAlt,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _SmsValueRow(
                    label: 'যে বার্তা পাঠাবেন',
                    value: instructions.smsKeyword,
                  ),
                  const SizedBox(height: KSpacing.sm),
                  _SmsValueRow(
                    label: 'পাঠানোর নম্বর',
                    value: instructions.shortCode,
                  ),
                ],
              ),
            ),
            const SizedBox(height: KSpacing.md),
            FilledButton.icon(
              onPressed: _openSms,
              icon: const Icon(Icons.sms_outlined),
              label: const KLocalizedText('SMS অ্যাপ খুলুন'),
            ),
            const SizedBox(height: KSpacing.sm),
            OutlinedButton.icon(
              onPressed: _copy,
              icon: const Icon(Icons.copy_outlined),
              label: const KLocalizedText('বার্তা কপি করুন'),
            ),
            if (_notice case final notice?) ...[
              const SizedBox(height: KSpacing.sm),
              Semantics(
                liveRegion: true,
                child: KLocalizedText(
                  notice,
                  style: TextStyle(
                    color: _noticeIsWarning ? KColors.danger : KColors.success,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _SmsValueRow extends StatelessWidget {
  const _SmsValueRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      SizedBox(
        width: 120,
        child: KLocalizedText(
          label,
          style: const TextStyle(color: KColors.textSecondary),
        ),
      ),
      Expanded(
        child: SelectableText(
          value,
          style: Theme.of(
            context,
          ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
        ),
      ),
    ],
  );
}
