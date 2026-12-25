import 'package:flutter/material.dart';

import '../../../core/localization/kaaj_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../domain/entities/catalog_category.dart';
import 'category_icon.dart';

/// How many tiles to put in a row so that the rows come out as even as they
/// can: eleven where eight fit are six and five, not eight and three.
int evenColumns(int count, int fitting) {
  if (count <= fitting) return fitting;
  final rows = (count / fitting).ceil();
  return (count / rows).ceil();
}

/// The services as coloured pictures, four to a row on a phone.
class CategoryGrid extends StatelessWidget {
  const CategoryGrid({
    required this.categories,
    required this.onTap,
    this.selectedId,
    this.onHomemade,
    super.key,
  });

  final List<CatalogCategory> categories;

  /// Adds "home-made" as the last tile, which is not a kind of work.
  final VoidCallback? onHomemade;
  final ValueChanged<CatalogCategory> onTap;
  final String? selectedId;

  @override
  Widget build(BuildContext context) {
    final language = Localizations.localeOf(context).languageCode;
    final sorted = [...categories]
      ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));
    return LayoutBuilder(
      builder: (context, constraints) {
        final scale = MediaQuery.textScalerOf(context).scale(16) / 16;
        final fitting = (constraints.maxWidth / (78 * scale)).floor().clamp(
          2,
          sorted.length > 4 && constraints.maxWidth >= 600 ? 8 : 4,
        );
        final columns = evenColumns(
          sorted.length + (onHomemade == null ? 0 : 1),
          fitting,
        );
        final width = constraints.maxWidth / columns;
        return Wrap(
          // A last row that is not full stands in the middle.
          alignment: WrapAlignment.center,
          runSpacing: 12,
          children: [
            for (final category in sorted)
              SizedBox(
                width: width,
                child: _CategoryTile(
                  key: ValueKey('category-${category.id}'),
                  color: categoryColor(category.icon),
                  icon: categoryIcon(category.icon),
                  label: category.nameFor(language),
                  selected: category.id == selectedId,
                  onTap: () => onTap(category),
                ),
              ),
            if (onHomemade case final onHomemade?)
              SizedBox(
                width: width,
                child: _CategoryTile(
                  key: const ValueKey('category-homemade'),
                  color: categoryColor('sewing:orange'),
                  icon: categoryIcon('bag'),
                  label: KaajLocalizations.text(context, 'ঘরে তৈরি'),
                  selected: false,
                  onTap: onHomemade,
                ),
              ),
          ],
        );
      },
    );
  }
}

class _CategoryTile extends StatelessWidget {
  const _CategoryTile({
    required this.color,
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
    super.key,
  });

  final Color color;
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool selected;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: selected,
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 3),
        child: Column(
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                color: selected ? color : color.withValues(alpha: .13),
                borderRadius: BorderRadius.circular(18),
              ),
              child: Icon(
                icon,
                size: 28,
                color: selected ? Colors.white : color,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              label,
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: KColors.textPrimary,
                fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
