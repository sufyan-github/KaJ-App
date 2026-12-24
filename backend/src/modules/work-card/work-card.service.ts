import {
  ConflictException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AssignmentStatus,
  PhotoVisibility,
  Prisma,
  RoleMode,
  TrustLevel,
} from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDay } from "../../common/time/dhaka";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { STORAGE_PORT, StoragePort } from "../../infra/storage/storage.port";
import { WORK_ONLY } from "../jobs/opportunity";
import { ACTIVE_ACCOUNT } from "../safety/account-cascade";
import { TrainingCertificatesService } from "../training/training-certificates.service";
import {
  generateCertificateCode,
  normalizeCertificateCode,
} from "../training/training.rules";
import { visibleDisplayName } from "../users/public-profile.projection";
import { UpdateWorkCardDto } from "./dto/work-card.dto";

const WORK_PHOTOS = 3;
const CERTIFICATES = 3;

/**
 * Whose card may be public: an active worker whose NID and selfie KAAJ has
 * approved. Checked on every page view, so a suspension closes the card.
 */
const VERIFIED_WORKER = {
  ...ACTIVE_ACCOUNT,
  reverification_required: false,
  role_modes: { has: RoleMode.WORKER },
  profile: {
    is: { trust_level: { notIn: [TrustLevel.NONE, TrustLevel.PHONE] } },
  },
} satisfies Prisma.UserWhereInput;

const personSelect = {
  id: true,
  work_card: true,
  profile: {
    select: {
      display_name: true,
      show_full_name: true,
      photo_key: true,
      photo_visibility: true,
      primary_location: { select: { name_bn: true, name_en: true } },
    },
  },
  worker_profile: { select: { rating_avg: true, rating_count: true } },
  skills: {
    select: { skill: { select: { name_bn: true, name_en: true } } },
    orderBy: [{ is_verified: "desc" }, { created_at: "asc" }],
    take: 1,
  },
  portfolio_items: {
    where: { document: { deleted_at: null, is_sensitive: false } },
    select: { document: { select: { storage_key: true } } },
    orderBy: [{ sort_order: "asc" }, { created_at: "asc" }],
    take: WORK_PHOTOS,
  },
} satisfies Prisma.UserSelect;

type Person = Prisma.UserGetPayload<{ select: typeof personSelect }>;
type Named = { nameBn: string; nameEn: string };

/**
 * What a card says. Never a phone or NID number, and none of the free text a
 * person writes (bio, captions), which could hold one.
 */
export interface WorkCardFacts {
  displayName: string;
  photoUrl: string | null;
  work: Named | null;
  area: Named | null;
  completedJobs: number;
  /** Null until somebody has rated them. */
  rating: string | null;
  ratingCount: number;
  certificates: Named[];
  workPhotoUrls: string[];
}

@Injectable()
export class WorkCardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly certificates: TrainingCertificatesService,
    private readonly config: ConfigService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** The public website, when one is set up. */
  get siteUrl(): string | null {
    return (
      this.config.get<string>("PUBLIC_SITE_URL")?.replace(/\/+$/, "") ?? null
    );
  }

  async mine(userId: string, apiOrigin: string) {
    const [person, verified] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: personSelect,
      }),
      this.isVerified(userId),
    ]);
    const card = person.work_card;
    const showPhoto = photoShown(person);
    const code = verified ? (card?.code ?? null) : null;
    const thisMonth = card?.views_month?.getTime() === this.month().getTime();
    return {
      isVerified: verified,
      active: code !== null,
      url: code ? `${this.siteUrl ?? apiOrigin}/card/${code}` : null,
      showPhoto,
      viewsThisMonth: card && thisMonth ? card.views : 0,
      card: await this.facts(person, showPhoto),
    };
  }

  async update(userId: string, input: UpdateWorkCardDto, apiOrigin: string) {
    if (input.active && !(await this.isVerified(userId)))
      throw new UnprocessableEntityException({
        code: "IDENTITY_REQUIRED",
        message: "Verify your identity to get a work card.",
        messageKey: "error.jobs.identity_required",
      });
    const person = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: personSelect,
    });
    const show_photo = input.showPhoto ?? photoShown(person);
    await this.prisma.workCard.upsert({
      where: { user_id: userId },
      create: { user_id: userId, show_photo },
      update: { show_photo },
    });
    if (input.active === false)
      await this.prisma.workCard.update({
        where: { user_id: userId },
        data: { code: null },
      });
    if (input.active) await this.issueCode(userId);
    return this.mine(userId, apiOrigin);
  }

  async byCode(rawCode: string) {
    const code = normalizeCertificateCode(rawCode);
    if (!code) return null;
    const person = await this.prisma.user.findFirst({
      where: { ...VERIFIED_WORKER, work_card: { is: { code } } },
      select: personSelect,
    });
    if (!person?.work_card) return null;
    return {
      id: person.work_card.id,
      facts: await this.facts(person, person.work_card.show_photo),
    };
  }

  /** Starts again from one in a new month. */
  async countView(cardId: string) {
    const month = this.month();
    await this.prisma.$executeRaw`
      UPDATE "work_cards"
      SET "views" = CASE WHEN "views_month" = ${month}::date
                    THEN "views" + 1 ELSE 1 END,
          "views_month" = ${month}::date
      WHERE "id" = ${cardId}::uuid`;
  }

  private month(): Date {
    return new Date(`${dhakaDay(this.clock.now()).slice(0, 7)}-01T00:00:00Z`);
  }

  private async isVerified(userId: string) {
    return (
      (await this.prisma.user.count({
        where: { ...VERIFIED_WORKER, id: userId },
      })) === 1
    );
  }

  /** A card that is already on keeps its code; a closed one gets a new one. */
  private async issueCode(userId: string) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await this.prisma.workCard.updateMany({
          where: { user_id: userId, code: null },
          data: { code: generateCertificateCode() },
        });
        return;
      } catch (error) {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== "P2002"
        )
          throw error;
      }
    }
    throw new ConflictException("Could not make a card code. Try again.");
  }

  private async facts(
    person: Person,
    showPhoto: boolean,
  ): Promise<WorkCardFacts> {
    const { profile, worker_profile: work } = person;
    const photoKey = showPhoto ? profile?.photo_key : null;
    const [completedJobs, trainings, photoUrl, workPhotoUrls] =
      await Promise.all([
        this.prisma.assignment.count({
          where: {
            worker_user_id: person.id,
            status: AssignmentStatus.COMPLETED,
            job: WORK_ONLY,
          },
        }),
        this.certificates.publicTrainings(person.id),
        photoKey ? this.link(photoKey) : null,
        Promise.all(
          person.portfolio_items.map((item) =>
            this.link(item.document.storage_key),
          ),
        ),
      ]);
    const skill = person.skills[0]?.skill;
    const area = profile?.primary_location;
    return {
      displayName:
        visibleDisplayName(profile?.display_name ?? "", {
          showFullName: profile?.show_full_name ?? false,
          hired: false,
        }) || "কর্মী",
      photoUrl,
      work: skill ? { nameBn: skill.name_bn, nameEn: skill.name_en } : null,
      area: area ? { nameBn: area.name_bn, nameEn: area.name_en } : null,
      completedJobs,
      rating: work && work.rating_count > 0 ? work.rating_avg.toFixed(1) : null,
      ratingCount: work?.rating_count ?? 0,
      certificates: trainings.slice(0, CERTIFICATES).map((item) => ({
        nameBn: item.courseTitleBn ?? "",
        nameEn: item.courseTitleEn ?? "",
      })),
      workPhotoUrls,
    };
  }

  private async link(key: string) {
    const { downloadUrl } = await this.storage.createDownloadUrl({
      key,
      expiresInSeconds: 5 * 60,
    });
    return downloadUrl;
  }
}

/** The card's own switch; before it is touched, the profile's photo rule. */
function photoShown(person: Person) {
  return (
    person.work_card?.show_photo ??
    person.profile?.photo_visibility === PhotoVisibility.EVERYONE
  );
}
