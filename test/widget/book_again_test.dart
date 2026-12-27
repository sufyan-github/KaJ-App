import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:kaaj/features/diary/presentation/diary_providers.dart';
import 'package:kaaj/features/home/presentation/screens/home_screen.dart';
import 'package:kaaj/features/jobs/domain/job_models.dart';
import 'package:kaaj/features/jobs/domain/past_worker.dart';
import 'package:kaaj/features/jobs/presentation/screens/book_again_screen.dart';
import 'package:kaaj/features/jobs/presentation/screens/jobs_screens.dart';
import 'package:kaaj/features/notifications/domain/app_notification.dart';
import 'package:kaaj/features/notifications/presentation/controllers/notifications_providers.dart';
import 'package:kaaj/features/onboarding/domain/onboarding_state.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

const _past = 'GET /me/past-workers';
const _slots = 'GET /workers/w1/availability/slots';
const _book = 'POST /workers/w1/booking-requests';
final _now = DateTime(2026, 12, 24, 10, 10);

Map<String, dynamic> _worker(
  String id, {
  String name = 'Karim Mia',
  String? price = '50000',
  int? minutes = 120,
}) => {
  'workerId': id,
  'displayName': name,
  'photoUrl': null,
  'lastJob': {
    'assignmentId': 'asg-$id',
    'title': 'Fix the kitchen tap',
    'categoryId': 'cat-1',
    'categoryIcon': 'tools',
    'skillId': 'skill-1',
    'location': {'id': 'area-1', 'nameBn': 'কাজলা', 'nameEn': 'Kazla'},
    'pricePoisha': price,
    'durationMinutes': minutes,
    'completedAt': '2026-12-12T09:00:00Z',
  },
};

FakeResponse _workers(List<Map<String, dynamic>> items) =>
    FakeResponse.data({'items': items});

FakeResponse _window(DateTime from, DateTime to) => FakeResponse.data({
  'slots': [
    {
      'startsAt': from.toUtc().toIso8601String(),
      'endsAt': to.toUtc().toIso8601String(),
    },
  ],
});

FakeApi _api({List<Map<String, dynamic>>? workers}) => FakeApi()
  ..on(_past, _workers(workers ?? [_worker('w1')]))
  ..on(_slots, _window(DateTime(2026, 12, 25, 9), DateTime(2026, 12, 25, 17)))
  ..on(_book, FakeResponse.data({'id': 'new', 'jobId': 'job-9'}));

Future<GoRouter> _pump(
  WidgetTester tester,
  FakeApi api,
  Widget home, {
  Locale locale = const Locale('en'),
  Size size = const Size(400, 1000),
}) => pumpRouted(
  tester,
  api: api,
  home: home,
  locale: locale,
  size: size,
  overrides: [
    meAs(KaajRole.customer),
    diaryClockProvider.overrideWithValue(() => _now),
    notificationsProvider.overrideWith(
      (ref) async => const NotificationInbox(items: [], unreadCount: 0),
    ),
  ],
);

/// The clock text has a narrow space before AM and PM.
Finder _time(String text) => find.ancestor(
  of: find.byWidgetPredicate(
    (widget) =>
        widget is Text && widget.data?.replaceAll('\u202f', ' ') == text,
  ),
  matching: find.byType(ChoiceChip),
);

void main() {
  group('start times', () {
    WorkerSlot window(DateTime from, DateTime to) =>
        WorkerSlot(startsAt: from, endsAt: to);
    List<DateTime> starts(DateTime from, DateTime to, int hours) =>
        visitStarts([window(from, to)], Duration(hours: hours), _now);

    test('are an hour apart and leave room for the whole visit', () {
      final day = DateTime(2026, 12, 25);
      expect(starts(DateTime(2026, 12, 25, 9), DateTime(2026, 12, 25, 13), 2), [
        for (final hour in [9, 10, 11])
          DateTime(day.year, day.month, day.day, hour),
      ]);
      expect(
        starts(DateTime(2026, 12, 25, 9), DateTime(2026, 12, 25, 10), 2),
        isEmpty,
      );
    });

    test('are never in the past', () {
      expect(
        starts(DateTime(2026, 12, 24, 8), DateTime(2026, 12, 24, 12), 1).first,
        DateTime(2026, 12, 24, 10, 30),
      );
    });

    test('an all-day booking last time becomes the longest visit offered', () {
      expect(visitHoursFor(const Duration(minutes: 90)), 2);
      expect(visitHoursFor(const Duration(hours: 14)), 8);
      expect(visitHoursFor(null), 1);
    });
  });

  group('home', () {
    testWidgets('a customer calls a past worker from the home', (tester) async {
      await _pump(
        tester,
        _api(
          workers: [
            _worker('w1'),
            for (final id in ['w2', 'w3', 'w4']) _worker(id, name: 'Name $id'),
          ],
        ),
        const HomeScreen(),
        size: const Size(400, 2400),
      );
      expect(find.text('Your workers'), findsOneWidget);
      expect(find.text('Call again'), findsOneWidget);
      expect(find.text('Name w4'), findsNothing);
      await tester.tap(find.byKey(const ValueKey('home-again-w1')));
      await tester.pumpAndSettle();
      expect(find.text('route:/workers/w1/again'), findsOneWidget);
    });

    testWidgets('shows nothing without past workers, or when it fails', (
      tester,
    ) async {
      await _pump(tester, _api(workers: []), const HomeScreen());
      expect(find.text('Your workers'), findsNothing);
      await _pump(tester, FakeApi(), const HomeScreen());
      expect(find.text('Your workers'), findsNothing);
    });
  });

  group('the form', () {
    const screen = BookAgainScreen(workerId: 'w1');

    testWidgets('needs only a time, and repeats the rest', (tester) async {
      final api = _api();
      await _pump(tester, api, screen);
      expect(find.text('Fix the kitchen tap'), findsOneWidget);
      expect(find.text('Kazla'), findsOneWidget);
      expect(find.text('৳500'), findsOneWidget);
      expect(find.text('Last price'), findsOneWidget);
      expect(find.text('2 hours'), findsOneWidget);
      await tester.tap(find.text('Send request'));
      await tester.pumpAndSettle();
      expect(api.called(_book), isEmpty);

      await tester.tap(_time('11:00 AM'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Send request'));
      await tester.pumpAndSettle();
      final body = api.called(_book).single.data! as Map;
      expect(body, {
        'title': 'Fix the kitchen tap',
        'description': 'The same work as last time, at a new time.',
        'categoryId': 'cat-1',
        'skillId': 'skill-1',
        'locationId': 'area-1',
        'startsAt': DateTime(2026, 12, 25, 11).toUtc().toIso8601String(),
        'endsAt': DateTime(2026, 12, 25, 13).toUtc().toIso8601String(),
        'offeredPricePoisha': '50000',
        'repeatOfAssignmentId': 'asg-w1',
      });
      // Its own page says whom we wait for.
      expect(find.text('Send request'), findsNothing);
      expect(api.called('GET /me/work'), isNotEmpty);
    });

    testWidgets('a longer visit clears a start that may not fit', (
      tester,
    ) async {
      await _pump(tester, _api(), screen);
      await tester.tap(_time('3:00 PM'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('again-hours')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('4 hours'));
      await tester.pumpAndSettle();
      expect(_time('3:00 PM'), findsNothing);
      expect(_time('1:00 PM'), findsOneWidget);
    });

    testWidgets('asks for a price when last time had none', (tester) async {
      final api = _api(workers: [_worker('w1', price: null)]);
      await _pump(tester, api, screen);
      expect(find.text('Set a price'), findsOneWidget);
      await tester.tap(_time('9:00 AM'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Send request'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(find.text('Enter a valid amount.'), findsOneWidget);
      await tester.enterText(find.byType(TextFormField), '650');
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(
        (api.called(_book).single.data! as Map)['offeredPricePoisha'],
        ('65000'),
      );
    });

    testWidgets('a refusal keeps the form and reads the times again', (
      tester,
    ) async {
      final api = FakeApi()
        ..on(_past, _workers([_worker('w1')]))
        ..on(
          _slots,
          _window(DateTime(2026, 12, 25, 9), DateTime(2026, 12, 25, 17)),
        );
      await _pump(tester, api, screen);
      await tester.tap(_time('9:00 AM'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Send request'));
      await tester.pumpAndSettle();
      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.text('Fix the kitchen tap'), findsOneWidget);
      expect(api.called(_slots), hasLength(2));
    });

    testWidgets('falls back to the ordinary booking for anybody else', (
      tester,
    ) async {
      await _pump(tester, _api(workers: []), screen);
      expect(find.byType(WorkerBookingScreen), findsOneWidget);
    });

    testWidgets('fits a small screen with large Bangla text', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = 1.8;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await _pump(
        tester,
        _api(),
        screen,
        locale: const Locale('bn'),
        size: const Size(320, 640),
      );
      expect(tester.takeException(), isNull);
    });
  });

  group('the worker', () {
    Map<String, dynamic> request({required bool repeat}) => {
      'id': 'asg-1',
      'title': 'Fix the kitchen tap',
      'status': 'PENDING_CONFIRMATION',
      'jobStatus': 'CONFIRMATION_PENDING',
      'description': 'The same work.',
      'locationName': 'Kazla',
      'isWorker': true,
      'isPoster': false,
      'isRepeatCustomer': repeat,
      'agreedPricePoisha': '50000',
      'timeline': <Object>[],
    };

    testWidgets('sees who is calling, for how much, and can say no', (
      tester,
    ) async {
      final api = FakeApi()
        ..on(
          'GET /assignments/asg-1',
          FakeResponse.data(request(repeat: true)),
        );
      const detail = AssignmentDetailScreen(assignmentId: 'asg-1');
      await _pump(tester, api, detail);
      expect(find.text('A past customer wants you again'), findsOneWidget);
      expect(find.text('৳500'), findsOneWidget);
      expect(find.text('Take the job'), findsOneWidget);
      expect(find.text('Not this time'), findsOneWidget);
    });

    testWidgets('a first request keeps the ordinary words', (tester) async {
      final api = FakeApi()
        ..on(
          'GET /assignments/asg-1',
          FakeResponse.data(request(repeat: false)),
        );
      const detail = AssignmentDetailScreen(assignmentId: 'asg-1');
      await _pump(tester, api, detail);
      expect(find.text('A past customer wants you again'), findsNothing);
      expect(find.text('Take the job'), findsNothing);
    });
  });
}
