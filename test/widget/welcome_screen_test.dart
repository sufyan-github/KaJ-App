import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:kaaj/core/routing/app_router.dart';
import 'package:kaaj/core/theme/app_theme.dart';
import 'package:kaaj/features/auth/presentation/controllers/auth_controller.dart';
import 'package:kaaj/features/welcome/welcome_screen.dart';
import 'package:kaaj/l10n/generated/app_localizations.dart';

Future<void> _pump(
  WidgetTester tester, {
  Size size = const Size(360, 740),
  double textScale = 1,
  Locale locale = const Locale('bn'),
}) async {
  await tester.binding.setSurfaceSize(size);
  addTearDown(() => tester.binding.setSurfaceSize(null));
  final router = GoRouter(
    initialLocation: AppRoutes.welcome,
    routes: [
      GoRoute(
        path: AppRoutes.welcome,
        builder: (_, _) => const WelcomeScreen(),
      ),
      GoRoute(path: AppRoutes.browse, builder: (_, _) => const Text('LOOK')),
      GoRoute(path: AppRoutes.register, builder: (_, _) => const Text('REG')),
      GoRoute(path: AppRoutes.phone, builder: (_, _) => const Text('LOGIN')),
    ],
  );
  addTearDown(router.dispose);
  await tester.pumpWidget(
    ProviderScope(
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
}

void main() {
  test('a signed-out person starts at the welcome screen', () {
    const signedOut = AuthState(status: AuthStatus.unauthenticated);
    expect(authRedirect(signedOut, AppRoutes.home), AppRoutes.welcome);
    expect(authRedirect(signedOut, AppRoutes.welcome), isNull);
    expect(authRedirect(signedOut, AppRoutes.browse), isNull);
    expect(isReturnable(AppRoutes.welcome), isFalse);
  });

  for (final (key, page) in const [
    ('welcome-start', 'REG'),
    ('welcome-look', 'LOOK'),
    ('welcome-login', 'LOGIN'),
  ]) {
    testWidgets('$key opens $page', (tester) async {
      await _pump(tester);
      await tester.ensureVisible(find.byKey(ValueKey(key)));
      await tester.tap(find.byKey(ValueKey(key)));
      await tester.pumpAndSettle();
      expect(find.text(page), findsOneWidget);
    });
  }

  for (final (size, scale) in const [
    (Size(320, 568), 1.0),
    (Size(360, 740), 2.0),
    (Size(412, 915), 1.0),
    (Size(1280, 720), 1.0),
  ]) {
    for (final language in ['bn', 'en']) {
      testWidgets('fits $size at ${scale}x in $language', (tester) async {
        await _pump(
          tester,
          size: size,
          textScale: scale,
          locale: Locale(language),
        );
        expect(tester.takeException(), isNull);
        if (language == 'en') {
          for (final text in tester.widgetList<Text>(find.byType(Text))) {
            expect(text.data ?? '', isNot(matches(RegExp('[ঀ-৿]'))));
          }
        }
      });
    }
  }
}
