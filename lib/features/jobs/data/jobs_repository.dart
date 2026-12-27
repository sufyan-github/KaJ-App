import 'package:dio/dio.dart';
import 'package:uuid/uuid.dart';

import '../../../core/errors/error_mapper.dart';
import '../../../core/errors/failure.dart';
import '../../../core/network/paged_list.dart';
import '../domain/job_models.dart';
import '../domain/past_worker.dart';
import '../domain/work_card.dart';

/// A new post, and whether KAAJ reads it before others see it.
typedef PostedJob = ({String id, bool awaitingApproval});

class JobsRepository {
  const JobsRepository(this._dio);

  final Dio _dio;

  Future<List<JobSummary>> getJobs({
    String? categoryId,
    String? skillId,
    bool availableOnly = false,
    bool forMe = true,
    String? locationId,
    String? query,
    bool forStudents = false,
    bool online = false,
    bool partTime = false,
    String? cursor,
  }) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/jobs',
        queryParameters: {
          if (forStudents) 'studentFriendly': 'true',
          if (online) 'workArrangement': 'REMOTE',
          if (partTime) 'jobType': 'MONTHLY_PART_TIME',
          'scope': forMe ? 'for-me' : 'all',
          'categoryId': ?categoryId,
          'skillId': ?skillId,
          'locationId': ?locationId,
          if (availableOnly) 'availableOnly': 'true',
          'q': ?query,
          // Only ever a cursor the server handed out: an API that does not
          // paginate yet rejects unknown query parameters.
          'cursor': ?cursor,
        },
      );
      return PagedList(
        _items(response.data).map(JobSummary.fromJson).toList(),
        nextCursor: PagedList.cursorFrom(response.data),
      );
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<JobDetail> getJob(String id) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/jobs/$id');
      return JobDetail.fromJson(_data(response.data));
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<List<JobAlert>> jobAlerts() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/me/job-alerts');
      return _items(response.data).map(JobAlert.fromJson).toList();
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  /// At least one filter must be set; the API refuses an empty alert.
  Future<JobAlert> createJobAlert({
    String? categoryId,
    String? skillId,
    String? locationId,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/me/job-alerts',
        data: {
          'categoryId': ?categoryId,
          'skillId': ?skillId,
          'locationId': ?locationId,
        },
      );
      return JobAlert.fromJson(_data(response.data));
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> deleteJobAlert(String id) async {
    try {
      await _dio.delete<void>('/me/job-alerts/$id');
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<List<JobSummary>> getMyJobs() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/jobs/mine');
      return _items(response.data).map(JobSummary.fromJson).toList();
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  /// Creates a job and publishes it as one user action.
  ///
  /// This is still two calls, because the API has no combined endpoint. What
  /// changed is that both carry the *same* idempotency key: on a dropped 3G
  /// connection the poster used to see an error, retry, and create a second
  /// draft, because each call minted its own key. If publishing fails the
  /// draft id is still returned inside the failure so the caller can offer to
  /// resume it rather than orphaning it.
  ///
  /// The caller passes [actionKey] to make a retry of the same post reuse
  /// the key: the server then replays the first answer instead of creating
  /// a second job (IDEMPOTENCY_KEY_REUSED if the body changed).
  Future<PostedJob> createAndPublishJob(
    Map<String, dynamic> payload, {
    String? actionKey,
  }) async {
    final key = actionKey ?? const Uuid().v4();
    String? draftId;
    try {
      final created = await _dio.post<Map<String, dynamic>>(
        '/jobs',
        data: payload,
        options: Options(headers: {'Idempotency-Key': 'job-create-$key'}),
      );
      draftId = _data(created.data)['id'] as String;
      final published = await _dio.post<Map<String, dynamic>>(
        '/jobs/$draftId/publish',
        options: Options(headers: {'Idempotency-Key': 'job-publish-$key'}),
      );
      return (id: draftId, awaitingApproval: _awaits(published.data));
    } on Object catch (error) {
      final failure = ErrorMapper.from(error);
      throw draftId == null
          ? failure
          : JobDraftPublishFailure(draftId: draftId, cause: failure);
    }
  }

  static bool _awaits(Map<String, dynamic>? body) => switch (body?['data']) {
    {'approval_requested_at': final Object _} => true,
    _ => false,
  };

  /// Publishes a job that was saved as a draft.
  /// True when KAAJ reads it first.
  Future<bool> publishJob(String jobId) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/jobs/$jobId/publish',
      );
      return _awaits(response.data);
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  /// Closes a draft or open post nobody is booked for
  /// (`POST /jobs/:id/close`; else 409 JOB_NOT_CLOSABLE).
  Future<void> closeJob(String jobId) async {
    try {
      await _dio.post<Map<String, dynamic>>('/jobs/$jobId/close');
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> apply({
    required String jobId,
    required int proposedPricePoisha,
    // Left out for work without a slot.
    DateTime? startsAt,
    DateTime? endsAt,
    String? message,
  }) async {
    try {
      await _dio.post<Map<String, dynamic>>(
        '/jobs/$jobId/applications',
        data: {
          'message': message,
          'proposedPricePoisha': proposedPricePoisha.toString(),
          'proposedStartsAt': ?startsAt?.toUtc().toIso8601String(),
          'proposedEndsAt': ?endsAt?.toUtc().toIso8601String(),
        },
      );
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<List<JobApplicationSummary>> getApplications(
    String jobId, {
    String? cursor,
  }) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/jobs/$jobId/applications',
        queryParameters: {'cursor': ?cursor},
      );
      return PagedList(
        _items(response.data).map(JobApplicationSummary.fromJson).toList(),
        nextCursor: PagedList.cursorFrom(response.data),
      );
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<List<SuggestedWorker>> getSuggestedWorkers(String jobId) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/jobs/$jobId/suggested-workers',
      );
      return _items(response.data).map(SuggestedWorker.fromJson).toList();
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> acceptApplication(String applicationId) async {
    try {
      await _dio.post<Map<String, dynamic>>(
        '/applications/$applicationId/accept',
        data: const <String, dynamic>{},
      );
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<List<WorkerSlot>> getWorkerSlots(String workerId) async {
    try {
      final from = DateTime.now().toUtc();
      final to = from.add(const Duration(days: 14));
      final response = await _dio.get<Map<String, dynamic>>(
        '/workers/$workerId/availability/slots',
        queryParameters: {
          'from': from.toIso8601String(),
          'to': to.toIso8601String(),
        },
      );
      final slots = _data(response.data)['slots'];
      return slots is List
          ? slots
                .whereType<Map>()
                .map((item) => WorkerSlot.fromJson(Map.from(item)))
                .toList(growable: false)
          : const [];
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  /// Returns the job made for the request.
  Future<String> requestBooking({
    required String workerId,
    required String title,
    required String description,
    required String categoryId,
    required String? skillId,
    required String locationId,
    required WorkerSlot slot,
    required int offeredPricePoisha,
    String? repeatOfAssignmentId,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/workers/$workerId/booking-requests',
        data: {
          'title': title,
          'description': description,
          'categoryId': categoryId,
          'skillId': skillId,
          'locationId': locationId,
          'startsAt': slot.startsAt.toUtc().toIso8601String(),
          'endsAt': slot.endsAt.toUtc().toIso8601String(),
          'offeredPricePoisha': offeredPricePoisha.toString(),
          'repeatOfAssignmentId': ?repeatOfAssignmentId,
        },
      );
      return _data(response.data)['jobId'] as String? ?? '';
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  /// Workers who finished a job for this customer, latest first.
  Future<List<PastWorker>> getPastWorkers() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/me/past-workers');
      return _items(response.data).map(PastWorker.fromJson).toList();
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<List<AssignmentSummary>> getAssignments({String? cursor}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/assignments',
        queryParameters: {'cursor': ?cursor},
      );
      return PagedList(
        _items(response.data).map(AssignmentSummary.fromJson).toList(),
        nextCursor: PagedList.cursorFrom(response.data),
      );
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  /// The person's work as cards, the most urgent first.
  Future<List<WorkCard>> getWork(WorkSide side) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/me/work',
        queryParameters: {'side': side.name},
      );
      return _items(response.data)
          .map((item) => WorkCard.tryParse(item, side))
          .whereType<WorkCard>()
          .toList(growable: false);
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> withdrawApplication(String id) =>
      _tap('/applications/$id/withdraw');

  /// Lets agreed work, or an unanswered request, go without a fee.
  Future<void> releaseAssignment(String id) => _tap('/assignments/$id/release');

  /// "Work done" was tapped too early.
  Future<void> resumeWork(String id) => _tap('/assignments/$id/resume');

  Future<void> _tap(String path) async {
    try {
      await _dio.post<Map<String, dynamic>>(path);
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> confirmAssignment(String id) async {
    try {
      await _dio.post<Map<String, dynamic>>('/assignments/$id/confirm');
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> declineAssignment(String id) async {
    try {
      await _dio.post<Map<String, dynamic>>('/assignments/$id/decline');
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<AssignmentDetail> getAssignment(String id) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>('/assignments/$id');
      return AssignmentDetail.fromJson(_data(response.data));
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> submitWork(String id) async {
    try {
      await _dio.post<Map<String, dynamic>>('/assignments/$id/submit');
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> completeWork(String id) async {
    try {
      await _dio.post<Map<String, dynamic>>('/assignments/$id/complete');
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> markCashPaid(String id) async {
    try {
      await _dio.post<Map<String, dynamic>>(
        '/assignments/$id/payment/cash-paid',
      );
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<AssignmentReviewState> getAssignmentReviews(String id) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/assignments/$id/reviews',
      );
      return AssignmentReviewState.fromJson(_data(response.data));
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> submitReview({
    required String assignmentId,
    required ReviewInput review,
  }) async {
    try {
      await _dio.post<Map<String, dynamic>>(
        '/assignments/$assignmentId/reviews',
        data: review.toJson(),
      );
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<List<AssignmentReview>> getReceivedReviews() async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/reviews/received',
      );
      return _items(response.data).map(AssignmentReview.fromJson).toList();
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<List<FavoriteWorker>> getFavorites({String? cursor}) async {
    try {
      final response = await _dio.get<Map<String, dynamic>>(
        '/me/favorites',
        queryParameters: {'cursor': ?cursor},
      );
      return PagedList(
        _items(response.data).map(FavoriteWorker.fromJson).toList(),
        nextCursor: PagedList.cursorFrom(response.data),
      );
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> setFavorite(String workerId, {required bool saved}) async {
    try {
      if (saved) {
        await _dio.post<Map<String, dynamic>>('/me/favorites/$workerId');
      } else {
        await _dio.delete<Map<String, dynamic>>('/me/favorites/$workerId');
      }
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<CancellationPreview> cancellationPreview({
    required String id,
    required String reasonCode,
  }) async {
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/assignments/$id/cancel-preview',
        data: {'reasonCode': reasonCode},
      );
      return CancellationPreview.fromJson(_data(response.data));
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Future<void> cancelAssignment({
    required String id,
    required String reasonCode,
  }) async {
    try {
      await _dio.post<Map<String, dynamic>>(
        '/assignments/$id/cancel',
        data: {'reasonCode': reasonCode, 'confirmed': true},
      );
    } on Object catch (error) {
      throw ErrorMapper.from(error);
    }
  }

  Map<String, dynamic> _data(Map<String, dynamic>? envelope) {
    final data = envelope?['data'];
    if (data is Map) return Map<String, dynamic>.from(data);
    throw const FormatException('Missing response data');
  }

  List<Map<String, dynamic>> _items(Map<String, dynamic>? envelope) {
    final items = _data(envelope)['items'];
    if (items is! List) throw const FormatException('Missing response items');
    return items
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList(growable: false);
  }
}

/// Raised when a job was created but could not be published. The draft exists
/// server-side, so the UI can offer to retry publishing instead of losing the
/// form the poster just filled in.
class JobDraftPublishFailure implements Exception {
  const JobDraftPublishFailure({required this.draftId, required this.cause});

  final Failure cause;
  final String draftId;

  /// This kind of work asks the poster to verify who they are first.
  bool get needsIdentity =>
      cause.code == 'CATEGORY_POLICY_UNMET' &&
      cause.details.any((detail) => detail['type'] == 'POSTER_IDENTITY');

  @override
  String toString() => 'JobDraftPublishFailure($draftId, $cause)';
}
