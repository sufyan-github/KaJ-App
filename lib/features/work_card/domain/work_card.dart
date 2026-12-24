typedef CardName = ({String bn, String en});

CardName? _name(Object? json) => json is Map
    ? (bn: json['nameBn'] as String? ?? '', en: json['nameEn'] as String? ?? '')
    : null;

/// `GET /me/work-card`: the worker's own card and its switches.
class WorkCard {
  const WorkCard({
    required this.isVerified,
    required this.showPhoto,
    required this.viewsThisMonth,
    required this.displayName,
    required this.completedJobs,
    required this.certificates,
    this.url,
    this.photoUrl,
    this.work,
    this.area,
    this.rating,
  });

  factory WorkCard.fromJson(Map<String, dynamic> json) {
    final card = Map<String, dynamic>.from(json['card'] as Map);
    return WorkCard(
      isVerified: json['isVerified'] == true,
      url: json['active'] == true ? json['url'] as String? : null,
      showPhoto: json['showPhoto'] == true,
      viewsThisMonth: (json['viewsThisMonth'] as num?)?.toInt() ?? 0,
      displayName: card['displayName'] as String? ?? 'কর্মী',
      photoUrl: card['photoUrl'] as String?,
      work: _name(card['work']),
      area: _name(card['area']),
      completedJobs: (card['completedJobs'] as num?)?.toInt() ?? 0,
      rating: card['rating'] as String?,
      certificates: (card['certificates'] as List?)?.length ?? 0,
    );
  }

  final CardName? area;
  final int certificates;
  final int completedJobs;

  /// As others see it: "Rahim U." unless the person shows the full name.
  final String displayName;
  final bool isVerified;
  final String? photoUrl;

  /// Null until somebody has rated them.
  final String? rating;
  final bool showPhoto;

  /// The public page the QR code opens. Null while the card is off.
  final String? url;
  final int viewsThisMonth;
  final CardName? work;

  bool get isOn => url != null;
}
