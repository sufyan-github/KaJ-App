import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/session/user_session.dart';
import '../../auth/presentation/controllers/auth_providers.dart';
import '../domain/today_jobs.dart';

final todayJobsProvider = FutureProvider<TodayJobs>((ref) async {
  ref.watch(sessionEpochProvider);
  try {
    final response = await ref
        .watch(dioProvider)
        .get<Map<String, dynamic>>('/me/today-jobs');
    final data = response.data?['data'];
    if (data is! Map) throw const FormatException('Missing response data');
    return TodayJobs.fromJson(Map<String, dynamic>.from(data));
  } on Object catch (error) {
    throw ErrorMapper.from(error);
  }
});
