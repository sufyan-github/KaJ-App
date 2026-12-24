import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/core/routing/app_router.dart';
import 'package:kaaj/features/diary/presentation/diary_share_sheet.dart';
import 'package:kaaj/features/onboarding/domain/onboarding_state.dart';
import 'package:kaaj/features/work_card/presentation/work_card_pictures.dart';
import 'package:kaaj/features/work_card/presentation/work_card_providers.dart';
import 'package:kaaj/features/work_card/presentation/work_card_screen.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

const _get = 'GET /me/work-card';
const _patch = 'PATCH /me/work-card';

Map<String, dynamic> _card({
  bool verified = true,
  bool active = true,
  bool showPhoto = true,
  String? photo,
  String? rating = '4.7',
  String name = 'রহিম উ.',
}) => {
  'isVerified': verified,
  'active': active,
  'url': active ? 'https://site.test/card/ABCDE23456' : null,
  'showPhoto': showPhoto,
  'viewsThisMonth': 23,
  'card': {
    'displayName': name,
    'photoUrl': photo,
    'work': {'nameBn': 'ইলেকট্রিশিয়ান', 'nameEn': 'Electrician'},
    'area': {'nameBn': 'বোয়ালিয়া', 'nameEn': 'Boalia'},
    'completedJobs': 12,
    'rating': rating,
    'ratingCount': 9,
    'certificates': [
      {'nameBn': 'ইলেকট্রিশিয়ানের মূল বিষয়', 'nameEn': 'Electrician basics'},
    ],
    'workPhotoUrls': <String>[],
  },
};

Future<List<(String, String, Uint8List)>> _pump(
  WidgetTester tester,
  FakeApi api, {
  Locale locale = const Locale('en'),
  Size size = const Size(400, 1000),
  Future<ui.Image?> Function()? photo,
}) async {
  final shared = <(String, String, Uint8List)>[];
  await pumpRouted(
    tester,
    api: api,
    home: const WorkCardScreen(),
    locale: locale,
    size: size,
    overrides: [
      meAs(KaajRole.worker),
      cardPhotoProvider.overrideWith(
        (ref, url) async => photo == null ? null : await photo(),
      ),
      fileSharerProvider.overrideWithValue((bytes, name, type) async {
        shared.add((name, type, bytes));
      }),
    ],
  );
  return shared;
}

void main() {
  testWidgets('says what turning it on means, then does it', (tester) async {
    final api = FakeApi()
      ..on(_get, FakeResponse.data(_card(active: false)))
      ..on(_patch, FakeResponse.data(_card()));
    await _pump(tester, api);
    expect(find.text('Anyone with the link sees it'), findsOneWidget);
    expect(find.text('Share the poster'), findsNothing);
    expect(find.byIcon(Icons.lock_outline_rounded), findsOneWidget);

    await tester.tap(find.text('Turn the card on'));
    await tester.pumpAndSettle();
    expect(api.called(_patch).single.data, {'active': true});
    expect(find.text('Share the poster'), findsOneWidget);
    expect(find.byIcon(Icons.lock_outline_rounded), findsNothing);
    expect(find.text('23'), findsOneWidget);
  });

  testWidgets('turning it off is asked first', (tester) async {
    final api = FakeApi()
      ..on(_get, FakeResponse.data(_card()))
      ..on(_patch, FakeResponse.data(_card(active: false)));
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('card-active')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Back'));
    await tester.pumpAndSettle();
    expect(api.called(_patch), isEmpty);

    await tester.tap(find.byKey(const ValueKey('card-active')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Turn off'));
    await tester.pumpAndSettle();
    expect(api.called(_patch).single.data, {'active': false});
    expect(find.text('Turn the card on'), findsOneWidget);
  });

  testWidgets('an unverified worker is sent to verification', (tester) async {
    final api = FakeApi()
      ..on(_get, FakeResponse.data(_card(verified: false, active: false)));
    await _pump(tester, api);
    expect(find.text('Identity verified'), findsNothing);
    expect(find.text('Turn the card on'), findsNothing);
    await tester.tap(find.text('Verify your identity'));
    await tester.pumpAndSettle();
    expect(find.text('route:${AppRoutes.verification}'), findsOneWidget);
  });

  testWidgets('a worker nobody has rated is called new', (tester) async {
    final api = FakeApi()..on(_get, FakeResponse.data(_card(rating: null)));
    await _pump(tester, api);
    expect(find.text('No rating yet'), findsOneWidget);
    expect(find.byIcon(Icons.star_rounded), findsNothing);
  });

  testWidgets('a failed change keeps the card and says so', (tester) async {
    final api = FakeApi()..on(_get, FakeResponse.data(_card()));
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('card-photo')));
    await tester.pumpAndSettle();
    expect(find.byType(SnackBar), findsOneWidget);
    expect(find.text('Share the poster'), findsOneWidget);
  });

  testWidgets('shares the poster and the card as pictures', (tester) async {
    final api = FakeApi()..on(_get, FakeResponse.data(_card()));
    final shared = await _pump(tester, api);
    for (final button in ['Share the poster', 'Get the card picture']) {
      await tester.runAsync(() async {
        await tester.tap(find.text(button));
        for (var i = 0; i < 40 && shared.isEmpty; i++) {
          await Future<void>.delayed(const Duration(milliseconds: 50));
        }
        await Future<void>.delayed(const Duration(milliseconds: 300));
      });
      await tester.pumpAndSettle();
    }
    expect(shared.map((file) => file.$1), ['kaaj-poster.png', 'kaaj-card.png']);
    Size sizeOf(Uint8List png) {
      final header = ByteData.sublistView(png, 16, 24);
      return Size(
        header.getUint32(0).toDouble(),
        header.getUint32(4).toDouble(),
      );
    }

    expect(sizeOf(shared[0].$3), WorkCardPoster.size * 2);
    expect(sizeOf(shared[1].$3), WorkCardFace.size * 2);
  });

  testWidgets('long names, large text and small screens fit', (tester) async {
    tester.platformDispatcher.textScaleFactorTestValue = 1.8;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    final long = _card(name: 'মোহাম্মদ আব্দুল্লাহ আল মামুন চৌধুরী সিদ্দিকী');
    for (final active in [true, false]) {
      final api = FakeApi()
        ..on(_get, FakeResponse.data({...long, 'active': active}));
      await _pump(
        tester,
        api,
        locale: const Locale('bn'),
        size: const Size(320, 640),
      );
      expect(tester.takeException(), isNull);
    }
    final api = FakeApi()..on(_get, FakeResponse.data(long));
    await _pump(tester, api, locale: const Locale('bn'));
    final texts = tester.widget<WorkCardFace>(find.byType(WorkCardFace)).texts;
    await tester.binding.setSurfaceSize(WorkCardPoster.size);
    await tester.pumpWidget(
      Directionality(
        textDirection: TextDirection.ltr,
        child: MediaQuery.withNoTextScaling(
          child: Center(child: WorkCardPoster(texts: texts)),
        ),
      ),
    );
    expect(tester.takeException(), isNull);
  });
}
