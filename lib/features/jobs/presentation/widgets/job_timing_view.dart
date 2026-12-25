import 'package:flutter/material.dart';

import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/theme/app_theme.dart';
import '../../domain/job_models.dart';
import '../../domain/open_work.dart';

/// "৳1,500", or "৳5,000 a month" for part-time work.
String? jobPrice(BuildContext context, JobSummary job) {
  final amount = KFormat.moneyRange(
    context,
    job.budgetMinPoisha,
    job.budgetMaxPoisha,
  );
  if (amount == null || !job.isPaidMonthly) return amount;
  return '$amount ${KaajLocalizations.text(context, '/মাস')}';
}

/// When work without a slot is done: "3 days a week, 2 hours a day" or
/// "Finish by 5 January". Null for work with a slot.
String? openWorkTiming(BuildContext context, JobSummary job) {
  final english = KaajLocalizations.isEnglish(context);
  String count(int value) => KFormat.count(context, value);
  if (job.daysPerWeek case final days?) {
    final hours = job.hoursPerDay;
    final week = english
        ? '${count(days)} ${days == 1 ? 'day' : 'days'} a week'
        : 'সপ্তাহে ${count(days)} দিন';
    if (hours == null) return week;
    return english
        ? '$week, ${count(hours)} ${hours == 1 ? 'hour' : 'hours'} a day'
        : '$week, দিনে ${count(hours)} ঘণ্টা';
  }
  if (job.dueAt case final due? when job.startsAt == null) {
    final day = KFormat.date(context, due.toLocal());
    return english ? 'Finish by $day' : '$day-এর মধ্যে';
  }
  return null;
}

/// Online, project and student marks, so a person can tell at a glance.
class JobMarks extends StatelessWidget {
  const JobMarks({required this.job, super.key});

  final JobSummary job;

  @override
  Widget build(BuildContext context) {
    final marks = [
      if (job.isOnline) (Icons.wifi_rounded, 'অনলাইনে'),
      if (job.isPartTime) (Icons.update_rounded, 'পার্ট-টাইম'),
      if (job.isProject) (Icons.folder_open_rounded, 'প্রজেক্ট'),
      if (job.studentFriendly) (Icons.school_outlined, 'ছাত্ররাও পারবেন'),
    ];
    if (marks.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Wrap(
        spacing: 6,
        runSpacing: 6,
        children: [
          for (final (icon, label) in marks)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
              decoration: BoxDecoration(
                color: KColors.surfaceAlt,
                borderRadius: BorderRadius.circular(9),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(icon, size: 15, color: KColors.primary),
                  const SizedBox(width: 4),
                  Flexible(
                    child: Text(
                      KaajLocalizations.text(context, label),
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                        color: KColors.primary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
