import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/core/formatting/taka_input.dart';
import 'package:kaaj/core/speech/read_aloud.dart';
import 'package:kaaj/features/jobs/domain/work_card.dart';
import 'package:kaaj/features/jobs/presentation/screens/work_screen.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

class _Voice extends ReadAloud {
  final said = <String>[];

  @override
  Future<String?> voiceFor(String languageCode) async => 'bn-BD';

  @override
  Future<void> say(String text, String voice) async => said.add(text);

  @override
  Future<void> stop() async {}
}

Map<String, dynamic> _card(
  String state, [
  Map<String, dynamic> more = const {},
]) => {
  'state': state,
  'needsYou': const {
    'ASKED',
    'FINISH',
    'NO_ANSWER',
    'CHOOSE',
    'WORKING',
  }.contains(state),
  'jobId': 'job-1',
  'jobTitle': 'Shop lights',
  'description': 'Two lights and a fan.',
  'pricePoisha': '150000',
  'startsAt': '2030-01-04T12:00:00Z',
  'endsAt': '2030-01-04T16:00:00Z',
  'areaBn': 'তালাইমারী',
  'areaEn': 'Talaimari',
  'applicationId': 'app-1',
  'assignmentId': 'asg-1',
  'replyBy': '2030-01-02T10:00:00Z',
  'applicants': 2,
  'other': {'userId': 'u-2', 'callName': 'Rahima', 'displayName': 'Rahima K.'},
  ...more,
};

const _workerStates = [
  'ASKED',
  'WAITING',
  'NOT_CHOSEN',
  'BOOKED',
  'WORKING',
  'SENT',
  'UNPAID',
  'PAID',
];
const _customerStates = [
  'CHECKING',
  'OPEN',
  'CHOOSE',
  'ASKING',
  'NO_ANSWER',
  'BOOKED',
  'WORKING',
  'FINISH',
  'UNPAID',
  'PAID',
];

void main() {
  FakeApi workApi(String state, [Map<String, dynamic> more = const {}]) =>
      FakeApi()..on(
        'GET /me/work',
        FakeResponse.data({
          'items': [_card(state, more)],
        }),
      );

  Future<void> open(
    WidgetTester tester,
    FakeApi api,
    String side, {
    Locale locale = const Locale('en'),
    Size size = const Size(400, 1400),
    ReadAloud? voice,
  }) => pumpRouted(
    tester,
    api: api,
    initial: '/work/$side/job-1',
    locale: locale,
    size: size,
    overrides: [if (voice != null) readAloudProvider.overrideWithValue(voice)],
  );

  test('amounts are read in Bangla digits too', () {
    expect(parseTaka('১,৫০০'), 1500);
    expect(parseTaka(' 1500 '), 1500);
    expect(parseTaka('৳ ৬০০'), 600);
    expect(parseTaka('ছয়শ'), isNull);
    expect(parseTaka(null), isNull);
  });

  test('an unknown state is left out instead of failing', () {
    expect(WorkCard.tryParse(_card('SOMETHING_NEW'), WorkSide.worker), isNull);
  });

  for (final (side, states) in [
    ('worker', _workerStates),
    ('customer', _customerStates),
  ]) {
    for (final state in states) {
      testWidgets('$side $state: whole sentences, one language, any size', (
        tester,
      ) async {
        await open(tester, workApi(state), side);
        final english = tester
            .widgetList<Text>(find.byType(Text))
            .map((text) => text.data ?? '')
            .join(' ');
        expect(english, isNot(matches(RegExp(r'[\u0980-\u09FF]'))));
        expect(find.byKey(const ValueKey('work-now')), findsOneWidget);

        tester.platformDispatcher.textScaleFactorTestValue = 2;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        await open(
          tester,
          workApi(state, {'daysPerWeek': 4, 'hoursPerDay': 2}),
          side,
          locale: const Locale('bn'),
          size: const Size(320, 700),
        );
        expect(tester.takeException(), isNull);
      });
    }
  }

  for (final (side, state, button, request) in [
    ('worker', 'ASKED', "I'll do it", '/assignments/asg-1/confirm'),
    ('worker', 'ASKED', 'Not this time', '/assignments/asg-1/decline'),
    ('worker', 'WAITING', 'Take it back', '/applications/app-1/withdraw'),
    ('worker', 'WORKING', 'Work done', '/assignments/asg-1/submit'),
    ('worker', 'SENT', 'Tapped by mistake', '/assignments/asg-1/resume'),
    (
      'customer',
      'ASKING',
      'Take the request back',
      '/assignments/asg-1/release',
    ),
    ('customer', 'NO_ANSWER', 'No longer needed', '/jobs/job-1/close'),
    ('customer', 'FINISH', "I'll pay later", '/assignments/asg-1/complete'),
    (
      'customer',
      'UNPAID',
      'I have paid',
      '/assignments/asg-1/payment/cash-paid',
    ),
  ]) {
    testWidgets('$side $state: "$button" is one tap', (tester) async {
      final api = workApi(state)..on('POST $request', FakeResponse.data({}));
      await open(tester, api, side);
      await tester.tap(find.text(button));
      await tester.pumpAndSettle();
      expect(api.called('POST $request'), hasLength(1));
      expect(find.byType(AlertDialog), findsNothing);
      const over = {'decline', 'withdraw', 'release', 'close'};
      if (over.contains(request.split('/').last)) {
        // Nothing is left to see: back to where they came from.
        expect(find.byKey(const ValueKey('work-now')), findsNothing);
      } else {
        // The page asks how it stands now.
        expect(api.called('GET /me/work').length, greaterThan(1));
      }
    });
  }

  testWidgets('done, paid and the stars go with one tap', (tester) async {
    final api = workApi('FINISH')
      ..on('POST /assignments/asg-1/complete', FakeResponse.data({}))
      ..on('POST /assignments/asg-1/payment/cash-paid', FakeResponse.data({}))
      ..on('POST /assignments/asg-1/reviews', FakeResponse.data({}));
    await open(tester, api, 'customer');
    await tester.tap(find.byKey(const ValueKey('work-star-4')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Done, I have paid'));
    await tester.pumpAndSettle();
    final review =
        api.called('POST /assignments/asg-1/reviews').single.data! as Map;
    expect(review['rating'], 4);
    expect(
      api.called('POST /assignments/asg-1/payment/cash-paid'),
      hasLength(1),
    );
  });

  testWidgets('no star, no review', (tester) async {
    final api = workApi('FINISH')
      ..on('POST /assignments/asg-1/complete', FakeResponse.data({}))
      ..on('POST /assignments/asg-1/payment/cash-paid', FakeResponse.data({}));
    await open(tester, api, 'customer');
    await tester.tap(find.text('Done, I have paid'));
    await tester.pumpAndSettle();
    expect(api.called('POST /assignments/asg-1/reviews'), isEmpty);
  });

  testWidgets('regular work is not ended by one careless tap', (tester) async {
    final api = workApi('WORKING', {'daysPerWeek': 4, 'hoursPerDay': 2})
      ..on('POST /assignments/asg-1/submit', FakeResponse.data({}));
    await open(tester, api, 'worker');
    await tester.tap(find.text('Work done'));
    await tester.pumpAndSettle();
    expect(find.text('Is all of it over?'), findsOneWidget);
    await tester.tap(find.text('No'));
    await tester.pumpAndSettle();
    expect(api.called('POST /assignments/asg-1/submit'), isEmpty);
  });

  testWidgets('leaving is free at first, and shows the cost later', (
    tester,
  ) async {
    final free = workApi('BOOKED', {'canRelease': true})
      ..on('POST /assignments/asg-1/release', FakeResponse.data({}));
    await open(tester, free, 'worker');
    await tester.tap(find.text("I can't go"));
    await tester.pumpAndSettle();
    await tester.tap(find.text("Yes, I can't go"));
    await tester.pumpAndSettle();
    expect(free.called('POST /assignments/asg-1/release'), hasLength(1));

    final late = workApi('BOOKED');
    await open(tester, late, 'worker');
    await tester.tap(find.text("I can't go"));
    await tester.pumpAndSettle();
    expect(late.called('POST /assignments/asg-1/cancel-preview'), hasLength(1));
  });

  testWidgets('the page can be listened to, where the phone has a voice', (
    tester,
  ) async {
    final voice = _Voice();
    await open(tester, workApi('ASKED'), 'worker', voice: voice);
    await tester.tap(find.byKey(const ValueKey('work-listen')));
    await tester.pumpAndSettle();
    expect(voice.said.single, contains('Rahima is asking you to do a job'));
    expect(voice.said.single, contains('1,500 taka'));
  });

  testWidgets('without a voice, listening is not offered', (tester) async {
    await open(tester, workApi('ASKED'), 'worker');
    expect(find.byKey(const ValueKey('work-listen')), findsNothing);
  });

  testWidgets('home spreads out only what waits for the person', (
    tester,
  ) async {
    final api = FakeApi()
      ..on(
        'GET /me/work',
        FakeResponse.data({
          'items': [
            _card('ASKED'),
            _card('WAITING', {'jobId': 'job-2'}),
            _card('UNPAID', {'jobId': 'job-3'}),
            _card('PAID', {'jobId': 'job-4'}),
          ],
        }),
      );
    await pumpRouted(
      tester,
      api: api,
      home: const Scaffold(
        body: SingleChildScrollView(
          child: MyWorkCards(side: WorkSide.worker, limit: 3),
        ),
      ),
    );
    expect(find.byKey(const ValueKey('work-job-1')), findsOneWidget);
    expect(find.byKey(const ValueKey('work-line-job-2')), findsOneWidget);
    expect(find.text('See all (4)'), findsOneWidget);
  });
}
