class OtpChallenge {
  const OtpChallenge({
    required this.id,
    required this.phone,
    required this.expiresInSeconds,
  });

  final String id;
  final String phone;
  final int expiresInSeconds;
}

/// The server's own pause between two codes for one number. A shorter wait
/// here would offer a button that is refused.
const otpResendSeconds = 60;
