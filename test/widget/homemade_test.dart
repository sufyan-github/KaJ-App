import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:kaaj/core/formatting/money.dart';
import 'package:kaaj/core/routing/app_router.dart';
import 'package:kaaj/features/auth/presentation/controllers/auth_controller.dart';
import 'package:kaaj/features/homemade/domain/homemade_models.dart';
import 'package:kaaj/features/homemade/homemade_routes.dart';
import 'package:kaaj/features/homemade/presentation/homemade_providers.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

Map<String, dynamic> product({
  String ordering = 'OPEN',
  Map<String, dynamic> extra = const {},
}) => {
  'id': 'p1',
  'title': 'Hand-stitched quilt',
  'kind': {'id': 'k1', 'nameBn': 'সেলাই', 'nameEn': 'Sewing', 'icon': 'sewing'},
  'area': {'id': 'a1', 'nameBn': 'পবা', 'nameEn': 'Paba'},
  'pricePoisha': '180000',
  'unit': 'পিস',
  'daysNeeded': 5,
  'monthlyCapacity': 4,
  'leftThisMonth': 3,
  'canPickup': true,
  'canDeliver': true,
  'womenBuyersOnly': false,
  'isPaused': false,
  'photos': <Object>[],
  'seller': {
    'name': 'Rahima B.',
    'isVerified': true,
    'rating': {'average': '4.8', 'count': 6},
  },
  'description': 'Two layers of soft cloth.',
  'questions': [
    {
      'id': 'size',
      'labelBn': 'কোন সাইজ?',
      'labelEn': 'Which size?',
      'type': 'CHOICE',
      'options': ['ছোট', 'বড়'],
      'required': true,
    },
  ],
  'ordering': ordering,
  'reviews': <Object>[],
  ...extra,
};

Map<String, dynamic> order(
  String status,
  List<String> actions, {
  String side = 'BUYER',
  Map<String, dynamic> extra = const {},
}) => {
  'id': 'o1',
  'number': 1042,
  'side': side,
  'status': status,
  'actions': actions,
  'product': {
    'id': 'p1',
    'title': 'Hand-stitched quilt',
    'icon': 'sewing',
    'area': {'id': 'a1', 'nameBn': 'পবা', 'nameEn': 'Paba'},
    'photoUrl': null,
  },
  'person': {'id': 'u2', 'name': 'Salma A.', 'isVerified': false},
  'quantity': 2,
  'unit': 'পিস',
  'unitPricePoisha': '180000',
  'neededBy': '2027-01-20',
  'wishes': 'Red and green',
  'answers': [
    {'labelBn': 'কোন সাইজ?', 'labelEn': 'Which size?', 'value': 'বড়'},
  ],
  'photos': <Object>[],
  'fulfilment': 'PICKUP',
  'offer': null,
  'conversationId': null,
  'closed': null,
  'review': null,
  ...extra,
};

const _offer = {
  'offer': {'totalPoisha': '380000', 'readyBy': '2027-01-18', 'note': null},
  'conversationId': 'c1',
};
final _kinds = FakeResponse.data({
  'items': [
    {
      'id': 'k1',
      'nameBn': 'সেলাই',
      'nameEn': 'Sewing',
      'icon': 'sewing',
      'units': ['পিস', 'সেট'],
    },
  ],
});
final _photo = Uint8List.fromList(const [
  0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 0x49, 0x48, //
  0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1F, 0x15, 0xC4, 0x89, //
  0, 0, 0, 0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0, 1, 0, 0, 5, 0, //
  1, 0x0D, 0x0A, 0x2D, 0xB4, 0, 0, 0, 0, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, //
  0x60, 0x82,
]);

Future<GoRouter> pump(
  WidgetTester tester,
  FakeApi api,
  String at, {
  Locale locale = const Locale('en'),
  Size size = const Size(400, 2200),
}) => pumpRouted(
  tester,
  api: api..on('GET /browse/homemade/kinds', _kinds),
  initial: at,
  size: size,
  locale: locale,
  extraRoutes: homemadeRoutes(),
  overrides: [
    homemadePhotoPickerProvider.overrideWithValue((_) async => [_photo]),
    homemadePhotoUploaderProvider.overrideWithValue((_) async => 'doc-1'),
  ],
);

Map<String, dynamic> sent(FakeApi api, String route) =>
    Map<String, dynamic>.from(api.called(route).single.data! as Map);

void main() {
  test('the least to ask covers the costs and the hours', () {
    final fair = fairPrice(
      materialsTaka: 600,
      hours: 20,
      hourlyTaka: 50,
      otherTaka: 100,
    );
    expect(fair.price, const Money(170000));
    expect(fair.earning, const Money(100000));
  });

  test("a guest's link and a member's link lead to the same product", () {
    expect(guestPage('/homemade/products/p1'), '/browse/homemade/p1');
    expect(guestPage('/browse/homemade/p1'), '/browse/homemade/p1');
    expect(guestPage('/homemade'), '/browse/homemade');
    expect(guestPage('/homemade/products/p1/order'), isNull);
    expect(guestPage('/homemade/orders/o1'), isNull);
    expect(guestPage('/jobs/j1'), isNull);
  });

  test('a shared link opens the product for someone without an account', () {
    const guest = AuthState(status: AuthStatus.unauthenticated);
    String? opened(String at, String? link) =>
        sharedPageForGuest(guest, at, link);
    expect(opened('/', '/homemade/products/p1'), '/browse/homemade/p1');
    expect(opened('/welcome', '/browse/homemade/p1'), '/browse/homemade/p1');
    expect(opened('/welcome', null), isNull);
    expect(opened('/welcome', '/jobs/j1'), isNull);
    expect(opened('/browse', '/browse/homemade/p1'), isNull);
    expect(authRedirect(guest, '/browse/homemade/p1'), isNull);
    expect(authRedirect(guest, '/homemade/products/p1'), '/browse/homemade/p1');
    expect(
      sharedPageForGuest(
        const AuthState(status: AuthStatus.authenticated),
        '/',
        '/browse/homemade/p1',
      ),
      isNull,
    );
  });

  testWidgets('a buyer looks, answers the question and sends an order', (
    tester,
  ) async {
    final api = FakeApi()
      ..on(
        'GET /homemade/products',
        FakeResponse.data({
          'items': [product()],
        }),
      )
      ..on('GET /homemade/products/p1', FakeResponse.data(product()))
      ..on(
        'POST /homemade/products/p1/orders',
        FakeResponse.data(order('REQUESTED', ['CANCEL'])),
      )
      ..on(
        'GET /homemade/orders/o1',
        FakeResponse.data(order('REQUESTED', ['CANCEL'])),
      );
    await pump(tester, api, '/homemade');
    await tester.tap(find.byKey(const ValueKey('homemade-p1')));
    await tester.pumpAndSettle();
    expect(find.text('৳1,800 /piece'), findsOneWidget);
    expect(find.text('3 piece'), findsOneWidget);
    expect(find.text('★ 4.8 (6)'), findsOneWidget);

    await tester.tap(find.text('Order'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('quantity-more')));
    await tester.pumpAndSettle();
    expect(find.text('About ৳3,600. You pay nothing now.'), findsOneWidget);

    // The question has to be answered first.
    await tester.tap(find.text('Send order'));
    await tester.pumpAndSettle();
    expect(find.text('This needs an answer'), findsOneWidget);
    expect(api.called('POST /homemade/products/p1/orders'), isEmpty);

    await tester.tap(find.text('Large'));
    await tester.tap(find.byKey(const ValueKey('photo-add')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('choice-true')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Send order'));
    await tester.pumpAndSettle();
    expect(sent(api, 'POST /homemade/products/p1/orders'), {
      'quantity': 2,
      'neededBy': isA<String>(),
      'answers': {'size': 'বড়'},
      'fulfilment': 'DELIVERY',
      'photoIds': ['doc-1'],
    });
    expect(find.text('Order 1042'), findsOneWidget);
    expect(find.text('Waiting for the seller to answer'), findsOneWidget);
  });

  for (final (ordering, note, button) in const [
    (
      'WOMEN_ONLY',
      'This shop only takes orders from women',
      'See similar products',
    ),
    ('IDENTITY_REQUIRED', 'Verify your identity once', 'Verify your identity'),
  ]) {
    testWidgets('$ordering is said before anything is filled in', (
      tester,
    ) async {
      final api = FakeApi()
        ..on(
          'GET /homemade/products/p1',
          FakeResponse.data(
            product(ordering: ordering, extra: const {'womenBuyersOnly': true}),
          ),
        );
      await pump(tester, api, '/homemade/products/p1');
      expect(find.text(note), findsOneWidget);
      expect(find.text(button), findsOneWidget);
      expect(find.text('Order'), findsNothing);
    });
  }

  testWidgets('the buyer agrees to exactly the price on the screen', (
    tester,
  ) async {
    final api = FakeApi()
      ..on(
        'GET /homemade/orders/o1',
        FakeResponse.data(order('OFFERED', ['AGREE', 'CANCEL'], extra: _offer)),
      )
      ..on(
        'POST /homemade/orders/o1/agree',
        FakeResponse.error(409, 'HOMEMADE_OFFER_CHANGED'),
      );
    await pump(tester, api, '/homemade/orders/o1');
    expect(find.text('৳3,800'), findsOneWidget);
    expect(find.byKey(const ValueKey('order-chat')), findsOneWidget);
    await tester.tap(find.text('I agree'));
    await tester.pumpAndSettle();
    expect(sent(api, 'POST /homemade/orders/o1/agree'), {
      'totalPoisha': '380000',
      'readyBy': '2027-01-18',
    });
    expect(
      find.text('The seller changed the offer. Look at it again.'),
      findsOneWidget,
    );
    // The page shows the offer as it is now.
    expect(api.called('GET /homemade/orders/o1'), hasLength(2));
  });

  testWidgets('the seller answers with a price and a day', (tester) async {
    final asked = order('REQUESTED', ['OFFER', 'DECLINE'], side: 'SELLER');
    final api = FakeApi()
      ..on('GET /homemade/orders/o1', FakeResponse.data(asked))
      ..on(
        'POST /homemade/orders/o1/offer',
        FakeResponse.data(
          order('OFFERED', ['OFFER', 'CANCEL'], side: 'SELLER', extra: _offer),
        ),
      );
    await pump(tester, api, '/homemade/orders/o1');
    expect(find.text('Red and green'), findsOneWidget);
    expect(find.byKey(const ValueKey('order-chat')), findsNothing);
    await tester.tap(find.text('Yes, here is my price'));
    await tester.pumpAndSettle();
    // Starts from quantity times price.
    await tester.enterText(find.widgetWithText(TextFormField, '3600'), '3800');
    await tester.tap(find.text('Send to the buyer'));
    await tester.pumpAndSettle();
    expect(sent(api, 'POST /homemade/orders/o1/offer'), {
      'totalPoisha': '380000',
      'readyBy': '2027-01-20',
    });
  });

  testWidgets('receiving asks once more; then it can be reviewed', (
    tester,
  ) async {
    final api = FakeApi()
      ..on(
        'GET /homemade/orders/o1',
        FakeResponse.data(
          order('READY', ['RECEIVED', 'CANCEL'], extra: _offer),
        ),
      )
      ..on(
        'POST /homemade/orders/o1/received',
        FakeResponse.data(order('RECEIVED', ['REVIEW'], extra: _offer)),
      )
      ..on(
        'POST /homemade/orders/o1/review',
        FakeResponse.data(order('RECEIVED', [], extra: _offer)),
      );
    await pump(tester, api, '/homemade/orders/o1');
    await tester.tap(find.text('I have it'));
    await tester.pumpAndSettle();
    expect(api.called('POST /homemade/orders/o1/received'), isEmpty);
    api.on(
      'GET /homemade/orders/o1',
      FakeResponse.data(order('RECEIVED', ['REVIEW'], extra: _offer)),
    );
    await tester.tap(find.byKey(const ValueKey('received-confirm')));
    await tester.pumpAndSettle();
    expect(api.called('POST /homemade/orders/o1/received'), hasLength(1));

    await tester.tap(find.byKey(const ValueKey('star-4')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Leave a review'));
    await tester.pumpAndSettle();
    expect(sent(api, 'POST /homemade/orders/o1/review'), {'rating': 4});
  });

  testWidgets('a cancelled order shows the reason and no steps', (
    tester,
  ) async {
    final api = FakeApi()
      ..on(
        'GET /homemade/orders/o1',
        FakeResponse.data(
          order(
            'CANCELLED',
            [],
            extra: const {
              'closed': {'by': 'THEM', 'reason': 'No cloth now'},
            },
          ),
        ),
      );
    await pump(tester, api, '/homemade/orders/o1');
    expect(find.byKey(const ValueKey('order-closed')), findsOneWidget);
    expect(find.text('No cloth now'), findsOneWidget);
    expect(find.byKey(const ValueKey('order-out')), findsNothing);
  });

  Map<String, dynamic> shop([List<Object> products = const []]) => {
    'about': null,
    'womenBuyersOnly': false,
    'pausedUntil': null,
    'earnedThisMonthPoisha': '420000',
    'toAnswer': 1,
    'inProgress': 2,
    'finishedOrders': products.isEmpty ? 0 : 5,
    'rating': null,
    'products': products,
  };

  testWidgets('a first product: photo, kind, and a price worked out', (
    tester,
  ) async {
    final api = FakeApi()
      ..on('GET /homemade/shop', FakeResponse.data(shop()))
      ..on('POST /homemade/products', FakeResponse.data(product()));
    await pump(tester, api, '/homemade/shop');
    await tester.tap(find.text('Add my first product'));
    await tester.pumpAndSettle();

    await tester.enterText(
      find.widgetWithText(TextFormField, 'Name of the product'),
      'Baby quilt',
    );
    await tester.tap(find.byKey(const ValueKey('product-kind')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sewing').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('price-helper')));
    await tester.pumpAndSettle();
    for (final (label, value) in const [
      ('Cloth, thread, spices (taka)', '600'),
      ('Hours it takes', '20'),
      ('Taka you want per hour', '50'),
      ('Packing and travel (taka)', '100'),
    ]) {
      await tester.enterText(find.widgetWithText(TextFormField, label), value);
    }
    await tester.pumpAndSettle();
    expect(find.text('৳1,700'), findsOneWidget);
    expect(find.text('৳1,000 of it is yours'), findsOneWidget);
    await tester.tap(find.text('Use this price'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.widgetWithText(TextFormField, 'Days to make it'),
      '5',
    );

    await tester.tap(find.text('Put it in my shop'));
    await tester.pumpAndSettle();
    expect(find.text('Add at least one photo.'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('photo-add')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Put it in my shop'));
    await tester.pumpAndSettle();
    expect(sent(api, 'POST /homemade/products'), {
      'kindId': 'k1',
      'title': 'Baby quilt',
      'description': '',
      'pricePoisha': '170000',
      'unit': 'পিস',
      'daysNeeded': 5,
      'monthlyCapacity': null,
      'canPickup': true,
      'canDeliver': false,
      'photoIds': ['doc-1'],
    });
    expect(find.text('My shop'), findsOneWidget);
  });

  testWidgets('the shop shows what to do, and can be for women buyers', (
    tester,
  ) async {
    final api = FakeApi()
      ..on('GET /homemade/shop', FakeResponse.data(shop([product()])))
      ..on('PUT /homemade/shop', FakeResponse.data(shop([product()])));
    await pump(tester, api, '/homemade/shop');
    expect(find.text('৳4,200'), findsOneWidget);
    expect(find.text('3 piece left this month'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('shop-settings')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('shop-women-only')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(sent(api, 'PUT /homemade/shop'), {
      'about': '',
      'womenBuyersOnly': true,
      'pausedUntil': null,
    });
  });

  for (final (name, at) in const [
    ('list', '/homemade'),
    ('product', '/homemade/products/p1'),
    ('order form', '/homemade/products/p1/order'),
    ('order', '/homemade/orders/o1'),
    ('orders', '/homemade/orders?side=selling'),
    ('shop', '/homemade/shop'),
    ('product form', '/homemade/shop/p1'),
    ('guest product', '/browse/homemade/p1'),
  ]) {
    testWidgets('the $name page fits a small phone with large Bangla text', (
      tester,
    ) async {
      tester.platformDispatcher.textScaleFactorTestValue = 2;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      final shown = product(extra: const {'womenBuyersOnly': true});
      final one = order('OFFERED', ['AGREE', 'CANCEL'], extra: _offer);
      final api = FakeApi()
        ..on(
          'GET /homemade/products',
          FakeResponse.data({
            'items': [shown],
          }),
        )
        ..on('GET /homemade/products/p1', FakeResponse.data(shown))
        ..on('GET /browse/homemade/p1', FakeResponse.data(shown))
        ..on('GET /homemade/orders/o1', FakeResponse.data(one))
        ..on(
          'GET /homemade/orders',
          FakeResponse.data({
            'items': [one],
          }),
        )
        ..on('GET /homemade/shop', FakeResponse.data(shop([shown])));
      await pump(
        tester,
        api,
        at,
        locale: const Locale('bn'),
        size: const Size(320, 640),
      );
      expect(tester.takeException(), isNull);
      final list = find.byType(ListView).last;
      for (var i = 0; i < 6; i++) {
        await tester.drag(list, const Offset(0, -400));
        await tester.pump();
        expect(tester.takeException(), isNull);
      }
    });
  }

  group('an advance through KAAJ', () {
    const payTo = {
      'advance': {'amountPoisha': '38000', 'feePoisha': '500'},
      'restPoisha': '342000',
      'payTo': {'bkashNumber': '01700000000', 'reference': 'KJ1042'},
      ..._offer,
    };
    Map<String, dynamic> payment(
      String status, {
      String kind = 'ADVANCE',
      String? reason,
      String? sent,
    }) => {
      'id': 'pay-$kind',
      'kind': kind,
      'status': status,
      'amountPoisha': '38000',
      'trxId': 'TESTTRX001',
      'senderNumber': '01800000001',
      'rejectReason': reason,
      'sentReference': sent,
    };
    FakeApi serving(
      String status,
      List<String> actions, {
      String side = 'BUYER',
      Map<String, dynamic> extra = const {},
    }) => FakeApi()
      ..on(
        'GET /homemade/orders/o1',
        FakeResponse.data(
          order(status, actions, side: side, extra: {...payTo, ...extra}),
        ),
      );

    testWidgets('the buyer sees it before agreeing', (tester) async {
      final api = serving(
        'OFFERED',
        ['AGREE', 'CANCEL'],
        extra: {'payTo': null},
      );
      await pump(tester, api, '/homemade/orders/o1');
      expect(find.text('৳380'), findsOneWidget);
      expect(find.text('৳5'), findsOneWidget);
      expect(find.text('৳3,420'), findsOneWidget);
      expect(find.byKey(const ValueKey('pay-advance')), findsNothing);
    });

    testWidgets("pays KAAJ's number and sends the transaction id", (
      tester,
    ) async {
      final api = serving('AGREED', ['PAY_ADVANCE', 'CANCEL'])
        ..on(
          'POST /homemade/orders/o1/pay-advance',
          FakeResponse.data(
            order('AGREED', ['PAY_ADVANCE', 'CANCEL'], extra: payTo),
          ),
        );
      await pump(tester, api, '/homemade/orders/o1');
      expect(find.text('KAAJ payment number (bKash)'), findsOneWidget);
      expect(find.text('01700000000'), findsOneWidget);
      expect(find.text('Send ৳385 with bKash'), findsOneWidget);
      await tester.tap(find.text('Submit'));
      await tester.pumpAndSettle();
      expect(api.called('POST /homemade/orders/o1/pay-advance'), isEmpty);
      Finder box(String key) => find.descendant(
        of: find.byKey(ValueKey(key)),
        matching: find.byType(TextFormField),
      );
      await tester.enterText(box('trx-id'), 'testtrx00১');
      await tester.enterText(box('sender-number'), '০১৮০০০০০০০১');
      await tester.tap(find.text('Submit'));
      await tester.pumpAndSettle();
      expect(sent(api, 'POST /homemade/orders/o1/pay-advance'), {
        'trxId': 'TESTTRX001',
        'senderNumber': '01800000001',
      });
    });

    testWidgets('a payment being checked can be corrected', (tester) async {
      final api = serving(
        'AGREED',
        ['PAY_ADVANCE', 'CANCEL'],
        extra: {
          'payments': [payment('SUBMITTED')],
        },
      );
      await pump(tester, api, '/homemade/orders/o1');
      expect(find.text('Checking your payment'), findsOneWidget);
      expect(find.text('Submit'), findsNothing);
      await tester.tap(find.text('Wrong TrxID, correct it'));
      await tester.pumpAndSettle();
      expect(find.text('TESTTRX001'), findsOneWidget);
      expect(find.text('Submit'), findsOneWidget);
    });

    testWidgets('one that was not found says why', (tester) async {
      final api = serving(
        'AGREED',
        ['PAY_ADVANCE', 'CANCEL'],
        extra: {
          'payments': [payment('REJECTED', reason: 'Not in the statement')],
        },
      );
      await pump(tester, api, '/homemade/orders/o1');
      expect(find.text('Not in the statement'), findsOneWidget);
      expect(find.text('Submit'), findsOneWidget);
    });

    testWidgets('without payments switched on the buyer is not stuck', (
      tester,
    ) async {
      final api = serving('AGREED', ['CANCEL'], extra: {'payTo': null});
      await pump(tester, api, '/homemade/orders/o1');
      expect(find.text('KAAJ takes no advances right now'), findsOneWidget);
      expect(find.text('Submit'), findsNothing);
    });

    testWidgets('the seller waits, then begins', (tester) async {
      await pump(
        tester,
        serving('AGREED', ['CANCEL'], side: 'SELLER', extra: {'payTo': null}),
        '/homemade/orders/o1',
      );
      expect(
        find.text("Waiting for the buyer's advance"),
        findsAtLeastNWidgets(1),
      );
    });

    testWidgets('cancelling says who gets the advance', (tester) async {
      final api = serving(
        'CONFIRMED',
        ['RECEIVED', 'CANCEL'],
        extra: {
          'payTo': null,
          'ifCancelled': 'SELLER',
          'payments': [payment('VERIFIED')],
        },
      );
      await pump(tester, api, '/homemade/orders/o1');
      expect(find.text('KAAJ holds it'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('order-out')));
      await tester.pumpAndSettle();
      expect(
        find.text(
          'The work has begun, so the seller gets the advance if you cancel.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('the rest: cash, the seller, or through KAAJ', (tester) async {
      final api =
          serving(
            'READY',
            ['RECEIVED', 'PAY_REST', 'PROBLEM'],
            extra: {
              'payments': [payment('VERIFIED')],
              'sellerPay': {'bkashNumber': '01900000002'},
              'handedOverAt': '2027-01-18T06:00:00.000Z',
              'closesAt': '2027-01-21T06:00:00.000Z',
            },
          )..on(
            'POST /homemade/orders/o1/problem',
            FakeResponse.data(order('READY', ['RECEIVED'], extra: payTo)),
          );
      await pump(tester, api, '/homemade/orders/o1');
      expect(find.text('Cash in hand'), findsOneWidget);
      expect(find.text('01900000002'), findsOneWidget);
      expect(find.byKey(const ValueKey('order-closes')), findsOneWidget);
      expect(find.text('Submit'), findsNothing);
      await tester.tap(find.byKey(const ValueKey('rest-through-kaaj')));
      await tester.pumpAndSettle();
      expect(find.text('Send ৳3,420 with bKash'), findsOneWidget);

      await tester.tap(find.byKey(const ValueKey('order-out')));
      await tester.pumpAndSettle();
      // Something must be said before it can be sent.
      await tester.tap(find.byKey(const ValueKey('reason-confirm')));
      await tester.pumpAndSettle();
      expect(api.called('POST /homemade/orders/o1/problem'), isEmpty);
      await tester.enterText(
        find.descendant(
          of: find.byType(AlertDialog),
          matching: find.byType(TextField),
        ),
        'It never came',
      );
      await tester.pump();
      await tester.tap(find.byKey(const ValueKey('reason-confirm')));
      await tester.pumpAndSettle();
      expect(sent(api, 'POST /homemade/orders/o1/problem'), {
        'note': 'It never came',
      });
    });

    Map<String, dynamic> shop(int most) => {
      'products': [product()],
      'finishedOrders': 2,
      'payout': {'advancePercent': 0, 'mostPercent': most},
      'money': {
        'heldPoisha': most == 0 ? '0' : '38000',
        'items': [
          if (most > 0)
            {
              ...payment('PAID_OUT', sent: 'SENT0001'),
              'orderId': 'o1',
              'title': 'Quilt',
            },
        ],
      },
    };

    testWidgets('a seller sets the advance and where the money goes', (
      tester,
    ) async {
      final api = FakeApi()
        ..on('GET /homemade/shop', FakeResponse.data(shop(10)))
        ..on('PUT /homemade/shop/payout', FakeResponse.data(shop(10)));
      await pump(tester, api, '/homemade/shop');
      expect(find.text('Held by KAAJ: ৳380'), findsOneWidget);
      expect(find.text('TrxID SENT0001'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('shop-payout')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('take-advance')));
      await tester.pumpAndSettle();
      expect(find.text('10%: ৳100 on a price of ৳1,000'), findsOneWidget);
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();
      expect(
        find.text('Give a bKash number or a bank account.'),
        findsOneWidget,
      );
      await tester.enterText(
        find.descendant(
          of: find.byKey(const ValueKey('payout-bkash')),
          matching: find.byType(TextFormField),
        ),
        '01900000002',
      );
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();
      expect(sent(api, 'PUT /homemade/shop/payout'), {
        'advancePercent': 10,
        'contactNumber': null,
        'bkashNumber': '01900000002',
        'bankDetails': null,
      });
    });

    testWidgets('nothing of it shows while it is switched off', (tester) async {
      final api = FakeApi()
        ..on('GET /homemade/shop', FakeResponse.data(shop(0)));
      await pump(tester, api, '/homemade/shop');
      expect(find.byKey(const ValueKey('shop-payout')), findsNothing);
      expect(find.byKey(const ValueKey('shop-held')), findsNothing);
    });
  });
}
