import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/errors/failure_copy.dart';
import '../../../../core/features/feature_gate.dart';
import '../../../../core/features/feature_switches.dart';
import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/localization/work_words.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/routing/route_arguments.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../chat/presentation/controllers/chat_providers.dart';
import '../../../diary/presentation/diary_providers.dart';
import '../../../home/presentation/today_jobs_provider.dart';
import '../../../trust_safety/presentation/identity_gate.dart';
import '../../domain/job_models.dart';
import '../../domain/work_card.dart';
import '../controllers/jobs_providers.dart';

/// How much a button asks to be tapped.
enum WorkTapKind { main, second, quiet }

class WorkTap {
  const WorkTap(
    this.label,
    this.run, {
    this.kind = WorkTapKind.main,
    this.icon,
    this.isWarning = false,
  });

  final IconData? icon;
  final bool isWarning;
  final WorkTapKind kind;
  final String label;
  final Future<void> Function() run;
}

/// Everything that can be done with a piece of work from its card: at most
/// one main button, one beside it, and the rest as quiet words.
class WorkActions {
  WorkActions(this.context, this.ref, this.card, {this.onPage = false})
    : words = WorkWords.of(context);

  final WorkCard card;
  final BuildContext context;

  /// On its own page rather than on the home card.
  final bool onPage;
  final WidgetRef ref;
  final WorkWords words;

  List<WorkTap> all({int stars = 0}) {
    final w = words;
    final repository = ref.read(jobsRepositoryProvider);
    final assignment = card.assignmentId ?? '';
    final chat = ref.featureOn(AppFeature.chat) && card.other != null;
    WorkTap message({bool isMain = false}) => WorkTap(
      isMain ? w.messageTo(card.name) : w.message,
      _message,
      kind: isMain ? WorkTapKind.main : WorkTapKind.second,
      icon: Icons.chat_bubble_outline,
    );
    WorkTap quiet(
      String label,
      Future<void> Function() run, {
      bool isWarning = false,
    }) => WorkTap(label, run, kind: WorkTapKind.quiet, isWarning: isWarning);
    return switch (card.state) {
      WorkState.asked => [
        WorkTap(
          w.notNow,
          () => _send(
            () => repository.declineAssignment(assignment),
            isOver: true,
          ),
          kind: WorkTapKind.second,
        ),
        WorkTap(
          w.willDo,
          () => _send(
            () => repository.confirmAssignment(assignment),
            showPage: true,
          ),
        ),
      ],
      WorkState.waiting => [
        if (chat) message(),
        if (onPage) WorkTap(w.otherWork, _otherWork),
        quiet(
          w.takeBack,
          () => _send(
            () => repository.withdrawApplication(card.applicationId ?? ''),
            isOver: true,
          ),
        ),
      ],
      WorkState.notChosen => [WorkTap(w.otherWork, _otherWork)],
      WorkState.booked => [
        if (chat) message(isMain: true),
        if (card.isWorker)
          quiet(w.cannotGo, _leave)
        else if (card.canRelease)
          quiet(
            w.takeAnother,
            () => _send(() => repository.releaseAssignment(assignment)),
          )
        else
          quiet(w.cancel, _cancel),
      ],
      WorkState.working when card.isWorker => [
        if (chat) message(),
        WorkTap(w.done, _done),
      ],
      WorkState.working => [
        if (chat) message(),
        WorkTap(w.donePaid, () => _finish(paid: true, stars: stars)),
        if (!card.isWeekly && !card.isOnline)
          quiet(w.notCome(card.name), _problem, isWarning: true),
      ],
      WorkState.sent => [
        if (chat) message(),
        quiet(w.notDone, () => _send(() => repository.resumeWork(assignment))),
      ],
      WorkState.unpaid => [
        if (chat) message(isMain: card.isWorker),
        if (!card.isWorker)
          WorkTap(w.paid, () => _finish(paid: true, stars: stars)),
      ],
      WorkState.paid => [
        if (card.isWorker) quiet(w.notPaid, _problem, isWarning: true),
      ],
      WorkState.checking => const [],
      WorkState.open => [
        WorkTap(
          w.seeJob,
          () => context.push(AppRoutes.jobDetail(card.jobId)),
          kind: WorkTapKind.second,
        ),
      ],
      WorkState.choose => [
        WorkTap(w.seeApplicants(card.applicants), () async {
          await context.push(AppRoutes.applicants(card.jobId));
          _refresh();
        }),
      ],
      WorkState.asking => [
        if (chat) message(),
        quiet(
          w.cancelRequest,
          () => _send(
            () => repository.releaseAssignment(assignment),
            isOver: true,
          ),
        ),
      ],
      WorkState.noAnswer => [
        WorkTap(w.askAnother, () => _goOn(AppRoutes.workers)),
        quiet(w.postForAll, () => _goOn(AppRoutes.createJob)),
        quiet(
          w.noLonger,
          () => _send(() => repository.closeJob(card.jobId), isOver: true),
        ),
      ],
      WorkState.finish => [
        WorkTap(w.donePaid, () => _finish(paid: true, stars: stars)),
        quiet(w.payLater, () => _finish(paid: false, stars: stars)),
        quiet(w.problem, _problem, isWarning: true),
      ],
    };
  }

  void _refresh() {
    refreshAssignments(ref);
    ref
      ..invalidate(todayJobsProvider)
      ..invalidate(myJobsProvider)
      ..invalidate(jobFeedProvider)
      ..invalidate(diaryMonthProvider)
      ..invalidate(jobDetailProvider(card.jobId))
      ..invalidate(jobApplicationsProvider(card.jobId));
  }

  Future<bool> _send(
    Future<void> Function() action, {
    bool showPage = false,
    bool isOver = false,
  }) async {
    try {
      await action();
      _refresh();
      if (showPage && !onPage && context.mounted) {
        await context.push(AppRoutes.work(card.side.name, card.jobId));
      }
      // Nothing is left to see on the page of work that was let go.
      if (isOver && onPage && context.mounted) {
        context.canPop() ? context.pop() : context.go(AppRoutes.home);
      }
      return true;
    } on Object catch (error) {
      // Somebody else may have changed it meanwhile: show how it is now.
      _refresh();
      if (context.mounted &&
          !await showIdentityRefusal(context, ref, error) &&
          context.mounted) {
        showFailureSnack(context, error, words.couldNot);
      }
      return false;
    }
  }

  Future<void> _otherWork() => context.push(AppRoutes.explore);

  Future<void> _goOn(String path) async {
    ref.read(workDraftProvider.notifier).state = WorkDraft.from(card);
    await context.push(path);
    _refresh();
  }

  Future<void> _message() => openWorkChat(
    context,
    ref,
    jobId: card.jobId,
    title: card.title,
    userId: card.other!.userId,
    name: card.other!.displayName,
  );

  Future<void> _done() async {
    if (card.isWeekly) {
      final over = await _ask(
        words.surelyDone,
        words.surelyDoneText,
        words.yesOver,
      );
      if (!over) return;
    }
    await _send(
      () => ref.read(jobsRepositoryProvider).submitWork(card.assignmentId!),
      showPage: true,
    );
  }

  Future<void> _finish({required bool paid, required int stars}) async {
    if (card.isWeekly && card.state == WorkState.working) {
      final over = await _ask(
        words.surelyDone,
        words.surelyDoneText,
        words.yesOver,
      );
      if (!over) return;
    }
    final repository = ref.read(jobsRepositoryProvider);
    final id = card.assignmentId!;
    await _send(() async {
      // Each step stands by itself: if one fails, the card asks for the rest.
      if (card.state != WorkState.unpaid) await repository.completeWork(id);
      if (paid) await repository.markCashPaid(id);
      if (stars > 0) {
        await repository.submitReview(
          assignmentId: id,
          review: ReviewInput(
            rating: stars,
            punctuality: stars,
            quality: stars,
            communication: stars,
            reliability: stars,
          ),
        );
      }
    });
  }

  Future<void> _leave() async {
    if (!card.canRelease) return _cancel();
    final sure = await _ask(
      words.surelyLeave(card.name),
      words.leaveText(card.name),
      words.yesLeave,
    );
    if (!sure) return;
    await _send(
      () => ref
          .read(jobsRepositoryProvider)
          .releaseAssignment(card.assignmentId!),
      isOver: true,
    );
  }

  Future<void> _cancel() async {
    if (await cancelWork(context, ref, card.assignmentId!)) _refresh();
  }

  Future<void> _problem() async {
    await context.push(
      ref.featureOn(AppFeature.disputes)
          ? AppRoutes.openDispute(card.assignmentId!)
          : AppRoutes.report('ASSIGNMENT', card.assignmentId!),
    );
    _refresh();
  }

  Future<bool> _ask(String title, String text, String yes) async =>
      await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(title),
          content: Text(text, style: Theme.of(context).textTheme.bodyLarge),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: Text(words.no),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: Text(yes),
            ),
          ],
        ),
      ) ??
      false;
}

/// Opens the talk about a job with the other person.
Future<void> openWorkChat(
  BuildContext context,
  WidgetRef ref, {
  required String jobId,
  required String title,
  required String userId,
  required String name,
}) async {
  try {
    final id = await ref
        .read(chatRepositoryProvider)
        .openConversation(jobId: jobId, participantUserId: userId);
    ref.invalidate(conversationsProvider);
    if (!context.mounted) return;
    await context.push(
      AppRoutes.chatThread(id),
      extra: ChatThreadArgs(
        jobTitle: title,
        otherName: name,
        otherUserId: userId,
      ),
    );
  } on Object catch (error) {
    if (context.mounted) {
      showFailureSnack(context, error, 'আলোচনা এখন খোলা যাচ্ছে না।');
    }
  }
}

/// Cancels agreed work after showing what it costs. True when cancelled.
Future<bool> cancelWork(
  BuildContext context,
  WidgetRef ref,
  String assignmentId,
) async {
  const reasonCode = 'CHANGE_OF_PLAN';
  final repository = ref.read(jobsRepositoryProvider);
  try {
    final preview = await repository.cancellationPreview(
      id: assignmentId,
      reasonCode: reasonCode,
    );
    if (!context.mounted) return false;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const KLocalizedText('বাতিলের আগে ফলাফল দেখুন'),
        content: KLocalizedText(
          '${preview.summaryFor(Localizations.localeOf(context).languageCode)}\n\n${KaajLocalizations.text(context, 'ফেরত')}: ${KFormat.money(context, preview.refundPoisha)} · ${KaajLocalizations.text(context, 'ফি')}: ${KFormat.money(context, preview.feePoisha)}',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const KLocalizedText('ফিরুন'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const KLocalizedText('বাতিল নিশ্চিত করুন'),
          ),
        ],
      ),
    );
    if (confirmed != true) return false;
    await repository.cancelAssignment(id: assignmentId, reasonCode: reasonCode);
    return true;
  } on Object catch (error) {
    if (context.mounted) {
      showFailureSnack(
        context,
        error,
        'বাতিলের হিসাব বা অনুরোধ সম্পন্ন হয়নি।',
      );
    }
    return false;
  }
}

/// The buttons of a card or a page: two beside each other, quiet ones below.
class WorkButtons extends StatefulWidget {
  const WorkButtons(this.taps, {super.key});

  final List<WorkTap> taps;

  @override
  State<WorkButtons> createState() => _WorkButtonsState();
}

class _WorkButtonsState extends State<WorkButtons> {
  bool _busy = false;

  Future<void> _run(WorkTap tap) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await tap.run();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final big = [
      for (final tap in widget.taps)
        if (tap.kind != WorkTapKind.quiet) tap,
    ];
    final quiet = [
      for (final tap in widget.taps)
        if (tap.kind == WorkTapKind.quiet) tap,
    ];
    // Large letters need the whole width.
    final stacked = MediaQuery.textScalerOf(context).scale(14) > 14 * 1.3;
    final style = Theme.of(context).textTheme.titleMedium?.copyWith(
      fontWeight: FontWeight.w600,
      height: 1.25,
    );
    Widget button(WorkTap tap) {
      final label = Row(
        mainAxisAlignment: MainAxisAlignment.center,
        mainAxisSize: MainAxisSize.min,
        children: [
          if (tap.icon case final icon?) ...[
            Icon(icon, size: 20),
            const SizedBox(width: KSpacing.sm),
          ],
          Flexible(child: Text(tap.label, textAlign: TextAlign.center)),
        ],
      );
      final onPressed = _busy ? null : () => _run(tap);
      const size = Size(0, 54);
      const padding = EdgeInsets.symmetric(horizontal: 12, vertical: 8);
      return tap.kind == WorkTapKind.main
          ? FilledButton(
              style: FilledButton.styleFrom(
                minimumSize: size,
                padding: padding,
                textStyle: style,
              ),
              onPressed: onPressed,
              child: label,
            )
          : OutlinedButton(
              style: OutlinedButton.styleFrom(
                minimumSize: size,
                padding: padding,
                textStyle: style,
              ),
              onPressed: onPressed,
              child: label,
            );
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (big.length == 2 && !stacked)
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(flex: 4, child: button(big.first)),
                const SizedBox(width: KSpacing.sm),
                Expanded(flex: 5, child: button(big.last)),
              ],
            ),
          )
        else
          for (final (index, tap) in big.reversed.indexed) ...[
            if (index > 0) const SizedBox(height: KSpacing.sm),
            button(tap),
          ],
        if (quiet.isNotEmpty)
          Wrap(
            alignment: WrapAlignment.center,
            children: [
              for (final tap in quiet)
                TextButton(
                  style: TextButton.styleFrom(
                    foregroundColor: tap.isWarning
                        ? KColors.danger
                        : KColors.textSecondary,
                  ),
                  onPressed: _busy ? null : () => _run(tap),
                  child: Text(tap.label),
                ),
            ],
          ),
      ],
    );
  }
}
