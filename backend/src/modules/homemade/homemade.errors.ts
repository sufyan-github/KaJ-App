import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";

import { RateLimitException } from "../../common/errors/rate-limit.exception";

/** Home-made product and order errors (docs/api/error-codes.md, bn + en). */
export const homemadeErrors = {
  notFound: () =>
    new NotFoundException({
      code: "NOT_FOUND",
      message: "Not found.",
      messageKey: "error.not_found",
    }),
  areaNeeded: () =>
    new ConflictException({
      code: "AREA_REQUIRED",
      message: "Set your area before offering a product.",
      messageKey: "error.homemade.area_required",
      field: "locationId",
    }),
  productLimit: () =>
    new ConflictException({
      code: "HOMEMADE_PRODUCT_LIMIT",
      message: "A shop can have at most 50 products.",
      messageKey: "error.homemade.product_limit",
    }),
  photoUnavailable: () =>
    new BadRequestException({
      code: "HOMEMADE_PHOTO_UNAVAILABLE",
      message: "One of the photos can't be used. Upload it again.",
      messageKey: "error.homemade.photo_unavailable",
      field: "photoIds",
    }),
  invalid: (field: string, message: string) =>
    new BadRequestException({
      code: "VALIDATION_FAILED",
      message,
      messageKey: "error.validation.failed",
      field,
    }),
  answerNeeded: (questionId: string) =>
    new BadRequestException({
      code: "HOMEMADE_ANSWER_REQUIRED",
      message: "Answer the question before ordering.",
      messageKey: "error.homemade.answer_required",
      field: `answers.${questionId}`,
    }),
  ownProduct: () =>
    new ConflictException({
      code: "OWN_PRODUCT",
      message: "You can't order your own product.",
      messageKey: "error.homemade.own_product",
    }),
  shopPaused: () =>
    new ConflictException({
      code: "SHOP_PAUSED",
      message: "This shop is not taking orders right now.",
      messageKey: "error.homemade.shop_paused",
    }),
  womenOnly: () =>
    new ForbiddenException({
      code: "WOMEN_BUYERS_ONLY",
      message: "This shop only takes orders from women.",
      messageKey: "error.homemade.women_buyers_only",
    }),
  identityNeeded: () =>
    new ConflictException({
      code: "BUYER_IDENTITY_REQUIRED",
      message:
        "Verify your identity once to order from shops for women buyers only.",
      messageKey: "error.homemade.buyer_identity_required",
    }),
  tooManyOrders: () =>
    new RateLimitException(
      {
        action: null,
        code: "HOMEMADE_ORDER_LIMIT",
        details: [],
        field: null,
        message: "You sent many orders today. Try again tomorrow.",
        messageKey: "error.homemade.order_limit",
        retryable: false,
      },
      3_600,
    ),
  notAllowedNow: (status: string) =>
    new ConflictException({
      code: "HOMEMADE_ORDER_CHANGED",
      message: "The order has moved on. Look at it again.",
      messageKey: "error.homemade.order_changed",
      details: [{ status }],
    }),
  offerChanged: () =>
    new ConflictException({
      code: "HOMEMADE_OFFER_CHANGED",
      message: "The seller changed the offer. Look at it again.",
      messageKey: "error.homemade.offer_changed",
    }),
  slugTaken: () =>
    new ConflictException({
      code: "HOMEMADE_KIND_SLUG_TAKEN",
      message: "A kind with this slug already exists.",
      messageKey: "error.homemade.kind_slug_taken",
      field: "slug",
    }),
};
