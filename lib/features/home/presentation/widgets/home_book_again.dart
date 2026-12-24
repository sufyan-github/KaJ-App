import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../../core/widgets/k_primary_button.dart';
import '../../../catalog/presentation/category_icon.dart';
import '../../../jobs/domain/past_worker.dart';
import '../../../jobs/presentation/controllers/jobs_providers.dart';
import '../../../jobs/presentation/widgets/past_worker_avatar.dart';

/// Workers who finished a job for this customer, one tap from calling them
/// again. Nothing shows until there is one: it is a shortcut, so a failure
/// to load is not worth an error on the home.
class HomeBookAgain extends ConsumerStatefulWidget {
  const HomeBookAgain({super.key});

  @override
  ConsumerState<HomeBookAgain> createState() => _HomeBookAgainState();
}

class _HomeBookAgainState extends ConsumerState<HomeBookAgain> {
  static const _short = 3;
  bool _showAll = false;

  @override
  Widget build(BuildContext context) {
    final workers = ref.watch(pastWorkersProvider).valueOrNull ?? const [];
    if (workers.isEmpty) return const SizedBox.shrink();
    final shown = _showAll ? workers : workers.take(_short).toList();
    return Padding(
      padding: const EdgeInsets.only(top: KSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.replay_rounded, color: KColors.primary),
              const SizedBox(width: KSpacing.sm),
              Expanded(
                child: KLocalizedText(
                  'আগের কর্মী',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              if (workers.length > _short && !_showAll)
                TextButton(
                  onPressed: () => setState(() => _showAll = true),
                  child: const KLocalizedText('সব দেখুন'),
                ),
            ],
          ),
          const SizedBox(height: KSpacing.sm),
          for (final (index, worker) in shown.indexed)
            _WorkerCard(worker: worker, isFirst: index == 0),
        ],
      ),
    );
  }
}

class _WorkerCard extends StatelessWidget {
  const _WorkerCard({required this.worker, required this.isFirst});

  /// The latest one carries the button; the others open with a tap.
  final bool isFirst;
  final PastWorker worker;

  @override
  Widget build(BuildContext context) {
    final job = worker.lastJob;
    void open() => context.push(AppRoutes.bookAgain(worker.workerId));
    Widget fact(IconData icon, String text) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: KColors.textSecondary),
        const SizedBox(width: KSpacing.xs),
        Flexible(child: Text(text)),
      ],
    );
    return Card(
      key: ValueKey('home-again-${worker.workerId}'),
      margin: const EdgeInsets.only(bottom: KSpacing.sm),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: open,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  PastWorkerAvatar(worker: worker),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          worker.displayName,
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        Wrap(
                          spacing: 12,
                          children: [
                            fact(categoryIcon(job.categoryIcon), job.title),
                            if (job.completedAt case final day?)
                              fact(
                                Icons.event_available_outlined,
                                KFormat.dayOfMonth(context, day.toLocal()),
                              ),
                            if (job.price case final price?)
                              fact(
                                Icons.payments_outlined,
                                KFormat.money(context, price),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  if (!isFirst) const Icon(Icons.chevron_right_rounded),
                ],
              ),
              if (isFirst) ...[
                const SizedBox(height: 12),
                KPrimaryButton(
                  label: 'আবার ডাকুন',
                  icon: Icons.replay_rounded,
                  onPressed: open,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
