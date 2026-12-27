import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_bn.dart';
import 'app_localizations_en.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'generated/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('bn'),
    Locale('en'),
  ];

  /// No description provided for @passwordLoginTitle.
  ///
  /// In en, this message translates to:
  /// **'Welcome back'**
  String get passwordLoginTitle;

  /// No description provided for @passwordLoginSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Sign in with your mobile number and password. Login does not purchase or renew a subscription.'**
  String get passwordLoginSubtitle;

  /// No description provided for @passwordLabel.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get passwordLabel;

  /// No description provided for @confirmPasswordLabel.
  ///
  /// In en, this message translates to:
  /// **'Confirm password'**
  String get confirmPasswordLabel;

  /// No description provided for @passwordSignIn.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get passwordSignIn;

  /// No description provided for @passwordShow.
  ///
  /// In en, this message translates to:
  /// **'Show password'**
  String get passwordShow;

  /// No description provided for @passwordHide.
  ///
  /// In en, this message translates to:
  /// **'Hide password'**
  String get passwordHide;

  /// No description provided for @passwordForgot.
  ///
  /// In en, this message translates to:
  /// **'Forgot password?'**
  String get passwordForgot;

  /// No description provided for @passwordRegister.
  ///
  /// In en, this message translates to:
  /// **'Open a new account'**
  String get passwordRegister;

  /// No description provided for @passwordLoginKnownNumber.
  ///
  /// In en, this message translates to:
  /// **'This number already has an account. Sign in with your password; no new code is needed.'**
  String get passwordLoginKnownNumber;

  /// No description provided for @passwordSetupTitle.
  ///
  /// In en, this message translates to:
  /// **'Set your password'**
  String get passwordSetupTitle;

  /// No description provided for @passwordSetupSubtitle.
  ///
  /// In en, this message translates to:
  /// **'From now on, sign in with your mobile number and this password. No code is needed.'**
  String get passwordSetupSubtitle;

  /// No description provided for @passwordSave.
  ///
  /// In en, this message translates to:
  /// **'Save password'**
  String get passwordSave;

  /// No description provided for @passwordRules.
  ///
  /// In en, this message translates to:
  /// **'Use at least 8 characters. Pick something you will remember and others cannot guess.'**
  String get passwordRules;

  /// No description provided for @passwordMismatch.
  ///
  /// In en, this message translates to:
  /// **'Passwords do not match.'**
  String get passwordMismatch;

  /// No description provided for @passwordRequired.
  ///
  /// In en, this message translates to:
  /// **'Enter your password.'**
  String get passwordRequired;

  /// No description provided for @passwordInvalidCredentials.
  ///
  /// In en, this message translates to:
  /// **'The mobile number or password is incorrect.'**
  String get passwordInvalidCredentials;

  /// No description provided for @passwordAlreadySet.
  ///
  /// In en, this message translates to:
  /// **'A password is already set. Use password recovery to change it.'**
  String get passwordAlreadySet;

  /// No description provided for @passwordSubscriptionRequired.
  ///
  /// In en, this message translates to:
  /// **'Complete the existing subscription verification before setting a password.'**
  String get passwordSubscriptionRequired;

  /// No description provided for @passwordRecoveryTitle.
  ///
  /// In en, this message translates to:
  /// **'Reset your password'**
  String get passwordRecoveryTitle;

  /// No description provided for @passwordRecoveryConsent.
  ///
  /// In en, this message translates to:
  /// **'A reset starts the subscription again and charges BDT 2.78. I agree.'**
  String get passwordRecoveryConsent;

  /// No description provided for @passwordRecoverySent.
  ///
  /// In en, this message translates to:
  /// **'The code is on its way and can take a minute or two. Enter it with your new password.'**
  String get passwordRecoverySent;

  /// No description provided for @passwordRecoveryVerifyConsent.
  ///
  /// In en, this message translates to:
  /// **'Entering the code charges BDT 2.78, then daily. You can stop at any time.'**
  String get passwordRecoveryVerifyConsent;

  /// No description provided for @passwordReset.
  ///
  /// In en, this message translates to:
  /// **'Change password and sign in'**
  String get passwordReset;

  /// No description provided for @passwordResetSuccess.
  ///
  /// In en, this message translates to:
  /// **'Your password has been reset and previous sessions revoked. Sign in with your new password.'**
  String get passwordResetSuccess;

  /// No description provided for @passwordRequestAnother.
  ///
  /// In en, this message translates to:
  /// **'Send another code'**
  String get passwordRequestAnother;

  /// No description provided for @passwordCheckAccess.
  ///
  /// In en, this message translates to:
  /// **'Checking your account and subscription…'**
  String get passwordCheckAccess;

  /// No description provided for @subscriptionInactiveLogin.
  ///
  /// In en, this message translates to:
  /// **'Turn on your subscription to continue.'**
  String get subscriptionInactiveLogin;

  /// No description provided for @passwordBackToLogin.
  ///
  /// In en, this message translates to:
  /// **'Back to sign in'**
  String get passwordBackToLogin;

  /// No description provided for @passwordManage.
  ///
  /// In en, this message translates to:
  /// **'Password and account access'**
  String get passwordManage;

  /// No description provided for @passwordContinueSubscription.
  ///
  /// In en, this message translates to:
  /// **'Open subscription'**
  String get passwordContinueSubscription;

  /// No description provided for @passwordRetry.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get passwordRetry;

  /// No description provided for @passwordSignOut.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get passwordSignOut;

  /// No description provided for @appName.
  ///
  /// In en, this message translates to:
  /// **'KAAJ'**
  String get appName;

  /// No description provided for @appTagline.
  ///
  /// In en, this message translates to:
  /// **'Local work. Trusted people.'**
  String get appTagline;

  /// No description provided for @appStarting.
  ///
  /// In en, this message translates to:
  /// **'KAAJ is starting'**
  String get appStarting;

  /// No description provided for @backToPhone.
  ///
  /// In en, this message translates to:
  /// **'Back to phone number'**
  String get backToPhone;

  /// minutes is already written in the reader's digits
  ///
  /// In en, this message translates to:
  /// **'The code expires in {minutes} minutes.'**
  String codeExpiresInMinutes(String minutes);

  /// No description provided for @offlineBanner.
  ///
  /// In en, this message translates to:
  /// **'You are offline. Some information may be out of date.'**
  String get offlineBanner;

  /// No description provided for @continueLabel.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get continueLabel;

  /// No description provided for @phoneTitle.
  ///
  /// In en, this message translates to:
  /// **'Enter your phone number'**
  String get phoneTitle;

  /// No description provided for @phoneSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Robi (018) or Cirkle (016)'**
  String get phoneSubtitle;

  /// No description provided for @phoneLabel.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get phoneLabel;

  /// No description provided for @phoneHint.
  ///
  /// In en, this message translates to:
  /// **'01XXXXXXXXX'**
  String get phoneHint;

  /// No description provided for @phoneConsent.
  ///
  /// In en, this message translates to:
  /// **'I agree to the Terms of Service and Privacy Policy.'**
  String get phoneConsent;

  /// No description provided for @otpStartsCharge.
  ///
  /// In en, this message translates to:
  /// **'The daily charge starts when you enter the OTP.'**
  String get otpStartsCharge;

  /// No description provided for @sendCode.
  ///
  /// In en, this message translates to:
  /// **'Send OTP'**
  String get sendCode;

  /// No description provided for @otpTitle.
  ///
  /// In en, this message translates to:
  /// **'Verify your number'**
  String get otpTitle;

  /// No description provided for @otpSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Enter the 6-digit code sent to {phone}.'**
  String otpSubtitle(String phone);

  /// No description provided for @otpLabel.
  ///
  /// In en, this message translates to:
  /// **'Verification code'**
  String get otpLabel;

  /// No description provided for @otpSubscriptionConsent.
  ///
  /// In en, this message translates to:
  /// **'I agree to the KAAJ subscription at BDT 2.78 per day, VAT included. It is taken from my balance every day until I stop it. This code turns it on.'**
  String get otpSubscriptionConsent;

  /// No description provided for @verifyCode.
  ///
  /// In en, this message translates to:
  /// **'Verify and continue'**
  String get verifyCode;

  /// No description provided for @resendCode.
  ///
  /// In en, this message translates to:
  /// **'Send a new code'**
  String get resendCode;

  /// seconds is already written in the reader's digits
  ///
  /// In en, this message translates to:
  /// **'Send a new code in {seconds}s'**
  String resendInSeconds(String seconds);

  /// No description provided for @codeExpired.
  ///
  /// In en, this message translates to:
  /// **'This verification code has expired. Send a new code.'**
  String get codeExpired;

  /// No description provided for @welcomeTitle.
  ///
  /// In en, this message translates to:
  /// **'Welcome to KAAJ'**
  String get welcomeTitle;

  /// No description provided for @welcomeBody.
  ///
  /// In en, this message translates to:
  /// **'Your secure account is ready. Find nearby work and trusted people.'**
  String get welcomeBody;

  /// No description provided for @signOut.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOut;

  /// No description provided for @tryAgain.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get tryAgain;

  /// No description provided for @offlineMessage.
  ///
  /// In en, this message translates to:
  /// **'No internet connection. Check your connection and try again.'**
  String get offlineMessage;

  /// No description provided for @timeoutMessage.
  ///
  /// In en, this message translates to:
  /// **'The request took too long. Please try again.'**
  String get timeoutMessage;

  /// No description provided for @unexpectedMessage.
  ///
  /// In en, this message translates to:
  /// **'We could not complete that request. Please try again or contact support.'**
  String get unexpectedMessage;

  /// No description provided for @validationMessage.
  ///
  /// In en, this message translates to:
  /// **'Check the information you entered and try again.'**
  String get validationMessage;

  /// No description provided for @unauthorizedMessage.
  ///
  /// In en, this message translates to:
  /// **'Your session is no longer valid. Sign in again.'**
  String get unauthorizedMessage;

  /// No description provided for @forbiddenMessage.
  ///
  /// In en, this message translates to:
  /// **'You do not have permission to do that.'**
  String get forbiddenMessage;

  /// No description provided for @notFoundMessage.
  ///
  /// In en, this message translates to:
  /// **'The requested information could not be found.'**
  String get notFoundMessage;

  /// No description provided for @conflictMessage.
  ///
  /// In en, this message translates to:
  /// **'This information has changed. Refresh and try again.'**
  String get conflictMessage;

  /// No description provided for @rateLimitedMessage.
  ///
  /// In en, this message translates to:
  /// **'Too many attempts. Wait a little and try again.'**
  String get rateLimitedMessage;

  /// No description provided for @rateLimitedHours.
  ///
  /// In en, this message translates to:
  /// **'Too many tries. Try again in {amount} hours.'**
  String rateLimitedHours(String amount);

  /// No description provided for @rateLimitedMinutes.
  ///
  /// In en, this message translates to:
  /// **'Too many tries. Try again in {amount} minutes.'**
  String rateLimitedMinutes(String amount);

  /// No description provided for @otpIncorrectMessage.
  ///
  /// In en, this message translates to:
  /// **'The verification code is incorrect.'**
  String get otpIncorrectMessage;

  /// No description provided for @otpAttemptsExceededMessage.
  ///
  /// In en, this message translates to:
  /// **'Too many incorrect attempts. Send a new code.'**
  String get otpAttemptsExceededMessage;

  /// No description provided for @otpAlreadyUsedMessage.
  ///
  /// In en, this message translates to:
  /// **'This verification code has already been used. Send a new code.'**
  String get otpAlreadyUsedMessage;

  /// No description provided for @otpNotFoundMessage.
  ///
  /// In en, this message translates to:
  /// **'This verification request was not found. Send a new code.'**
  String get otpNotFoundMessage;

  /// No description provided for @operatorSmsUnavailableMessage.
  ///
  /// In en, this message translates to:
  /// **'We could not send the verification SMS right now. Wait a few minutes and try again.'**
  String get operatorSmsUnavailableMessage;

  /// No description provided for @invalidPhone.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid Bangladeshi mobile number.'**
  String get invalidPhone;

  /// No description provided for @unsupportedOperatorPhone.
  ///
  /// In en, this message translates to:
  /// **'Only Robi (018) and Cirkle (016) numbers can register.'**
  String get unsupportedOperatorPhone;

  /// No description provided for @invalidOtp.
  ///
  /// In en, this message translates to:
  /// **'Enter the complete 6-digit verification code.'**
  String get invalidOtp;

  /// No description provided for @acceptTerms.
  ///
  /// In en, this message translates to:
  /// **'Accept the Terms of Service and Privacy Policy to continue.'**
  String get acceptTerms;

  /// No description provided for @sessionExpiredMessage.
  ///
  /// In en, this message translates to:
  /// **'Your session has ended, for example because you signed out on another phone or changed your password. Sign in again to continue.'**
  String get sessionExpiredMessage;

  /// No description provided for @errorAccountRestricted.
  ///
  /// In en, this message translates to:
  /// **'Marketplace actions are temporarily restricted on your account. See Help & safety for details.'**
  String get errorAccountRestricted;

  /// No description provided for @errorReverificationRequired.
  ///
  /// In en, this message translates to:
  /// **'Verify your identity again to continue. Open Settings, then Identity and skill verification.'**
  String get errorReverificationRequired;

  /// No description provided for @errorAccountSuspended.
  ///
  /// In en, this message translates to:
  /// **'This account is suspended. Contact KAAJ support if you think this is a mistake.'**
  String get errorAccountSuspended;

  /// No description provided for @errorAccountUnavailable.
  ///
  /// In en, this message translates to:
  /// **'This account cannot be used right now.'**
  String get errorAccountUnavailable;

  /// No description provided for @errorSubscriptionRequired.
  ///
  /// In en, this message translates to:
  /// **'Your subscription is inactive or has expired. Renew it in Settings to continue.'**
  String get errorSubscriptionRequired;

  /// No description provided for @errorUserBlocked.
  ///
  /// In en, this message translates to:
  /// **'You can\'t interact with this person.'**
  String get errorUserBlocked;

  /// No description provided for @errorHiringUnavailable.
  ///
  /// In en, this message translates to:
  /// **'This worker can\'t be hired for this job.'**
  String get errorHiringUnavailable;

  /// No description provided for @errorAlreadyApplied.
  ///
  /// In en, this message translates to:
  /// **'You have already applied to this job.'**
  String get errorAlreadyApplied;

  /// No description provided for @errorPayloadTooLarge.
  ///
  /// In en, this message translates to:
  /// **'The file is too large. Choose a smaller photo or document.'**
  String get errorPayloadTooLarge;

  /// No description provided for @errorServiceUnavailable.
  ///
  /// In en, this message translates to:
  /// **'KAAJ is busy right now. Please try again in a few minutes.'**
  String get errorServiceUnavailable;

  /// No description provided for @errorConcurrentUpdate.
  ///
  /// In en, this message translates to:
  /// **'This was just changed somewhere else. Refresh and try again.'**
  String get errorConcurrentUpdate;

  /// No description provided for @errorSlotUnavailable.
  ///
  /// In en, this message translates to:
  /// **'You are not free at this time, or the slot is already taken. Check your availability or choose another time.'**
  String get errorSlotUnavailable;

  /// No description provided for @errorDisputeNotEligible.
  ///
  /// In en, this message translates to:
  /// **'A dispute can\'t be opened for this job at this stage.'**
  String get errorDisputeNotEligible;

  /// No description provided for @errorDisputeWindowClosed.
  ///
  /// In en, this message translates to:
  /// **'The seven-day period for opening a dispute has ended.'**
  String get errorDisputeWindowClosed;

  /// No description provided for @errorDisputeExists.
  ///
  /// In en, this message translates to:
  /// **'A dispute is already open for this job. Follow it in Disputes.'**
  String get errorDisputeExists;

  /// No description provided for @errorMentorApprovalRequired.
  ///
  /// In en, this message translates to:
  /// **'Only approved mentors can do this. Apply to become a mentor first.'**
  String get errorMentorApprovalRequired;

  /// No description provided for @errorMentorSuspended.
  ///
  /// In en, this message translates to:
  /// **'Your mentor profile is suspended.'**
  String get errorMentorSuspended;

  /// No description provided for @errorIdentityRequired.
  ///
  /// In en, this message translates to:
  /// **'Verify your identity (NID and selfie) first.'**
  String get errorIdentityRequired;

  /// No description provided for @errorMentorApplicationPending.
  ///
  /// In en, this message translates to:
  /// **'Your mentor application is being reviewed.'**
  String get errorMentorApplicationPending;

  /// No description provided for @errorMentorAlreadyApproved.
  ///
  /// In en, this message translates to:
  /// **'You are already an approved mentor.'**
  String get errorMentorAlreadyApproved;

  /// No description provided for @errorOpportunityClosed.
  ///
  /// In en, this message translates to:
  /// **'This way to learn is no longer taking applications.'**
  String get errorOpportunityClosed;

  /// No description provided for @errorOwnOpportunity.
  ///
  /// In en, this message translates to:
  /// **'You published this, so you cannot apply to it.'**
  String get errorOwnOpportunity;

  /// No description provided for @errorLearningTermsInvalid.
  ///
  /// In en, this message translates to:
  /// **'Check the terms: a fee is only for \"you pay\", an allowance only for \"you receive\".'**
  String get errorLearningTermsInvalid;

  /// No description provided for @errorNotAWorkJob.
  ///
  /// In en, this message translates to:
  /// **'This is a way to learn, not a job.'**
  String get errorNotAWorkJob;

  /// No description provided for @errorSeatsFull.
  ///
  /// In en, this message translates to:
  /// **'All seats are taken.'**
  String get errorSeatsFull;

  /// No description provided for @errorSessionInFuture.
  ///
  /// In en, this message translates to:
  /// **'A session can only be recorded after it has happened.'**
  String get errorSessionInFuture;

  /// No description provided for @errorEnrolmentNotActive.
  ///
  /// In en, this message translates to:
  /// **'This learning is no longer active.'**
  String get errorEnrolmentNotActive;

  /// No description provided for @errorNoConfirmedSessions.
  ///
  /// In en, this message translates to:
  /// **'The learner must confirm at least one session first.'**
  String get errorNoConfirmedSessions;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['bn', 'en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'bn':
      return AppLocalizationsBn();
    case 'en':
      return AppLocalizationsEn();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
