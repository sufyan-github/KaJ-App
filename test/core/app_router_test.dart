import 'package:flutter_test/flutter_test.dart';
import 'package:kaaj/core/routing/app_router.dart';
import 'package:kaaj/features/auth/domain/entities/otp_challenge.dart';
import 'package:kaaj/features/auth/presentation/controllers/auth_controller.dart';
import 'package:kaaj/features/onboarding/domain/onboarding_state.dart';

void main() {
  test(
    'password login checks subscription before onboarding or marketplace',
    () {
      const auth = AuthState(
        status: AuthStatus.authenticated,
        accessChecked: false,
      );
      expect(authRedirect(auth, AppRoutes.home), AppRoutes.accessCheck);
      expect(authRedirect(auth, AppRoutes.accessCheck), isNull);
    },
  );

  test(
    'inactive subscription retains authentication and opens existing subscription page',
    () {
      const auth = AuthState(
        status: AuthStatus.authenticated,
        subscriptionAccess: false,
      );
      expect(authRedirect(auth, AppRoutes.home), AppRoutes.subscription);
      expect(authRedirect(auth, AppRoutes.subscription), isNull);
      expect(authRedirect(auth, AppRoutes.passwordRecovery), isNull);
    },
  );

  test('a new account sets a password even before its subscription starts', () {
    const auth = AuthState(
      status: AuthStatus.authenticated,
      subscriptionAccess: false,
      needsPasswordSetup: true,
      isNewUser: true,
    );
    expect(authRedirect(auth, AppRoutes.home), AppRoutes.passwordSetup);
    expect(authRedirect(auth, AppRoutes.passwordSetup), isNull);
  });

  test('new activated account sets password before accessing marketplace', () {
    const auth = AuthState(
      status: AuthStatus.authenticated,
      needsPasswordSetup: true,
      isNewUser: true,
    );
    expect(authRedirect(auth, AppRoutes.home), AppRoutes.passwordSetup);
    expect(authRedirect(auth, AppRoutes.passwordSetup), isNull);
    expect(authRedirect(auth, AppRoutes.subscription), isNull);
  });

  test(
    'registration and recovery remain public but an OTP alone grants no access',
    () {
      const auth = AuthState(status: AuthStatus.unauthenticated);
      expect(authRedirect(auth, AppRoutes.register), isNull);
      expect(authRedirect(auth, AppRoutes.passwordRecovery), isNull);
      expect(
        authRedirect(
          const AuthState(status: AuthStatus.codeSent),
          AppRoutes.jobs,
        ),
        AppRoutes.phone,
      );
    },
  );
  test('unknown sessions are held on splash', () {
    const auth = AuthState();

    expect(authRedirect(auth, AppRoutes.home), AppRoutes.splash);
    expect(authRedirect(auth, AppRoutes.splash), isNull);
  });

  test('unauthenticated sessions cannot open protected routes', () {
    const auth = AuthState(status: AuthStatus.unauthenticated);

    expect(authRedirect(auth, AppRoutes.home), AppRoutes.welcome);
    expect(authRedirect(auth, AppRoutes.jobDetail('j1')), AppRoutes.welcome);
    expect(authRedirect(auth, AppRoutes.otp), AppRoutes.phone);
    expect(authRedirect(auth, AppRoutes.phone), isNull);
    expect(authRedirect(auth, AppRoutes.browse), isNull);
  });

  test('an expired session is explained on the sign-in screen', () {
    const auth = AuthState(
      status: AuthStatus.unauthenticated,
      sessionExpired: true,
    );
    expect(authRedirect(auth, AppRoutes.home), AppRoutes.phone);
  });

  test('guests can go back to browsing while a code is on its way', () {
    const auth = AuthState(status: AuthStatus.codeSent);
    expect(authRedirect(auth, AppRoutes.browse), isNull);
    expect(authRedirect(auth, AppRoutes.jobDetail('j1')), AppRoutes.phone);
  });

  test('signed-in people leave the guest pages', () {
    const auth = AuthState(status: AuthStatus.authenticated);
    expect(authRedirect(auth, AppRoutes.welcome), AppRoutes.home);
    expect(authRedirect(auth, AppRoutes.browse), AppRoutes.home);
  });

  test('only real pages are worth returning to after signing in', () {
    expect(isReturnable(AppRoutes.jobDetail('j1')), isTrue);
    for (final location in [
      AppRoutes.splash,
      AppRoutes.home,
      AppRoutes.browse,
      AppRoutes.phone,
      AppRoutes.accessCheck,
      AppRoutes.onboardingRole,
    ]) {
      expect(isReturnable(location), isFalse, reason: location);
    }
  });

  test('OTP route recovers its challenge after an auth-state refresh', () {
    const challenge = OtpChallenge(
      id: 'challenge-id',
      phone: '+8801712345678',
      expiresInSeconds: 300,
    );
    const auth = AuthState(status: AuthStatus.codeSent, challenge: challenge);

    expect(otpChallengeForRoute(null, auth), same(challenge));
    expect(otpChallengeForRoute(challenge, const AuthState()), same(challenge));
  });

  test('authenticated sessions cannot return to authentication routes', () {
    const auth = AuthState(status: AuthStatus.authenticated);

    expect(authRedirect(auth, AppRoutes.phone), AppRoutes.home);
    expect(authRedirect(auth, AppRoutes.otp), AppRoutes.home);
    expect(authRedirect(auth, AppRoutes.home), isNull);
  });

  test('a newly verified user is routed into onboarding', () {
    const auth = AuthState(status: AuthStatus.authenticated, isNewUser: true);

    expect(authRedirect(auth, AppRoutes.otp), AppRoutes.onboardingProfile);
    expect(authRedirect(auth, AppRoutes.onboardingProfile), isNull);
  });

  test(
    'persisted onboarding resumes the correct worker step after relaunch',
    () {
      const auth = AuthState(status: AuthStatus.authenticated);
      const onboarding = OnboardingState(
        started: true,
        step: 4,
        role: KaajRole.worker,
      );

      expect(
        authRedirect(auth, AppRoutes.home, onboarding: onboarding),
        AppRoutes.onboardingAvailability,
      );
      expect(
        onboardingRouteForStep(onboarding),
        AppRoutes.onboardingAvailability,
      );
    },
  );

  test('completed onboarding cannot reopen onboarding routes', () {
    const auth = AuthState(status: AuthStatus.authenticated);
    const onboarding = OnboardingState(started: true, complete: true, step: 6);

    expect(
      authRedirect(auth, AppRoutes.onboardingProfile, onboarding: onboarding),
      AppRoutes.home,
    );
  });

  test('work type route preserves category and subtype filters', () {
    final uri = Uri.parse(
      AppRoutes.jobsForType(
        categoryId: 'category-id',
        categoryName: 'শিক্ষা',
        skillId: 'skill-id',
        skillName: 'পড়ানো',
      ),
    );

    expect(uri.path, AppRoutes.jobs);
    expect(uri.queryParameters['categoryId'], 'category-id');
    expect(uri.queryParameters['skillId'], 'skill-id');
    expect(uri.queryParameters['skillName'], 'পড়ানো');
  });
}
