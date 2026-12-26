import { HttpStatus } from "@nestjs/common";

import { KajHttpException } from "../../common/errors/kaj-http.exception";

export interface OperatorCancelInstructions {
  shortCode: string;
  smsKeyword: string;
}

export function operatorSmsUnavailableError(): KajHttpException {
  return new KajHttpException(
    {
      action: null,
      code: "OPERATOR_SMS_UNAVAILABLE",
      details: [],
      field: null,
      message:
        "The verification code could not be sent by the mobile operator right now. Please try again shortly.",
      messageKey: "error.auth.operator_sms_unavailable",
      retryable: true,
    },
    HttpStatus.SERVICE_UNAVAILABLE,
  );
}

/** The carrier refuses this one number; another number may work. */
export function operatorNumberBlockedError(): KajHttpException {
  return new KajHttpException(
    {
      action: null,
      code: "OPERATOR_NUMBER_BLOCKED",
      details: [],
      field: "phone",
      message:
        "The mobile operator does not send verification codes to this number. Use another Robi or Cirkle number.",
      messageKey: "error.auth.operator_number_blocked",
      retryable: false,
    },
    HttpStatus.UNPROCESSABLE_ENTITY,
  );
}

export function operatorUnsubscribeFailedError(
  instructions: OperatorCancelInstructions,
): KajHttpException {
  return new KajHttpException(
    {
      action: { type: "SEND_OPERATOR_STOP_SMS" },
      code: "OPERATOR_UNSUBSCRIBE_FAILED",
      details: [
        {
          shortCode: instructions.shortCode,
          smsKeyword: instructions.smsKeyword,
        },
      ],
      field: null,
      message: `The operator could not stop the subscription right now. Send "${instructions.smsKeyword}" to ${instructions.shortCode} or try again shortly.`,
      messageKey: "error.subscription.operator_unsubscribe_failed",
      retryable: true,
    },
    HttpStatus.SERVICE_UNAVAILABLE,
  );
}

/** E1378: the number has too little balance for the operator's charge. */
export function operatorLowBalanceError(): KajHttpException {
  return new KajHttpException(
    {
      action: null,
      code: "OPERATOR_LOW_BALANCE",
      details: [],
      field: null,
      message:
        "This number does not have enough mobile balance. Recharge it and try again.",
      messageKey: "error.auth.operator_low_balance",
      retryable: false,
    },
    HttpStatus.UNPROCESSABLE_ENTITY,
  );
}
