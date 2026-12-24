import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PaymentStatus, WorkDiaryEntry } from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDay } from "../../common/time/dhaka";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { WORK_ONLY } from "../jobs/opportunity";
import { SaveWorkDiaryEntryDto } from "./dto/work-diary.dto";
import {
  diaryTotals,
  isWritableDay,
  monthRange,
  previousMonth,
  type DiaryAmounts,
} from "./work-diary.rules";

/** `SELF` is the person's own word; `KAAJ` was confirmed by the customer. */
type DiaryItem = DiaryAmounts & {
  id: string;
  source: "SELF" | "KAAJ";
  title: string;
  assignmentId: string | null;
};

@Injectable()
export class WorkDiaryService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async month(userId: string, requested?: string) {
    const month = requested ?? dhakaDay(this.clock.now()).slice(0, 7);
    const [items, before, outstanding] = await Promise.all([
      this.itemsIn(userId, month),
      this.itemsIn(userId, previousMonth(month)),
      this.prisma.workDiaryEntry.aggregate({
        where: { user_id: userId },
        _sum: { amount_poisha: true, received_poisha: true },
      }),
    ]);
    return {
      month,
      items: items.map(serialize),
      totals: diaryTotals(items),
      previousMonth: {
        month: previousMonth(month),
        amountPoisha: diaryTotals(before).amountPoisha,
      },
      // What people still owe, whichever month the work was in.
      outstandingPoisha: (
        (outstanding._sum.amount_poisha ?? 0n) -
        (outstanding._sum.received_poisha ?? 0n)
      ).toString(),
    };
  }

  /**
   * Creates or replaces one entry. The phone picks the id, so an entry
   * written offline and sent twice stays one entry.
   */
  async save(userId: string, id: string, input: SaveWorkDiaryEntryDto) {
    if (!isWritableDay(input.workDate, this.clock.now()))
      throw new BadRequestException("Choose today or an earlier day.");
    if (input.receivedPoisha > input.amountPoisha)
      throw new BadRequestException("Received can't be more than the total.");
    const data = {
      work_date: new Date(`${input.workDate}T00:00:00Z`),
      title: input.title,
      amount_poisha: BigInt(input.amountPoisha),
      received_poisha: BigInt(input.receivedPoisha),
      expense_poisha: BigInt(input.expensePoisha ?? 0),
      minutes_worked: input.minutesWorked ?? null,
      overtime_minutes: input.overtimeMinutes ?? null,
    };
    await this.prisma.workDiaryEntry.createMany({
      data: [{ id, user_id: userId, ...data }],
      skipDuplicates: true,
    });
    // Scoped to the owner: someone else's id changes nothing and is a 404.
    const updated = await this.prisma.workDiaryEntry.updateMany({
      where: { id, user_id: userId },
      data,
    });
    if (updated.count === 0)
      throw new NotFoundException("Diary entry not found.");
    const entry = await this.prisma.workDiaryEntry.findUniqueOrThrow({
      where: { id },
    });
    return serialize(fromEntry(entry));
  }

  /** Deleting twice, or something never uploaded, is not an error. */
  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.workDiaryEntry.deleteMany({
      where: { id, user_id: userId },
    });
  }

  private async itemsIn(userId: string, month: string): Promise<DiaryItem[]> {
    const range = monthRange(month);
    const [entries, payments] = await Promise.all([
      this.prisma.workDiaryEntry.findMany({
        where: { user_id: userId, work_date: range.days },
        orderBy: [{ work_date: "desc" }, { created_at: "desc" }],
      }),
      this.prisma.payment.findMany({
        where: {
          job: WORK_ONLY,
          assignment: { worker_user_id: userId },
          status: PaymentStatus.CASH_RECORDED,
          cash_recorded_at: range.instants,
        },
        select: {
          id: true,
          assignment_id: true,
          worker_earning_poisha: true,
          cash_recorded_at: true,
          job: { select: { title: true } },
          assignment: {
            select: { work_sessions: { select: { minutes_worked: true } } },
          },
        },
      }),
    ]);
    const confirmed = payments.map((payment): DiaryItem => ({
      id: payment.id,
      source: "KAAJ",
      title: payment.job.title,
      assignmentId: payment.assignment_id,
      workDate: dhakaDay(payment.cash_recorded_at!),
      amount: payment.worker_earning_poisha,
      received: payment.worker_earning_poisha,
      expense: 0n,
      minutes: payment.assignment.work_sessions.reduce(
        (total, session) => total + (session.minutes_worked ?? 0),
        0,
      ),
      overtime: 0,
    }));
    return [...entries.map(fromEntry), ...confirmed].sort((a, b) =>
      b.workDate.localeCompare(a.workDate),
    );
  }
}

function fromEntry(entry: WorkDiaryEntry): DiaryItem {
  return {
    id: entry.id,
    source: "SELF",
    title: entry.title,
    assignmentId: null,
    workDate: entry.work_date.toISOString().slice(0, 10),
    amount: entry.amount_poisha,
    received: entry.received_poisha,
    expense: entry.expense_poisha,
    minutes: entry.minutes_worked ?? 0,
    overtime: entry.overtime_minutes ?? 0,
  };
}

function serialize(item: DiaryItem) {
  return {
    id: item.id,
    source: item.source,
    title: item.title,
    assignmentId: item.assignmentId,
    workDate: item.workDate,
    amountPoisha: item.amount.toString(),
    receivedPoisha: item.received.toString(),
    duePoisha: (item.amount - item.received).toString(),
    expensePoisha: item.expense.toString(),
    minutesWorked: item.minutes,
    overtimeMinutes: item.overtime,
  };
}
