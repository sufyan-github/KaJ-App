import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:kaaj/core/errors/failure.dart';
import 'package:kaaj/core/routing/app_router.dart';
import 'package:kaaj/features/auth/domain/entities/auth_result.dart';
import 'package:kaaj/features/auth/domain/entities/otp_challenge.dart';
import 'package:kaaj/features/auth/domain/repositories/auth_repository.dart';
import 'package:kaaj/features/auth/presentation/controllers/auth_providers.dart';
import 'package:kaaj/features/auth/presentation/screens/password_screens.dart';
import 'package:kaaj/features/auth/presentation/screens/phone_entry_screen.dart';
import 'package:kaaj/l10n/generated/app_localizations.dart';

void main() {
  testWidgets('phone entry remains usable at 200% text scale', (tester) async {
    tester.view.physicalSize = const Size(1080, 1920);
    tester.view.devicePixelRatio = 3;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authRepositoryProvider.overrideWithValue(_FakeAuthRepository()),
        ],
        child: const MaterialApp(
          locale: Locale('en'),
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
          ],
          home: PhoneEntryScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Enter your phone number'), findsOneWidget);
    expect(find.text('Send OTP'), findsOneWidget);
    expect(find.text('৳2.78/day'), findsOneWidget);
    expect(
      find.text('The daily charge starts when you enter the OTP.'),
      findsOneWidget,
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('rejects unsupported operator before requesting an OTP', (
    tester,
  ) async {
    final repository = _FakeAuthRepository();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authRepositoryProvider.overrideWithValue(repository)],
        child: const MaterialApp(
          locale: Locale('en'),
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
          ],
          home: PhoneEntryScreen(),
        ),
      ),
    );

    await tester.enterText(find.byType(TextFormField), '01712345678');
    await tester.tap(
      find.text('I agree to the Terms of Service and Privacy Policy.'),
    );
    await tester.ensureVisible(find.text('Send OTP'));
    await tester.tap(find.text('Send OTP'));
    await tester.pump();

    expect(
      find.text('Only Robi (018) and Cirkle (016) numbers can register.'),
      findsOneWidget,
    );
    expect(repository.requestOtpCalls, 0);
  });

  testWidgets('a number with an account goes to the password page', (
    tester,
  ) async {
    final repository = _FakeAuthRepository()
      ..failure = const Failure(
        kind: FailureKind.unknown,
        code: 'ACCOUNT_USES_PASSWORD',
        message: 'has an account',
      );
    final router = GoRouter(
      initialLocation: AppRoutes.register,
      routes: [
        GoRoute(
          path: AppRoutes.register,
          builder: (_, _) => const PhoneEntryScreen(),
        ),
        GoRoute(
          path: AppRoutes.phone,
          builder: (_, state) =>
              PasswordLoginScreen(known: state.extra! as KnownNumber),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authRepositoryProvider.overrideWithValue(repository)],
        child: MaterialApp.router(
          locale: const Locale('en'),
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          routerConfig: router,
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField), '01812345678');
    await tester.tap(
      find.text('I agree to the Terms of Service and Privacy Policy.'),
    );
    await tester.ensureVisible(find.text('Send OTP'));
    await tester.tap(find.text('Send OTP'));
    await tester.pumpAndSettle();

    expect(find.textContaining('already has an account'), findsOneWidget);
    final phone = tester.widget<TextFormField>(
      find.byType(TextFormField).first,
    );
    expect(phone.controller!.text, contains('1812345678'));
    // The refusal does not follow the person as an error.
    expect(find.text('has an account'), findsNothing);
  });
}

class _FakeAuthRepository implements AuthRepository {
  int requestOtpCalls = 0;
  Failure? failure;

  @override
  Future<void> logout() async {}

  @override
  Future<void> logoutAll() async {}

  @override
  Future<OtpChallenge> requestOtp(String phone) async {
    requestOtpCalls += 1;
    if (failure case final failure?) throw failure;
    return OtpChallenge(
      id: '5c24b335-3c2a-4f6f-a37a-237d6f5644d0',
      phone: phone,
      expiresInSeconds: 300,
    );
  }

  @override
  Future<bool> restoreSession() async => false;

  @override
  Future<AuthResult> verifyOtp({
    required OtpChallenge challenge,
    required String code,
  }) async => const AuthResult(isNewUser: false);
}
