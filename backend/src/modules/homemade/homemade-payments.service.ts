import { Inject, Injectable } from "@nestjs/common";
import {
  HomemadeOrderStatus,
  HomemadePayment,
  HomemadePaymentKind,
  HomemadePaymentStatus,
  Prisma,
} from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { FeatureSwitches } from "../feature-switches/feature-switches";
import { FeatureSwitchesService } from "../feature-switches/feature-switches.service";
import { SubmitHomemadePaymentDto } from "./dto/homemade.dto";
import { homemadeErrors } from "./homemade.errors";
import {
  advanceOf,
  PAYMENT_CONFIG_KEY,
  PaymentConfig,
  paymentConfig,
} from "./homemade.rules";

type Client = Prisma.TransactionClient;

/** What the payment rules need to know of an order. */
export interface PaidOrder {
  id: string;
  status: HomemadeOrderStatus;
  offer_total_poisha: bigint | null;
  advance_poisha: bigint | null;
  send_fee_poisha: bigint | null;
}

/**
 * Advances paid by hand to KAAJ's own bKash number. KAAJ is always named as
 * the receiver; the seller gets the money once the buyer has the product.
 * Nothing new starts while the switch is off or no number is set, but money
 * already taken can always be passed on or returned.
 */
@Injectable()
export class HomemadePaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly switches: FeatureSwitchesService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** The settings while advances can be taken, else null. */
  async active(): Promise<PaymentConfig | null> {
    if (!(await this.switches.isOn(FeatureSwitches.homemadeAdvance)))
      return null;
    const saved = await this.prisma.configSetting.findUnique({
      where: { key: PAYMENT_CONFIG_KEY },
      select: { value_json: true },
    });
    const config = paymentConfig(saved?.value_json);
    return config.bkashNumber ? config : null;
  }

  /** What to ask before an order is confirmed; null for nothing. */
  async advanceFor(total: bigint, sellerPercent: number) {
    const config = await this.active();
    if (!config) return null;
    const advance = advanceOf(
      total,
      Math.min(sellerPercent, config.maxAdvancePercent),
    );
    return advance > 0n
      ? { advance, fee: BigInt(config.sendFeeTaka) * 100n }
      : null;
  }

  /** The two parts of the price as they are paid to KAAJ. */
  dueFor(order: PaidOrder, kind: HomemadePaymentKind) {
    const advance = order.advance_poisha ?? 0n;
    const fee = order.send_fee_poisha ?? 0n;
    return kind === HomemadePaymentKind.ADVANCE
      ? { amount: advance, fee }
      : // Both parts go to the seller in one transfer, so one fee is enough.
        { amount: (order.offer_total_poisha ?? 0n) - advance, fee: 0n };
  }

  /** Saves the buyer's transaction id; one still unchecked is replaced. */
  async submit(
    order: PaidOrder,
    kind: HomemadePaymentKind,
    input: SubmitHomemadePaymentDto,
  ): Promise<void> {
    if (!(await this.active())) throw homemadeErrors.paymentsOff();
    const due = this.dueFor(order, kind);
    if (due.amount <= 0n) throw homemadeErrors.paymentsOff();
    const active_key = `${order.id}:${kind}`;
    const data = {
      trx_id: input.trxId,
      active_trx_id: input.trxId,
      sender_number: input.senderNumber,
    };
    try {
      await this.prisma.$transaction(async (transaction) => {
        const current = await transaction.homemadePayment.findUnique({
          where: { active_key },
        });
        if (!current) {
          await transaction.homemadePayment.create({
            data: {
              ...data,
              order_id: order.id,
              kind,
              amount_poisha: due.amount,
              fee_poisha: due.fee,
              active_key,
            },
          });
          return;
        }
        const changed = await transaction.homemadePayment.updateMany({
          where: { id: current.id, status: HomemadePaymentStatus.SUBMITTED },
          data,
        });
        if (!changed.count) throw homemadeErrors.paymentMoved(current.status);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw homemadeErrors.trxUsed();
      throw error;
    }
  }

  /**
   * When an order ends: money that was checked is now owed to someone. Money
   * not checked yet is decided when staff check it.
   */
  async settle(
    transaction: Client,
    orderId: string,
    to: { advance: "BUYER" | "SELLER"; rest: "BUYER" | "SELLER" },
  ): Promise<void> {
    for (const [kind, side] of [
      [HomemadePaymentKind.ADVANCE, to.advance],
      [HomemadePaymentKind.REST, to.rest],
    ] as const)
      await transaction.homemadePayment.updateMany({
        where: {
          order_id: orderId,
          kind,
          status: HomemadePaymentStatus.VERIFIED,
        },
        data: { status: owedTo(side), updated_at: this.clock.now() },
      });
  }
}

export const owedTo = (side: "BUYER" | "SELLER") =>
  side === "SELLER"
    ? HomemadePaymentStatus.PAYOUT_DUE
    : HomemadePaymentStatus.REFUND_DUE;

/** For the buyer and the seller; the buyer's number is the buyer's own. */
export function serializePayment(row: HomemadePayment, forBuyer: boolean) {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    amountPoisha: row.amount_poisha.toString(),
    paidPoisha: (row.amount_poisha + row.fee_poisha).toString(),
    ...(forBuyer
      ? {
          trxId: row.trx_id,
          senderNumber: row.sender_number,
          rejectReason: row.reject_reason,
        }
      : {}),
    // The proof of a transfer is for whoever it went to.
    sentReference:
      (forBuyer && row.status === HomemadePaymentStatus.REFUNDED) ||
      (!forBuyer && row.status === HomemadePaymentStatus.PAID_OUT)
        ? row.sent_trx_id
        : null,
    sentAt: row.sent_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
  };
}
