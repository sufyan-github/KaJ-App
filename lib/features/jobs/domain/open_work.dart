import 'job_models.dart';

/// Where the work is done.
enum JobPlace {
  onSite('ON_SITE'),
  online('REMOTE');

  const JobPlace(this.code);

  /// The server's `workArrangement`.
  final String code;
}

/// How long the work goes on.
enum JobKind { once, partTime, project }

extension JobTiming on JobSummary {
  /// Finished by a date, or some hours a week: the worker chooses the hours,
  /// so applying asks for no time and takes no place in their calendar.
  bool get isOpenWork =>
      startsAt == null && (dueAt != null || daysPerWeek != null);

  bool get isOnline => workArrangement == JobPlace.online.code;

  bool get isPartTime => jobType == 'MONTHLY_PART_TIME';

  bool get isProject => jobType == 'PROJECT';

  bool get isPaidMonthly => paymentModel == 'MONTHLY';
}

/// The time part of a new job (`POST /jobs`), for each way of working.
Map<String, dynamic> jobTimingPayload({
  required JobPlace place,
  required JobKind kind,
  required DateTime startsAt,
  required DateTime endsAt,
  required DateTime dueOn,
  required DateTime beginsOn,
  required int daysPerWeek,
  required int hoursPerDay,
}) => {
  'workArrangement': place.code,
  ...switch (kind) {
    JobKind.partTime => {
      'jobType': 'MONTHLY_PART_TIME',
      'paymentModel': 'MONTHLY',
      'beginsAt': beginsOn.toUtc().toIso8601String(),
      'daysPerWeek': daysPerWeek,
      'hoursPerDay': hoursPerDay,
    },
    JobKind.once when place == JobPlace.onSite => {
      'jobType': 'ONE_TIME',
      'paymentModel': 'FIXED',
      'startsAt': startsAt.toUtc().toIso8601String(),
      'endsAt': endsAt.toUtc().toIso8601String(),
    },
    _ => {
      'jobType': kind == JobKind.project ? 'PROJECT' : 'ONE_TIME',
      'paymentModel': 'FIXED',
      // The whole last day counts.
      'dueAt': DateTime(
        dueOn.year,
        dueOn.month,
        dueOn.day,
        23,
        59,
      ).toUtc().toIso8601String(),
    },
  },
};
