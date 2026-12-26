import { HttpStatus } from "@nestjs/common";
import { KajHttpException } from "../../common/errors/kaj-http.exception";
import { RateLimitException } from "../../common/errors/rate-limit.exception";

export function passwordError(
  code: string,
  message: string,
  status = HttpStatus.BAD_REQUEST,
) {
  return new KajHttpException(
    {
      action: null,
      code,
      details: [],
      field: null,
      message,
      messageKey: `error.auth.${code.toLowerCase()}`,
      retryable: false,
    },
    status,
  );
}

/** Carries the wait, so the app can say when to try again. */
export function passwordRateLimitError(retryAfterSeconds: number) {
  return new RateLimitException(
    {
      action: null,
      code: "AUTH_RATE_LIMITED",
      details: [],
      field: null,
      message: "Too many attempts. Please try again later.",
      messageKey: "error.auth.auth_rate_limited",
      retryable: true,
    },
    retryAfterSeconds,
  );
}
