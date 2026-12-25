import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'k_localized_text.dart';

/// An icon, a title and a few short facts, with a price or count at the end.
class KFactTile extends StatelessWidget {
  const KFactTile({
    required this.icon,
    required this.title,
    required this.onTap,
    this.color,
    this.trailing,
    this.facts = const [],
    this.checks = const [],
    super.key,
  });

  final List<String> checks;

  /// Of the picture; the app's green unless the kind of work has its own.
  final Color? color;
  final List<({IconData icon, String text})> facts;
  final IconData icon;
  final VoidCallback onTap;
  final String title;
  final String? trailing;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    // Beside large text there is no room for a price; it goes below.
    final isLarge = MediaQuery.textScalerOf(context).scale(14) > 14 * 1.4;
    final price = trailing == null
        ? null
        : Text(
            trailing!,
            textAlign: isLarge ? TextAlign.start : TextAlign.end,
            style: style.titleMedium?.copyWith(color: KColors.primary),
          );
    Widget fact(IconData icon, Widget text, Color color) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: color),
        const SizedBox(width: KSpacing.xs),
        Flexible(child: text),
      ],
    );
    return Padding(
      padding: const EdgeInsets.only(top: KSpacing.sm),
      child: Material(
        color: KColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(KRadius.lg),
          side: const BorderSide(color: KColors.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Container(
                  width: 46,
                  height: 46,
                  decoration: BoxDecoration(
                    color: color?.withValues(alpha: .13) ?? KColors.surfaceAlt,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Icon(icon, color: color ?? KColors.primary),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: style.titleMedium,
                      ),
                      if (price != null && isLarge) price,
                      if (facts.isNotEmpty || checks.isNotEmpty)
                        Wrap(
                          spacing: 12,
                          children: [
                            for (final item in facts)
                              fact(
                                item.icon,
                                Text(item.text, style: style.bodySmall),
                                KColors.textSecondary,
                              ),
                            for (final label in checks)
                              fact(
                                Icons.check_rounded,
                                KLocalizedText(
                                  label,
                                  style: style.bodySmall?.copyWith(
                                    color: KColors.primary,
                                  ),
                                ),
                                KColors.primary,
                              ),
                          ],
                        ),
                    ],
                  ),
                ),
                if (price != null && !isLarge) ...[
                  const SizedBox(width: KSpacing.sm),
                  ConstrainedBox(
                    constraints: BoxConstraints(
                      maxWidth: MediaQuery.sizeOf(context).width * .32,
                    ),
                    child: price,
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A still box while the answer loads: nothing spins or jumps far.
class KTilePlaceholder extends StatelessWidget {
  const KTilePlaceholder({super.key});

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      height: 88,
      decoration: BoxDecoration(
        color: KColors.surface,
        borderRadius: BorderRadius.circular(KRadius.lg),
        border: Border.all(color: KColors.border),
      ),
    ),
  );
}
