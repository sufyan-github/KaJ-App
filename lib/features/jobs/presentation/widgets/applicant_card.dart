import 'package:flutter/material.dart';

import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/localization/work_words.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../domain/job_models.dart';

/// One applicant, with what a poster needs to decide: name, rating,
/// verification, the proposed price and a way to see the full profile.
///
/// When the API sends no applicant summary yet, it shows the short worker
/// label it always showed, so nothing breaks against an older server.
class ApplicantCard extends StatelessWidget {
  const ApplicantCard({
    required this.application,
    required this.statusLabel,
    required this.onViewProfile,
    this.onAccept,
    this.onMessage,
    this.isWeekly = false,
    this.accepting = false,
    super.key,
  });

  final JobApplicationSummary application;

  /// Shown instead of the accept button once the application is decided.
  final String statusLabel;
  final VoidCallback onViewProfile;

  /// Null when the application can no longer be accepted.
  final VoidCallback? onAccept;
  final bool accepting;
  final bool isWeekly;

  /// Null when messages are switched off or the application is decided.
  final VoidCallback? onMessage;

  @override
  Widget build(BuildContext context) {
    final applicant = application.applicant;
    final theme = Theme.of(context);
    final name = applicant?.displayName ?? '';
    final price = application.proposedPricePoisha;
    final words = WorkWords.of(context);
    final message = application.message?.trim() ?? '';
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(KSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            InkWell(
              onTap: onViewProfile,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  CircleAvatar(
                    foregroundImage: applicant?.photoUrl == null
                        ? null
                        : NetworkImage(applicant!.photoUrl!),
                    child: const Icon(Icons.person_outline),
                  ),
                  const SizedBox(width: KSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (name.isNotEmpty)
                          Text(name, style: theme.textTheme.titleMedium)
                        else
                          KLocalizedText(
                            'কর্মী ${application.fallbackLabel}',
                            style: theme.textTheme.titleMedium,
                          ),
                        if (applicant != null) ...[
                          const SizedBox(height: KSpacing.xs),
                          _RatingLine(applicant: applicant),
                        ],
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right, color: KColors.textSecondary),
                ],
              ),
            ),
            if (applicant?.identityVerified == true) ...[
              const SizedBox(height: KSpacing.xs),
              const Chip(
                visualDensity: VisualDensity.compact,
                avatar: Icon(Icons.verified_user, size: 16),
                label: KLocalizedText('পরিচয় যাচাই করা'),
              ),
            ] else if (applicant != null) ...[
              const SizedBox(height: KSpacing.xs),
              const Chip(
                key: ValueKey('applicant-unverified'),
                visualDensity: VisualDensity.compact,
                avatar: Icon(Icons.hourglass_top, size: 16),
                label: KLocalizedText('পরিচয় যাচাই বাকি'),
              ),
            ],
            const SizedBox(height: KSpacing.xs),
            if (price != null)
              Text(
                words.money(price, monthly: isWeekly),
                style: theme.textTheme.titleLarge?.copyWith(
                  color: KColors.primary,
                  fontWeight: FontWeight.w700,
                ),
              ),
            if (message.isNotEmpty) ...[
              const SizedBox(height: KSpacing.xs),
              Text(message, style: theme.textTheme.bodyLarge),
            ],
            const SizedBox(height: KSpacing.md),
            if (onAccept == null)
              KLocalizedText(statusLabel)
            else
              Row(
                children: [
                  if (onMessage != null) ...[
                    Expanded(
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(0, 52),
                        ),
                        onPressed: onMessage,
                        icon: const Icon(Icons.chat_bubble_outline, size: 20),
                        label: Text(words.message),
                      ),
                    ),
                    const SizedBox(width: KSpacing.sm),
                  ],
                  Expanded(
                    child: FilledButton(
                      key: const ValueKey('applicant-choose'),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(0, 52),
                      ),
                      onPressed: accepting ? null : onAccept,
                      child: Text(words.choose),
                    ),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _RatingLine extends StatelessWidget {
  const _RatingLine({required this.applicant});

  final ApplicantSummary applicant;

  @override
  Widget build(BuildContext context) {
    final rating = applicant.ratingAverage;
    final style = Theme.of(context).textTheme.bodySmall;
    final jobs = applicant.completedJobsCount;
    final parts = <String>[
      if (rating == null || applicant.ratingCount == 0)
        KaajLocalizations.text(context, 'এখনো রেটিং নেই')
      else
        '★ ${KFormat.count(context, num.parse(rating.toStringAsFixed(1)))} '
            '(${KFormat.count(context, applicant.ratingCount)})',
      if (jobs != null)
        '${KFormat.count(context, jobs)}'
            '${KaajLocalizations.text(context, 'টি কাজ সম্পন্ন')}',
    ];
    return Text(parts.join(' · '), style: style);
  }
}
