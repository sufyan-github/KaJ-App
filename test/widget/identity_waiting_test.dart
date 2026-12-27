import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:kaaj/features/jobs/presentation/screens/jobs_screens.dart';
import 'package:kaaj/features/onboarding/domain/onboarding_state.dart';
import 'package:kaaj/features/trust_safety/presentation/identity_gate.dart';
import 'package:kaaj/features/trust_safety/presentation/verification_screens.dart';

import '../features/jobs/job_detail_alerts_repository_test.dart'
    show jobDetailJson;
import '../support/fake_api.dart';
import '../support/pump_app.dart';

const _eligibility = 'GET /verification-requests/application-eligibility';

Map<String, dynamic> _status(String identity) => {
  'canApply': true,
  'canConfirm': identity == 'APPROVED',
  'identityStatus': identity,
};

/// Only confirming work waits for the NID check; everything else goes on.
void main() {
  Future<FakeApi> confirm(WidgetTester tester, String identity) async {
    final api = FakeApi()
      ..on(
        'GET /assignments/asg-1',
        FakeResponse.data({
          'id': 'asg-1',
          'title': 'Fix the kitchen tap',
          'status': 'PENDING_CONFIRMATION',
          'jobStatus': 'CONFIRMATION_PENDING',
          'description': 'A dripping tap.',
          'isWorker': true,
          'isPoster': false,
          'timeline': <Object>[],
        }),
      )
      ..on(
        'POST /assignments/asg-1/confirm',
        FakeResponse.error(409, 'IDENTITY_REQUIRED'),
      )
      ..on(_eligibility, FakeResponse.data(_status(identity)));
    await pumpRouted(
      tester,
      api: api,
      home: const AssignmentDetailScreen(assignmentId: 'asg-1'),
      locale: const Locale('bn'),
      overrides: [meAs(KaajRole.worker)],
    );
    final button = find.text('কাজটি নিশ্চিত করুন');
    await tester.ensureVisible(button);
    await tester.tap(button);
    await tester.pumpAndSettle();
    return api;
  }

  testWidgets('a worker whose NID is being checked is told to wait', (
    tester,
  ) async {
    await confirm(tester, 'PENDING');
    expect(find.text('আপনার যাচাই চলছে'), findsOneWidget);
    expect(find.byKey(const ValueKey('identity-send')), findsNothing);
    await tester.tap(find.text('ঠিক আছে'));
    await tester.pumpAndSettle();
    expect(find.text('আপনার যাচাই চলছে'), findsNothing);
  });

  for (final (status, title) in [
    ('NOT_SUBMITTED', 'কনফার্মের আগে পরিচয় যাচাই'),
    ('REJECTED', 'আবার NID ও সেলফি দিন'),
  ]) {
    testWidgets('$status: the way to send an NID is one tap away', (
      tester,
    ) async {
      await confirm(tester, status);
      expect(find.text(title), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('identity-send')));
      await tester.pumpAndSettle();
      expect(find.text('route:/verification/IDENTITY/capture'), findsOneWidget);
    });
  }

  for (final (code, dialog) in [
    ('WORKER_NOT_VERIFIED', 'worker-being-verified'),
    ('IDENTITY_REQUIRED', 'identity-needed'),
  ]) {
    testWidgets('choosing a worker: $code is explained over the list', (
      tester,
    ) async {
      final api = FakeApi()
        ..on(
          'GET /jobs/mine',
          FakeResponse.data({
            'items': [
              {
                'id': 'job-1',
                'title': 'Fix the kitchen tap',
                'description': 'A dripping tap.',
                'status': 'APPLICATIONS_OPEN',
                'skills': <Object>[],
              },
            ],
          }),
        )
        ..on(
          'GET /jobs/job-1/applications',
          FakeResponse.data({
            'items': [
              {
                'id': 'app-1',
                'status': 'PENDING',
                'workerUserId': 'w-1',
                'worker': {'displayName': 'Karim', 'isVerified': false},
              },
            ],
          }),
        )
        ..on(
          'GET /jobs/job-1/suggested-workers',
          FakeResponse.data({'items': <Object>[]}),
        )
        ..on('POST /applications/app-1/accept', FakeResponse.error(409, code))
        ..on(_eligibility, FakeResponse.data(_status('NOT_SUBMITTED')));
      await pumpRouted(
        tester,
        api: api,
        home: const JobFeedScreen(),
        overrides: [meAs(KaajRole.customer)],
      );
      await tester.tap(find.text('See application'));
      await tester.pumpAndSettle();
      expect(find.text('Identity not verified yet'), findsOneWidget);
      await tester.tap(find.text('Accept'));
      await tester.pumpAndSettle();
      expect(find.byKey(ValueKey(dialog)), findsOneWidget);
    });
  }

  for (final (status, hinted) in [
    ('NOT_SUBMITTED', true),
    ('PENDING', false),
  ]) {
    testWidgets('an application goes out while the identity is $status', (
      tester,
    ) async {
      final api = FakeApi()
        ..on('GET /jobs/job-1', FakeResponse.data(jobDetailJson()))
        ..on(_eligibility, FakeResponse.data(_status(status)))
        ..on(
          'POST /jobs/job-1/applications',
          FakeResponse.data({}, status: 201),
        );
      await pumpRouted(
        tester,
        api: api,
        initial: '/jobs/job-1',
        locale: const Locale('bn'),
        overrides: [meAs(KaajRole.worker)],
      );
      await tester.tap(find.byKey(const ValueKey('job-apply')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('আবেদন পাঠান'));
      await tester.pumpAndSettle();
      expect(api.called('POST /jobs/job-1/applications'), hasLength(1));
      expect(find.textContaining('আবেদন পাঠানো হয়েছে।'), findsOneWidget);
      expect(find.text('NID দিন'), hinted ? findsOneWidget : findsNothing);
    });
  }

  testWidgets(
    'the hint after a post outlives the form and opens the NID page',
    (tester) async {
      final api = FakeApi()
        ..on(_eligibility, FakeResponse.data(_status('NOT_SUBMITTED')));
      await pumpRouted(
        tester,
        api: api,
        home: _LeavesAtOnce(),
        extraRoutes: [
          GoRoute(
            path: '/next',
            builder: (_, _) => const Scaffold(body: Text('next')),
          ),
        ],
        locale: const Locale('bn'),
      );
      await tester.tap(find.text('post'));
      await tester.pumpAndSettle();
      expect(find.text('post'), findsNothing);
      await tester.tap(find.text('NID দিন'));
      await tester.pumpAndSettle();
      expect(find.text('route:/verification/IDENTITY/capture'), findsOneWidget);
    },
  );

  testWidgets('the verification page opens every step while the NID waits', (
    tester,
  ) async {
    final api = FakeApi()
      ..on(
        'GET /verification-requests/mine',
        FakeResponse.data({
          'items': [
            {
              'id': 'v1',
              'kind': 'IDENTITY',
              'status': 'PENDING',
              'createdAt': '2026-12-27T13:50:00.000Z',
            },
          ],
        }),
      );
    await pumpRouted(
      tester,
      api: api,
      home: const VerificationCenterScreen(),
      locale: const Locale('bn'),
      size: const Size(400, 1400),
    );
    expect(find.byKey(const ValueKey('identity-waiting-note')), findsOneWidget);
    await tester.tap(find.text('দক্ষতা'));
    await tester.pumpAndSettle();
    expect(find.text('route:/verification/SKILL/capture'), findsOneWidget);
  });
}

class _LeavesAtOnce extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Scaffold(
    body: Consumer(
      builder: (context, ref, _) => TextButton(
        onPressed: () {
          showSentWithIdentityHint(
            context,
            ref,
            sent: 'x',
            sentAndHint: 'y',
          ).ignore();
          context.go('/next');
        },
        child: const Text('post'),
      ),
    ),
  );
}
