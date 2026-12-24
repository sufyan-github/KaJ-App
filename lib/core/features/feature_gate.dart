import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../features/settings/presentation/settings_providers.dart';
import '../widgets/k_empty_state.dart';
import '../widgets/k_localized_text.dart';
import 'feature_switches.dart';

/// Everything is on until the server says otherwise, so a failed session
/// read never hides a feature: the server still refuses what is off.
final featureSwitchesProvider = Provider<FeatureSwitches>(
  (ref) =>
      ref.watch(accountSummaryProvider).valueOrNull?.switches ??
      FeatureSwitches.allOn,
);

extension FeatureSwitchRef on WidgetRef {
  /// Whether [feature] is on; the widget rebuilds when that changes.
  bool featureOn(AppFeature feature) =>
      watch(featureSwitchesProvider.select((value) => value.isOn(feature)));
}

const featureOffMessage = 'এই সুবিধাটি এখন বন্ধ আছে।';

/// One line in place of an action that is turned off.
class FeatureOffText extends StatelessWidget {
  const FeatureOffText({super.key});

  @override
  Widget build(BuildContext context) =>
      const KLocalizedText(featureOffMessage, textAlign: TextAlign.center);
}

/// A whole screen of [feature]. While it is off, an old link or notification
/// shows that it is closed instead of a form the server would refuse.
class FeatureScreen extends ConsumerWidget {
  const FeatureScreen({required this.feature, required this.child, super.key});

  final Widget child;
  final AppFeature feature;

  @override
  Widget build(BuildContext context, WidgetRef ref) => ref.featureOn(feature)
      ? child
      : Scaffold(
          key: const ValueKey('feature-off'),
          appBar: AppBar(),
          body: const Center(
            child: KEmptyState(
              icon: Icons.pause_circle_outline,
              title: featureOffMessage,
              message: 'পরে আবার দেখুন।',
            ),
          ),
        );
}
