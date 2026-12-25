import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/localization/kaaj_localizations.dart';
import '../../core/routing/app_router.dart';
import '../../core/routing/return_to.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/k_localized_text.dart';
import '../../core/widgets/k_primary_button.dart';
import 'feature_preview.dart';

/// Asks a guest to sign up for what they were about to do, and comes back to
/// [returnTo] afterwards.
Future<void> askToSignUp(
  BuildContext context,
  WidgetRef ref, {
  required String title,
  required String body,
  required String returnTo,
}) async {
  final route = await showModalBottomSheet<String>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    constraints: const BoxConstraints(maxWidth: 560),
    builder: (_) => _SignUpSheet(title: title, body: body),
  );
  if (route == null || !context.mounted) return;
  ref.read(returnToProvider).remember(returnTo);
  await context.push(route);
}

class _SignUpSheet extends StatelessWidget {
  const _SignUpSheet({required this.title, required this.body});

  final String body;
  final String title;

  @override
  Widget build(BuildContext context) => SafeArea(
    child: SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        KSpacing.lg,
        0,
        KSpacing.lg,
        KSpacing.md,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            child: KLocalizedText(
              title,
              style: Theme.of(context).textTheme.titleLarge,
            ),
          ),
          const SizedBox(height: KSpacing.sm),
          KLocalizedText(
            body,
            style: const TextStyle(color: KColors.textSecondary),
          ),
          const SizedBox(height: KSpacing.md),
          KPrimaryButton(
            label: KaajLocalizations.text(context, 'নম্বর দিয়ে সাইন আপ'),
            onPressed: () => Navigator.pop(context, AppRoutes.register),
          ),
          const SizedBox(height: KSpacing.xs),
          const SignUpPrice(),
          const SizedBox(height: KSpacing.sm),
          OutlinedButton(
            onPressed: () => Navigator.pop(context, AppRoutes.phone),
            child: const KLocalizedText('অ্যাকাউন্ট আছে, লগইন'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const KLocalizedText('আরও দেখি'),
          ),
        ],
      ),
    ),
  );
}
