import { ConflictException, Injectable } from "@nestjs/common";

import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { audit } from "../learning/learning-admin.service";
import { found, person, personOf } from "./tracking-shared";

const MESSAGES = 30;

/**
 * The only way staff read a chat: somebody in it reported it. They see the
 * last messages up to the report, nothing later, and each look is recorded.
 */
@Injectable()
export class AdminReportedChatService {
  constructor(private readonly prisma: PrismaService) {}

  async read(
    reportId: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const report = found(
      await this.prisma.report.findUnique({
        where: { id: reportId },
        include: { reporter: person, subject: person },
      }),
    );
    const conversationId = await this.conversationOf(report);
    if (!conversationId)
      throw new ConflictException({
        code: "REPORT_HAS_NO_CHAT",
        message: "This report is not about a chat.",
        messageKey: "error.admin.report_has_no_chat",
      });
    // Written first: nobody reads a chat without a record of it.
    await this.prisma.auditLog.create({
      data: audit(
        actor,
        context,
        "ADMIN_REPORTED_CHAT_VIEWED",
        "REPORT",
        reportId,
        null,
        { conversationId },
      ),
    });
    const messages = await this.prisma.message.findMany({
      where: {
        conversation_id: conversationId,
        created_at: { lte: report.created_at },
      },
      include: { sender: person },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      take: MESSAGES,
    });
    return {
      reportId,
      reporter: personOf(report.reporter),
      subject: report.subject ? personOf(report.subject) : null,
      reportedAt: report.created_at,
      items: messages.reverse().map((message) => ({
        id: message.id,
        sender: message.sender ? personOf(message.sender) : null,
        isReporter: message.sender_user_id === report.reporter_user_id,
        type: message.type,
        isReported: message.id === report.target_id,
        // Taken back before the report: gone. Taken back after it: staff
        // still see what was reported.
        isDeleted: takenBack(message.deleted_at, report.created_at),
        body: takenBack(message.deleted_at, report.created_at)
          ? null
          : message.body,
        createdAt: message.created_at,
      })),
    };
  }

  /** A report is about a whole chat, or about one message in it. */
  private async conversationOf(report: {
    target_id: string;
    target_type: string;
  }): Promise<string | null> {
    if (report.target_type === "CONVERSATION") return report.target_id;
    if (report.target_type !== "MESSAGE") return null;
    const message = await this.prisma.message.findUnique({
      select: { conversation_id: true },
      where: { id: report.target_id },
    });
    return message?.conversation_id ?? null;
  }
}

const takenBack = (deletedAt: Date | null, reportedAt: Date) =>
  deletedAt !== null && deletedAt <= reportedAt;
