import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/error_mapper.dart';
import '../../core/network/paged_list.dart';
import '../auth/presentation/controllers/auth_providers.dart';
import '../home/domain/today_jobs.dart';

/// What anyone may see before signing up (docs/api/browse.md). The server
/// leaves out names, descriptions and addresses; there is nothing to hide here.
class BrowseRepository {
  const BrowseRepository(this._ref);

  final Ref _ref;

  Future<PagedList<TodayJob>> jobs({String? categoryId, String? cursor}) =>
      _items('/browse/jobs', {
        'categoryId': ?categoryId,
        'cursor': ?cursor,
      }, TodayJob.fromJson);

  Future<PagedList<BrowseCourse>> courses() =>
      _items('/browse/courses', const {}, BrowseCourse.fromJson);

  Future<PagedList<T>> _items<T>(
    String path,
    Map<String, String> query,
    T Function(Map<String, dynamic>) parse,
  ) async {
    try {
      final response = await _ref
          .read(dioProvider)
          .get<Map<String, dynamic>>(path, queryParameters: query);
      final data = response.data?['data'];
      if (data is! Map || data['items'] is! List) {
        throw const FormatException('Missing response data');
      }
      return PagedList([
        for (final item in (data['items'] as List).whereType<Map>())
          parse(Map<String, dynamic>.from(item)),
      ], nextCursor: PagedList.cursorFrom(response.data));
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }
}

class BrowseCourse {
  const BrowseCourse({
    required this.id,
    required this.titleBn,
    required this.titleEn,
    required this.minutes,
  });

  factory BrowseCourse.fromJson(Map<String, dynamic> json) => BrowseCourse(
    id: json['id'] as String,
    titleBn: json['title_bn'] as String? ?? '',
    titleEn: json['title_en'] as String? ?? '',
    minutes: (json['minutes'] as num?)?.toInt() ?? 0,
  );

  final String id;
  final int minutes;
  final String titleBn;
  final String titleEn;
}

final browseRepositoryProvider = Provider<BrowseRepository>(
  BrowseRepository.new,
);

/// Open jobs, of one category or (null) all of them.
final browseJobsProvider = FutureProvider.autoDispose
    .family<PagedList<TodayJob>, String?>(
      (ref, categoryId) =>
          ref.watch(browseRepositoryProvider).jobs(categoryId: categoryId),
    );

final browseCoursesProvider =
    FutureProvider.autoDispose<PagedList<BrowseCourse>>(
      (ref) => ref.watch(browseRepositoryProvider).courses(),
    );
