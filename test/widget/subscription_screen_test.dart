import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/features/auth/presentation/controllers/auth_providers.dart';
import 'package:kaaj/features/billing/presentation/billing_providers.dart';
import 'package:kaaj/features/billing/presentation/billing_screens.dart';
import 'package:kaaj/features/billing/presentation/charge_notice_card.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

void main() {
  late FakeApi api;
  late List<Uri> launched;
  late bool launchResult;

  setUp(() {
    api = FakeApi()
      ..on('GET /subscriptions/me', FakeResponse.data(_overview()));
    launched = [];
    launchResult = true;
  });

  Future<void> pumpScreen(WidgetTester tester, {String locale = 'en'}) =>
      pumpRouted(
        tester,
        api: api,
        locale: Locale(locale),
        home: const SubscriptionScreen(),
        overrides: [
          authControllerProvider.overrideWith((ref) => signedInAuth()),
          externalUriLauncherProvider.overrideWithValue((uri) async {
            launched.add(uri);
            return launchResult;
          }),
        ],
      );

  Future<void> stopCharge(
    WidgetTester tester, {
    String label = 'Stop the charge',
  }) async {
    final stop = find.text(label);
    await tester.scrollUntilVisible(stop, 200);
    await tester.tap(stop);
    await tester.pumpAndSettle();
  }

  testWidgets('shows carrier status and exact daily price wording', (
    tester,
  ) async {
    await pumpScreen(tester);

    expect(find.text('Subscribed with your operator'), findsOneWidget);
    expect(find.text('৳2.78/day'), findsOneWidget);
    expect(find.textContaining('Expires:'), findsOneWidget);
    expect(
      find.text('The subscription plan is being set up. Contact support.'),
      findsNothing,
    );
  });

  testWidgets('shows the daily price wording in Bangla', (tester) async {
    await pumpScreen(tester, locale: 'bn');

    expect(find.text('৳২.৭৮/দিন'), findsOneWidget);
    expect(find.text('রোজ কাটে'), findsOneWidget);
    expect(find.text('অপারেটরে সাবস্ক্রিপশন চালু'), findsOneWidget);
  });

  testWidgets('no price text says that VAT comes on top', (tester) async {
    for (final locale in ['en', 'bn']) {
      await pumpScreen(tester, locale: locale);
      expect(find.textContaining('+ VAT'), findsNothing);
      expect(find.textContaining('+ ভ্যাট'), findsNothing);
      expect(
        find.text(locale == 'en' ? 'VAT included' : 'ভ্যাটসহ দাম'),
        findsOneWidget,
      );
    }
  });

  testWidgets('without a subscription the price stands beside the button', (
    tester,
  ) async {
    api.on(
      'GET /subscriptions/me',
      FakeResponse.data(
        _overview(status: 'CANCELLED', carrier: 'UNREGISTERED', access: false),
      ),
    );
    await pumpScreen(tester);

    expect(find.text('Subscription off'), findsOneWidget);
    expect(find.text('Stop the charge'), findsNothing);
    await tester.scrollUntilVisible(find.text('Turn on subscription'), 200);
    expect(find.text('৳2.78/day'), findsOneWidget);
    expect(find.text('Taken daily'), findsOneWidget);
  });

  testWidgets('one tap stops the charge and says so', (tester) async {
    api.on(
      'POST /subscriptions/cancel',
      FakeResponse.data(
        _overview(status: 'CANCELLED', carrier: 'UNREGISTERED', access: false),
      ),
    );
    await pumpScreen(tester);
    final loadsBefore = api.called('GET /subscriptions/me').length;

    await stopCharge(tester);

    expect(api.called('POST /subscriptions/cancel'), hasLength(1));
    expect(find.text('Charge stopped'), findsOneWidget);
    expect(find.text('No more charges'), findsOneWidget);
    expect(
      api.called('GET /subscriptions/me').length,
      greaterThan(loadsBefore),
    );
    expect(find.text('Cancel by SMS'), findsNothing);
  });

  testWidgets('after the stop, saying why is one tap and never needed', (
    tester,
  ) async {
    api
      ..on(
        'POST /subscriptions/cancel',
        FakeResponse.data(
          _overview(
            status: 'CANCELLED',
            carrier: 'UNREGISTERED',
            access: false,
          ),
        ),
      )
      // Even a server that does not know the question changes nothing.
      ..on(
        'POST /subscriptions/stop-reason',
        FakeResponse.error(404, 'NOT_FOUND'),
      );
    await pumpScreen(tester);
    await stopCharge(tester);

    expect(find.text('Why did you stop?'), findsOneWidget);
    expect(find.text("You don't have to say"), findsOneWidget);
    expect(api.called('POST /subscriptions/stop-reason'), isEmpty);

    final reason = find.text('It costs too much');
    await tester.ensureVisible(reason);
    await tester.tap(reason);
    await tester.pumpAndSettle();

    final sent = api.called('POST /subscriptions/stop-reason');
    expect(sent, hasLength(1));
    expect(sent.single.data, {'reason': 'TOO_COSTLY'});
    expect(find.text('Thank you for telling us'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'operator failure offers the SMS fallback with open and copy actions',
    (tester) async {
      final clipboard = <String>[];
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        (call) async {
          if (call.method == 'Clipboard.setData') {
            clipboard.add((call.arguments as Map)['text'] as String);
          }
          return null;
        },
      );
      addTearDown(
        () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          SystemChannels.platform,
          null,
        ),
      );
      api.on(
        'POST /subscriptions/cancel',
        FakeResponse.error(
          503,
          'OPERATOR_UNSUBSCRIBE_FAILED',
          details: [
            {'smsKeyword': 'STOP kaaj', 'shortCode': '21213'},
          ],
        ),
      );
      await pumpScreen(tester);

      await stopCharge(tester);

      expect(find.text('Cancel by SMS'), findsOneWidget);
      expect(find.text('STOP kaaj'), findsOneWidget);
      expect(find.text('21213'), findsOneWidget);
      expect(find.text('Charge stopped'), findsNothing);

      await tester.tap(find.text('Open SMS app'));
      await tester.pumpAndSettle();
      expect(launched.single.toString(), 'sms:21213?body=STOP%20kaaj');

      await tester.tap(find.text('Copy message'));
      await tester.pumpAndSettle();
      expect(clipboard, ['STOP kaaj']);
      expect(find.text('Message copied.'), findsOneWidget);
    },
  );

  testWidgets(
    'fallback uses overview instructions and survives a failed launch',
    (tester) async {
      launchResult = false;
      api
        ..on(
          'GET /subscriptions/me',
          FakeResponse.data(
            _overview(
              instructions: {'smsKeyword': 'STOP kaaj', 'shortCode': '16000'},
            ),
          ),
        )
        ..on(
          'POST /subscriptions/cancel',
          FakeResponse.error(503, 'OPERATOR_UNSUBSCRIBE_FAILED'),
        );
      await pumpScreen(tester);

      await stopCharge(tester);
      expect(find.text('16000'), findsOneWidget);
      await tester.tap(find.text('Open SMS app'));
      await tester.pumpAndSettle();

      expect(launched.single.toString(), 'sms:16000?body=STOP%20kaaj');
      expect(
        find.text(
          'The SMS app could not be opened. Copy the message and send it yourself.',
        ),
        findsOneWidget,
      );
    },
  );

  testWidgets('other cancel failures show localized copy, not the sheet', (
    tester,
  ) async {
    api.on(
      'POST /subscriptions/cancel',
      FakeResponse.error(409, 'SUBSCRIPTION_NOT_ACTIVE'),
    );
    await pumpScreen(tester, locale: 'bn');
    await stopCharge(tester, label: 'চার্জ বন্ধ করুন');

    expect(find.text('চার্জ বন্ধ হয়েছে'), findsNothing);
    expect(find.text('SMS দিয়ে বাতিল করুন'), findsNothing);
    expect(find.text('Request refused'), findsNothing);
    expect(find.byType(SnackBar), findsOneWidget);
  });

  testWidgets('returning to the app reloads the subscription status', (
    tester,
  ) async {
    await pumpScreen(tester);
    final loadsBefore = api.called('GET /subscriptions/me').length;
    api.on(
      'GET /subscriptions/me',
      FakeResponse.data(_overview(carrier: 'CHARGE_PENDING')),
    );

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await _settleReload(tester);

    expect(api.called('GET /subscriptions/me').length, loadsBefore + 1);
    expect(
      find.text(
        'Operator charge pending; access continues until the current period ends',
      ),
      findsOneWidget,
    );
  });

  testWidgets('opening the screen again reloads a cached status', (
    tester,
  ) async {
    await pumpRouted(
      tester,
      api: api,
      home: Consumer(
        builder: (context, ref, _) {
          ref.watch(subscriptionOverviewProvider);
          return Scaffold(
            body: TextButton(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => const SubscriptionScreen(),
                ),
              ),
              child: const Text('open'),
            ),
          );
        },
      ),
      overrides: [authControllerProvider.overrideWith((ref) => signedInAuth())],
    );
    expect(api.called('GET /subscriptions/me'), hasLength(1));

    await tester.tap(find.text('open'));
    await _settleReload(tester);

    expect(api.called('GET /subscriptions/me'), hasLength(2));
    expect(find.text('Subscribed with your operator'), findsOneWidget);
  });

  group('charge nobody used', () {
    Future<void> pumpHomeNotice(WidgetTester tester, {String locale = 'bn'}) =>
        pumpRouted(
          tester,
          api: api,
          locale: Locale(locale),
          home: const Scaffold(body: HomeChargeNotice()),
          overrides: [
            authControllerProvider.overrideWith((ref) => signedInAuth()),
          ],
        );

    testWidgets('says how long, the price, and offers both ways out', (
      tester,
    ) async {
      api.on(
        'GET /subscriptions/me',
        FakeResponse.data(_overview(daysAway: 9)),
      );
      await pumpHomeNotice(tester);

      expect(find.text('৯ দিন অ্যাপ খোলেননি'), findsOneWidget);
      expect(find.text('৳২.৭৮/দিন'), findsOneWidget);
      expect(find.text('৩০ দিন না খুললে নিজেই বন্ধ হবে'), findsOneWidget);
      expect(find.text('সাবস্ক্রিপশন অন রাখুন'), findsOneWidget);
      expect(find.text('চার্জ বন্ধ করুন'), findsOneWidget);
    });

    testWidgets('keeping it on answers the notice and changes no charge', (
      tester,
    ) async {
      api
        ..on('GET /subscriptions/me', FakeResponse.data(_overview(daysAway: 9)))
        ..onRequest('POST /subscriptions/charge-notice/seen', (_) {
          api.on('GET /subscriptions/me', FakeResponse.data(_overview()));
          return FakeResponse.data({});
        });
      await pumpHomeNotice(tester, locale: 'en');
      expect(find.text('9 days since you opened the app'), findsOneWidget);
      await tester.tap(find.text('Keep subscription on'));
      await tester.pumpAndSettle();

      expect(find.byKey(const ValueKey('charge-notice')), findsNothing);
      expect(api.called('POST /subscriptions/cancel'), isEmpty);
    });

    testWidgets('one tap on home stops the charge, though the card goes away', (
      tester,
    ) async {
      final off = _overview(
        status: 'CANCELLED',
        carrier: 'UNREGISTERED',
        access: false,
      );
      api
        ..on('GET /subscriptions/me', FakeResponse.data(_overview(daysAway: 9)))
        ..onRequest('POST /subscriptions/cancel', (_) {
          api.on('GET /subscriptions/me', FakeResponse.data(off));
          return FakeResponse.data(off);
        });
      await pumpHomeNotice(tester, locale: 'en');
      await tester.tap(find.text('Stop the charge'));
      await tester.pumpAndSettle();

      expect(find.text('Charge stopped'), findsOneWidget);
      expect(find.byKey(const ValueKey('charge-notice')), findsNothing);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });

    testWidgets('a carrier failure on home still offers the SMS way', (
      tester,
    ) async {
      api
        ..on('GET /subscriptions/me', FakeResponse.data(_overview(daysAway: 9)))
        ..on(
          'POST /subscriptions/cancel',
          FakeResponse.error(503, 'OPERATOR_UNSUBSCRIBE_FAILED'),
        );
      await pumpHomeNotice(tester, locale: 'en');
      await tester.tap(find.text('Stop the charge'));
      await tester.pumpAndSettle();
      expect(find.text('Cancel by SMS'), findsOneWidget);
      expect(find.text('Charge stopped'), findsNothing);
    });

    testWidgets('says that KAAJ stopped the charge itself', (tester) async {
      api.on(
        'GET /subscriptions/me',
        FakeResponse.data(
          _overview(
            status: 'CANCELLED',
            carrier: 'UNREGISTERED',
            access: false,
            stoppedAfter: 31,
          ),
        ),
      );
      await pumpScreen(tester, locale: 'bn');
      expect(find.text('৩১ দিন অ্যাপ খোলেননি'), findsOneWidget);
      expect(find.text('তাই চার্জ বন্ধ করে দিয়েছি'), findsOneWidget);
      expect(find.text('চার্জ বন্ধ করুন'), findsNothing);
    });

    testWidgets('the subscription page has one stop button, not two', (
      tester,
    ) async {
      api.on(
        'GET /subscriptions/me',
        FakeResponse.data(_overview(daysAway: 9)),
      );
      await pumpScreen(tester);
      expect(find.text('Stop the charge', skipOffstage: false), findsOneWidget);
    });

    testWidgets('home shows nothing without a notice, or when loading fails', (
      tester,
    ) async {
      await pumpHomeNotice(tester);
      expect(find.byKey(const ValueKey('charge-notice')), findsNothing);
      api.on('GET /subscriptions/me', FakeResponse.error(500, 'INTERNAL'));
      await pumpHomeNotice(tester);
      expect(find.byKey(const ValueKey('charge-notice')), findsNothing);
      expect(tester.takeException(), isNull);
    });
  });

  for (final (locale, message) in [
    ('en', 'The subscription plan is being set up. Contact support.'),
    (
      'bn',
      'সাবস্ক্রিপশন প্ল্যান প্রস্তুত করা হচ্ছে। সহায়তার সঙ্গে যোগাযোগ করুন।',
    ),
  ]) {
    testWidgets('explains a missing carrier plan in $locale', (tester) async {
      api.on(
        'GET /subscriptions/me',
        FakeResponse.data(_overview(planMissing: true)),
      );
      await pumpScreen(tester, locale: locale);

      expect(find.text(message), findsOneWidget);
    });
  }
}

/// A background reload keeps the old data on screen, so no spinner frames
/// keep pumpAndSettle busy while the fake request completes.
Future<void> _settleReload(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
  await tester.pumpAndSettle();
}

Map<String, dynamic> _plan() => {
  'id': 'plan-daily',
  'code': 'bdapps-daily',
  'nameEn': 'Daily subscription',
  'nameBn': 'দৈনিক সাবস্ক্রিপশন',
  'pricePoisha': '278',
  'currency': 'BDT',
  'durationDays': 1,
  'featureKeys': <String>[],
};

Map<String, dynamic> _overview({
  String status = 'ACTIVE',
  String? carrier = 'REGISTERED',
  bool access = true,
  bool planMissing = false,
  Map<String, dynamic>? instructions,
  int? daysAway,
  int? stoppedAfter,
}) => {
  'awayNotice': daysAway == null
      ? null
      : {'daysAway': daysAway, 'autoStopDays': 30},
  'autoStopped': stoppedAfter == null
      ? null
      : {'at': '2026-12-20T09:00:00.000Z', 'daysAway': stoppedAfter},
  'accessActive': access,
  'gateEnabled': true,
  'onlinePaymentsEnabled': false,
  'workerWithdrawalsEnabled': false,
  'operatorStatusRefreshFailed': false,
  'operatorPlanMissing': planMissing,
  'carrierStatus': carrier,
  'cancelInstructions':
      instructions ??
      {'smsKeyword': 'STOP kaaj', 'shortCode': '21213', 'inApp': true},
  'operator': {
    'status': 'VERIFIED',
    'operator': {'code': 'ROBI', 'nameEn': 'Robi', 'nameBn': 'রবি'},
  },
  'current': {
    'id': 'subscription-id',
    'status': status,
    'plan': _plan(),
    'startsAt': '2026-11-10T09:00:00.000Z',
    'expiresAt': '2026-11-12T09:00:00.000Z',
    'payment': {'status': 'PAID', 'method': 'OPERATOR_BILLING'},
  },
  'plans': [_plan()],
  'operators': [
    {'code': 'ROBI', 'nameEn': 'Robi', 'nameBn': 'রবি'},
  ],
};
