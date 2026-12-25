import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { HomemadeKind, Prisma } from "@prisma/client";

import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { PrismaService } from "../../infra/prisma/prisma.service";
import {
  AdminActor,
  AdminRequestContext,
} from "../admin-auth/admin-auth.types";
import { audit } from "../learning/learning-admin.service";
import { setContentHidden } from "../moderation/content-moderation";
import {
  AdminHomemadeQueryDto,
  HomemadeKindDto,
  HomemadeKindOrderDto,
  HomemadeVisibilityDto,
} from "./dto/homemade-admin.dto";
import { homemadeErrors } from "./homemade.errors";
import { kindQuestions } from "./homemade.rules";

const PAGE = 30;

function serializeKind(row: HomemadeKind, products = 0) {
  return {
    id: row.id,
    slug: row.slug,
    nameEn: row.name_en,
    nameBn: row.name_bn,
    icon: row.icon,
    units: row.units,
    questions: kindQuestions(row.questions),
    sortOrder: row.sort_order,
    isActive: row.is_active,
    products,
  };
}

/** What an administrator sets for home-made products; every change is logged. */
@Injectable()
export class HomemadeAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async kinds() {
    const rows = await this.prisma.homemadeKind.findMany({
      orderBy: [{ sort_order: "asc" }, { slug: "asc" }],
      include: {
        _count: { select: { products: { where: { deleted_at: null } } } },
      },
    });
    return {
      items: rows.map((row) => serializeKind(row, row._count.products)),
    };
  }

  async saveKind(
    id: string | null,
    input: HomemadeKindDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const before = id
      ? await this.prisma.homemadeKind.findUnique({ where: { id } })
      : null;
    if (id && !before) throw new NotFoundException();
    const choice = input.questions.findIndex(
      (question) => question.type === "CHOICE" && question.options.length < 2,
    );
    if (choice >= 0)
      throw homemadeErrors.invalid(
        `questions.${choice}.options`,
        "Give at least two options to choose from.",
      );
    const data = {
      slug: input.slug,
      name_en: input.nameEn,
      name_bn: input.nameBn,
      icon: input.icon?.trim() || null,
      units: input.units,
      questions: input.questions.map((question) => ({
        id: question.id,
        labelBn: question.labelBn,
        labelEn: question.labelEn || question.labelBn,
        type: question.type,
        options: question.type === "CHOICE" ? question.options : [],
        required: question.required,
      })),
      is_active: input.isActive,
    } satisfies Prisma.HomemadeKindUncheckedCreateInput;
    const saved = await (
      id
        ? this.prisma.homemadeKind.update({ where: { id }, data })
        : this.prisma.homemadeKind.create({
            // A new kind goes to the end of the list.
            data: {
              ...data,
              sort_order: await this.prisma.homemadeKind.count(),
            },
          })
    ).catch((error: unknown) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw homemadeErrors.slugTaken();
      throw error;
    });
    await this.log(
      actor,
      context,
      id ? "ADMIN_HOMEMADE_KIND_UPDATED" : "ADMIN_HOMEMADE_KIND_CREATED",
      "HOMEMADE_KIND",
      saved.id,
      before ? serializeKind(before) : null,
      { ...serializeKind(saved), reason: input.reason },
    );
    return serializeKind(saved);
  }

  async orderKinds(
    input: HomemadeKindOrderDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    const before = (
      await this.prisma.homemadeKind.findMany({
        orderBy: [{ sort_order: "asc" }, { slug: "asc" }],
        select: { id: true },
      })
    ).map((row) => row.id);
    const known = new Set(before);
    if (
      known.size !== input.ids.length ||
      input.ids.some((id) => !known.has(id))
    )
      throw new ConflictException("The list has changed. Load it again.");
    await this.prisma.$transaction(
      input.ids.map((id, sort_order) =>
        this.prisma.homemadeKind.update({
          where: { id },
          data: { sort_order },
        }),
      ),
    );
    await this.log(
      actor,
      context,
      "ADMIN_HOMEMADE_KINDS_ORDERED",
      "HOMEMADE_KIND",
      null,
      { ids: before },
      { ids: input.ids, reason: input.reason },
    );
    return { ids: input.ids };
  }

  async products(query: AdminHomemadeQueryDto) {
    const limit = query.limit ?? PAGE;
    const rows = await this.prisma.homemadeProduct.findMany({
      where: {
        deleted_at: null,
        ...(query.status
          ? { hidden_at: query.status === "HIDDEN" ? { not: null } : null }
          : {}),
        ...(query.q
          ? { title: { contains: query.q, mode: "insensitive" } }
          : {}),
      },
      include: {
        kind: { select: { name_bn: true, name_en: true, icon: true } },
        location: { select: { name_bn: true, name_en: true } },
        seller: {
          select: { id: true, profile: { select: { display_name: true } } },
        },
        _count: { select: { orders: true } },
      },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      ...pageArgs({ limit, cursor: query.cursor }),
    });
    const page = pageResult(rows, limit);
    return {
      items: page.items.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        kindBn: row.kind.name_bn,
        kindEn: row.kind.name_en,
        icon: row.kind.icon,
        areaBn: row.location.name_bn,
        areaEn: row.location.name_en,
        sellerId: row.seller.id,
        sellerName: row.seller.profile?.display_name ?? "",
        pricePoisha: row.price_poisha.toString(),
        unit: row.unit,
        orders: row._count.orders,
        isActive: row.is_active,
        isHidden: row.hidden_at !== null,
        hiddenReason: row.hidden_reason,
        createdAt: row.created_at.toISOString(),
      })),
      nextCursor: page.nextCursor,
    };
  }

  async setHidden(
    id: string,
    input: HomemadeVisibilityDto,
    actor: AdminActor,
    context: AdminRequestContext,
  ) {
    await this.prisma.$transaction((transaction) =>
      setContentHidden(
        transaction,
        "HOMEMADE_PRODUCT",
        id,
        input.hidden,
        input.reason,
      ),
    );
    await this.log(
      actor,
      context,
      input.hidden
        ? "ADMIN_HOMEMADE_PRODUCT_HIDDEN"
        : "ADMIN_HOMEMADE_PRODUCT_RESTORED",
      "HOMEMADE_PRODUCT",
      id,
      null,
      { hidden: input.hidden, reason: input.reason },
    );
    return { id, isHidden: input.hidden };
  }

  private async log(
    actor: AdminActor,
    context: AdminRequestContext,
    action: string,
    entity: string,
    id: string | null,
    before: Prisma.InputJsonValue | null,
    after: Prisma.InputJsonValue,
  ) {
    await this.prisma.auditLog.create({
      data: audit(actor, context, action, entity, id, before, after),
    });
  }
}
