import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/core/theme/app_theme.dart';

void main() {
  test('every text style is light enough to read on the dark background', () {
    final text = buildAppTheme().textTheme;
    final styles = {
      'displayLarge': text.displayLarge,
      'headlineMedium': text.headlineMedium,
      'headlineSmall': text.headlineSmall,
      'titleLarge': text.titleLarge,
      'titleMedium': text.titleMedium,
      'titleSmall': text.titleSmall,
      'bodyLarge': text.bodyLarge,
      'bodyMedium': text.bodyMedium,
      'bodySmall': text.bodySmall,
      'labelLarge': text.labelLarge,
      'labelMedium': text.labelMedium,
      'labelSmall': text.labelSmall,
    };
    for (final MapEntry(key: name, value: style) in styles.entries) {
      expect(style?.color, isNotNull, reason: name);
      expect(
        style!.color!.computeLuminance(),
        greaterThan(.4),
        reason: '$name is too dark',
      );
      expect(style.fontFamily, 'HindSiliguri', reason: name);
    }
    expect(text.bodySmall!.color, KColors.textSecondary);
  });
}
