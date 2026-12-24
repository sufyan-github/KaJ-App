import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../auth/presentation/controllers/auth_providers.dart';
import '../../domain/app_notice.dart';

/// The current notice, or null. An older server (404) or no connection shows
/// nothing: a notice is never worth an error on the home screen.
final appNoticeProvider = FutureProvider<AppNotice?>((ref) async {
  try {
    final response = await ref
        .watch(dioProvider)
        .get<Map<String, dynamic>>('/app/notice');
    final data = response.data?['data'];
    return data is Map ? AppNotice.fromJson(data['notice']) : null;
  } on Object {
    return null;
  }
});

/// The administrator notice at the top of home, in the language of the app.
class HomeNoticeCard extends ConsumerWidget {
  const HomeNoticeCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final notice = ref.watch(appNoticeProvider).valueOrNull;
    if (notice == null || notice.isOver(DateTime.now())) {
      return const SizedBox.shrink();
    }
    final language = Localizations.localeOf(context).languageCode;
    final title = notice.titleFor(language);
    final body = notice.bodyFor(language);
    final theme = Theme.of(context).textTheme;
    return Container(
      key: const ValueKey('home-notice'),
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: KColors.surface,
        borderRadius: BorderRadius.circular(KRadius.md),
        border: Border.all(color: KColors.primary),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.campaign_outlined, color: KColors.primary),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Written by an administrator, so it is shown as written.
                if (title.isNotEmpty) Text(title, style: theme.titleSmall),
                if (body.isNotEmpty) Text(body, style: theme.bodyMedium),
                if (notice.endsAt case final endsAt?) ...[
                  const SizedBox(height: KSpacing.xs),
                  Text(
                    KFormat.until(context, endsAt),
                    style: theme.bodySmall?.copyWith(
                      color: KColors.textSecondary,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}
