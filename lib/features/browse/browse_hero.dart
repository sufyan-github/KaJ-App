import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../core/widgets/k_localized_text.dart';

/// What KAAJ is for, and the two ways in: looking for work, or for a person
/// to do it.
class BrowseHero extends StatelessWidget {
  const BrowseHero({
    required this.onFindWork,
    required this.onFindPeople,
    super.key,
  });

  final VoidCallback onFindPeople;
  final VoidCallback onFindWork;

  @override
  Widget build(BuildContext context) {
    final title = Theme.of(context).textTheme.titleLarge?.copyWith(
      color: Colors.white,
      fontWeight: FontWeight.w700,
    );
    const shape = RoundedRectangleBorder(
      borderRadius: BorderRadius.all(Radius.circular(KRadius.md)),
    );
    const size = Size(0, 46);
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: KColors.primaryDark,
        borderRadius: BorderRadius.circular(18),
        image: const DecorationImage(
          image: AssetImage('assets/images/home_room.webp'),
          fit: BoxFit.cover,
          alignment: Alignment.centerRight,
        ),
      ),
      child: Container(
        padding: const EdgeInsets.all(18),
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            colors: [Color(0xFF043D27), Color(0xE6043D27), Color(0x88043D27)],
            stops: [0, .5, 1],
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            KLocalizedText('কাজ লাগবে?', style: title),
            KLocalizedText('কাজের মানুষ লাগবে?', style: title),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: FilledButton(
                    key: const ValueKey('browse-find-work'),
                    style: FilledButton.styleFrom(
                      backgroundColor: Colors.white,
                      foregroundColor: KColors.primary,
                      minimumSize: size,
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      shape: shape,
                    ),
                    onPressed: onFindWork,
                    child: const KLocalizedText(
                      'কাজ খুঁজি',
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton(
                    key: const ValueKey('browse-find-people'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.white,
                      side: const BorderSide(color: Colors.white, width: 1.5),
                      minimumSize: size,
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      shape: shape,
                    ),
                    onPressed: onFindPeople,
                    child: const KLocalizedText(
                      'মানুষ খুঁজি',
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
