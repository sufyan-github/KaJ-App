/// The notice an administrator shows on every home screen
/// (`GET /app/notice`).
class AppNotice {
  const AppNotice({
    this.titleBn = '',
    this.titleEn = '',
    this.bodyBn = '',
    this.bodyEn = '',
    this.endsAt,
  });

  /// Null when there is nothing to show.
  static AppNotice? fromJson(Object? value) {
    if (value is! Map) return null;
    String text(String key) => switch (value[key]) {
      final String found => found.trim(),
      _ => '',
    };
    final notice = AppNotice(
      titleBn: text('titleBn'),
      titleEn: text('titleEn'),
      bodyBn: text('bodyBn'),
      bodyEn: text('bodyEn'),
      endsAt: DateTime.tryParse(text('endsAt')),
    );
    return notice.titleFor('bn').isEmpty && notice.bodyFor('bn').isEmpty
        ? null
        : notice;
  }

  final String titleBn;
  final String titleEn;
  final String bodyBn;
  final String bodyEn;
  final DateTime? endsAt;

  String titleFor(String language) => _pick(language, titleBn, titleEn);
  String bodyFor(String language) => _pick(language, bodyBn, bodyEn);

  bool isOver(DateTime now) => endsAt != null && !endsAt!.isAfter(now);

  /// The other language is better than an empty line.
  static String _pick(String language, String bn, String en) =>
      language == 'en' ? (en.isEmpty ? bn : en) : (bn.isEmpty ? en : bn);
}
