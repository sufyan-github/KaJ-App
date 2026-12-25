import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'k_localized_text.dart';

/// Two or three big answers side by side, one of them chosen.
class KChoiceRow<T> extends StatelessWidget {
  const KChoiceRow({
    required this.options,
    required this.value,
    required this.onChanged,
    super.key,
  });

  final ValueChanged<T> onChanged;
  final List<({IconData icon, String label, T value})> options;
  final T value;

  @override
  Widget build(BuildContext context) {
    // Large words need the whole width, one answer under another.
    final stacked = MediaQuery.textScalerOf(context).scale(14) > 14 * 1.4;
    final tiles = [
      for (final option in options)
        _Choice(
          key: ValueKey('choice-${option.value}'),
          icon: option.icon,
          label: option.label,
          selected: option.value == value,
          onTap: () => onChanged(option.value),
        ),
    ];
    if (stacked) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: KSpacing.sm,
        children: tiles,
      );
    }
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: KSpacing.sm,
        children: [for (final tile in tiles) Expanded(child: tile)],
      ),
    );
  }
}

class _Choice extends StatelessWidget {
  const _Choice({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
    super.key,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final ink = selected ? KColors.onPrimary : KColors.textPrimary;
    return Semantics(
      button: true,
      inMutuallyExclusiveGroup: true,
      selected: selected,
      child: Material(
        color: selected ? KColors.primary : KColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(13),
          side: BorderSide(color: selected ? KColors.primary : KColors.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 13),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(icon, size: 18, color: ink),
                const SizedBox(width: 5),
                Flexible(
                  child: KLocalizedText(
                    label,
                    textAlign: TextAlign.center,
                    style: Theme.of(
                      context,
                    ).textTheme.labelLarge?.copyWith(color: ink),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
