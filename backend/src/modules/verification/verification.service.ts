import {
  BadRequestException,
  Inject,
  Injectable,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import {
  Gender,
  Prisma,
  TrustLevel,
  VerificationKind,
  VerificationStatus,
} from "@prisma/client";

import { CLOCK, Clock } from "../../common/time/clock";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { STORAGE_PORT, StoragePort } from "../../infra/storage/storage.port";
import { SubmitVerificationDto } from "./dto/verification.dto";
import { hasTrust, prerequisiteFor, trustForVerification } from "./trust-level";

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * `viaMentorApplication`: MENTOR requests are only created by the mentor
   * application (which also records the skills and expertise reviewed).
   */
  async submit(
    userId: string,
    input: SubmitVerificationDto,
    options: {
      viaMentorApplication?: boolean;
      businessProfileId?: string;
    } = {},
  ) {
    // P2.6: a BUSINESS request verifies one business, from its page.
    if (input.kind === VerificationKind.BUSINESS && !options.businessProfileId)
      throw new BadRequestException({
        code: "USE_BUSINESS_VERIFICATION",
        message:
          "Verify a business with POST /businesses/:id/verification (owner only).",
        messageKey: "error.business.use_verification",
      });
    if (input.kind === VerificationKind.MENTOR && !options.viaMentorApplication)
      throw new BadRequestException({
        code: "USE_MENTOR_APPLICATION",
        message: "Apply to become a mentor with POST /me/mentor/application.",
        messageKey: "error.mentor.use_application",
      });
    if (input.kind === VerificationKind.PHONE)
      throw new ConflictException(
        "Phone trust is established through OTP authentication.",
      );
    if (
      input.kind === VerificationKind.IDENTITY &&
      (!input.nidDocumentId ||
        !input.selfieDocumentId ||
        Boolean(input.documentIds?.length))
    ) {
      throw new BadRequestException(
        "Identity verification requires separate NID and selfie documents.",
      );
    }
    if (
      input.kind !== VerificationKind.IDENTITY &&
      (!input.documentIds?.length ||
        Boolean(input.nidDocumentId) ||
        Boolean(input.selfieDocumentId))
    ) {
      throw new BadRequestException(
        "This verification type requires one to five evidence documents.",
      );
    }
    const submittedDocumentIds =
      input.kind === VerificationKind.IDENTITY
        ? [input.nidDocumentId!, input.selfieDocumentId!]
        : input.documentIds!;
    const uniqueDocumentIds = [...new Set(submittedDocumentIds)];
    if (uniqueDocumentIds.length !== submittedDocumentIds.length)
      throw new ConflictException("Each verification document must be unique.");

    const [profile, user] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { user_id: userId },
        select: { trust_level: true, gender: true },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { reverification_required: true },
      }),
    ]);
    const currentTrust = profile?.trust_level ?? TrustLevel.NONE;
    // R7 B1: identity is verified together with a declared gender; it is
    // needed when the profile has none (the approval copies it there).
    const declaredGender =
      input.kind === VerificationKind.IDENTITY
        ? (input.gender ?? profile?.gender ?? null)
        : null;
    if (input.kind === VerificationKind.IDENTITY && !declaredGender)
      throw new BadRequestException({
        code: "GENDER_REQUIRED",
        message: "Choose your gender as it appears on your NID.",
        messageKey: "error.verification.gender_required",
        field: "gender",
      });
    const required = prerequisiteFor(input.kind);
    if (!hasTrust(currentTrust, required))
      throw new ConflictException(
        `${required} verification is required before ${input.kind}.`,
      );
    if (
      user?.reverification_required &&
      input.kind !== VerificationKind.IDENTITY
    )
      throw new ConflictException(
        "Identity verification is required to restore marketplace access.",
      );
    const granted = trustForVerification(input.kind);
    if (
      !user?.reverification_required &&
      granted !== null &&
      hasTrust(currentTrust, granted)
    )
      throw new ConflictException(
        `${input.kind} verification is already active.`,
      );

    const [existing, documents] = await Promise.all([
      this.prisma.verificationRequest.findFirst({
        where: {
          // One pending request per business, or per person and kind.
          ...(options.businessProfileId
            ? { business_profile_id: options.businessProfileId }
            : { user_id: userId }),
          kind: input.kind,
          status: VerificationStatus.PENDING,
        },
      }),
      this.prisma.document.findMany({
        where: {
          id: { in: uniqueDocumentIds },
          user_id: userId,
          kind: "VERIFICATION_DOCUMENT",
          is_sensitive: true,
          deleted_at: null,
          verification_links: { none: {} },
        },
      }),
    ]);
    if (existing)
      throw new ConflictException("A verification request is already pending.");
    if (documents.length !== uniqueDocumentIds.length)
      throw new ConflictException(
        "Every document must be an unused private verification document owned by you.",
      );

    const request = await this.prisma.$transaction(async (transaction) => {
      const created = await transaction.verificationRequest.create({
        data: {
          user_id: userId,
          kind: input.kind,
          status: VerificationStatus.PENDING,
          declared_gender: declaredGender,
          business_profile_id: options.businessProfileId ?? null,
          documents_json: {
            documentIds: uniqueDocumentIds,
            ...(input.kind === VerificationKind.IDENTITY
              ? {
                  identityDocuments: {
                    nidDocumentId: input.nidDocumentId,
                    selfieDocumentId: input.selfieDocumentId,
                  },
                }
              : {}),
          },
          documents: {
            create: uniqueDocumentIds.map((documentId) => ({
              document_id: documentId,
            })),
          },
        },
      });
      if (options.businessProfileId)
        await transaction.businessProfile.update({
          where: { id: options.businessProfileId },
          data: { verification_status: VerificationStatus.PENDING },
        });
      await transaction.auditLog.create({
        data: {
          actor_user_id: userId,
          action: "VERIFICATION_SUBMITTED",
          entity: "VERIFICATION",
          entity_id: created.id,
          before_json: Prisma.JsonNull,
          after_json: {
            kind: input.kind,
            documentCount: uniqueDocumentIds.length,
            status: VerificationStatus.PENDING,
            businessProfileId: options.businessProfileId ?? null,
          },
        },
      });
      await transaction.notification.create({
        data: {
          user_id: userId,
          type: "VERIFICATION_SUBMITTED",
          title_key: "verification.submitted.title",
          body_key:
            input.kind === VerificationKind.IDENTITY
              ? "verification.submitted.identity.body"
              : "verification.submitted.body",
          payload_json: {
            requestId: created.id,
            kind: input.kind,
            route: options.businessProfileId
              ? `/businesses/${options.businessProfileId}`
              : "/verification",
          },
        },
      });
      return created;
    });
    return serializeRequest(request, uniqueDocumentIds);
  }

  async applicationEligibility(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deleted_at: null },
      select: {
        status: true,
        reverification_required: true,
        reverification_requested_at: true,
        profile: { select: { trust_level: true } },
        verification_requests: {
          where: { kind: VerificationKind.IDENTITY },
          orderBy: { created_at: "desc" },
          take: 1,
          select: { status: true, created_at: true },
        },
      },
    });
    if (!user) throw new NotFoundException();
    const trustLevel = user.profile?.trust_level ?? TrustLevel.NONE;
    const phoneVerified = hasTrust(trustLevel, TrustLevel.PHONE);
    const identityVerified =
      user.status === "ACTIVE" &&
      !user.reverification_required &&
      hasTrust(trustLevel, TrustLevel.IDENTITY);
    const latestIdentity = user.verification_requests[0];
    const latestStatus =
      user.reverification_required &&
      user.reverification_requested_at &&
      latestIdentity &&
      latestIdentity.created_at < user.reverification_requested_at
        ? undefined
        : latestIdentity?.status;
    return {
      // Applying is open while the identity is checked; confirming work,
      // from either side, is not.
      canApply: user.status === "ACTIVE" && !user.reverification_required,
      canConfirm: identityVerified,
      identityStatus: identityVerified
        ? VerificationStatus.APPROVED
        : (latestStatus ?? VerificationStatus.NOT_SUBMITTED),
      requirements: {
        phone: { required: true, verified: phoneVerified },
        identityInformation: {
          required: true,
          verified: identityVerified,
        },
        nid: { required: true, verified: identityVerified },
        selfie: { required: true, verified: identityVerified },
      },
      optional: {
        experience: true,
        expertise: true,
      },
    };
  }

  async mine(userId: string) {
    const items = await this.prisma.verificationRequest.findMany({
      where: { user_id: userId },
      orderBy: { created_at: "desc" },
      include: {
        documents: {
          include: {
            document: { select: { id: true, kind: true, deleted_at: true } },
          },
        },
      },
    });
    return {
      items: items.map((item) => ({
        ...serializeRequest(
          item,
          item.documents
            .filter((link) => link.document.deleted_at === null)
            .map((link) => link.document.id),
        ),
        documentsPurged:
          item.documents.length > 0 &&
          item.documents.every((link) => link.purged_at),
      })),
    };
  }

  async purgeExpiredDocuments(limit = 100) {
    const now = this.clock.now();
    const links = await this.prisma.verificationDocument.findMany({
      where: {
        purge_after: { lte: now },
        purged_at: null,
        document: { deleted_at: null },
      },
      orderBy: { purge_after: "asc" },
      take: limit,
      include: { document: true },
    });
    let purged = 0;
    for (const link of links) {
      await this.storage.deleteObject(link.document.storage_key);
      await this.prisma.$transaction([
        this.prisma.document.update({
          where: { id: link.document_id },
          data: { deleted_at: now },
        }),
        this.prisma.verificationDocument.update({
          where: {
            verification_request_id_document_id: {
              verification_request_id: link.verification_request_id,
              document_id: link.document_id,
            },
          },
          data: { purged_at: now },
        }),
        this.prisma.auditLog.create({
          data: {
            action: "VERIFICATION_DOCUMENT_PURGED",
            entity: "DOCUMENT",
            entity_id: link.document_id,
            before_json: { storageKeyPresent: true },
            after_json: { deletedAt: now.toISOString() },
          },
        }),
      ]);
      purged += 1;
    }
    return { purged };
  }
}

function serializeRequest(
  request: {
    id: string;
    kind: VerificationKind;
    status: VerificationStatus;
    rejection_reason: string | null;
    reviewed_at: Date | null;
    created_at: Date;
    declared_gender?: Gender | null;
  },
  documentIds: string[],
) {
  return {
    id: request.id,
    kind: request.kind,
    status: request.status,
    declaredGender: request.declared_gender ?? null,
    documentIds,
    rejectionReason: request.rejection_reason,
    reviewedAt: request.reviewed_at?.toISOString() ?? null,
    createdAt: request.created_at.toISOString(),
  };
}
