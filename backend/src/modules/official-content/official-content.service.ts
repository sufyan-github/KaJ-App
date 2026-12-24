import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  ApplicationStatus,
  GroupVisibility,
  MentorStatus,
  Prisma,
  RoleMode,
  SessionStatus,
  TrustLevel,
  UserStatus,
} from "@prisma/client";

import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { BusinessesService } from "../business/businesses.service";
import { GroupsService } from "../community/groups.service";
import { SessionsService } from "../experts/sessions.service";
import { JobsService } from "../jobs/jobs.service";
import { isWork } from "../jobs/opportunity";
import { LearningEnrolmentsService } from "../learning/learning-enrolments.service";
import { LearningService } from "../learning/learning.service";
import { NotificationsService } from "../notifications/notifications.service";
import {
  OFFICIAL_ACCOUNT_EMAIL,
  OFFICIAL_ACCOUNT_NAME,
} from "./official-account";
import {
  OfficialBusinessDto,
  OfficialGroupDto,
  OfficialJobDto,
  OfficialLearningDto,
  OfficialSessionDto,
} from "./official-content.dto";

/**
 * Adds jobs, learning, businesses, groups and events from the console, in the
 * KAAJ team's name and through the same services (and rules) the app uses,
 * and answers the applications those get.
 */
@Injectable()
export class OfficialContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly learning: LearningService,
    private readonly enrolments: LearningEnrolmentsService,
    private readonly businesses: BusinessesService,
    private readonly groups: GroupsService,
    private readonly sessions: SessionsService,
    private readonly notifications: NotificationsService,
  ) {}

  async createJob(
    { reason, ...input }: OfficialJobDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const owner = await this.account();
    const draft = await this.jobs.create(owner, input);
    const published = await this.orDiscardJob(draft.id, () =>
      this.jobs.publish(owner, draft.id),
    );
    await this.record(actor, "JOB", draft.id, input.title, reason, context);
    return { id: published.id, status: published.status };
  }

  async createLearning(
    { reason, ...input }: OfficialLearningDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const owner = await this.account();
    const draft = await this.learning.create(owner, input);
    const published = await this.orDiscardJob(draft.id, () =>
      this.learning.publish(owner, draft.id),
    );
    await this.record(actor, "JOB", draft.id, input.title, reason, context);
    return { id: published.id };
  }

  async createBusiness(
    { reason, ...input }: OfficialBusinessDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const owner = await this.account();
    const created = await this.businesses.create(owner, input, {
      unlimited: true,
    });
    await this.record(
      actor,
      "BUSINESS",
      created.id,
      input.name,
      reason,
      context,
    );
    return { id: created.id };
  }

  async createGroup(
    { reason, ...input }: OfficialGroupDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    // Private and women-only groups need a member who approves each request,
    // which this account cannot do.
    if (input.womenOnly || input.visibility === GroupVisibility.PRIVATE)
      throw new ConflictException(
        "A KAAJ team group must be public and open to everyone.",
      );
    const owner = await this.account();
    const created = await this.groups.create(owner, input, {
      unlimited: true,
    });
    await this.record(
      actor,
      "COMMUNITY_GROUP",
      created.id,
      input.name,
      reason,
      context,
    );
    return { id: created.id };
  }

  async createSession(
    { reason, groupId, ...input }: OfficialSessionDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const owner = await this.account();
    // Outside a group only the host and the invited would ever see it.
    const group = await this.prisma.communityGroup.findFirst({
      where: {
        id: groupId,
        created_by_user_id: owner,
        deleted_at: null,
        hidden_at: null,
      },
      select: { id: true },
    });
    if (!group)
      throw new ConflictException("Choose an open group of the KAAJ team.");
    const draft = await this.sessions.createForGroup(owner, group.id, input);
    try {
      await this.sessions.publish(owner, draft.id);
    } catch (error) {
      await this.prisma.session.update({
        where: { id: draft.id },
        data: { status: SessionStatus.CANCELLED },
      });
      throw error;
    }
    await this.record(actor, "SESSION", draft.id, input.title, reason, context);
    return { id: draft.id };
  }

  /** Approve or decline someone who applied to something KAAJ added. */
  async decideApplication(
    id: string,
    approve: boolean,
    reason: string,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const owner = await this.account();
    const application = await this.prisma.application.findUnique({
      where: { id },
      include: { job: true },
    });
    // Hiring for someone else's job stays that person's own decision.
    if (!application || application.job.poster_user_id !== owner)
      throw new NotFoundException();
    const work = isWork(application.job);
    if (approve && work) await this.jobs.acceptApplication(owner, id, {});
    else if (approve) await this.enrolments.accept(owner, id);
    else if (work) await this.declineWork(application);
    else await this.enrolments.decline(owner, id);
    const status = approve
      ? ApplicationStatus.ACCEPTED
      : ApplicationStatus.REJECTED;
    await this.audit(
      actor,
      approve ? "ADMIN_APPLICATION_APPROVED" : "ADMIN_APPLICATION_DECLINED",
      "APPLICATION",
      id,
      { status, reason },
      context,
    );
    return { id, status };
  }

  private async declineWork(
    application: Prisma.ApplicationGetPayload<{ include: { job: true } }>,
  ) {
    const updated = await this.prisma.application.updateMany({
      where: { id: application.id, status: ApplicationStatus.PENDING },
      data: { status: ApplicationStatus.REJECTED, responded_at: new Date() },
    });
    if (updated.count !== 1)
      throw new ConflictException("Application is no longer pending.");
    await this.notifications.create({
      userId: application.worker_user_id,
      type: "APPLICATION_DECLINED",
      title: "আবেদনের ফল",
      body: `${application.job.title} কাজে এবার আপনাকে নেওয়া যায়নি।`,
      payload: { route: `/jobs/${application.job_id}` },
      dedupeKey: `application-declined:${application.id}`,
    });
  }

  /** A draft that cannot be published must not pile up unseen. */
  private async orDiscardJob<T>(id: string, publish: () => Promise<T>) {
    try {
      return await publish();
    } catch (error) {
      await this.prisma.job.update({
        where: { id },
        data: { deleted_at: new Date() },
      });
      throw error;
    }
  }

  /** The account's id; made the first time something is added. */
  private async account(): Promise<string> {
    const find = () =>
      this.prisma.user.findUnique({
        where: { email: OFFICIAL_ACCOUNT_EMAIL },
        select: { id: true },
      });
    const existing = await find();
    if (existing) return existing.id;
    try {
      const created = await this.prisma.user.create({
        data: {
          email: OFFICIAL_ACCOUNT_EMAIL,
          status: UserStatus.ACTIVE,
          role_modes: [RoleMode.CUSTOMER, RoleMode.BUSINESS, RoleMode.MENTOR],
          active_role: RoleMode.CUSTOMER,
          profile: {
            create: {
              display_name: OFFICIAL_ACCOUNT_NAME,
              show_full_name: true,
              trust_level: TrustLevel.IDENTITY,
              // May publish learning, but is not a mentor to pick from a list.
              mentor_status: MentorStatus.APPROVED,
              mentor_accepting: false,
              discoverable: false,
            },
          },
        },
        select: { id: true },
      });
      return created.id;
    } catch (error) {
      // Two first additions at once: the other request made it.
      const other = await find();
      if (other) return other.id;
      throw error;
    }
  }

  private record(
    actor: AdminActor,
    entity: string,
    id: string,
    title: string,
    reason: string,
    context: AdminRequestContext,
  ) {
    return this.audit(
      actor,
      "ADMIN_CONTENT_ADDED",
      entity,
      id,
      { title, reason },
      context,
    );
  }

  private async audit(
    actor: AdminActor,
    action: string,
    entity: string,
    entityId: string,
    after: Prisma.InputJsonObject,
    context: AdminRequestContext,
  ) {
    await this.prisma.auditLog.create({
      data: {
        actor_user_id: actor.userId,
        action,
        entity,
        entity_id: entityId,
        after_json: after,
        ip: context.ip,
        ua: context.ua,
      },
    });
  }
}
