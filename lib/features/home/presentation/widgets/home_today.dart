import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/features/feature_gate.dart';
import '../../../../core/features/feature_switches.dart';
import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_fact_tile.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../diary/presentation/diary_providers.dart';
import '../../domain/today_jobs.dart';
import '../today_jobs_provider.dart';
import 'job_tile.dart';

/// "Good morning, Rahim" over the person's area, for the top of home.
class HomeTitle extends ConsumerWidget {
  const HomeTitle({required this.name, required this.areaName, super.key});

  final String? areaName;
  final String name;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final now = ref.watch(diaryClockProvider)();
    final greeting = KaajLocalizations.text(context, switch (now.hour) {
      >= 4 && < 12 => 'শুভ সকাল',
      >= 12 && < 16 => 'শুভ দুপুর',
      >= 16 && < 18 => 'শুভ বিকেল',
      >= 18 && < 20 => 'শুভ সন্ধ্যা',
      _ => 'শুভ রাত্রি',
    });
    final first = name.trim().split(RegExp(r'\s+')).first;
    final style = Theme.of(context).textTheme;
    return InkWell(
      key: const ValueKey('home-area'),
      borderRadius: BorderRadius.circular(KRadius.sm),
      onTap: () => context.push(AppRoutes.editProfile),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            first.isEmpty ? greeting : '$greeting, $first',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: style.bodySmall,
          ),
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.place_outlined,
                size: 20,
                color: KColors.primary,
              ),
              const SizedBox(width: 2),
              Flexible(
                child: Text(
                  areaName ?? KaajLocalizations.text(context, 'এলাকা দিন'),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: style.titleMedium?.copyWith(height: 1.25),
                ),
              ),
              const Icon(
                Icons.expand_more_rounded,
                size: 20,
                color: KColors.textSecondary,
              ),
            ],
          ),
        ],
      ),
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
          loading: () => [const KTilePlaceholder()],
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
        for (final item in data.near)
          JobTile(
            item: item,
            onTap: () => context.push(AppRoutes.jobDetail(item.job.id)),
          ),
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
      for (final item in data.farther)
        JobTile(
          item: item,
          onTap: () => context.push(AppRoutes.jobDetail(item.job.id)),
        ),
      if (ref.featureOn(AppFeature.learn))
        KFactTile(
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
    return Material(
      color: isGood ? KColors.surfaceAlt : KColors.surface,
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
                radius: 24,
                backgroundColor: isGood ? KColors.primary : KColors.surfaceAlt,
                foregroundColor: isGood
                    ? KColors.onPrimary
                    : KColors.textSecondary,
                child: Icon(icon, size: 26),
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
                                ?.copyWith(fontWeight: FontWeight.w700),
                      ),
                    ),
                    if (note case final note?) KLocalizedText(note),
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
              if (onTap != null) const Icon(Icons.chevron_right_rounded),
            ],
          ),
        ),
      ),
    );
  }
}

/// This month from the person's own work diary, which it opens.
class HomeEarnings extends ConsumerWidget {
  const HomeEarnings({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final now = ref.watch(diaryClockProvider)();
    final month = ref
        .watch(diaryMonthProvider(DateTime(now.year, now.month)))
        .valueOrNull;
    final style = Theme.of(context).textTheme;
    const soft = Color(0xFFC9EADA);
    Widget number(String value, String label) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          value,
          style: style.titleMedium?.copyWith(color: KColors.onPrimary),
        ),
        KLocalizedText(label, style: style.bodySmall?.copyWith(color: soft)),
      ],
    );
    return Material(
      key: const ValueKey('home-diary'),
      color: KColors.primaryDark,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push(AppRoutes.workDiary),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: KLocalizedText(
                      'এই মাসের আয়',
                      style: style.bodyMedium?.copyWith(color: soft),
                    ),
                  ),
                  Icon(Icons.menu_book_rounded, size: 18, color: soft),
                  const SizedBox(width: KSpacing.xs),
                  ConstrainedBox(
                    constraints: BoxConstraints(
                      maxWidth: MediaQuery.sizeOf(context).width * .3,
                    ),
                    child: KLocalizedText(
                      'কাজের খাতা',
                      style: style.labelLarge?.copyWith(
                        color: KColors.onPrimary,
                      ),
                    ),
                  ),
                  const Icon(
                    Icons.chevron_right_rounded,
                    size: 20,
                    color: KColors.onPrimary,
                  ),
                ],
              ),
              if (month != null) ...[
                Text(
                  KFormat.money(context, month.amount),
                  style: style.displayLarge?.copyWith(
                    color: KColors.onPrimary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: KSpacing.sm),
                Wrap(
                  spacing: 28,
                  runSpacing: KSpacing.xs,
                  children: [
                    number(KFormat.count(context, month.days), 'কাজের দিন'),
                    number(KFormat.money(context, month.due), 'বাকি'),
                    number(KFormat.money(context, month.expense), 'খরচ'),
                  ],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
