import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'k_localized_text.dart';

/// The title of a part of a page, with "see all" when there is more.
class KSectionTitle extends StatelessWidget {
  const KSectionTitle(this.title, {this.onAll, super.key});

  final VoidCallback? onAll;
  final String title;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: KSpacing.xs),
          child: Semantics(
            header: true,
            child: KLocalizedText(
              title,
              style: Theme.of(context).textTheme.titleMedium,
            ),
          ),
        ),
      ),
      if (onAll != null)
        TextButton(onPressed: onAll, child: const KLocalizedText('সব দেখুন')),
    ],
  );
}
