import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/errors/error_mapper.dart';
import '../../../../core/features/feature_gate.dart';
import '../../../../core/features/feature_switches.dart';
import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/work_words.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/speech/read_aloud.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_error_state.dart';
import '../../../../core/widgets/on_return.dart';
import '../../../../core/widgets/while_open.dart';
import '../../../notifications/presentation/phone_news_host.dart';
import '../../domain/work_card.dart';
import '../controllers/jobs_providers.dart';
import '../widgets/work_actions.dart';
import '../widgets/work_card_view.dart';

/// One piece of work on a page of its own, where its news arrive: what
/// happened, the work itself, what to do now, and the button for it.
class WorkScreen extends ConsumerStatefulWidget {
  const WorkScreen({required this.side, required this.jobId, super.key});

  final String jobId;
  final WorkSide side;

  @override
  ConsumerState<WorkScreen> createState() => _WorkScreenState();
}

class _WorkScreenState extends ConsumerState<WorkScreen> {
  int _stars = 0;

  @override
  Widget build(BuildContext context) {
    final w = WorkWords.of(context);
    final work = ref.watch(workProvider(widget.side));
    final card = work.valueOrNull
        ?.where((item) => item.jobId == widget.jobId)
        .firstOrNull;
    void reload() => ref.invalidate(workProvider(widget.side));
    return Scaffold(
      appBar: AppBar(
        title: Text(w.work),
        actions: [if (card?.assignmentId != null) _menu(card!, w)],
      ),
      bottomNavigationBar: card == null ? null : _buttons(card),
      body: WhileOpen(
        onTick: reload,
        child: OnReturn(
          onReturn: reload,
          child: card != null
              ? RefreshIndicator(
                  onRefresh: () async {
                    reload();
                    await ref
                        .read(workProvider(widget.side).future)
                        .then<void>((_) {}, onError: (_) {});
                  },
                  child: _WorkBody(
                    card: card,
                    stars: _stars,
                    onStars: (value) => setState(() => _stars = value),
                  ),
                )
              : work.isLoading
              ? const Center(child: CircularProgressIndicator())
              : work.hasError
              ? Center(
                  child: KErrorState(
                    failure: ErrorMapper.from(work.error!),
                    retryLabel: 'আবার চেষ্টা করুন',
                    onRetry: reload,
                  ),
                )
              // Taken back, refused or cancelled: nothing is left to do.
              : Center(
                  child: Padding(
                    padding: const EdgeInsets.all(KSpacing.lg),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          w.noWorkYet,
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: KSpacing.md),
                        FilledButton(
                          onPressed: () => context.canPop()
                              ? context.pop()
                              : context.go(AppRoutes.home),
                          child: Text(w.allRight),
                        ),
                      ],
                    ),
                  ),
                ),
        ),
      ),
    );
  }

  Widget? _buttons(WorkCard card) {
    final taps = WorkActions(
      context,
      ref,
      card,
      onPage: true,
    ).all(stars: _stars);
    if (taps.isEmpty) return null;
    return Material(
      color: KColors.surface,
      shape: const Border(top: BorderSide(color: KColors.border)),
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            KSpacing.md,
            12,
            KSpacing.md,
            KSpacing.sm,
          ),
          child: WorkButtons(taps),
        ),
      ),
    );
  }

  Widget _menu(WorkCard card, WorkWords w) {
    final id = card.assignmentId!;
    final canCancel = card.state == WorkState.booked && !card.canRelease;
    return PopupMenuButton<Future<void> Function()>(
      onSelected: (run) => run(),
      itemBuilder: (context) => [
        PopupMenuItem(
          value: () => context.push(AppRoutes.assignmentDetail(id)),
          child: Text(w.full),
        ),
        if (canCancel || card.state == WorkState.working)
          PopupMenuItem(
            value: () async {
              if (await cancelWork(this.context, ref, id)) {
                refreshAssignments(ref);
              }
            },
            child: Text(w.cancel),
          ),
        if (ref.featureOn(AppFeature.disputes) &&
            const {
              WorkState.sent,
              WorkState.finish,
              WorkState.unpaid,
              WorkState.paid,
            }.contains(card.state))
          PopupMenuItem(
            value: () => context.push(AppRoutes.openDispute(id)),
            child: Text(w.problem),
          ),
        PopupMenuItem(
          value: () => context.push(AppRoutes.report('ASSIGNMENT', id)),
          child: Text(w.report),
        ),
      ],
    );
  }
}

class _WorkBody extends StatelessWidget {
  const _WorkBody({
    required this.card,
    required this.stars,
    required this.onStars,
  });

  final WorkCard card;
  final ValueChanged<int> onStars;
  final int stars;

  @override
  Widget build(BuildContext context) {
    final w = WorkWords.of(context);
    final style = Theme.of(context).textTheme;
    final news = workNews(w, card);
    final color = news.isGood ? KColors.primary : KColors.warning;
    final language = Localizations.localeOf(context).languageCode;
    final place = card.isOnline ? w.online : card.areaFor(language);
    final when = w.when(
      startsAt: card.startsAt,
      dueAt: card.dueAt,
      daysPerWeek: card.daysPerWeek,
      hoursPerDay: card.hoursPerDay,
    );
    final facts = [
      (Icons.handyman_rounded, w.what, card.title),
      if (card.price case final price?)
        (
          Icons.payments_rounded,
          card.isWorker ? w.youGet : w.youPay,
          w.money(price, monthly: card.isWeekly),
        ),
      (Icons.event_rounded, w.whenLabel, when),
      if (place.isNotEmpty)
        (
          card.isOnline ? Icons.wifi_rounded : Icons.place_rounded,
          w.where,
          place,
        ),
    ];
    final asksStars =
        !card.isWorker &&
        const {
          WorkState.finish,
          WorkState.unpaid,
          WorkState.working,
        }.contains(card.state) &&
        !card.isWeekly;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(KSpacing.md),
      children: [
        Icon(news.icon, size: 60, color: color),
        const SizedBox(height: KSpacing.sm),
        Semantics(
          header: true,
          child: Text(
            news.title,
            textAlign: TextAlign.center,
            style: style.headlineSmall?.copyWith(fontWeight: FontWeight.w700),
          ),
        ),
        const SizedBox(height: KSpacing.md),
        Card(
          margin: EdgeInsets.zero,
          child: Column(
            children: [
              for (final (index, (icon, label, text)) in facts.indexed) ...[
                if (index > 0) const Divider(height: 1, indent: 56),
                ListTile(
                  leading: Icon(icon, color: KColors.primary),
                  title: Text(label, style: style.bodySmall),
                  subtitle: Text(
                    text,
                    style: style.titleMedium?.copyWith(
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
        if (!card.isWorker && card.state == WorkState.booked) ...[
          const SizedBox(height: KSpacing.sm),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                card.workerHasSeen
                    ? Icons.done_all_rounded
                    : Icons.schedule_rounded,
                size: 20,
                color: card.workerHasSeen ? KColors.primary : KColors.warning,
              ),
              const SizedBox(width: KSpacing.sm),
              Flexible(
                child: Text(
                  card.workerHasSeen ? w.seen(card.name) : w.unseen(card.name),
                ),
              ),
            ],
          ),
        ],
        const SizedBox(height: KSpacing.sm),
        _Listen(
          [
            news.title,
            for (final (_, label, text) in facts) '$label: $text',
            news.now,
          ].join('। '),
        ),
        Container(
          key: const ValueKey('work-now'),
          padding: const EdgeInsets.all(KSpacing.md),
          decoration: BoxDecoration(
            color: news.isGood ? KColors.surfaceAlt : KColors.softSecondary,
            borderRadius: BorderRadius.circular(KRadius.lg),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                card.needsYou || card.state == WorkState.booked
                    ? w.nowWhat
                    : w.nothingNow,
                style: style.titleMedium?.copyWith(
                  fontWeight: FontWeight.w700,
                  color: color,
                ),
              ),
              const SizedBox(height: 4),
              Text(news.now, style: style.bodyLarge?.copyWith(height: 1.5)),
            ],
          ),
        ),
        const Padding(
          padding: EdgeInsets.only(top: KSpacing.md),
          child: AllowPhoneNews(),
        ),
        if (asksStars) ...[
          const SizedBox(height: KSpacing.md),
          Text(w.howWas(card.name), textAlign: TextAlign.center),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              for (var star = 1; star <= 5; star++)
                IconButton(
                  key: ValueKey('work-star-$star'),
                  tooltip: KFormat.count(context, star),
                  iconSize: 38,
                  // The same star again takes the answer back.
                  onPressed: () => onStars(star == stars ? 0 : star),
                  icon: Icon(
                    star <= stars
                        ? Icons.star_rounded
                        : Icons.star_border_rounded,
                    color: Colors.amber.shade700,
                  ),
                ),
            ],
          ),
        ],
        if (card.description.trim().isNotEmpty) ...[
          const SizedBox(height: KSpacing.md),
          Text(
            w.details,
            style: style.titleSmall?.copyWith(color: KColors.primary),
          ),
          const SizedBox(height: 4),
          // Written by the customer, so it is shown as written.
          Text(card.description, style: style.bodyLarge),
        ],
        const SizedBox(height: KSpacing.lg),
      ],
    );
  }
}

/// "Listen instead", only where the phone has a voice for the language.
class _Listen extends ConsumerStatefulWidget {
  const _Listen(this.text);

  final String text;

  @override
  ConsumerState<_Listen> createState() => _ListenState();
}

class _ListenState extends ConsumerState<_Listen> {
  late final ReadAloud _reader = ref.read(readAloudProvider);

  @override
  void initState() {
    super.initState();
    _reader;
  }

  @override
  void dispose() {
    _reader.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final voice = readingVoice(ref, context);
    if (voice == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: KSpacing.sm),
      child: Center(
        child: FilledButton.tonalIcon(
          key: const ValueKey('work-listen'),
          onPressed: () => _reader.say(widget.text, voice),
          icon: const Icon(Icons.volume_up_rounded),
          label: Text(WorkWords.of(context).listen),
        ),
      ),
    );
  }
}

/// The current work of one side, on top of home and of "My work".
class MyWorkCards extends ConsumerWidget {
  const MyWorkCards({required this.side, this.limit, super.key});

  /// On home: this many, those that ask nothing on one line each.
  final int? limit;
  final WorkSide side;

  /// Agreed work within a day: when and where matter now.
  static bool _isNext(WorkCard card) =>
      card.state == WorkState.booked &&
      card.startsAt.difference(DateTime.now()).inHours < 24;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final all = ref.watch(workProvider(side)).valueOrNull ?? const [];
    if (all.isEmpty) return const SizedBox.shrink();
    final w = WorkWords.of(context);
    final shown = limit == null ? all : all.take(limit!).toList();
    return Column(
      key: const ValueKey('my-work'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final card in shown)
          // On home only what waits for the person is spread out.
          if (limit == null || card.needsYou || _isNext(card))
            WorkCardView(card)
          else
            WorkCardLine(card),
        if (shown.length < all.length)
          TextButton(
            onPressed: () => context.push(AppRoutes.activity),
            child: Text('${w.andMore} (${KFormat.count(context, all.length)})'),
          ),
      ],
    );
  }
}
