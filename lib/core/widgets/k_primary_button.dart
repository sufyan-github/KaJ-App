import 'package:flutter/material.dart';

import '../localization/kaaj_localizations.dart';
import '../theme/app_theme.dart';
import 'k_localized_text.dart';

class KPrimaryButton extends StatelessWidget {
  const KPrimaryButton({
    required this.label,
    required this.onPressed,
    this.icon,
    this.isLoading = false,
    super.key,
  });

  final IconData? icon;
  final String label;
  final VoidCallback? onPressed;
  final bool isLoading;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: KaajLocalizations.text(context, label),
      child: ElevatedButton(
        onPressed: isLoading ? null : onPressed,
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            if (isLoading) ...[
              const SizedBox.square(
                dimension: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              ),
              const SizedBox(width: 10),
            ] else if (icon != null) ...[
              Icon(icon, size: 20),
              const SizedBox(width: KSpacing.sm),
            ],
            Flexible(child: KLocalizedText(label)),
          ],
        ),
      ),
    );
  }
}
