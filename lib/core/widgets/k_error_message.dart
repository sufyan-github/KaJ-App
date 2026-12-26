import 'package:flutter/material.dart';
import 'package:intl/intl.dart' show NumberFormat;

import '../../l10n/generated/app_localizations.dart';
import '../errors/failure.dart';
import '../errors/server_code_copy.dart';
import '../theme/app_theme.dart';

class KErrorMessage extends StatelessWidget {
  const KErrorMessage({required this.failure, super.key});

  final Failure failure;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(KSpacing.md),
        decoration: BoxDecoration(
          color: KColors.danger.withValues(alpha: 0.08),
          border: Border.all(color: KColors.danger.withValues(alpha: 0.35)),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.info_outline, color: KColors.danger),
                const SizedBox(width: KSpacing.sm),
                Expanded(
                  child: Text(
                    localizedFailureMessage(l10n, failure),
                    style: const TextStyle(
                      color: KColors.danger,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// The app's own message for a stable server error code the person can act
/// on, or null for codes the app has no specific copy for.
String? serverCodeMessage(AppLocalizations l10n, Failure failure) =>
    _fromMessageKey(l10n, failure.messageKey) ?? _fromCode(l10n, failure);

/// The context-precise copy for a message key the app knows.
String? _fromMessageKey(AppLocalizations l10n, String? key) {
  final copy = key == null ? null : serverMessageKeyCopy[key];
  if (copy == null) return null;
  return l10n.localeName.startsWith('bn') ? copy.bn : copy.en;
}

String? _fromCode(AppLocalizations l10n, Failure failure) =>
    switch (failure.code) {
      'ACCOUNT_RESTRICTED' => l10n.errorAccountRestricted,
      'REVERIFICATION_REQUIRED' => l10n.errorReverificationRequired,
      'ACCOUNT_SUSPENDED' => l10n.errorAccountSuspended,
      'ACCOUNT_UNAVAILABLE' => l10n.errorAccountUnavailable,
      'SUBSCRIPTION_REQUIRED' => l10n.errorSubscriptionRequired,
      'USER_BLOCKED' => l10n.errorUserBlocked,
      'HIRING_UNAVAILABLE' => l10n.errorHiringUnavailable,
      'ALREADY_APPLIED' => l10n.errorAlreadyApplied,
      'PAYLOAD_TOO_LARGE' => l10n.errorPayloadTooLarge,
      'SERVICE_UNAVAILABLE' => l10n.errorServiceUnavailable,
      'CONCURRENT_UPDATE' => l10n.errorConcurrentUpdate,
      'RATE_LIMITED' => _waitMessage(l10n, failure),
      'SLOT_UNAVAILABLE' => l10n.errorSlotUnavailable,
      'DISPUTE_NOT_ELIGIBLE' => l10n.errorDisputeNotEligible,
      'DISPUTE_WINDOW_CLOSED' => l10n.errorDisputeWindowClosed,
      'DISPUTE_EXISTS' => l10n.errorDisputeExists,
      'MENTOR_APPROVAL_REQUIRED' => l10n.errorMentorApprovalRequired,
      'OPPORTUNITY_CLOSED' => l10n.errorOpportunityClosed,
      'SEATS_FULL' => l10n.errorSeatsFull,
      'SESSION_IN_FUTURE' => l10n.errorSessionInFuture,
      'ENROLMENT_NOT_ACTIVE' => l10n.errorEnrolmentNotActive,
      'NO_CONFIRMED_SESSIONS' => l10n.errorNoConfirmedSessions,
      'OWN_OPPORTUNITY' => l10n.errorOwnOpportunity,
      'LEARNING_TERMS_INVALID' => l10n.errorLearningTermsInvalid,
      'NOT_A_WORK_JOB' => l10n.errorNotAWorkJob,
      'MENTOR_SUSPENDED' => l10n.errorMentorSuspended,
      'IDENTITY_REQUIRED' => l10n.errorIdentityRequired,
      'MENTOR_APPLICATION_PENDING' => l10n.errorMentorApplicationPending,
      'MENTOR_ALREADY_APPROVED' => l10n.errorMentorAlreadyApproved,
      // Until the server sends SLOT_UNAVAILABLE it sends a plain CONFLICT
      // with this reason.
      'CONFLICT' when failure.message.contains('not available for this slot') =>
        l10n.errorSlotUnavailable,
      _ =>
        _fromServerTable(l10n, failure.code) ??
            switch (failure.kind) {
              FailureKind.network => l10n.offlineMessage,
              FailureKind.timeout => l10n.timeoutMessage,
              _ => null,
            },
    };

/// Names the wait when the server gave one: "try again in 12 minutes".
String _waitMessage(AppLocalizations l10n, Failure failure) {
  final wait = failure.retryAfter;
  if (wait == null) return l10n.rateLimitedMessage;
  final minutes = (wait.inSeconds / 60).ceil();
  final isHours = minutes > 90;
  final amount = NumberFormat.decimalPattern(
    l10n.localeName,
  ).format(isHours ? (minutes / 60).ceil() : minutes);
  return isHours
      ? l10n.rateLimitedHours(amount)
      : l10n.rateLimitedMinutes(amount);
}

String? _fromServerTable(AppLocalizations l10n, String? code) {
  final copy = code == null ? null : serverCodeCopy[code];
  if (copy == null) return null;
  return l10n.localeName.startsWith('bn') ? copy.bn : copy.en;
}

String localizedFailureMessage(AppLocalizations l10n, Failure failure) =>
    serverCodeMessage(l10n, failure) ??
    switch (failure.code) {
      'AUTH_INVALID_PHONE' => l10n.invalidPhone,
      'AUTH_INVALID_CREDENTIALS' => l10n.passwordInvalidCredentials,
      'PASSWORD_INVALID' => l10n.passwordRules,
      'PASSWORD_ALREADY_SET' => l10n.passwordAlreadySet,
      'PASSWORD_SUBSCRIPTION_REQUIRED' => l10n.passwordSubscriptionRequired,
      'AUTH_RATE_LIMITED' => _waitMessage(l10n, failure),
      'AUTH_UNSUPPORTED_OPERATOR' => l10n.unsupportedOperatorPhone,
      'OTP_INVALID' || 'AUTH_OTP_INVALID' => l10n.otpIncorrectMessage,
      'OTP_EXPIRED' || 'AUTH_OTP_EXPIRED' => l10n.codeExpired,
      'OTP_RATE_LIMITED' => _waitMessage(l10n, failure),
      'OTP_ATTEMPTS_EXCEEDED' ||
      'AUTH_OTP_ATTEMPTS_EXCEEDED' => l10n.otpAttemptsExceededMessage,
      'OPERATOR_SMS_UNAVAILABLE' => l10n.operatorSmsUnavailableMessage,
      'OTP_ALREADY_USED' => l10n.otpAlreadyUsedMessage,
      'OTP_CHALLENGE_NOT_FOUND' => l10n.otpNotFoundMessage,
      _ => switch (failure.kind) {
        FailureKind.network => l10n.offlineMessage,
        FailureKind.timeout => l10n.timeoutMessage,
        FailureKind.unauthorized => l10n.unauthorizedMessage,
        FailureKind.forbidden => l10n.forbiddenMessage,
        FailureKind.validation => l10n.validationMessage,
        FailureKind.notFound => l10n.notFoundMessage,
        FailureKind.conflict => l10n.conflictMessage,
        FailureKind.rateLimited => _waitMessage(l10n, failure),
        FailureKind.server || FailureKind.unknown => l10n.unexpectedMessage,
      },
    };
