// Only confirming work waits for the NID check. These say so, and offer the
// way there, wherever the wait is met.

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/routing/app_router.dart';
import '../../../core/widgets/k_localized_text.dart';
import '../domain/trust_models.dart';
import 'trust_safety_providers.dart';

Future<ApplicationEligibility?> _eligibility(WidgetRef ref) async {
  try {
    // Asked again each time: an admin may have decided since.
    return await ref.refresh(applicationEligibilityProvider.future);
  } on Object {
    return null;
  }
}

/// Explains a refusal that is about someone's identity: yours, or that of the
/// worker you chose. False when [error] is about something else.
Future<bool> showIdentityRefusal(
  BuildContext context,
  WidgetRef ref,
  Object error,
) async {
  final failure = ErrorMapper.from(error);
  if (failure.code == 'WORKER_NOT_VERIFIED') {
    await showDialog<void>(
      context: context,
      builder: (context) => const _IdentityDialog(
        key: ValueKey('worker-being-verified'),
        title: 'এই কর্মীর যাচাই বাকি',
        body:
            'এই কর্মীর পরিচয় যাচাই এখনো শেষ হয়নি। আবেদনটা থাকবে, যাচাই হলে কাজ দিতে পারবেন। চাইলে অন্য কাউকে বেছে নিন।',
      ),
    );
    return true;
  }
  if (!failure.needsIdentityVerification) return false;
  final status = (await _eligibility(ref))?.identityStatus;
  if (!context.mounted) return true;
  final send = await showDialog<bool>(
    context: context,
    builder: (context) => switch (status) {
      'PENDING' => const _IdentityDialog(
        key: ValueKey('identity-waiting'),
        title: 'আপনার যাচাই চলছে',
        body:
            'NID ও সেলফি পেয়েছি। দেখা শেষ হলেই নোটিফিকেশন পাবেন, তখন কাজ কনফার্ম করতে পারবেন। ততক্ষণ অ্যাপের বাকি সব চলবে।',
      ),
      'REJECTED' => const _IdentityDialog(
        key: ValueKey('identity-again'),
        title: 'আবার NID ও সেলফি দিন',
        body: 'আগের ছবি থেকে যাচাই করা যায়নি। পরিষ্কার NID ও নতুন সেলফি দিন।',
        canSend: true,
      ),
      _ => const _IdentityDialog(
        key: ValueKey('identity-needed'),
        title: 'কনফার্মের আগে পরিচয় যাচাই',
        body:
            'কাজ কনফার্ম করতে একবার NID ও সেলফি দিতে হয়। KAAJ টিম দেখে নোটিফিকেশনে জানাবে।',
        canSend: true,
      ),
    },
  );
  if (send == true && context.mounted) {
    await context.push(AppRoutes.verificationCapture('IDENTITY'));
  }
  return true;
}

/// After a post or an application: says it went through and, to someone who
/// has sent no NID yet, that sending it now saves waiting later. Never in the
/// way: a snack bar with a button.
Future<void> showSentWithIdentityHint(
  BuildContext context,
  WidgetRef ref, {
  // Null when the next screen already says it.
  required String? sent,
  required String sentAndHint,
  ApplicationEligibility? known,
}) async {
  // Taken before the wait: the screen is often left by the time it is over.
  final messenger = ScaffoldMessenger.of(context);
  final router = GoRouter.of(context);
  final action = KaajLocalizations.text(context, 'NID দিন');
  final eligibility = known ?? await _eligibility(ref);
  final hint = eligibility?.identityStatus == 'NOT_SUBMITTED';
  if (!hint && sent == null) return;
  // Said once and gone: it must not cover the next screen or its answers.
  messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        persist: false,
        duration: Duration(seconds: hint ? 8 : 4),
        content: KLocalizedText(hint ? sentAndHint : sent!),
        action: hint
            ? SnackBarAction(
                label: action,
                onPressed: () =>
                    router.push(AppRoutes.verificationCapture('IDENTITY')),
              )
            : null,
      ),
    );
}

class _IdentityDialog extends StatelessWidget {
  const _IdentityDialog({
    required this.title,
    required this.body,
    this.canSend = false,
    super.key,
  });

  final String title;
  final String body;
  final bool canSend;

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: KLocalizedText(title),
    content: KLocalizedText(body),
    actions: canSend
        ? [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const KLocalizedText('পরে'),
            ),
            FilledButton(
              key: const ValueKey('identity-send'),
              onPressed: () => Navigator.pop(context, true),
              child: const KLocalizedText('NID দিন'),
            ),
          ]
        : [
            FilledButton(
              onPressed: () => Navigator.pop(context, false),
              child: const KLocalizedText('ঠিক আছে'),
            ),
          ],
  );
}
