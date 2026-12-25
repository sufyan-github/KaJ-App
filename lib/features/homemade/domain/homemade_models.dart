import '../../../core/formatting/money.dart';

Map<String, dynamic> _map(Object? value) =>
    value is Map ? Map<String, dynamic>.from(value) : const {};

List<T> _list<T>(Object? value, T Function(Map<String, dynamic>) parse) => [
  if (value is List)
    for (final item in value.whereType<Map>())
      parse(Map<String, dynamic>.from(item)),
];

DateTime? _day(Object? value) =>
    value is String ? DateTime.tryParse(value) : null;

/// A calendar day as the server writes it: `2027-01-20`.
String dayText(DateTime day) =>
    '${day.year}-${day.month.toString().padLeft(2, '0')}-'
    '${day.day.toString().padLeft(2, '0')}';

class HomemadeName {
  const HomemadeName({required this.id, required this.bn, required this.en});

  factory HomemadeName.fromJson(Map<String, dynamic> json) => HomemadeName(
    id: json['id'] as String? ?? '',
    bn: json['nameBn'] as String? ?? '',
    en: json['nameEn'] as String? ?? '',
  );

  final String bn;
  final String en;
  final String id;

  String nameFor(String language) =>
      language == 'en' && en.isNotEmpty ? en : bn;
}

/// Asked with every order of a kind; an administrator writes these.
class HomemadeQuestion {
  const HomemadeQuestion({
    required this.id,
    required this.labelBn,
    required this.labelEn,
    required this.options,
    required this.isRequired,
  });

  factory HomemadeQuestion.fromJson(Map<String, dynamic> json) =>
      HomemadeQuestion(
        id: json['id'] as String? ?? '',
        labelBn: json['labelBn'] as String? ?? '',
        labelEn: json['labelEn'] as String? ?? '',
        options: json['type'] == 'CHOICE'
            ? [...(json['options'] as List? ?? const []).whereType<String>()]
            : const [],
        isRequired: json['required'] == true,
      );

  final String id;
  final bool isRequired;
  final String labelBn;
  final String labelEn;

  /// Empty when it is answered in words.
  final List<String> options;

  String labelFor(String language) =>
      language == 'en' && labelEn.isNotEmpty ? labelEn : labelBn;
}

class HomemadeKind {
  const HomemadeKind({
    required this.name,
    required this.icon,
    required this.units,
  });

  factory HomemadeKind.fromJson(Map<String, dynamic> json) => HomemadeKind(
    name: HomemadeName.fromJson(json),
    icon: json['icon'] as String?,
    units: [...(json['units'] as List? ?? const []).whereType<String>()],
  );

  final String? icon;
  final HomemadeName name;
  final List<String> units;

  String get id => name.id;
}

typedef HomemadePhoto = ({String id, String url});

HomemadePhoto _photo(Map<String, dynamic> json) =>
    (id: json['id'] as String? ?? '', url: json['url'] as String? ?? '');

typedef HomemadeRating = ({String average, int count});

HomemadeRating? _rating(Object? value) {
  final json = _map(value);
  return json.isEmpty
      ? null
      : (
          average: json['average'] as String? ?? '',
          count: (json['count'] as num?)?.toInt() ?? 0,
        );
}

/// Whether the person looking can order, and if not, why.
enum HomemadeOrdering {
  open('OPEN'),
  own('OWN'),
  paused('PAUSED'),
  womenOnly('WOMEN_ONLY'),
  identityRequired('IDENTITY_REQUIRED');

  const HomemadeOrdering(this.wire);

  final String wire;
}

typedef HomemadeReview = ({int rating, String text, String product});

class HomemadeProduct {
  const HomemadeProduct({
    required this.id,
    required this.title,
    required this.kind,
    required this.kindIcon,
    required this.area,
    required this.price,
    required this.unit,
    required this.daysNeeded,
    required this.canPickup,
    required this.canDeliver,
    required this.photos,
    required this.sellerName,
    this.isSellerVerified = false,
    this.rating,
    this.monthlyCapacity,
    this.leftThisMonth,
    this.womenBuyersOnly = false,
    this.isPaused = false,
    this.description,
    this.shopAbout,
    this.questions = const [],
    this.ordering,
    this.reviews = const [],
    this.isActive = true,
    this.isHidden = false,
    this.hiddenReason,
  });

  factory HomemadeProduct.fromJson(Map<String, dynamic> json) {
    final kind = _map(json['kind']);
    final seller = _map(json['seller']);
    return HomemadeProduct(
      id: json['id'] as String,
      title: json['title'] as String? ?? '',
      kind: HomemadeName.fromJson(kind),
      kindIcon: kind['icon'] as String?,
      area: HomemadeName.fromJson(_map(json['area'])),
      price: Money.tryParse(json['pricePoisha']) ?? const Money(0),
      unit: json['unit'] as String? ?? '',
      daysNeeded: (json['daysNeeded'] as num?)?.toInt() ?? 1,
      monthlyCapacity: (json['monthlyCapacity'] as num?)?.toInt(),
      leftThisMonth: (json['leftThisMonth'] as num?)?.toInt(),
      canPickup: json['canPickup'] == true,
      canDeliver: json['canDeliver'] == true,
      womenBuyersOnly: json['womenBuyersOnly'] == true,
      isPaused: json['isPaused'] == true,
      photos: _list(json['photos'], _photo),
      sellerName: seller['name'] as String? ?? '',
      isSellerVerified: seller['isVerified'] == true,
      rating: _rating(seller['rating']),
      description: json['description'] as String?,
      shopAbout: json['shopAbout'] as String?,
      questions: _list(json['questions'], HomemadeQuestion.fromJson),
      ordering: HomemadeOrdering.values
          .where((value) => value.wire == json['ordering'])
          .firstOrNull,
      reviews: _list(
        json['reviews'],
        (review) => (
          rating: (review['rating'] as num?)?.toInt() ?? 0,
          text: review['text'] as String? ?? '',
          product: review['productTitle'] as String? ?? '',
        ),
      ),
      isActive: json['isActive'] != false,
      isHidden: json['isHidden'] == true,
      hiddenReason: json['hiddenReason'] as String?,
    );
  }

  final HomemadeName area;
  final bool canDeliver;
  final bool canPickup;
  final int daysNeeded;
  final String? description;
  final String? hiddenReason;
  final String id;
  final bool isActive;
  final bool isHidden;
  final bool isPaused;
  final bool isSellerVerified;
  final HomemadeName kind;
  final String? kindIcon;

  /// How many more the seller can make this month; null when not limited.
  final int? leftThisMonth;
  final int? monthlyCapacity;

  /// Null for a guest.
  final HomemadeOrdering? ordering;
  final List<HomemadePhoto> photos;
  final Money price;
  final List<HomemadeQuestion> questions;
  final HomemadeRating? rating;
  final List<HomemadeReview> reviews;
  final String sellerName;
  final String? shopAbout;
  final String title;
  final String unit;
  final bool womenBuyersOnly;
}

class HomemadeShop {
  const HomemadeShop({
    required this.about,
    required this.womenBuyersOnly,
    required this.pausedUntil,
    required this.earnedThisMonth,
    required this.toAnswer,
    required this.inProgress,
    required this.finishedOrders,
    required this.rating,
    required this.products,
  });

  factory HomemadeShop.fromJson(Map<String, dynamic> json) => HomemadeShop(
    about: json['about'] as String? ?? '',
    womenBuyersOnly: json['womenBuyersOnly'] == true,
    pausedUntil: _day(json['pausedUntil']),
    earnedThisMonth:
        Money.tryParse(json['earnedThisMonthPoisha']) ?? const Money(0),
    toAnswer: (json['toAnswer'] as num?)?.toInt() ?? 0,
    inProgress: (json['inProgress'] as num?)?.toInt() ?? 0,
    finishedOrders: (json['finishedOrders'] as num?)?.toInt() ?? 0,
    rating: _rating(json['rating']),
    products: _list(json['products'], HomemadeProduct.fromJson),
  );

  final String about;
  final Money earnedThisMonth;
  final int finishedOrders;
  final int inProgress;
  final DateTime? pausedUntil;
  final List<HomemadeProduct> products;
  final HomemadeRating? rating;
  final int toAnswer;
  final bool womenBuyersOnly;
}

enum HomemadeOrderStatus {
  requested('REQUESTED'),
  offered('OFFERED'),
  confirmed('CONFIRMED'),
  ready('READY'),
  received('RECEIVED'),
  declined('DECLINED'),
  cancelled('CANCELLED');

  const HomemadeOrderStatus(this.wire);

  final String wire;

  bool get isClosed => this == declined || this == cancelled;
}

enum HomemadeAction {
  offer('OFFER'),
  agree('AGREE'),
  decline('DECLINE'),
  cancel('CANCEL'),
  ready('READY'),
  received('RECEIVED'),
  handedOver('HANDED_OVER'),
  review('REVIEW');

  const HomemadeAction(this.wire);

  final String wire;
}

typedef HomemadeOffer = ({Money total, DateTime readyBy, String? note});
typedef HomemadeAnswer = ({String labelBn, String labelEn, String value});

class HomemadeOrder {
  const HomemadeOrder({
    required this.id,
    required this.number,
    required this.isSelling,
    required this.status,
    required this.actions,
    required this.productId,
    required this.title,
    required this.icon,
    required this.area,
    required this.personId,
    required this.personName,
    required this.quantity,
    required this.unit,
    required this.unitPrice,
    required this.neededBy,
    required this.isDelivery,
    this.photoUrl,
    this.isPersonVerified = false,
    this.wishes,
    this.answers = const [],
    this.photos = const [],
    this.offer,
    this.conversationId,
    this.closedByMe = false,
    this.closeReason,
    this.review,
  });

  factory HomemadeOrder.fromJson(Map<String, dynamic> json) {
    final product = _map(json['product']);
    final person = _map(json['person']);
    final offer = _map(json['offer']);
    final closed = _map(json['closed']);
    final review = _map(json['review']);
    final actions = json['actions'];
    return HomemadeOrder(
      id: json['id'] as String,
      number: (json['number'] as num?)?.toInt() ?? 0,
      isSelling: json['side'] == 'SELLER',
      status: HomemadeOrderStatus.values.firstWhere(
        (value) => value.wire == json['status'],
        orElse: () => HomemadeOrderStatus.requested,
      ),
      actions: {
        if (actions is List)
          for (final action in HomemadeAction.values)
            if (actions.contains(action.wire)) action,
      },
      productId: product['id'] as String? ?? '',
      title: product['title'] as String? ?? '',
      icon: product['icon'] as String?,
      area: HomemadeName.fromJson(_map(product['area'])),
      photoUrl: product['photoUrl'] as String?,
      personId: person['id'] as String? ?? '',
      personName: person['name'] as String? ?? '',
      isPersonVerified: person['isVerified'] == true,
      quantity: (json['quantity'] as num?)?.toInt() ?? 1,
      unit: json['unit'] as String? ?? '',
      unitPrice: Money.tryParse(json['unitPricePoisha']) ?? const Money(0),
      neededBy: _day(json['neededBy']) ?? DateTime.now(),
      isDelivery: json['fulfilment'] == 'DELIVERY',
      wishes: json['wishes'] as String?,
      answers: _list(
        json['answers'],
        (answer) => (
          labelBn: answer['labelBn'] as String? ?? '',
          labelEn: answer['labelEn'] as String? ?? '',
          value: answer['value'] as String? ?? '',
        ),
      ),
      photos: _list(json['photos'], _photo),
      offer: offer.isEmpty
          ? null
          : (
              total: Money.tryParse(offer['totalPoisha']) ?? const Money(0),
              readyBy: _day(offer['readyBy']) ?? DateTime.now(),
              note: offer['note'] as String?,
            ),
      conversationId: json['conversationId'] as String?,
      closedByMe: closed['by'] == 'ME',
      closeReason: closed['reason'] as String?,
      review: review.isEmpty
          ? null
          : (
              rating: (review['rating'] as num?)?.toInt() ?? 0,
              text: review['text'] as String? ?? '',
            ),
    );
  }

  /// What the person may do now; the server decides.
  final Set<HomemadeAction> actions;
  final List<HomemadeAnswer> answers;
  final HomemadeName area;
  final String? closeReason;
  final bool closedByMe;
  final String? conversationId;
  final String? icon;
  final String id;
  final bool isDelivery;
  final bool isPersonVerified;
  final bool isSelling;
  final DateTime neededBy;
  final int number;
  final HomemadeOffer? offer;
  final String personId;
  final String personName;
  final String? photoUrl;
  final List<HomemadePhoto> photos;
  final String productId;
  final int quantity;
  final ({int rating, String text})? review;
  final HomemadeOrderStatus status;
  final String title;
  final String unit;
  final Money unitPrice;
  final String? wishes;

  Money get estimate => Money(unitPrice.poisha * quantity);
}

/// The least a maker should ask: what it costs plus the hours at the wage
/// they want. Whole taka, rounded up.
({Money price, Money earning}) fairPrice({
  required int materialsTaka,
  required num hours,
  required int hourlyTaka,
  required int otherTaka,
}) {
  final earning = (hours * hourlyTaka).ceil();
  return (
    price: Money((materialsTaka + earning + otherTaka) * 100),
    earning: Money(earning * 100),
  );
}
