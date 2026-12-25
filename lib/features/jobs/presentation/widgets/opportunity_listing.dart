// Listing pieces shared by work and learning opportunities: the card, the
// responsive list and the retry and inline error states.

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/errors/failure_copy.dart';
import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../catalog/presentation/category_icon.dart';
import '../../../catalog/presentation/controllers/catalog_providers.dart';
import '../../domain/job_models.dart';
import '../../domain/open_work.dart';
import 'job_timing_view.dart';

class OpportunityCard extends ConsumerWidget {
  const OpportunityCard({
    super.key,
    required this.job,
    required this.actionLabel,
    required this.onAction,
  });

  final String? actionLabel;
  final JobSummary job;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final language = Localizations.localeOf(context).languageCode;
    final style = Theme.of(context).textTheme;
    final icon = [
      ...?ref.watch(categoryTreeProvider).valueOrNull,
    ].where((category) => category.id == job.categoryId).firstOrNull?.icon;
    final color = categoryColor(icon);
    // Beside large text there is no room for a price; it goes below.
    final isLarge = MediaQuery.textScalerOf(context).scale(14) > 14 * 1.4;
    final amount = jobPrice(context, job);
    final timing = openWorkTiming(context, job);
    final price = amount == null
        ? null
        : Text(
            amount,
            textAlign: isLarge ? TextAlign.start : TextAlign.end,
            style: style.titleMedium?.copyWith(color: KColors.primary),
          );
    Widget fact(IconData icon, String text) => Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(top: 1, right: 5),
          child: Icon(icon, size: 16, color: KColors.textSecondary),
        ),
        Expanded(child: Text(text, style: style.bodySmall)),
      ],
    );
    // Online work is near nobody and far from nobody.
    final reason = job.matchReasons
        .where((reason) => !job.isOnline || reason != 'Nearby service area')
        .firstOrNull;
    final matches = <Widget>[
      if (reason != null)
        KLocalizedText(
          matchReasonBn(reason),
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: style.bodySmall?.copyWith(
            color: KColors.primary,
            fontWeight: FontWeight.w600,
          ),
        ),
      if (job.isTimeAvailable)
        KLocalizedText(
          '✓ আপনার সময়ে মেলে',
          style: style.bodySmall?.copyWith(
            color: KColors.success,
            fontWeight: FontWeight.w600,
          ),
        )
      else if (job.isTimeUnavailable)
        KLocalizedText(
          'সময় যোগ করলে আবেদন করা যাবে',
          style: style.bodySmall?.copyWith(
            color: KColors.warning,
            fontWeight: FontWeight.w600,
          ),
        ),
    ];
    final button = actionLabel == null
        ? null
        : FilledButton(
            style: isLarge
                ? null
                : FilledButton.styleFrom(minimumSize: const Size(96, 44)),
            onPressed: onAction,
            child: KLocalizedText(actionLabel!),
          );
    final place = [
      job.categoryNameFor(language),
      if (!job.isOnline) job.locationNameFor(language),
    ].where((part) => part.trim().isNotEmpty).join(' · ');
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push(AppRoutes.jobDetail(job.id)),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 46,
                    height: 46,
                    decoration: BoxDecoration(
                      color: color.withValues(alpha: .13),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Icon(categoryIcon(icon), color: color),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          job.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: style.titleMedium,
                        ),
                        if (price != null && isLarge) price,
                        if (place.isNotEmpty) fact(Icons.place_outlined, place),
                        if (job.startsAt case final startsAt?)
                          fact(
                            Icons.schedule_rounded,
                            KFormat.dayAndTime(context, startsAt),
                          )
                        else if (timing != null)
                          fact(Icons.schedule_rounded, timing),
                      ],
                    ),
                  ),
                  if (price != null && !isLarge) ...[
                    const SizedBox(width: KSpacing.sm),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 104),
                      child: price,
                    ),
                  ],
                ],
              ),
              if (job.description.trim().isNotEmpty) ...[
                const SizedBox(height: KSpacing.sm),
                Text(
                  job.description,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: style.bodyMedium,
                ),
              ],
              JobMarks(job: job),
              if (job.awaitingApproval)
                const Padding(
                  padding: EdgeInsets.only(top: 10),
                  child: KLocalizedText(
                    'অনুমোদনের অপেক্ষায়। KAAJ টিম দেখে প্রকাশ করবে।',
                    style: TextStyle(
                      color: KColors.warning,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                )
              else if (job.approvalNote case final note?) ...[
                const SizedBox(height: 10),
                const KLocalizedText(
                  'KAAJ টিম এটা প্রকাশ করেনি। কারণ:',
                  style: TextStyle(
                    color: KColors.danger,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                // Written by a person, so it is shown as written.
                Text(note),
              ],
              if (actionLabel != null || matches.isNotEmpty) ...[
                const SizedBox(height: 10),
                if (isLarge) ...[
                  ...matches,
                  if (button != null) ...[const SizedBox(height: 8), button],
                ] else
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: matches,
                        ),
                      ),
                      if (button != null) ...[
                        const SizedBox(width: KSpacing.sm),
                        button,
                      ],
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

/// Cards one under another, as tall as their words need; two side by side
/// on a wide window.
class CardList extends StatelessWidget {
  const CardList({
    required this.itemCount,
    required this.itemBuilder,
    super.key,
  });

  final IndexedWidgetBuilder itemBuilder;
  final int itemCount;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final columns = constraints.maxWidth >= 680 ? 2 : 1;
      return ListView.separated(
        padding: const EdgeInsets.all(KSpacing.md),
        physics: const AlwaysScrollableScrollPhysics(),
        itemCount: (itemCount / columns).ceil(),
        separatorBuilder: (_, _) => const SizedBox(height: 12),
        itemBuilder: (context, row) => columns == 1
            ? itemBuilder(context, row)
            : Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (var index = row * 2; index < row * 2 + 2; index++) ...[
                    if (index.isOdd) const SizedBox(width: 12),
                    Expanded(
                      child: index < itemCount
                          ? itemBuilder(context, index)
                          : const SizedBox.shrink(),
                    ),
                  ],
                ],
              ),
      );
    },
  );
}

class RetryPanel extends StatelessWidget {
  const RetryPanel({
    super.key,
    required this.label,
    required this.onRetry,
    this.error,
  });
  final String label;
  final VoidCallback onRetry;

  /// The load error, so a known server code (subscription, restriction,
  /// no internet) is explained instead of the generic [label].
  final Object? error;
  @override
  Widget build(BuildContext context) => Center(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          error == null
              ? KaajLocalizations.text(context, label)
              : failureText(context, error!, label),
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: KSpacing.sm),
        FilledButton(
          onPressed: onRetry,
          child: const KLocalizedText('আবার চেষ্টা করুন'),
        ),
      ],
    ),
  );
}

/// A refusal shown in place, read out by screen readers.
class InlineError extends StatelessWidget {
  const InlineError({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Icon(Icons.error_outline, color: KColors.danger, size: 20),
        const SizedBox(width: KSpacing.xs),
        Expanded(
          child: Text(message, style: const TextStyle(color: KColors.danger)),
        ),
      ],
    ),
  );
}

String matchReasonBn(String reason) => switch (reason) {
  'Skills match' => 'আপনার দক্ষতার সঙ্গে মেলে',
  'Nearby service area' => 'আপনার কাছাকাছি কাজ',
  'Available for this time' => 'আপনার খালি সময়ের সঙ্গে মেলে',
  'Rate fits the budget' => 'পারিশ্রমিক আপনার রেটের সঙ্গে মেলে',
  'Relevant experience' => 'আপনার অভিজ্ঞতার সঙ্গে মেলে',
  'Strong worker rating' => 'রেটিং অনুযায়ী ভালো মিল',
  'Reliable work history' => 'নির্ভরযোগ্যতার সঙ্গে মেলে',
  _ => reason,
};

/// Whether any of [fields] contains [query], ignoring case. An empty query
/// matches everything. Searches Bangla and English names alike.
bool matchesSearch(String query, Iterable<String?> fields) {
  final needle = query.trim().toLowerCase();
  if (needle.isEmpty) return true;
  return fields.any((field) => field?.toLowerCase().contains(needle) ?? false);
}

/// Shown when a search filters every item out.
class NoSearchMatches extends StatelessWidget {
  const NoSearchMatches({super.key});

  @override
  Widget build(BuildContext context) => ListView(
    physics: const AlwaysScrollableScrollPhysics(),
    children: const [
      SizedBox(height: 160),
      Center(child: KLocalizedText('খোঁজার সঙ্গে কিছু মেলেনি।')),
    ],
  );
}
