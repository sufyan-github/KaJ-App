import '../../jobs/domain/job_models.dart';

/// One open job on the worker's home.
class TodayJob {
  const TodayJob({
    required this.job,
    this.categoryIcon,
    this.isNew = false,
    this.fitsSkill = false,
    this.fitsTime,
    this.distanceKm,
  });

  factory TodayJob.fromJson(Map<String, dynamic> json) {
    final category = json['category'];
    return TodayJob(
      job: JobSummary.fromJson(json),
      categoryIcon: category is Map ? category['icon'] as String? : null,
      isNew: json['isNew'] == true,
      fitsSkill: json['fitsSkill'] == true,
      fitsTime: json['fitsTime'] as bool?,
      distanceKm: (json['distanceKm'] as num?)?.toDouble(),
    );
  }

  final String? categoryIcon;

  /// Between two areas, not to the door. Null when it isn't known.
  final double? distanceKm;
  final bool fitsSkill;

  /// Null when the job has no fixed time.
  final bool? fitsTime;
  final bool isNew;
  final JobSummary job;
}

/// `GET /me/today-jobs`
class TodayJobs {
  const TodayJobs({
    required this.hasArea,
    required this.nearOpen,
    required this.nearNew,
    required this.near,
    required this.farther,
    this.fartherOpen = 0,
  });

  factory TodayJobs.fromJson(Map<String, dynamic> json) {
    Map<String, dynamic> part(String key) =>
        json[key] is Map ? Map<String, dynamic>.from(json[key] as Map) : {};
    List<TodayJob> items(Map<String, dynamic> part) => [
      if (part['items'] case final List<dynamic> items)
        for (final item in items.whereType<Map>())
          TodayJob.fromJson(Map<String, dynamic>.from(item)),
    ];
    final near = part('near');
    final farther = part('farther');
    return TodayJobs(
      hasArea: json['hasArea'] != false,
      nearOpen: (near['openCount'] as num?)?.toInt() ?? 0,
      nearNew: (near['newCount'] as num?)?.toInt() ?? 0,
      near: items(near),
      farther: items(farther),
      fartherOpen: (farther['openCount'] as num?)?.toInt() ?? 0,
    );
  }

  final List<TodayJob> farther;
  final int fartherOpen;

  /// False until the person has set their own area.
  final bool hasArea;
  final List<TodayJob> near;
  final int nearNew;
  final int nearOpen;
}
