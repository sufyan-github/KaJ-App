import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_section_title.dart';
import '../today_jobs_provider.dart';
import 'job_tile.dart';

/// The work going on around a person who gives work: near them, or open
/// anywhere when nothing is near. Nothing is shown while there is none.
class HomeOpenJobs extends ConsumerWidget {
  const HomeOpenJobs({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final today = ref.watch(todayJobsProvider).valueOrNull;
    final isNear = today?.near.isNotEmpty ?? false;
    final jobs = (isNear ? today?.near : today?.farther) ?? const [];
    if (jobs.isEmpty) return const SizedBox.shrink();
    return Column(
      key: const ValueKey('home-open-jobs'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: KSpacing.lg),
        KSectionTitle(
          isNear ? 'কাছাকাছি কাজ' : 'এখন যেসব কাজ খোলা',
          onAll: () => context.push('${AppRoutes.explore}?section=work'),
        ),
        for (final item in jobs.take(3))
          JobTile(
            item: item,
            showFit: false,
            onTap: () => context.push(AppRoutes.jobDetail(item.job.id)),
          ),
      ],
    );
  }
}
