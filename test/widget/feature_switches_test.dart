// What the admin console turns off disappears from the app; what a person
// already has, and every way out of it, stays.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/core/features/feature_switches.dart';
import 'package:kaaj/features/activity/my_activity_screen.dart';
import 'package:kaaj/features/ai/presentation/ai_consent_screen.dart';
import 'package:kaaj/features/ai/presentation/ai_entry_tiles.dart';
import 'package:kaaj/features/business/business_routes.dart';
import 'package:kaaj/features/business/presentation/my_business_section.dart';
import 'package:kaaj/features/community/community_routes.dart';
import 'package:kaaj/features/community/presentation/group_screens.dart';
import 'package:kaaj/features/explore/explore_screen.dart';
import 'package:kaaj/features/home/presentation/screens/home_screen.dart';
import 'package:kaaj/features/jobs/presentation/screens/jobs_screens.dart';
import 'package:kaaj/features/learning/presentation/learning_detail_screen.dart';
import 'package:kaaj/features/onboarding/domain/onboarding_state.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

FakeApi _without(Set<AppFeature> off) => FakeApi()
  ..on(
    'GET /auth/session',
    FakeResponse.data({
      'user': {
        'id': 'user-1',
        'phoneE164': '+8801700000301',
        'activeRole': 'WORKER',
        'roles': ['WORKER'],
      },
      'flags': {for (final feature in off) feature.wire: false},
    }),
  );

Finder _key(String value) => find.byKey(ValueKey(value));

Future<void> _open(
  WidgetTester tester,
  FakeApi api,
  Widget home, {
  Locale locale = const Locale('en'),
}) => pumpRouted(
  tester,
  api: api,
  home: home,
  locale: locale,
  size: const Size(400, 2600),
  overrides: [meAs(KaajRole.worker)],
);

Map<String, dynamic> _notice({String? endsAt}) => {
  'notice': {
    'titleBn': 'আজ রাতে বন্ধ',
    'titleEn': 'Closed tonight',
    'bodyBn': 'রাত ১২টার পর খুলবে।',
    'bodyEn': 'Back after midnight.',
    'endsAt': endsAt,
  },
};

void _comeBack(WidgetTester tester) {
  for (final state in [
    AppLifecycleState.inactive,
    AppLifecycleState.hidden,
    AppLifecycleState.paused,
    AppLifecycleState.hidden,
    AppLifecycleState.inactive,
    AppLifecycleState.resumed,
  ]) {
    tester.binding.handleAppLifecycleStateChanged(state);
  }
}

void main() {
  test('only an explicit false turns a feature off', () {
    for (final flags in [
      null,
      <String, Object?>{},
      {'chat_enabled': true},
      {'chat_enabled': null, 'something_new': false},
    ]) {
      expect(FeatureSwitches.fromJson(flags).off, isEmpty);
    }
    expect(FeatureSwitches.fromJson({'chat_enabled': false}).off, {
      AppFeature.chat,
    });
  });

  group('home', () {
    testWidgets('a switch changed meanwhile shows on coming back', (
      tester,
    ) async {
      final api = _without({});
      await _open(tester, api, const HomeScreen());
      expect(api.called('GET /auth/session'), hasLength(1));

      _comeBack(tester);
      await tester.pump(const Duration(milliseconds: 100));
      await tester.pumpAndSettle();
      expect(api.called('GET /auth/session'), hasLength(2));

      // Flicking between two apps does not ask every time.
      _comeBack(tester);
      await tester.pump(const Duration(milliseconds: 100));
      await tester.pumpAndSettle();
      expect(api.called('GET /auth/session'), hasLength(2));
    });

    testWidgets('an older server without flags keeps every part', (
      tester,
    ) async {
      await _open(tester, FakeApi(), const HomeScreen());
      for (final part in ['learn', 'business', 'community', 'people']) {
        expect(_key('home-pillar-$part'), findsOneWidget);
      }
      expect(_key('my-training-card'), findsOneWidget);
      expect(_key('home-notice'), findsNothing);
    });

    testWidgets('parts that are off disappear', (tester) async {
      await _open(
        tester,
        _without({AppFeature.learn, AppFeature.business, AppFeature.community}),
        const HomeScreen(),
      );
      for (final part in ['learn', 'business', 'community', 'people']) {
        expect(_key('home-pillar-$part'), findsNothing);
      }
      expect(_key('home-pillar-work'), findsOneWidget);
      expect(_key('home-pillar-ideas'), findsOneWidget);
      expect(_key('my-training-card'), findsNothing);
    });

    testWidgets('the notice follows the language and tells the last day', (
      tester,
    ) async {
      final api = FakeApi()
        ..on(
          'GET /app/notice',
          FakeResponse.data(_notice(endsAt: '2099-12-31T06:00:00Z')),
        );
      await _open(tester, api, const HomeScreen());
      expect(find.text('Closed tonight'), findsOneWidget);
      expect(find.text('Back after midnight.'), findsOneWidget);
      expect(find.text('Until 31 December'), findsOneWidget);

      await tester.pumpWidget(const SizedBox());
      await _open(tester, api, const HomeScreen(), locale: const Locale('bn'));
      expect(find.text('আজ রাতে বন্ধ'), findsOneWidget);
      expect(find.text('৩১ ডিসেম্বর পর্যন্ত'), findsOneWidget);
    });

    testWidgets('no notice, or one that is over, shows nothing', (
      tester,
    ) async {
      for (final data in [
        {'notice': null},
        _notice(endsAt: '2020-01-01T00:00:00Z'),
      ]) {
        final api = FakeApi()..on('GET /app/notice', FakeResponse.data(data));
        await _open(tester, api, const HomeScreen());
        expect(api.called('GET /app/notice'), isNotEmpty);
        expect(_key('home-notice'), findsNothing);
        await tester.pumpWidget(const SizedBox());
      }
    });
  });

  testWidgets('an old link to a closed Explore section opens Work', (
    tester,
  ) async {
    final api = _without({AppFeature.community});
    await _open(
      tester,
      api,
      const ExploreScreen(initial: ExploreSection.community),
    );
    expect(_key('explore-community'), findsNothing);
    expect(
      tester
          .widget<ChoiceChip>(
            find.descendant(
              of: _key('explore-work'),
              matching: find.byType(ChoiceChip),
            ),
          )
          .selected,
      isTrue,
    );
  });

  testWidgets('chat and disputes off: cancelling a job stays', (tester) async {
    Future<void> show(Set<AppFeature> off) async {
      await tester.pumpWidget(const SizedBox());
      final api = _without(off)
        ..on(
          'GET /assignments/asg-1',
          FakeResponse.data({
            'id': 'asg-1',
            'title': 'Fix the kitchen tap',
            'status': 'CONFIRMED',
            'isWorker': true,
            'isPoster': false,
            'workerUserId': 'worker-1',
            'posterUserId': 'poster-1',
            'jobId': 'job-1',
            'description': 'Replace the washer.',
            'locationName': 'Boalia',
            'timeline': <Object>[],
            'canDispute': true,
          }),
        );
      await _open(
        tester,
        api,
        const AssignmentDetailScreen(assignmentId: 'asg-1'),
      );
    }

    await show({});
    expect(find.byIcon(Icons.gavel_outlined), findsOneWidget);
    expect(find.byIcon(Icons.chat_bubble_outline), findsOneWidget);
    await show({AppFeature.chat, AppFeature.disputes});
    expect(find.byIcon(Icons.gavel_outlined), findsNothing);
    expect(find.byIcon(Icons.chat_bubble_outline), findsNothing);
    expect(find.byIcon(Icons.cancel_outlined), findsOneWidget);
  });

  testWidgets('business off: an invitation can only be declined', (
    tester,
  ) async {
    final api = _without({AppFeature.business})
      ..on(
        'GET /me/businesses',
        FakeResponse.data({
          'items': <Object>[],
          'invitations': [
            {
              'business': {'id': 'b-2', 'name': 'Karim Tailors'},
              'role': 'STAFF',
            },
          ],
        }),
      );
    await _open(tester, api, const Scaffold(body: MyBusinessSection()));
    expect(find.text('Karim Tailors'), findsOneWidget);
    expect(_key('invitation-decline-b-2'), findsOneWidget);
    expect(_key('my-business-collaborations'), findsOneWidget);
    expect(_key('invitation-accept-b-2'), findsNothing);
    expect(_key('my-business-create'), findsNothing);
    expect(_key('my-business-partners'), findsNothing);
  });

  testWidgets('community off: a member can still leave the group', (
    tester,
  ) async {
    final api = _without({AppFeature.community})
      ..on(
        'GET /community/groups/g1',
        FakeResponse.data({
          'id': 'g1',
          'name': 'Kazla tailors',
          'visibility': 'PUBLIC',
          'memberCount': 3,
          'status': 'ACTIVE',
          'myMembership': {
            'role': 'MEMBER',
            'status': 'ACTIVE',
            'invited': false,
          },
        }),
      );
    await _open(tester, api, const GroupDetailScreen(groupId: 'g1'));
    expect(_key('group-leave'), findsOneWidget);
    expect(_key('group-announcements'), findsOneWidget);
    expect(_key('group-chat'), findsNothing);
  });

  testWidgets('learn off: no applying, but an application can be withdrawn', (
    tester,
  ) async {
    Future<void> show(Map<String, dynamic>? application) async {
      await tester.pumpWidget(const SizedBox());
      final api = _without({AppFeature.learn})
        ..on(
          'GET /learning-opportunities/opp-1',
          FakeResponse.data({
            'id': 'opp-1',
            'opportunityType': 'TRAINING',
            'title': 'House wiring basics',
            'description': 'Four sessions.',
            'status': 'APPLICATIONS_OPEN',
            'participantTerms': 'FREE',
            'seats': 6,
            'seatsFilled': 2,
            'viewerIsMentor': false,
            'viewerApplication': ?application,
          }),
        );
      await _open(
        tester,
        api,
        const LearningDetailScreen(opportunityId: 'opp-1'),
      );
    }

    await show(null);
    expect(_key('learning-apply'), findsNothing);
    expect(find.text('This feature is turned off right now.'), findsOneWidget);
    await show({'id': 'app-1', 'status': 'PENDING'});
    expect(_key('learning-withdraw'), findsOneWidget);
  });

  testWidgets('learn off: activity shows certificates but no course list', (
    tester,
  ) async {
    final api = _without({AppFeature.learn});
    await _open(tester, api, const Scaffold(body: MyLearningSection()));
    expect(_key('activity-certificates'), findsOneWidget);
    expect(_key('activity-explore-learn'), findsNothing);
    // Neither the refusal nor an invitation to pick a course.
    expect(find.text('Try again'), findsNothing);
    expect(find.byIcon(Icons.school_outlined), findsNothing);
  });

  testWidgets('AI off: a consent that was given can still be withdrawn', (
    tester,
  ) async {
    final api = _without({AppFeature.ai})
      ..on(
        'GET /ai/status',
        FakeResponse.data({
          'enabled': true,
          'consent': {'required': true, 'currentVersion': 1, 'accepted': true},
        }),
      );
    await _open(
      tester,
      api,
      const Scaffold(
        body: Column(
          children: [
            AiSettingsTile(),
            AiGrowthTipsTile(businessId: 'b-1'),
          ],
        ),
      ),
    );
    // The status is read again once the session has arrived.
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pumpAndSettle();
    expect(_key('settings-ai'), findsOneWidget);
    expect(_key('business-ai-growth'), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await _open(tester, api, const AiConsentScreen());
    expect(_key('ai-consent-withdraw'), findsOneWidget);
  });

  testWidgets('a direct link to a closed form says it is off', (tester) async {
    for (final path in [BusinessRoutes.create, CommunityPaths.newGroup]) {
      await pumpRouted(
        tester,
        api: _without({AppFeature.business, AppFeature.community}),
        initial: path,
        extraRoutes: [...businessRoutes(), ...communityRoutes()],
        overrides: [meAs(KaajRole.worker)],
      );
      expect(_key('feature-off'), findsOneWidget, reason: path);
      await tester.pumpWidget(const SizedBox());
    }
  });
}
