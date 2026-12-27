import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/localization/work_words.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../domain/work_card.dart';
import 'work_actions.dart';

/// What a state says: the news, and what to do now.
({String title, String now, IconData icon, bool isGood}) workNews(
  WorkWords w,
  WorkCard card,
) {
  final name = card.name;
  final when = w.when(startsAt: card.startsAt, dueAt: card.dueAt);
  ({String title, String now, IconData icon, bool isGood}) say(
    String title,
    String now,
    IconData icon, {
    bool isGood = true,
  }) => (title: title, now: now, icon: icon, isGood: isGood);
  const wait = Icons.hourglass_top_rounded;
  const good = Icons.check_circle_rounded;
  return switch (card.state) {
    WorkState.asked => say(
      w.asked(name),
      w.askedNow(card.replyBy),
      Icons.waving_hand_rounded,
    ),
    WorkState.waiting => say(
      w.waiting(name),
      w.waitingNow(name),
      wait,
      isGood: false,
    ),
    WorkState.notChosen => say(
      w.notChosen,
      w.notChosenNow,
      Icons.info_rounded,
      isGood: false,
    ),
    WorkState.booked when card.isWorker => say(
      w.got,
      w.gotNow(name, online: card.isOnline || card.dueAt != null, when: when),
      good,
    ),
    WorkState.booked => say(
      w.willCome(name),
      w.willComeNow(name, online: card.isOnline),
      good,
    ),
    WorkState.working when card.isWorker => say(
      w.working,
      card.isWeekly ? w.workingWeeklyNow : w.workingNow,
      Icons.handyman_rounded,
    ),
    WorkState.working => say(w.today, w.todayNow(name), Icons.handyman_rounded),
    WorkState.sent => say(w.sent(name), w.sentNow(name), wait, isGood: false),
    WorkState.unpaid when card.isWorker => say(
      w.unpaid,
      w.unpaidNow(name),
      wait,
      isGood: false,
    ),
    WorkState.unpaid => say(
      w.owe(name),
      w.oweNow(name),
      Icons.payments_rounded,
      isGood: false,
    ),
    WorkState.paid =>
      card.isWorker
          ? say(w.gotPaid(name), w.gotPaidNow, good)
          : say(w.allDone, w.allDoneNow(name), good),
    WorkState.checking => say(w.checking, w.checkingNow, wait, isGood: false),
    WorkState.open => say(w.open, w.openNow, wait, isGood: false),
    WorkState.choose => say(
      w.wantToDo(card.applicants),
      w.wantToDoNow,
      Icons.groups_rounded,
    ),
    WorkState.asking => say(
      w.asking(name),
      w.askingNow(name, card.replyBy),
      wait,
      isGood: false,
    ),
    WorkState.noAnswer => say(
      card.saidNo ? w.cannot(name) : w.noAnswer(name),
      w.cannotNow,
      Icons.info_rounded,
      isGood: false,
    ),
    WorkState.finish => say(w.finished(name), w.finishedNow(name), good),
  };
}

/// One piece of work on the home screen. The card stays the same; only its
/// news and its buttons change as the work goes on.
class WorkCardView extends ConsumerWidget {
  const WorkCardView(this.card, {super.key});

  final WorkCard card;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = WorkWords.of(context);
    final style = Theme.of(context).textTheme;
    final news = workNews(w, card);
    final language = Localizations.localeOf(context).languageCode;
    final place = card.isOnline ? w.online : card.areaFor(language);
    final color = news.isGood ? KColors.primary : KColors.warning;
    Widget fact(IconData icon, String text) => Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 20, color: KColors.primary),
          const SizedBox(width: KSpacing.sm),
          Expanded(child: Text(text, style: style.bodyMedium)),
        ],
      ),
    );
    return Card(
      key: ValueKey('work-${card.jobId}'),
      margin: const EdgeInsets.only(top: KSpacing.sm),
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(KRadius.lg),
        side: card.needsYou
            ? const BorderSide(color: KColors.primary, width: 2)
            : const BorderSide(color: KColors.border),
      ),
      child: InkWell(
        onTap: () => context.push(AppRoutes.work(card.side.name, card.jobId)),
        child: Padding(
          padding: const EdgeInsets.all(KSpacing.md),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(news.icon, color: color, size: 26),
                  const SizedBox(width: KSpacing.sm),
                  Expanded(
                    child: Text(
                      news.title,
                      style: style.titleMedium?.copyWith(
                        color: color,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: KSpacing.sm),
              Text(
                card.title,
                style: style.titleMedium?.copyWith(fontWeight: FontWeight.w600),
              ),
              if (card.price case final price?)
                Text(
                  w.money(price, monthly: card.isWeekly),
                  style: style.titleLarge?.copyWith(
                    color: KColors.primary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              fact(
                Icons.event_rounded,
                w.when(
                  startsAt: card.startsAt,
                  dueAt: card.dueAt,
                  daysPerWeek: card.daysPerWeek,
                  hoursPerDay: card.hoursPerDay,
                ),
              ),
              if (place.isNotEmpty)
                fact(
                  card.isOnline ? Icons.wifi_rounded : Icons.place_rounded,
                  place,
                ),
              const SizedBox(height: KSpacing.sm),
              Text(news.now, style: style.bodyLarge),
              const SizedBox(height: KSpacing.md),
              WorkButtons(WorkActions(context, ref, card).all()),
            ],
          ),
        ),
      ),
    );
  }
}

/// The same on one line, for work that asks nothing of the person now.
class WorkCardLine extends StatelessWidget {
  const WorkCardLine(this.card, {super.key});

  final WorkCard card;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    final news = workNews(WorkWords.of(context), card);
    return Card(
      key: ValueKey('work-line-${card.jobId}'),
      margin: const EdgeInsets.only(top: KSpacing.sm),
      clipBehavior: Clip.antiAlias,
      child: ListTile(
        onTap: () => context.push(AppRoutes.work(card.side.name, card.jobId)),
        leading: Icon(
          news.icon,
          color: news.isGood ? KColors.primary : KColors.warning,
        ),
        title: Text(
          news.title,
          style: style.titleMedium?.copyWith(fontWeight: FontWeight.w600),
        ),
        subtitle: Text(
          card.title,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        trailing: const Icon(Icons.chevron_right_rounded),
      ),
    );
  }
}
