import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'k_localized_text.dart';

/// One thing to know, said with an icon and two or three words.
typedef KIconFact = ({IconData icon, String label});

/// A row of short facts in place of a paragraph. The words always stay beside
/// the icon, so nothing depends on guessing what a picture means. Large text
/// gets one fact per line instead of squeezed columns.
class KIconFacts extends StatelessWidget {
  const KIconFacts({required this.facts, super.key});

  final List<KIconFact> facts;

  @override
  Widget build(BuildContext context) {
    final largeText = MediaQuery.textScalerOf(context).scale(14) > 14 * 1.4;
    if (largeText) {
      return Column(
        children: [
          for (final fact in facts)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: KSpacing.xs),
              child: Row(
                children: [
                  _FactIcon(fact.icon),
                  const SizedBox(width: KSpacing.md),
                  Expanded(child: KLocalizedText(fact.label)),
                ],
              ),
            ),
        ],
      );
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final fact in facts)
          Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: KSpacing.xs),
              child: Column(
                children: [
                  _FactIcon(fact.icon),
                  const SizedBox(height: 6),
                  KLocalizedText(
                    fact.label,
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.labelLarge,
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _FactIcon extends StatelessWidget {
  const _FactIcon(this.icon);

  final IconData icon;

  @override
  Widget build(BuildContext context) => CircleAvatar(
    radius: 22,
    backgroundColor: KColors.surfaceAlt,
    foregroundColor: KColors.primary,
    child: Icon(icon, size: 24),
  );
}
