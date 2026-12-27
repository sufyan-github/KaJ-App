import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/routing/app_router.dart';
import '../../jobs/domain/work_card.dart';
import '../../jobs/presentation/controllers/jobs_providers.dart';
import '../domain/app_notification.dart';

/// News about a booking, all of which open the page of that work.
const _workNews = {
  'APPLICATION_ACCEPTED',
  'APPLICATION_NOT_CHOSEN',
  'APPLICANTS_WAITING',
  'ASSIGNMENT_CANCELLED',
  'ASSIGNMENT_CONFIRMED',
  'ASSIGNMENT_DECLINED',
  'BOOKING_REQUESTED',
  'CASH_PAYMENT_RECORDED',
  'JOB_APPLICATION_RECEIVED',
  'JOB_APPROVED',
  'JOB_REMINDER_24H',
  'WORK_REVIEW_REMINDER',
  'WORK_SUBMITTED',
};

/// News that wait for an answer or change somebody's plans: shown by
/// themselves when the app opens.
const urgentWorkNews = {
  'APPLICATION_ACCEPTED',
  'ASSIGNMENT_CONFIRMED',
  'ASSIGNMENT_DECLINED',
  'BOOKING_REQUESTED',
  'WORK_SUBMITTED',
};

/// Where a booking's news lead now, or null when that work is over (then
/// the notification's own page still has the details).
Future<String?> workRouteFor(WidgetRef ref, AppNotification item) async {
  final jobId = item.payload['jobId'];
  if (jobId is! String || !_workNews.contains(item.type)) return null;
  for (final side in WorkSide.values) {
    try {
      final cards = await ref.refresh(workProvider(side).future);
      final card = cards.where((card) => card.jobId == jobId).firstOrNull;
      if (card == null) continue;
      return card.state == WorkState.choose
          ? AppRoutes.applicants(jobId)
          : AppRoutes.work(side.name, jobId);
    } on Object {
      return null;
    }
  }
  return null;
}
