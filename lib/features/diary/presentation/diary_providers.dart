import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_ce_flutter/hive_flutter.dart';

import '../../../core/session/user_session.dart';
import '../../auth/presentation/controllers/auth_providers.dart';
import '../data/diary_repository.dart';
import '../data/diary_store.dart';
import '../domain/diary_models.dart';

final diaryStoreProvider = Provider<DiaryStore>((ref) {
  ref.watch(sessionEpochProvider);
  return Hive.isBoxOpen(diaryBoxName)
      ? HiveDiaryStore(Hive.box<dynamic>(diaryBoxName))
      : MemoryDiaryStore();
});

final diaryRepositoryProvider = Provider<DiaryRepository>((ref) {
  ref.watch(sessionEpochProvider);
  return DiaryRepository(ref.watch(dioProvider), ref.watch(diaryStoreProvider));
});

final diaryClockProvider = Provider<DateTime Function()>((_) => DateTime.now);

/// Any day of the month works; pass the first so equal months share a cache.
final diaryMonthProvider = FutureProvider.autoDispose
    .family<DiaryMonth, DateTime>(
      (ref, month) => ref.watch(diaryRepositoryProvider).month(month),
    );
