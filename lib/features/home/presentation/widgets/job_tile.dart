import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/widgets/k_fact_tile.dart';
import '../../../catalog/presentation/category_icon.dart';
import '../../../diary/domain/diary_models.dart';
import '../../../diary/presentation/diary_providers.dart';
import '../../../jobs/domain/open_work.dart';
import '../../../jobs/presentation/widgets/job_timing_view.dart';
import '../../domain/today_jobs.dart';

/// One open job: what, where, when and how much.
class JobTile extends ConsumerWidget {
  const JobTile({
    required this.item,
    required this.onTap,
    this.showFit = true,
    super.key,
  });

  final TodayJob item;

  /// Whether to say that it fits the person's own skills and time.
  final bool showFit;
  final VoidCallback onTap;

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
    final place = job.isOnline
        ? KaajLocalizations.text(context, 'অনলাইনে')
        : job.locationNameFor(language).trim();
    final timing = openWorkTiming(context, job);
    return KFactTile(
      key: ValueKey('home-job-${job.id}'),
      icon: categoryIcon(item.categoryIcon),
      color: categoryColor(item.categoryIcon),
      // Written by the poster, so it is shown as written.
      title: job.title,
      trailing: jobPrice(context, job),
      facts: [
        if (place.isNotEmpty || (distance ?? 0) > 0)
          (
            icon: job.isOnline ? Icons.wifi_rounded : Icons.place_outlined,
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
          )
        else if (timing != null)
          (icon: Icons.schedule_rounded, text: timing),
        if (job.studentFriendly)
          (
            icon: Icons.school_outlined,
            text: KaajLocalizations.text(context, 'ছাত্ররাও পারবেন'),
          ),
      ],
      checks: [
        if (showFit && item.fitsSkill) 'দক্ষতা মেলে',
        if (showFit && (item.fitsTime ?? false)) 'সময় মেলে',
      ],
      onTap: onTap,
    );
  }
}
