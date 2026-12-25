import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { HomemadePaymentKind } from "@prisma/client";

import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Idempotent } from "../../common/idempotency/idempotency";
import { Policy } from "../../common/policy/policy.decorator";
import { Policies } from "../../common/policy/policy.types";
import { AccessTokenClaims } from "../auth/auth-token.service";
import { RequiresFeature } from "../feature-switches/feature-switch.guard";
import { FeatureSwitches } from "../feature-switches/feature-switches";
import {
  SubscriptionFeature,
  SubscriptionFeatures,
} from "../subscriptions/subscription-feature";
import {
  CreateHomemadeOrderDto,
  CreateHomemadeProductDto,
  HomemadeAgreeDto,
  HomemadeCloseDto,
  HomemadeListQueryDto,
  HomemadeOfferDto,
  HomemadeOrdersQueryDto,
  HomemadeProblemDto,
  HomemadeReviewDto,
  SaveHomemadePayoutDto,
  SaveHomemadeShopDto,
  SubmitHomemadePaymentDto,
  UpdateHomemadeProductDto,
} from "./dto/homemade.dto";
import { HomemadeOrdersService } from "./homemade-orders.service";
import { HomemadeProductsService } from "./homemade-products.service";

/**
 * Home-made products and their orders. Looking, and every step of an order
 * that has begun, is free and stays open while the switch is off; offering
 * and ordering need the subscription.
 */
@ApiTags("homemade")
@Controller("homemade")
export class HomemadeController {
  constructor(
    private readonly products: HomemadeProductsService,
    private readonly orders: HomemadeOrdersService,
  ) {}

  @Get("products")
  @Policy(Policies.authenticated())
  @RequiresFeature(FeatureSwitches.homemade)
  list(
    @CurrentUser() claims: AccessTokenClaims,
    @Query() query: HomemadeListQueryDto,
  ) {
    return this.products.list(claims.sub, query);
  }

  @Get("nearby")
  @Policy(Policies.authenticated())
  @RequiresFeature(FeatureSwitches.homemade)
  nearby(@CurrentUser() claims: AccessTokenClaims) {
    return this.products.nearby(claims.sub);
  }

  @Get("products/:id")
  @Policy(Policies.authenticated())
  @RequiresFeature(FeatureSwitches.homemade)
  get(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.products.get(claims.sub, id);
  }

  @Post("products")
  @Policy(Policies.authenticated())
  @Idempotent("homemade-product")
  @RequiresFeature(FeatureSwitches.homemade)
  @SubscriptionFeature(SubscriptionFeatures.homemadeSelling)
  create(
    @CurrentUser() claims: AccessTokenClaims,
    @Body() body: CreateHomemadeProductDto,
  ) {
    return this.products.create(claims.sub, body);
  }

  @Put("products/:id")
  @Policy(Policies.authenticated())
  @RequiresFeature(FeatureSwitches.homemade)
  @SubscriptionFeature(SubscriptionFeatures.homemadeSelling)
  update(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: UpdateHomemadeProductDto,
  ) {
    return this.products.update(claims.sub, id, body);
  }

  @Delete("products/:id")
  @Policy(Policies.authenticated())
  remove(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.products.remove(claims.sub, id);
  }

  @Get("shop")
  @Policy(Policies.authenticated())
  shop(@CurrentUser() claims: AccessTokenClaims) {
    return this.products.shop(claims.sub);
  }

  @Put("shop")
  @Policy(Policies.authenticated())
  saveShop(
    @CurrentUser() claims: AccessTokenClaims,
    @Body() body: SaveHomemadeShopDto,
  ) {
    return this.products.saveShop(claims.sub, body);
  }

  @Put("shop/payout")
  @Policy(Policies.authenticated())
  savePayout(
    @CurrentUser() claims: AccessTokenClaims,
    @Body() body: SaveHomemadePayoutDto,
  ) {
    return this.products.savePayout(claims.sub, body);
  }

  @Post("products/:id/orders")
  @Policy(Policies.authenticated())
  @Idempotent("homemade-order")
  @RequiresFeature(FeatureSwitches.homemade)
  @SubscriptionFeature(SubscriptionFeatures.homemadeOrdering)
  order(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: CreateHomemadeOrderDto,
  ) {
    return this.orders.create(claims.sub, id, body);
  }

  @Get("orders")
  @Policy(Policies.authenticated())
  orderList(
    @CurrentUser() claims: AccessTokenClaims,
    @Query() query: HomemadeOrdersQueryDto,
  ) {
    return this.orders.list(claims.sub, query);
  }

  @Get("orders/:id")
  @Policy(Policies.authenticated())
  orderDetail(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.orders.get(claims.sub, id);
  }

  @Post("orders/:id/offer")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  @SubscriptionFeature(SubscriptionFeatures.homemadeSelling)
  offer(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeOfferDto,
  ) {
    return this.orders.offer(claims.sub, id, body);
  }

  @Post("orders/:id/agree")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  agree(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeAgreeDto,
  ) {
    return this.orders.agree(claims.sub, id, body);
  }

  @Post("orders/:id/decline")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  decline(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeCloseDto,
  ) {
    return this.orders.decline(claims.sub, id, body);
  }

  @Post("orders/:id/cancel")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  cancel(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeCloseDto,
  ) {
    return this.orders.cancel(claims.sub, id, body);
  }

  @Post("orders/:id/ready")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  ready(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.orders.ready(claims.sub, id);
  }

  @Post("orders/:id/received")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  received(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.orders.received(claims.sub, id);
  }

  /** The transaction id of the advance the buyer sent to KAAJ. */
  @Post("orders/:id/pay-advance")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  payAdvance(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SubmitHomemadePaymentDto,
  ) {
    return this.orders.pay(claims.sub, id, HomemadePaymentKind.ADVANCE, body);
  }

  @Post("orders/:id/pay-rest")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  payRest(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SubmitHomemadePaymentDto,
  ) {
    return this.orders.pay(claims.sub, id, HomemadePaymentKind.REST, body);
  }

  @Post("orders/:id/start")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  start(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.orders.start(claims.sub, id);
  }

  @Post("orders/:id/hand-over")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  handOver(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.orders.handOver(claims.sub, id);
  }

  @Post("orders/:id/problem")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  problem(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeProblemDto,
  ) {
    return this.orders.problem(claims.sub, id, body);
  }

  @Post("orders/:id/review")
  @Policy(Policies.authenticated())
  @HttpCode(200)
  review(
    @CurrentUser() claims: AccessTokenClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: HomemadeReviewDto,
  ) {
    return this.orders.review(claims.sub, id, body);
  }
}
