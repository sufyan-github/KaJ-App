import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:kaaj/core/routing/app_router.dart';
import 'package:kaaj/core/routing/return_to.dart';
import 'package:kaaj/core/theme/app_theme.dart';
import 'package:kaaj/core/widgets/k_primary_button.dart';
import 'package:kaaj/features/auth/presentation/controllers/auth_controller.dart';
import 'package:kaaj/features/auth/presentation/controllers/auth_providers.dart';
import 'package:kaaj/features/browse/browse_screen.dart';
import 'package:kaaj/features/browse/feature_preview.dart';
import 'package:kaaj/features/catalog/domain/entities/catalog_category.dart';
import 'package:kaaj/features/catalog/presentation/controllers/catalog_providers.dart';
import 'package:kaaj/features/onboarding/domain/onboarding_state.dart';
import 'package:kaaj/features/onboarding/presentation/controllers/onboarding_controller.dart';
import 'package:kaaj/l10n/generated/app_localizations.dart';
import 'package:mocktail/mocktail.dart';

import '../support/fake_api.dart';
import '../support/pump_app.dart';

Map<String, dynamic> _job(String id, String title) => {
  'id': id,
  'title': title,
  'status': 'APPLICATIONS_OPEN',
  'budget_min_poisha': '50000',
  'budget_max_poisha': '50000',
  'category': {'id': 'c1', 'name_bn': 'রং', 'name_en': 'Paint', 'icon': null},
  'location': {'id': 'l1', 'name_bn': 'উপশহর', 'name_en': 'Uposhohor'},
  'skills': <Object>[],
};

FakeResponse _jobs(List<Map<String, dynamic>> items, {String? next}) =>
    FakeResponse.data({
      'openCount': items.length,
      'items': items,
      'nextCursor': next,
    });

FakeApi _api() => FakeApi()
  ..on('GET /browse/jobs', _jobs([_job('j1', 'Paint two rooms')]))
  ..on(
    'GET /browse/courses',
    FakeResponse.data({
      'items': [
        {
          'id': 'k1',
          'title_bn': 'নিরাপদ বিদ্যুৎ',
          'title_en': 'Safe wiring',
          'minutes': 25,
        },
      ],
    }),
  );

Future<({ProviderContainer container, GoRouter router})> _pump(
  WidgetTester tester,
  FakeApi api, {
  Locale locale = const Locale('en'),
  double textScale = 1,
  List<CatalogCategory> categories = const [],
}) async {
  await tester.binding.setSurfaceSize(const Size(360, 900));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  final router = GoRouter(
    initialLocation: AppRoutes.browse,
    routes: [
      GoRoute(path: AppRoutes.browse, builder: (_, _) => const BrowseScreen()),
      GoRoute(path: AppRoutes.register, builder: (_, _) => const Text('REG')),
      GoRoute(path: AppRoutes.phone, builder: (_, _) => const Text('LOGIN')),
    ],
  );
  final container = ProviderContainer(
    overrides: [
      dioProvider.overrideWithValue(api.dio()),
      categoryTreeProvider.overrideWith((ref) async => categories),
    ],
  );
  addTearDown(container.dispose);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp.router(
        theme: buildAppTheme(),
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        routerConfig: router,
        builder: (context, child) => MediaQuery.withClampedTextScaling(
          minScaleFactor: textScale,
          maxScaleFactor: textScale,
          child: child!,
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  return (container: container, router: router);
}

void main() {
  setUpAll(() => registerFallbackValue(const OnboardingState()));

  testWidgets('a guest sees jobs and courses, and a tap asks for a sign-up', (
    tester,
  ) async {
    final app = await _pump(tester, _api());
    expect(find.text('Paint two rooms'), findsOneWidget);
    expect(find.text('Safe wiring'), findsOneWidget);

    await tester.tap(find.text('Paint two rooms'));
    await tester.pumpAndSettle();
    expect(find.text('Want this job?'), findsOneWidget);
    await tester.tap(find.text('Sign up with your number'));
    await tester.pumpAndSettle();
    expect(find.text('REG'), findsOneWidget);
    expect(app.container.read(returnToProvider).take(), '/jobs/j1');
  });

  testWidgets('looking on remembers nothing; the top button starts clean', (
    tester,
  ) async {
    final app = await _pump(tester, _api());
    await tester.tap(find.text('Safe wiring'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Keep looking'));
    await tester.pumpAndSettle();
    expect(app.container.read(returnToProvider).take(), isNull);

    app.container.read(returnToProvider).remember('/jobs/old');
    await tester.tap(find.byKey(const ValueKey('browse-sign-up')));
    await tester.pumpAndSettle();
    expect(app.container.read(returnToProvider).take(), isNull);
  });

  testWidgets('a long list starts short and opens on request', (tester) async {
    await _pump(
      tester,
      _api()..on(
        'GET /browse/jobs',
        _jobs([for (var i = 1; i <= 6; i++) _job('j$i', 'Job $i')]),
      ),
    );
    expect(find.text('Job 4'), findsOneWidget);
    expect(find.text('Job 5'), findsNothing);
    final all = find.byKey(const ValueKey('browse-all-jobs'));
    await tester.ensureVisible(all);
    await tester.pumpAndSettle();
    await tester.tap(all);
    await tester.pumpAndSettle();
    expect(find.text('Job 6'), findsOneWidget);
    expect(all, findsNothing);
  });

  testWidgets('loads the next page', (tester) async {
    final api = _api()
      ..onRequest(
        'GET /browse/jobs',
        (request) => request.query['cursor'] == 'j1'
            ? _jobs([_job('j2', 'Fix a fan')])
            : _jobs([_job('j1', 'Paint two rooms')], next: 'j1'),
      );
    await _pump(tester, api);
    await tester.tap(find.byKey(const ValueKey('load-more')));
    await tester.pumpAndSettle();
    expect(find.text('Paint two rooms'), findsOneWidget);
    expect(find.text('Fix a fan'), findsOneWidget);
    expect(find.byKey(const ValueKey('load-more')), findsNothing);
  });

  testWidgets('with no jobs the page is still full; a chosen service says so', (
    tester,
  ) async {
    final app = await _pump(
      tester,
      _api()..on('GET /browse/jobs', _jobs([])),
      categories: const [
        CatalogCategory(
          id: 'c1',
          slug: 'home-services',
          nameEn: 'Home services',
          nameBn: 'বাসার সেবা',
          sortOrder: 1,
          icon: 'home',
        ),
      ],
    );
    expect(find.text('Jobs open now'), findsNothing);
    expect(find.byKey(const ValueKey('browse-empty')), findsNothing);
    expect(find.text('Services'), findsOneWidget);
    expect(find.text('How KAAJ works'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('category-c1')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('browse-empty')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('I have an account'));
    await tester.pumpAndSettle();
    expect(find.text('LOGIN'), findsOneWidget);
    expect(app.container.read(returnToProvider).take(), AppRoutes.createJob);
  });

  testWidgets('"find work" goes to the jobs, "find a worker" to a sign-up', (
    tester,
  ) async {
    final app = await _pump(tester, _api());
    final before = tester.getTopLeft(find.text('Jobs open now')).dy;
    await tester.tap(find.byKey(const ValueKey('browse-find-work')));
    await tester.pumpAndSettle();
    expect(
      tester.getTopLeft(find.text('Jobs open now')).dy,
      lessThanOrEqualTo(before),
    );
    expect(find.text('Sign up with your number'), findsNothing);

    await tester.ensureVisible(
      find.byKey(const ValueKey('browse-find-people')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('browse-find-people')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign up with your number'));
    await tester.pumpAndSettle();
    expect(app.container.read(returnToProvider).take(), AppRoutes.workers);
  });

  testWidgets('every feature can be looked into, marked as a sample', (
    tester,
  ) async {
    final app = await _pump(tester, _api());
    for (final feature in GuestFeature.values) {
      final tile = find.byKey(ValueKey('guest-feature-${feature.name}'));
      await tester.ensureVisible(tile);
      await tester.pumpAndSettle();
      await tester.tap(tile);
      await tester.pumpAndSettle();
      expect(find.text('A sample, not real data'), findsOneWidget);
      expect(find.textContaining('Tk 2.78 a day'), findsOneWidget);
      if (feature == GuestFeature.diary) {
        expect(find.text('৳8,400'), findsOneWidget);
      }
      if (feature != GuestFeature.values.last) {
        await tester.pageBack();
        await tester.pumpAndSettle();
      }
    }
    await tester.tap(find.byType(KPrimaryButton));
    await tester.pumpAndSettle();
    expect(find.text('REG'), findsOneWidget);
    expect(app.container.read(returnToProvider).take(), AppRoutes.training);
  });

  for (final feature in GuestFeature.values) {
    testWidgets('the ${feature.name} sample fits large Bangla text', (
      tester,
    ) async {
      await _pump(tester, _api(), locale: const Locale('bn'), textScale: 2);
      final tile = find.byKey(ValueKey('guest-feature-${feature.name}'));
      await tester.ensureVisible(tile);
      await tester.pumpAndSettle();
      await tester.tap(tile);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('fits large Bangla text on a small phone', (tester) async {
    await _pump(tester, _api(), locale: const Locale('bn'), textScale: 2);
    expect(tester.takeException(), isNull);
    await tester.ensureVisible(find.text('Paint two rooms'));
    await tester.tap(find.text('Paint two rooms'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('a cold start on a shared product stays on it for a guest', (
    tester,
  ) async {
    final repository = MockAuthRepository();
    when(repository.restoreSession).thenAnswer((_) async => false);
    final container = ProviderContainer(
      overrides: [
        authControllerProvider.overrideWith((_) => AuthController(repository)),
        onboardingControllerProvider.overrideWith(
          (_) => onboardingFor(KaajRole.customer),
        ),
        dioProvider.overrideWithValue(_api().dio()),
      ],
    );
    addTearDown(container.dispose);
    container.read(returnToProvider).remember('/homemade/products/p1');
    final router = container.read(appRouterProvider);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp.router(
          theme: buildAppTheme(),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          routerConfig: router,
        ),
      ),
    );
    for (var i = 0; i < 6; i++) {
      await tester.pump(const Duration(milliseconds: 500));
    }
    expect(router.state.uri.path, '/browse/homemade/p1');

    // From there one can look around, and the front page is itself again.
    await tester.tap(find.byKey(const ValueKey('guest-home')));
    await tester.pump(const Duration(seconds: 1));
    expect(router.state.uri.path, AppRoutes.browse);
    router.go(AppRoutes.welcome);
    await tester.pump(const Duration(seconds: 1));
    expect(router.state.uri.path, AppRoutes.welcome);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('after signing in, home opens with the remembered page on top', (
    tester,
  ) async {
    final auth = signedInAuth();
    final container = ProviderContainer(
      overrides: [
        authControllerProvider.overrideWith((ref) => auth),
        onboardingControllerProvider.overrideWith(
          (ref) => onboardingFor(KaajRole.worker),
        ),
        dioProvider.overrideWithValue(FakeApi().dio()),
      ],
    );
    addTearDown(container.dispose);
    container.read(returnToProvider).remember('/no-such-page');
    final router = container.read(appRouterProvider);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp.router(
          theme: buildAppTheme(),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          routerConfig: router,
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(container.read(returnToProvider).take(), isNull);
    expect(router.state.uri.path, '/no-such-page');
    router.pop();
    await tester.pump(const Duration(seconds: 1));
    expect(router.state.uri.path, AppRoutes.home);
    await tester.pumpWidget(const SizedBox());
  });
}
