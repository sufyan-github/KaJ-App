import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:kaaj/core/formatting/money.dart';
import 'package:kaaj/core/routing/app_router.dart';
import 'package:kaaj/features/auth/presentation/controllers/auth_providers.dart';
import 'package:kaaj/features/billing/presentation/billing_providers.dart';
import 'package:kaaj/features/diary/data/diary_repository.dart';
import 'package:kaaj/features/diary/data/diary_store.dart';
import 'package:kaaj/features/diary/domain/diary_models.dart';
import 'package:kaaj/features/diary/presentation/diary_providers.dart';
import 'package:kaaj/features/diary/presentation/diary_screen.dart';
import 'package:kaaj/features/diary/presentation/diary_share_sheet.dart';
import 'package:kaaj/features/diary/presentation/diary_statement.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

const _list = 'GET /me/work-diary';

Map<String, dynamic> _item(
  String id, {
  String title = 'Fan repair',
  String day = '2026-12-24',
  int amount = 40000,
  int? received,
  String source = 'SELF',
}) => {
  'id': id,
  'source': source,
  'title': title,
  'workDate': day,
  'amountPoisha': '$amount',
  'receivedPoisha': '${received ?? amount}',
  'expensePoisha': '0',
  'minutesWorked': 0,
  'overtimeMinutes': 0,
  'assignmentId': source == 'KAAJ' ? 'assignment-1' : null,
};

Map<String, dynamic> _month(List<Map<String, dynamic>> items) => {
  'month': '2026-12',
  'items': items,
  'previousMonth': {'month': '2026-11', 'amountPoisha': '20000'},
};

DiaryEntry _entry(String id) => DiaryEntry(
  id: id,
  title: 'Shop wiring',
  workDate: DateTime(2026, 12, 24),
  amount: const Money(90000),
  received: const Money(30000),
);

/// No connection at all until [online] is set.
class _Offline extends Interceptor {
  bool online = false;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    if (online) return handler.next(options);
    handler.reject(
      DioException(
        requestOptions: options,
        type: DioExceptionType.connectionError,
      ),
    );
  }
}

void main() {
  setUpAll(() async {
    await initializeDateFormatting('bn_BD');
    await initializeDateFormatting('en');
  });

  group('without a connection', () {
    late FakeApi api;
    late _Offline network;
    late DiaryRepository diary;
    late MemoryDiaryStore store;
    final december = DateTime(2026, 12);

    setUp(() {
      api = FakeApi()
        ..on(_list, FakeResponse.data(_month([_item('a')])))
        ..on('PUT /me/work-diary/new', FakeResponse.data(<String, dynamic>{}))
        ..on('DELETE /me/work-diary/a', const FakeResponse(204));
      network = _Offline();
      store = MemoryDiaryStore();
      diary = DiaryRepository(api.dio()..interceptors.add(network), store);
    });

    test('keeps a write, shows it, and sends it once when back', () async {
      expect(await diary.save(_entry('new')), isFalse);
      final offline = await diary.month(december);
      expect(offline.isOffline, isTrue);
      expect(offline.entries.single.isPending, isTrue);
      expect(offline.due, const Money(60000));

      network.online = true;
      final online = await diary.month(december);
      expect(online.isOffline, isFalse);
      expect(api.called('PUT /me/work-diary/new'), hasLength(1));
      expect(store.readOutbox(), isEmpty);
      await diary.month(december);
      expect(api.called('PUT /me/work-diary/new'), hasLength(1));
    });

    test('shows the last known month and hides what was removed', () async {
      network.online = true;
      expect((await diary.month(december)).entries, hasLength(1));
      network.online = false;
      expect((await diary.month(december)).entries.single.id, 'a');
      expect(await diary.delete('a'), isFalse);
      expect((await diary.month(december)).entries, isEmpty);
      network.online = true;
      await diary.month(december);
      expect(api.called('DELETE /me/work-diary/a'), hasLength(1));
    });

    test('a refused write is reported and not kept', () async {
      network.online = true;
      api.on(
        'PUT /me/work-diary/new',
        FakeResponse.error(403, 'SUBSCRIPTION_REQUIRED'),
      );
      await expectLater(diary.save(_entry('new')), throwsA(anything));
      expect(store.readOutbox(), isEmpty);
    });

    test('a waiting entry the server refuses stays visible', () async {
      await diary.save(_entry('new'));
      network.online = true;
      api.on(
        'PUT /me/work-diary/new',
        FakeResponse.error(403, 'SUBSCRIPTION_REQUIRED'),
      );
      final month = await diary.month(december);
      expect(month.entries.where((entry) => entry.isPending), hasLength(1));
    });
  });

  group('screen', () {
    late FakeApi api;
    late List<Uri> launched;
    late List<({Uint8List bytes, String name, String mimeType})> shared;

    setUp(() {
      launched = [];
      shared = [];
      api = FakeApi()
        ..on(
          _list,
          FakeResponse.data(
            _month([
              _item('a', received: 10000),
              _item(
                'b',
                title: 'Meter board',
                day: '2026-12-20',
                source: 'KAAJ',
              ),
            ]),
          ),
        );
    });

    Future<void> pump(
      WidgetTester tester, {
      String locale = 'en',
      bool subscribed = true,
      Size size = const Size(400, 1400),
    }) => pumpRouted(
      tester,
      api: api,
      size: size,
      locale: Locale(locale),
      home: const DiaryScreen(),
      overrides: [
        authControllerProvider.overrideWith((ref) {
          final auth = signedInAuth();
          if (!subscribed) {
            auth.resolveAccess(allowed: false, needsPassword: false);
          }
          return auth;
        }),
        diaryStoreProvider.overrideWithValue(MemoryDiaryStore()),
        diaryClockProvider.overrideWithValue(() => DateTime(2026, 12, 24, 9)),
        fileSharerProvider.overrideWithValue((bytes, name, mimeType) async {
          shared.add((bytes: bytes, name: name, mimeType: mimeType));
        }),
        externalUriLauncherProvider.overrideWithValue((uri) async {
          launched.add(uri);
          return true;
        }),
      ],
    );

    testWidgets('adds the month up and marks confirmed work', (tester) async {
      await pump(tester);
      expect(find.text('December 2026'), findsNWidgets(2));
      expect(find.text('৳800'), findsWidgets);
      expect(find.text('Owed ৳300'), findsOneWidget);
      expect(find.text('Confirmed in KAAJ'), findsOneWidget);
      expect(find.text('November 2026'), findsOneWidget);
      expect(find.text('৳200'), findsOneWidget);
    });

    testWidgets('writes an entry, with Bangla digits and part payment', (
      tester,
    ) async {
      api.onRequest(_list, (_) => FakeResponse.data(_month([])));
      await pump(tester, locale: 'bn');
      await tester.tap(find.byType(FloatingActionButton));
      await tester.pumpAndSettle();

      await tester.tap(find.text('খাতায় তুলুন'));
      await tester.pumpAndSettle();
      expect(find.text('কাজের নাম লিখুন'), findsOneWidget);
      expect(find.text('টাকার অঙ্ক লিখুন'), findsOneWidget);

      await tester.enterText(
        find.byKey(const ValueKey('diary-title')),
        'ফ্যান',
      );
      await tester.enterText(find.byKey(const ValueKey('diary-amount')), '৫০০');
      await tester.enterText(
        find.byKey(const ValueKey('diary-received')),
        '600',
      );
      await tester.tap(find.text('খাতায় তুলুন'));
      await tester.pumpAndSettle();
      expect(find.text('মোটের চেয়ে বেশি হতে পারে না'), findsOneWidget);

      await tester.enterText(
        find.byKey(const ValueKey('diary-received')),
        '200',
      );
      await tester.tap(find.text('খাতায় তুলুন'));
      await tester.pumpAndSettle();
      final sent = api.requests.singleWhere(
        (request) => request.method == 'PUT',
      );
      expect(sent.path, startsWith('/me/work-diary/'));
      expect(sent.data, {
        'workDate': '2026-12-24',
        'title': 'ফ্যান',
        'amountPoisha': 50000,
        'receivedPoisha': 20000,
        'expensePoisha': 0,
        'minutesWorked': 0,
        'overtimeMinutes': 0,
      });
    });

    testWidgets('one tap records that the rest was paid', (tester) async {
      api.on('PUT /me/work-diary/a', FakeResponse.data(<String, dynamic>{}));
      await pump(tester);
      await tester.tap(find.text('Paid in full'));
      await tester.pumpAndSettle();
      final sent = api.called('PUT /me/work-diary/a').single.data as Map;
      expect(sent['receivedPoisha'], 40000);
    });

    testWidgets('a removed entry can be brought back', (tester) async {
      api
        ..on('DELETE /me/work-diary/a', const FakeResponse(204))
        ..on('PUT /me/work-diary/a', FakeResponse.data(<String, dynamic>{}));
      await pump(tester);
      await tester.tap(find.text('Fan repair'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Delete'));
      await tester.pumpAndSettle();
      expect(api.called('DELETE /me/work-diary/a'), hasLength(1));
      await tester.tap(find.text('Undo'));
      await tester.pumpAndSettle();
      expect(api.called('PUT /me/work-diary/a'), hasLength(1));
    });

    testWidgets('the calendar opens a day', (tester) async {
      await pump(tester);
      await tester.tap(find.text('Calendar'));
      await tester.pumpAndSettle();
      expect(find.text('Fan repair'), findsNothing);
      await tester.tap(find.text('20'));
      await tester.pumpAndSettle();
      expect(find.text('Meter board'), findsOneWidget);
      expect(find.text('Fan repair'), findsNothing);
      await tester.tap(find.text('21'));
      await tester.pumpAndSettle();
      expect(find.text('Nothing written on this day'), findsOneWidget);
    });

    testWidgets('a reminder is only drafted, the person sends it', (
      tester,
    ) async {
      await pump(tester);
      await tester.tap(find.text('Remind'));
      await tester.pumpAndSettle();
      expect(find.textContaining('৳300 is still due'), findsOneWidget);
      expect(launched, isEmpty);
      await tester.tap(find.text('Send on WhatsApp'));
      await tester.pumpAndSettle();
      expect(launched.single.host, 'wa.me');
      expect(launched.single.queryParameters['text'], contains('Fan repair'));
    });

    testWidgets('without a subscription it can be read, not written', (
      tester,
    ) async {
      await pump(tester, subscribed: false);
      expect(find.text('Fan repair'), findsOneWidget);
      expect(find.byType(FloatingActionButton), findsNothing);
      expect(find.text('Paid in full'), findsNothing);
      expect(
        find.text('Reading is always free. Turn on the subscription to write.'),
        findsOneWidget,
      );
    });

    /// Drawing the files is real work that the test clock would stop.
    Future<void> tapAndWait(WidgetTester tester, String label) async {
      final before = shared.length;
      await tester.runAsync(() async {
        await tester.tap(find.text(label));
        for (var i = 0; i < 200 && shared.length == before; i++) {
          await Future<void>.delayed(const Duration(milliseconds: 25));
        }
      });
      await tester.pumpAndSettle();
    }

    testWidgets('shares the month as a picture and as a PDF', (tester) async {
      await pump(tester);
      await tester.tap(find.byTooltip('Share this month'));
      await tester.pumpAndSettle();
      expect(shared, isEmpty);

      await tapAndWait(tester, 'Share as picture');
      expect(shared.last.name, 'kaaj-diary-2026-12.png');
      expect(shared.last.mimeType, 'image/png');
      expect(shared.last.bytes.sublist(1, 4), 'PNG'.codeUnits);

      await tapAndWait(tester, 'Full list as PDF');
      expect(shared.last.name, 'kaaj-diary-2026-12.pdf');
      expect(shared.last.bytes.sublist(0, 5), '%PDF-'.codeUnits);
      expect(tester.takeException(), isNull);
    });

    testWidgets('an empty month has nothing to share', (tester) async {
      api.on(_list, FakeResponse.data(_month([])));
      await pump(tester);
      expect(find.byTooltip('Share this month'), findsNothing);
    });

    testWidgets('a long month runs over several pages, all rows kept', (
      tester,
    ) async {
      late DiaryStatement statement;
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) {
              statement = DiaryStatement(
                context,
                month: DateTime(2026, 12),
                data: DiaryMonth(
                  entries: [for (var i = 0; i < 40; i++) _entry('$i')],
                ),
              );
              return const SizedBox();
            },
          ),
        ),
      );
      expect(statement.rows, hasLength(40));
      // 16 on the first page, 22 on the second, 2 on the last.
      expect(statement.pages(), hasLength(3));
    });

    testWidgets('fits a small phone with very large text', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pump(tester, locale: 'bn', size: const Size(320, 700));
      await tester.tap(find.byType(FloatingActionButton));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  });

  test('the diary route stays open without a subscription', () {
    expect(isFreeRoute(AppRoutes.workDiary, const {}), isTrue);
    expect(isFreeRoute(AppRoutes.assignments, const {}), isFalse);
  });
}
