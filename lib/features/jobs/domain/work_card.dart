import '../../../core/formatting/money.dart';

enum WorkSide { worker, customer }

/// What a piece of work is waiting for (`GET /me/work`).
enum WorkState {
  asked('ASKED'),
  waiting('WAITING'),
  notChosen('NOT_CHOSEN'),
  booked('BOOKED'),
  working('WORKING'),
  sent('SENT'),
  unpaid('UNPAID'),
  paid('PAID'),
  checking('CHECKING'),
  open('OPEN'),
  choose('CHOOSE'),
  asking('ASKING'),
  noAnswer('NO_ANSWER'),
  finish('FINISH');

  const WorkState(this.code);

  final String code;
}

class WorkPerson {
  const WorkPerson({
    required this.userId,
    required this.callName,
    required this.displayName,
    this.isVerified = false,
    this.ratingAverage = 0,
    this.ratingCount = 0,
    this.completedJobs = 0,
  });

  factory WorkPerson.fromJson(Map<String, dynamic> json) => WorkPerson(
    userId: json['userId'] as String,
    callName: json['callName'] as String? ?? '',
    displayName: json['displayName'] as String? ?? '',
    isVerified: json['isVerified'] == true,
    ratingAverage: (json['ratingAverage'] as num?)?.toDouble() ?? 0,
    ratingCount: (json['ratingCount'] as num?)?.toInt() ?? 0,
    completedJobs: (json['completedJobs'] as num?)?.toInt() ?? 0,
  );

  final String callName;
  final int completedJobs;
  final String displayName;
  final bool isVerified;
  final double ratingAverage;
  final int ratingCount;
  final String userId;
}

/// One piece of work, from the first "yes" until it is paid: always the same
/// card, whose words and buttons change with its [state].
class WorkCard {
  const WorkCard({
    required this.side,
    required this.state,
    required this.jobId,
    required this.title,
    required this.startsAt,
    this.needsYou = false,
    this.description = '',
    this.price,
    this.dueAt,
    this.endsAt,
    this.daysPerWeek,
    this.hoursPerDay,
    this.isOnline = false,
    this.areaBn = '',
    this.areaEn = '',
    this.applicationId,
    this.assignmentId,
    this.applicants = 0,
    this.saidNo = false,
    this.replyBy,
    this.workerHasSeen = false,
    this.canRelease = false,
    this.isDisputed = false,
    this.categoryId,
    this.skillId,
    this.other,
  });

  /// Null for a state this version of the app does not know.
  static WorkCard? tryParse(Map<String, dynamic> json, WorkSide side) {
    final state = WorkState.values
        .where((item) => item.code == json['state'])
        .firstOrNull;
    final startsAt = DateTime.tryParse(json['startsAt'] as String? ?? '');
    if (state == null || startsAt == null) return null;
    DateTime? time(String key) => DateTime.tryParse(json[key] as String? ?? '');
    return WorkCard(
      side: side,
      state: state,
      needsYou: json['needsYou'] == true,
      jobId: json['jobId'] as String,
      title: json['jobTitle'] as String? ?? '',
      description: json['description'] as String? ?? '',
      price: Money.tryParse(json['pricePoisha']),
      startsAt: startsAt,
      dueAt: time('dueAt'),
      endsAt: time('endsAt'),
      daysPerWeek: (json['daysPerWeek'] as num?)?.toInt(),
      hoursPerDay: (json['hoursPerDay'] as num?)?.toInt(),
      isOnline: json['isOnline'] == true,
      areaBn: json['areaBn'] as String? ?? '',
      areaEn: json['areaEn'] as String? ?? '',
      applicationId: json['applicationId'] as String?,
      assignmentId: json['assignmentId'] as String?,
      applicants: (json['applicants'] as num?)?.toInt() ?? 0,
      saidNo: json['saidNo'] == true,
      replyBy: time('replyBy'),
      workerHasSeen: json['workerHasSeen'] == true,
      canRelease: json['canRelease'] == true,
      isDisputed: json['isDisputed'] == true,
      categoryId: json['categoryId'] as String?,
      skillId: json['skillId'] as String?,
      other: json['other'] is Map
          ? WorkPerson.fromJson(Map<String, dynamic>.from(json['other'] as Map))
          : null,
    );
  }

  final int applicants;
  final String? applicationId;
  final String areaBn;
  final String areaEn;
  final String? assignmentId;
  final bool canRelease;
  final String? categoryId;
  final int? daysPerWeek;
  final String description;
  final DateTime? dueAt;
  final DateTime? endsAt;
  final int? hoursPerDay;
  final bool isDisputed;
  final bool isOnline;
  final String jobId;

  /// The person has something to do before anything goes on.
  final bool needsYou;
  final WorkPerson? other;
  final Money? price;
  final DateTime? replyBy;

  /// The asked worker said no; otherwise they let the time pass.
  final bool saidNo;
  final WorkSide side;
  final String? skillId;
  final DateTime startsAt;
  final WorkState state;
  final String title;
  final bool workerHasSeen;

  bool get isWorker => side == WorkSide.worker;
  bool get isWeekly => daysPerWeek != null;
  String get name => other?.callName ?? '';
  String areaFor(String languageCode) =>
      languageCode == 'en' && areaEn.isNotEmpty ? areaEn : areaBn;
}

/// A request to go on with, when the one asked could not do it.
class WorkDraft {
  const WorkDraft({
    required this.replacesJobId,
    required this.description,
    this.title = '',
    this.taka,
    this.categoryId,
    this.skillId,
    this.startsAt,
    this.endsAt,
  });

  factory WorkDraft.from(WorkCard card) => WorkDraft(
    replacesJobId: card.jobId,
    description: card.description,
    title: card.title,
    taka: card.price?.wholeTaka,
    categoryId: card.categoryId,
    skillId: card.skillId,
    startsAt: card.startsAt,
    endsAt: card.endsAt,
  );

  final String? categoryId;
  final String description;
  final DateTime? endsAt;

  /// The refused request, closed once the new one is sent.
  final String replacesJobId;
  final String? skillId;
  final DateTime? startsAt;
  final int? taka;
  final String title;
}
