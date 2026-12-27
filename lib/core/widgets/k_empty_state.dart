import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'k_localized_text.dart';
import 'k_primary_button.dart';

class KEmptyState extends StatelessWidget {
  const KEmptyState({
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
    super.key,
  });

  final String? actionLabel;
  final IconData icon;
  final String message;
  final VoidCallback? onAction;
  final String title;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: KSpacing.xl),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 64,
            height: 64,
            decoration: const BoxDecoration(
              color: KColors.surfaceAlt,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, size: 30, color: KColors.primary),
          ),
          const SizedBox(height: KSpacing.md),
          KLocalizedText(
            title,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: KSpacing.sm),
          KLocalizedText(
            message,
            textAlign: TextAlign.center,
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: KColors.textSecondary),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: KSpacing.lg),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: KSpacing.md),
              child: KPrimaryButton(label: actionLabel!, onPressed: onAction),
            ),
          ],
        ],
      ),
    );
  }
}
