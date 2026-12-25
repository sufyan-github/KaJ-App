import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../profile/domain/public_worker_profile.dart';
import '../../../profile/presentation/controllers/public_profile_provider.dart';
import '../../../profile/presentation/widgets/worker_avatar.dart';

/// A row of people to book. Nothing is shown while there is nobody.
class HomeWorkers extends ConsumerWidget {
  const HomeWorkers({super.key});

  /// Levels given after an identity check.
  static const _checked = {'IDENTITY', 'SKILL', 'BUSINESS'};

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final workers = [
      for (final worker
          in ref.watch(workerDirectoryProvider).valueOrNull ??
              const <PublicWorkerProfile>[])
        if (worker.displayName.trim().isNotEmpty) worker,
    ].take(8).toList(growable: false);
    if (workers.isEmpty) return const SizedBox.shrink();
    final style = Theme.of(context).textTheme;
    final language = Localizations.localeOf(context).languageCode;
    final scale = MediaQuery.textScalerOf(context).scale(16) / 16;
    return Column(
      key: const ValueKey('home-workers'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: KSpacing.lg),
        Row(
          children: [
            Expanded(
              child: KLocalizedText('কাজের মানুষ', style: style.titleMedium),
            ),
            TextButton(
              onPressed: () => context.push(AppRoutes.workers),
              child: const KLocalizedText('সব দেখুন'),
            ),
          ],
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (index, worker) in workers.indexed) ...[
                  if (index > 0) const SizedBox(width: 10),
                  SizedBox(
                    width: 136 * scale.clamp(1, 1.6),
                    child: Card(
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () =>
                            context.push(AppRoutes.workerBooking(worker.id)),
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              WorkerAvatar(worker: worker),
                              const SizedBox(height: 6),
                              Text(
                                worker.displayName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: style.titleSmall,
                              ),
                              if (worker.skills.isNotEmpty)
                                Text(
                                  worker.skills.first.nameFor(language),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: style.bodySmall,
                                ),
                              // Without a review there is no rating to show.
                              if (worker.ratingCount > 0)
                                KLocalizedText(
                                  '★ ${worker.ratingAverage}',
                                  style: style.labelMedium,
                                ),
                              if (_checked.contains(worker.trustLevel))
                                KLocalizedText(
                                  'পরিচয় যাচাই করা',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: style.labelMedium?.copyWith(
                                    color: KColors.primary,
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}
