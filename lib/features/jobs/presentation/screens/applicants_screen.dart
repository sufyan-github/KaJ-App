import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/errors/failure_copy.dart';
import '../../../../core/features/feature_gate.dart';
import '../../../../core/features/feature_switches.dart';
import '../../../../core/localization/work_words.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../../core/widgets/load_more.dart';
import '../../../../core/widgets/while_open.dart';
import '../../../trust_safety/presentation/identity_gate.dart';
import '../../domain/job_models.dart';
import '../../domain/work_card.dart';
import '../controllers/jobs_providers.dart';
import '../widgets/applicant_card.dart';
import '../widgets/opportunity_listing.dart';
import '../widgets/work_actions.dart';
import 'jobs_screens.dart' show jobStatusLabel;

/// Who wants to do a job. Choosing one of them settles it.
class ApplicantsScreen extends ConsumerStatefulWidget {
  const ApplicantsScreen({required this.jobId, super.key});

  final String jobId;

  @override
  ConsumerState<ApplicantsScreen> createState() => _ApplicantsScreenState();
}

class _ApplicantsScreenState extends ConsumerState<ApplicantsScreen> {
  final _more = MorePages<JobApplicationSummary>();
  String? _choosing;

  String get _jobId => widget.jobId;

  void _reload() => ref.invalidate(jobApplicationsProvider(_jobId));

  @override
  void initState() {
    super.initState();
    // Others may have answered since the list was last open.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && ref.read(jobApplicationsProvider(_jobId)).hasValue) {
        _reload();
      }
    });
  }

  Future<void> _choose(JobApplicationSummary item) async {
    setState(() => _choosing = item.id);
    try {
      await ref.read(jobsRepositoryProvider).acceptApplication(item.id);
      refreshAssignments(ref);
      ref.invalidate(myJobsProvider);
      _reload();
      if (mounted) {
        // The page that says what happens next takes the place of the list.
        context.pushReplacement(AppRoutes.work(WorkSide.customer.name, _jobId));
      }
    } on Object catch (error) {
      if (mounted &&
          !await showIdentityRefusal(context, ref, error) &&
          mounted) {
        showFailureSnack(context, error, 'আবেদনটি গ্রহণ করা যায়নি।');
      }
    } finally {
      if (mounted) setState(() => _choosing = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final w = WorkWords.of(context);
    final style = Theme.of(context).textTheme;
    final applications = ref.watch(jobApplicationsProvider(_jobId));
    final job = ref.watch(jobDetailProvider(_jobId)).valueOrNull?.job;
    final canChat = ref.featureOn(AppFeature.chat);
    return Scaffold(
      appBar: AppBar(title: Text(job?.title ?? w.work)),
      body: WhileOpen(
        onTick: _reload,
        child: applications.when(
          skipLoadingOnRefresh: true,
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (error, _) => RetryPanel(
            error: error,
            label: 'আবেদনের তালিকা লোড করা যায়নি।',
            onRetry: _reload,
          ),
          data: (firstPage) {
            final items = _more.merge(firstPage);
            final waiting = items
                .where((item) => item.status == 'PENDING')
                .length;
            return RefreshIndicator(
              onRefresh: () async {
                _reload();
                await ref
                    .read(jobApplicationsProvider(_jobId).future)
                    .then<void>((_) {}, onError: (_) {});
              },
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(KSpacing.md),
                children: [
                  Text(
                    items.isEmpty ? w.open : w.wantToDo(waiting),
                    style: style.titleLarge?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    items.isEmpty ? w.openNow : w.wantToDoNow,
                    style: style.bodyLarge,
                  ),
                  for (final item in items) ...[
                    const SizedBox(height: KSpacing.sm),
                    ApplicantCard(
                      application: item,
                      statusLabel: jobStatusLabel(item.status),
                      isWeekly: job?.daysPerWeek != null,
                      accepting: _choosing != null,
                      onViewProfile: () => context.push(
                        AppRoutes.workerProfile(item.workerUserId),
                      ),
                      onMessage: !canChat || item.status != 'PENDING'
                          ? null
                          : () => openWorkChat(
                              context,
                              ref,
                              jobId: _jobId,
                              title: job?.title ?? '',
                              userId: item.workerUserId,
                              name: item.applicant?.displayName ?? '',
                            ),
                      onAccept: item.status == 'PENDING'
                          ? () => _choose(item)
                          : null,
                    ),
                  ],
                  if (_more.hasMore)
                    LoadMoreButton(
                      key: const ValueKey('applications-load-more'),
                      loading: _more.loading,
                      failed: _more.failed,
                      onPressed: () => _more.loadNext(
                        (cursor) => ref
                            .read(jobsRepositoryProvider)
                            .getApplications(_jobId, cursor: cursor),
                        () {
                          if (mounted) setState(() {});
                        },
                      ),
                    ),
                  if (waiting == 0) ..._suggested(style),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  /// While nobody has answered: people who could do it, to ask directly.
  List<Widget> _suggested(TextTheme style) {
    final workers =
        ref.watch(suggestedWorkersProvider(_jobId)).valueOrNull ?? const [];
    if (workers.isEmpty) return const [];
    final language = Localizations.localeOf(context).languageCode;
    return [
      const SizedBox(height: KSpacing.lg),
      KLocalizedText('ম্যাচ করা কর্মী', style: style.titleMedium),
      for (final worker in workers.take(8))
        Card(
          child: ListTile(
            leading: const CircleAvatar(child: Icon(Icons.person_outline)),
            title: Text(worker.displayName),
            subtitle: Text(
              (language == 'en' && worker.skillsEn.isNotEmpty
                      ? worker.skillsEn
                      : worker.skills)
                  .take(2)
                  .join(', '),
            ),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push(AppRoutes.workerBooking(worker.id)),
          ),
        ),
    ];
  }
}
