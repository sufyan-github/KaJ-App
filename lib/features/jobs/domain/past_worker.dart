import '../../../core/formatting/money.dart';
import 'job_models.dart';

/// A worker who finished a job for this customer, with what to repeat.
/// One item of `GET /me/past-workers`.
class PastWorker {
  const PastWorker({
    required this.workerId,
    required this.displayName,
    required this.lastJob,
    this.photoUrl,
  });

  factory PastWorker.fromJson(Map<String, dynamic> json) => PastWorker(
    workerId: json['workerId'] as String,
    displayName: json['displayName'] as String? ?? 'কর্মী',
    photoUrl: json['photoUrl'] as String?,
    lastJob: PastJob.fromJson(
      Map<String, dynamic>.from(json['lastJob'] as Map),
    ),
  );

  final String displayName;
  final PastJob lastJob;
  final String? photoUrl;
  final String workerId;
}

class PastJob {
  const PastJob({
    required this.assignmentId,
    required this.title,
    required this.categoryId,
    required this.locationId,
    required this.locationNameBn,
    required this.locationNameEn,
    this.categoryIcon,
    this.skillId,
    this.price,
    this.duration,
    this.completedAt,
  });

  factory PastJob.fromJson(Map<String, dynamic> json) {
    final location = Map<String, dynamic>.from(json['location'] as Map);
    final minutes = (json['durationMinutes'] as num?)?.toInt();
    return PastJob(
      assignmentId: json['assignmentId'] as String,
      title: json['title'] as String? ?? 'কাজ',
      categoryId: json['categoryId'] as String,
      categoryIcon: json['categoryIcon'] as String?,
      skillId: json['skillId'] as String?,
      locationId: location['id'] as String,
      locationNameBn: location['nameBn'] as String? ?? '',
      locationNameEn: location['nameEn'] as String? ?? '',
      price: Money.tryParse(json['pricePoisha']),
      duration: minutes == null ? null : Duration(minutes: minutes),
      completedAt: DateTime.tryParse(json['completedAt'] as String? ?? ''),
    );
  }

  final String assignmentId;
  final String? categoryIcon;
  final String categoryId;
  final DateTime? completedAt;
  final Duration? duration;
  final String locationId;
  final String locationNameBn;
  final String locationNameEn;

  /// Null when the last job was paid by the hour or day.
  final Money? price;
  final String? skillId;
  final String title;
}

/// Hours a visit can take. A booking holds the worker for all of them.
const visitHours = [1, 2, 3, 4, 6, 8];

/// The offered hours closest to last time: an old booking may have held a
/// worker's whole day.
int visitHoursFor(Duration? last) {
  if (last == null) return visitHours.first;
  return visitHours.firstWhere(
    (hours) => Duration(hours: hours) >= last,
    orElse: () => visitHours.last,
  );
}

/// Start times, an hour apart, at which a visit of [length] fits into one of
/// the worker's free windows. Starts are on the hour or half hour.
List<DateTime> visitStarts(
  List<WorkerSlot> windows,
  Duration length,
  DateTime now,
) {
  final starts = <DateTime>{};
  for (final window in windows) {
    final from = window.startsAt.isAfter(now) ? window.startsAt : now;
    final local = from.toLocal();
    final hour = DateTime(local.year, local.month, local.day, local.hour);
    var start = hour;
    while (start.isBefore(from) || !start.isAfter(now)) {
      start = start.add(const Duration(minutes: 30));
    }
    while (!start.add(length).isAfter(window.endsAt)) {
      starts.add(start);
      start = start.add(const Duration(hours: 1));
    }
  }
  return starts.toList()..sort();
}
