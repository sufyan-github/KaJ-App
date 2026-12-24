import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/features/feature_gate.dart';
import '../../../../core/features/feature_switches.dart';
import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../catalog/presentation/category_icon.dart';
import '../../../diary/domain/diary_models.dart';
import '../../../diary/presentation/diary_providers.dart';
import '../../domain/today_jobs.dart';
import '../today_jobs_provider.dart';

/// "Good morning, Rahim" and the date.
class HomeGreeting extends ConsumerWidget {
  const HomeGreeting({required this.name, super.key});

  final String name;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final now = ref.watch(diaryClockProvider)();
    final greeting = KaajLocalizations.text(context, switch (now.hour) {
      >= 4 && < 12 => 'শুভ সকাল',
      >= 12 && < 16 => 'শুভ দুপুর',
      >= 16 && < 18 => 'শুভ বিকেল',
      _ => 'শুভ সন্ধ্যা',
    });
    final first = name.trim().split(RegExp(r'\s+')).first;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          first.isEmpty ? greeting : '$greeting, $first',
          style: Theme.of(context).textTheme.titleLarge,
        ),
        Text(
          KFormat.fullDate(context, now),
          style: const TextStyle(color: KColors.textSecondary),
        ),
      ],
    );
  }
}

/// What the worker opens the app for: is there work near me today? When
/// there is none it says so, then shows farther jobs, a lesson and the diary.
class HomeToday extends ConsumerWidget {
  const HomeToday({required this.nearYouRoute, super.key});

  /// The person's own area, or where to set one.
  final String nearYouRoute;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final today = ref.watch(todayJobsProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ...today.when(
          skipLoadingOnRefresh: true,
          loading: () => [const _Placeholder()],
          error: (_, _) => [
            _Headline(
              icon: Icons.cloud_off_rounded,
              text: KaajLocalizations.text(context, 'কাজের তালিকা আনা যায়নি।'),
              action: 'আবার চেষ্টা করুন',
              onTap: () => ref.invalidate(todayJobsProvider),
            ),
          ],
          data: (data) => _jobs(context, ref, data),
        ),
        const SizedBox(height: KSpacing.xs),
        Wrap(
          spacing: KSpacing.sm,
          children: [
            ActionChip(
              avatar: const Icon(Icons.place_outlined, size: 18),
              label: const KLocalizedText('আপনার এলাকায়'),
              onPressed: () => context.push(nearYouRoute),
            ),
            ActionChip(
              avatar: const Icon(Icons.schedule_rounded, size: 18),
              label: const KLocalizedText('আপনার সময়ে মেলা কাজ'),
              onPressed: () => context.push(AppRoutes.jobsMatchingTime),
            ),
          ],
        ),
        const _DiaryTile(),
      ],
    );
  }

  List<Widget> _jobs(BuildContext context, WidgetRef ref, TodayJobs data) {
    final english = KaajLocalizations.isEnglish(context);
    String count(int value) => KFormat.count(context, value);
    if (data.nearOpen > 0) {
      final headline = data.nearNew > 0
          ? english
                ? '${count(data.nearNew)} new ${data.nearNew == 1 ? 'job' : 'jobs'}'
                : '${count(data.nearNew)}টি নতুন কাজ'
          : english
          ? '${count(data.nearOpen)} open ${data.nearOpen == 1 ? 'job' : 'jobs'}'
          : '${count(data.nearOpen)}টি কাজ খোলা';
      return [
        _Headline(
          icon: Icons.work_rounded,
          text: headline,
          note: 'আপনার কাছে',
          isGood: true,
          onTap: () => context.push(AppRoutes.jobs),
        ),
        for (final item in data.near) _JobTile(item: item),
      ];
    }
    return [
      if (data.hasArea)
        _Headline(
          icon: Icons.work_off_outlined,
          text: KaajLocalizations.text(context, 'আজ কাছে কাজ নেই'),
        )
      else
        _Headline(
          icon: Icons.add_location_alt_outlined,
          text: KaajLocalizations.text(context, 'কাছের কাজ দেখতে এলাকা দিন'),
          action: 'এলাকা দিন',
          onTap: () => context.push(AppRoutes.editProfile),
        ),
      for (final item in data.farther) _JobTile(item: item),
      if (ref.featureOn(AppFeature.learn))
        _Tile(
          key: const ValueKey('home-lesson'),
          icon: Icons.school_outlined,
          title: KaajLocalizations.text(context, '৫ মিনিটের পাঠ'),
          onTap: () => context.push(AppRoutes.training),
        ),
    ];
  }
}

/// The one line that answers the question, big enough to read at a glance.
class _Headline extends StatelessWidget {
  const _Headline({
    required this.icon,
    required this.text,
    this.note,
    this.action,
    this.onTap,
    this.isGood = false,
  });

  final String? action;
  final IconData icon;
  final bool isGood;
  final String? note;
  final VoidCallback? onTap;
  final String text;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    final ink = isGood ? KColors.onPrimary : KColors.textPrimary;
    return Material(
      color: isGood ? KColors.primary : KColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(KRadius.lg),
        side: isGood
            ? BorderSide.none
            : const BorderSide(color: KColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(KSpacing.md),
          child: Row(
            children: [
              CircleAvatar(
                radius: 28,
                backgroundColor: isGood
                    ? KColors.onPrimary
                    : KColors.surfaceAlt,
                foregroundColor: isGood
                    ? KColors.primaryLight
                    : KColors.textSecondary,
                child: Icon(icon, size: 30),
              ),
              const SizedBox(width: KSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Semantics(
                      header: true,
                      child: Text(
                        text,
                        style:
                            (isGood ? style.headlineSmall : style.titleMedium)
                                ?.copyWith(
                                  color: ink,
                                  fontWeight: FontWeight.w700,
                                ),
                      ),
                    ),
                    if (note case final note?)
                      KLocalizedText(note, style: TextStyle(color: ink)),
                    if (action case final action?)
                      KLocalizedText(
                        action,
                        style: const TextStyle(
                          color: KColors.primary,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                  ],
                ),
              ),
              if (onTap != null) Icon(Icons.chevron_right_rounded, color: ink),
            ],
          ),
        ),
      ),
    );
  }
}

class _JobTile extends ConsumerWidget {
  const _JobTile({required this.item});

  final TodayJob item;

  /// "Today, 4:00 PM" is quicker to read than a date.
  String _start(BuildContext context, DateTime startsAt, DateTime now) {
    final local = startsAt.toLocal();
    final label = switch (dayKey(local)) {
      final key when key == dayKey(now) => 'আজ',
      final key
          when key == dayKey(DateTime(now.year, now.month, now.day + 1)) =>
        'আগামীকাল',
      _ => null,
    };
    return label == null
        ? KFormat.dayAndTime(context, startsAt)
        : '${KaajLocalizations.text(context, label)}, ${KFormat.time(context, startsAt)}';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final job = item.job;
    final language = Localizations.localeOf(context).languageCode;
    final distance = item.distanceKm;
    final place = job.locationNameFor(language).trim();
    return _Tile(
      key: ValueKey('home-job-${job.id}'),
      icon: categoryIcon(item.categoryIcon),
      // Written by the poster, so it is shown as written.
      title: job.title,
      trailing: KFormat.moneyRange(
        context,
        job.budgetMinPoisha,
        job.budgetMaxPoisha,
      ),
      facts: [
        if (place.isNotEmpty || (distance ?? 0) > 0)
          (
            icon: Icons.place_outlined,
            text: [
              if (place.isNotEmpty) place,
              if (distance != null && distance > 0)
                KFormat.kilometres(context, distance),
            ].join(', '),
          ),
        if (job.startsAt case final startsAt?)
          (
            icon: Icons.schedule_rounded,
            text: _start(context, startsAt, ref.watch(diaryClockProvider)()),
          ),
      ],
      checks: [
        if (item.fitsSkill) 'দক্ষতা মেলে',
        if (item.fitsTime ?? false) 'সময় মেলে',
      ],
      onTap: () => context.push(AppRoutes.jobDetail(job.id)),
    );
  }
}

class _DiaryTile extends ConsumerWidget {
  const _DiaryTile();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final now = ref.watch(diaryClockProvider)();
    final month = ref
        .watch(diaryMonthProvider(DateTime(now.year, now.month)))
        .valueOrNull;
    return _Tile(
      key: const ValueKey('home-diary'),
      icon: Icons.menu_book_rounded,
      title: KaajLocalizations.text(context, 'কাজের খাতা'),
      trailing: month == null ? null : KFormat.money(context, month.amount),
      onTap: () => context.push(AppRoutes.workDiary),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({
    required this.icon,
    required this.title,
    required this.onTap,
    this.trailing,
    this.facts = const [],
    this.checks = const [],
    super.key,
  });

  final List<String> checks;
  final List<({IconData icon, String text})> facts;
  final IconData icon;
  final VoidCallback onTap;
  final String title;
  final String? trailing;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    // Beside large text there is no room for a price; it goes below.
    final isLarge = MediaQuery.textScalerOf(context).scale(14) > 14 * 1.4;
    final price = trailing == null
        ? null
        : Text(
            trailing!,
            textAlign: isLarge ? TextAlign.start : TextAlign.end,
            style: style.titleMedium?.copyWith(color: KColors.primary),
          );
    Widget fact(IconData icon, Widget text, Color color) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: color),
        const SizedBox(width: KSpacing.xs),
        Flexible(child: text),
      ],
    );
    return Padding(
      padding: const EdgeInsets.only(top: KSpacing.sm),
      child: Material(
        color: KColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(KRadius.md),
          side: const BorderSide(color: KColors.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 22,
                  backgroundColor: KColors.surfaceAlt,
                  foregroundColor: KColors.primary,
                  child: Icon(icon),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: style.titleMedium,
                      ),
                      if (price != null && isLarge) price,
                      if (facts.isNotEmpty || checks.isNotEmpty)
                        Wrap(
                          spacing: 12,
                          children: [
                            for (final item in facts)
                              fact(
                                item.icon,
                                Text(item.text, style: style.bodySmall),
                                KColors.textSecondary,
                              ),
                            for (final label in checks)
                              fact(
                                Icons.check_rounded,
                                KLocalizedText(
                                  label,
                                  style: style.bodySmall?.copyWith(
                                    color: KColors.primary,
                                  ),
                                ),
                                KColors.primary,
                              ),
                          ],
                        ),
                    ],
                  ),
                ),
                if (price != null && !isLarge) ...[
                  const SizedBox(width: KSpacing.sm),
                  ConstrainedBox(
                    constraints: BoxConstraints(
                      maxWidth: MediaQuery.sizeOf(context).width * .32,
                    ),
                    child: price,
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// A still box while the answer loads: nothing spins or jumps far.
class _Placeholder extends StatelessWidget {
  const _Placeholder();

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      height: 88,
      decoration: BoxDecoration(
        color: KColors.surface,
        borderRadius: BorderRadius.circular(KRadius.lg),
        border: Border.all(color: KColors.border),
      ),
    ),
  );
}
