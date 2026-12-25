/// The features an administrator can turn off without an app release.
/// The wire keys are listed in docs/api/admin-control-center.md.
enum AppFeature {
  chat('chat_enabled'),
  checkin('checkin_enabled'),
  disputes('disputes_enabled'),
  business('business_module_enabled'),
  learn('learn_module_enabled'),
  community('community_module_enabled'),
  ai('ai_features_enabled'),
  homemade('homemade_enabled');

  const AppFeature(this.wire);

  final String wire;
}

/// Which features are on for the signed-in person (`flags` in
/// `GET /auth/session`).
///
/// Only an explicit `false` turns something off. A missing flag, or an older
/// server without flags, means on.
class FeatureSwitches {
  const FeatureSwitches({this.off = const {}, this.on = const {}});

  factory FeatureSwitches.fromJson(Object? flags) => FeatureSwitches(
    off: {
      if (flags is Map)
        for (final feature in AppFeature.values)
          if (flags[feature.wire] == false) feature,
    },
    on: {
      if (flags is Map)
        for (final feature in AppFeature.values)
          if (flags[feature.wire] == true) feature,
    },
  );

  static const allOn = FeatureSwitches();

  final Set<AppFeature> off;

  /// What the server itself said is on, not what is assumed.
  final Set<AppFeature> on;

  bool isOn(AppFeature feature) => !off.contains(feature);

  bool isSaidOn(AppFeature feature) => on.contains(feature);
}
