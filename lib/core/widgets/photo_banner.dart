import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import 'k_localized_text.dart';

/// A wide photo card with one question and one action.
class PhotoBanner extends StatelessWidget {
  const PhotoBanner({
    required this.title,
    required this.action,
    required this.onTap,
    super.key,
  });

  final String action;
  final VoidCallback onTap;
  final String title;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: Material(
      color: KColors.primaryDark,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: Ink(
        decoration: const BoxDecoration(
          image: DecorationImage(
            image: AssetImage('assets/images/home_room.webp'),
            fit: BoxFit.cover,
            alignment: Alignment.centerRight,
          ),
        ),
        child: InkWell(
          onTap: onTap,
          child: Ink(
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [
                  Color(0xFF043D27),
                  Color(0xE6043D27),
                  Color(0x55043D27),
                ],
                stops: [0, .45, 1],
              ),
            ),
            child: Row(
              children: [
                Flexible(
                  flex: 7,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      KLocalizedText(
                        title,
                        style: Theme.of(context).textTheme.titleLarge?.copyWith(
                          color: Colors.white,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 8,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(KRadius.md),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.add_rounded,
                              size: 20,
                              color: KColors.primary,
                            ),
                            const SizedBox(width: KSpacing.xs),
                            Flexible(
                              child: KLocalizedText(
                                action,
                                style: const TextStyle(
                                  color: KColors.primary,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const Spacer(flex: 3),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
