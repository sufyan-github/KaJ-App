import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { pageArgs, pageResult } from "../../common/api/cursor-page";
import { CLOCK, Clock } from "../../common/time/clock";
import { dhakaDay } from "../../common/time/dhaka";
import { PrismaService } from "../../infra/prisma/prisma.service";
import { STORAGE_PORT, StoragePort } from "../../infra/storage/storage.port";
import { maskContactDetails } from "../chat/chat-safety";
import { ACTIVE_ACCOUNT } from "../safety/account-cascade";
import { UserBlocksService } from "../safety/user-blocks.service";
import { VERIFIED_LEVELS } from "../safety/women-only";
import { visibleDisplayName } from "../users/public-profile.projection";
import {
  CreateHomemadeProductDto,
  HomemadeListQueryDto,
  SaveHomemadePayoutDto,
  SaveHomemadeShopDto,
  UpdateHomemadeProductDto,
} from "./dto/homemade.dto";
import { homemadeErrors } from "./homemade.errors";
import {
  HomemadePaymentsService,
  serializePayment,
} from "./homemade-payments.service";
import {
  AGREED_ORDERS,
  asDate,
  asDay,
  dhakaMonth,
  isComingDay,
  kindQuestions,
} from "./homemade.rules";

const PAGE = 20;
const NEARBY = 8;
const MAX_PRODUCTS = 50;
const PHOTO_URL_SECONDS = 10 * 60;
export const HOMEMADE_PHOTO = "HOMEMADE_PHOTO";

const productInclude = {
  kind: true,
  location: { select: { id: true, name_bn: true, name_en: true } },
  photos: {
    orderBy: { sort_order: "asc" },
    select: {
      document_id: true,
      document: { select: { storage_key: true, deleted_at: true } },
    },
  },
  seller: {
    select: {
      id: true,
      homemade_shop: true,
      profile: {
        select: {
          display_name: true,
          show_full_name: true,
          trust_level: true,
          gender: true,
        },
      },
    },
  },
} satisfies Prisma.HomemadeProductInclude;

type ProductRow = Prisma.HomemadeProductGetPayload<{
  include: typeof productInclude;
}>;

/** On offer by someone who can sell: what any list of products shows. */
export const ON_OFFER = {
  is_active: true,
  hidden_at: null,
  deleted_at: null,
  kind: { is_active: true },
  seller: ACTIVE_ACCOUNT,
} satisfies Prisma.HomemadeProductWhereInput;

/** Home-made products: the shop's own side, and what buyers and guests see. */
@Injectable()
export class HomemadeProductsService {
  private readonly blocks: UserBlocksService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: HomemadePaymentsService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.blocks = new UserBlocksService(prisma);
  }

  async kinds() {
    const rows = await this.prisma.homemadeKind.findMany({
      where: { is_active: true },
      orderBy: [{ sort_order: "asc" }, { slug: "asc" }],
    });
    return {
      items: rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        nameBn: row.name_bn,
        nameEn: row.name_en,
        icon: row.icon,
        units: row.units,
        questions: kindQuestions(row.questions),
      })),
    };
  }

  /** Newest first. `viewerId` is null for a guest. */
  async list(viewerId: string | null, query: HomemadeListQueryDto) {
    const limit = query.limit ?? PAGE;
    const words = query.q?.trim();
    const rows = await this.prisma.homemadeProduct.findMany({
      where: {
        ...ON_OFFER,
        seller_user_id: { notIn: await this.hiddenFrom(viewerId) },
        ...(query.kindId ? { kind_id: query.kindId } : {}),
        ...(query.locationId ? { location_id: query.locationId } : {}),
        ...(words
          ? {
              OR: [
                { title: { contains: words, mode: "insensitive" } },
                { description: { contains: words, mode: "insensitive" } },
                { kind: { name_bn: { contains: words } } },
                {
                  kind: { name_en: { contains: words, mode: "insensitive" } },
                },
              ],
            }
          : {}),
      },
      include: productInclude,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      ...pageArgs({ limit, cursor: query.cursor }),
    });
    const page = pageResult(rows, limit);
    return {
      items: await this.cards(page.items),
      nextCursor: page.nextCursor,
    };
  }

  /** A few for the home page: from the person's own area first. */
  async nearby(viewerId: string | null) {
    const area = viewerId
      ? (
          await this.prisma.profile.findUnique({
            where: { user_id: viewerId },
            select: { primary_location_id: true },
          })
        )?.primary_location_id
      : null;
    const hidden = await this.hiddenFrom(viewerId);
    const find = (where: Prisma.HomemadeProductWhereInput, take: number) =>
      this.prisma.homemadeProduct.findMany({
        where: {
          ...ON_OFFER,
          seller_user_id: {
            notIn: viewerId ? [...hidden, viewerId] : hidden,
          },
          ...where,
        },
        include: productInclude,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        take,
      });
    const near = area ? await find({ location_id: area }, NEARBY) : [];
    const rest =
      near.length < NEARBY
        ? await find(
            area ? { location_id: { not: area } } : {},
            NEARBY - near.length,
          )
        : [];
    return { items: await this.cards([...near, ...rest]) };
  }

  async get(viewerId: string | null, id: string) {
    const row = await this.prisma.homemadeProduct.findFirst({
      where: {
        id,
        OR: [
          ON_OFFER,
          // The seller also sees one that is paused or hidden.
          ...(viewerId ? [{ seller_user_id: viewerId, deleted_at: null }] : []),
        ],
      },
      include: productInclude,
    });
    if (
      !row ||
      (viewerId && (await this.blocks.between(viewerId, row.seller_user_id)))
    )
      throw homemadeErrors.notFound();
    const [card] = await this.cards([row]);
    const reviews = await this.prisma.homemadeOrder.findMany({
      where: {
        seller_user_id: row.seller_user_id,
        review: { not: null },
        review_hidden_at: null,
      },
      orderBy: { reviewed_at: "desc" },
      take: 5,
      select: { id: true, rating: true, review: true, product_title: true },
    });
    return {
      ...card!,
      description: row.description ? maskContactDetails(row.description) : null,
      questions: kindQuestions(row.kind.questions),
      isMine: viewerId === row.seller_user_id,
      shopAbout: row.seller.homemade_shop?.about
        ? maskContactDetails(row.seller.homemade_shop.about)
        : null,
      ordering: viewerId ? await this.ordering(viewerId, row) : null,
      reviews: reviews.map((item) => ({
        id: item.id,
        rating: item.rating,
        text: maskContactDetails(item.review!),
        productTitle: maskContactDetails(item.product_title),
      })),
    };
  }

  /** Why someone can or cannot order, before they fill anything in. */
  async ordering(
    buyerId: string,
    product: Pick<ProductRow, "seller_user_id" | "seller">,
  ): Promise<"OPEN" | "OWN" | "PAUSED" | "WOMEN_ONLY" | "IDENTITY_REQUIRED"> {
    if (buyerId === product.seller_user_id) return "OWN";
    const shop = product.seller.homemade_shop;
    if (this.isPaused(shop?.paused_until ?? null)) return "PAUSED";
    if (!shop?.women_buyers_only) return "OPEN";
    const buyer = await this.prisma.profile.findUnique({
      where: { user_id: buyerId },
      select: { gender: true, trust_level: true },
    });
    // The gender someone typed in proves nothing until the NID was checked.
    if (buyer?.gender === "MALE" || buyer?.gender === "NON_BINARY")
      return "WOMEN_ONLY";
    if (!buyer || !VERIFIED_LEVELS.includes(buyer.trust_level))
      return "IDENTITY_REQUIRED";
    return buyer.gender === "FEMALE" ? "OPEN" : "WOMEN_ONLY";
  }

  async shop(userId: string) {
    const month = dhakaMonth(this.clock.now());
    const [shop, products, open, earned, received, rating] = await Promise.all([
      this.prisma.homemadeShop.findUnique({ where: { user_id: userId } }),
      this.prisma.homemadeProduct.findMany({
        where: { seller_user_id: userId, deleted_at: null },
        include: productInclude,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      }),
      this.prisma.homemadeOrder.groupBy({
        by: ["status"],
        where: { seller_user_id: userId },
        _count: true,
      }),
      this.prisma.homemadeOrder.aggregate({
        where: {
          seller_user_id: userId,
          status: "RECEIVED",
          received_at: month,
        },
        _sum: { offer_total_poisha: true },
      }),
      this.prisma.homemadeOrder.count({
        where: { seller_user_id: userId, status: "RECEIVED" },
      }),
      this.ratings([userId]),
    ]);
    const count = (...states: string[]) =>
      open
        .filter((row) => states.includes(row.status))
        .reduce((sum, row) => sum + row._count, 0);
    return {
      about: shop?.about ?? null,
      womenBuyersOnly: shop?.women_buyers_only ?? false,
      pausedUntil: this.isPaused(shop?.paused_until ?? null)
        ? asDay(shop!.paused_until)
        : null,
      earnedThisMonthPoisha: (earned._sum.offer_total_poisha ?? 0n).toString(),
      toAnswer: count("REQUESTED"),
      inProgress: count("AGREED", "CONFIRMED", "READY"),
      finishedOrders: received,
      rating: rating.get(userId) ?? null,
      payout: {
        advancePercent: shop?.advance_percent ?? 0,
        contactNumber: shop?.contact_number ?? null,
        bkashNumber: shop?.bkash_number ?? null,
        bankDetails: shop?.bank_details ?? null,
        /** 0 while KAAJ takes no advances. */
        mostPercent: (await this.payments.active())?.maxAdvancePercent ?? 0,
      },
      money: await this.money(userId),
      products: await this.cards(products, { own: true }),
    };
  }

  async saveShop(userId: string, input: SaveHomemadeShopDto) {
    if (
      input.pausedUntil &&
      !isComingDay(input.pausedUntil, this.clock.now(), 365)
    )
      throw homemadeErrors.invalid(
        "pausedUntil",
        "Choose a day from today on, within a year.",
      );
    const data = {
      about: input.about || null,
      women_buyers_only: input.womenBuyersOnly,
      paused_until: input.pausedUntil ? asDate(input.pausedUntil) : null,
    };
    await this.prisma.homemadeShop.upsert({
      where: { user_id: userId },
      create: { user_id: userId, ...data },
      update: data,
    });
    return this.shop(userId);
  }

  /** What the seller asks in advance, and where their money goes. */
  async savePayout(userId: string, input: SaveHomemadePayoutDto) {
    const config = await this.payments.active();
    const most = config?.maxAdvancePercent ?? 0;
    // While advances are off only the numbers can be changed.
    if (config && input.advancePercent > most)
      throw homemadeErrors.advanceTooHigh(most);
    const data = {
      ...(config ? { advance_percent: input.advancePercent } : {}),
      contact_number: input.contactNumber || null,
      bkash_number: input.bkashNumber || null,
      bank_details: input.bankDetails || null,
    };
    if (
      config &&
      input.advancePercent > 0 &&
      !data.bkash_number &&
      !data.bank_details
    )
      throw homemadeErrors.payoutNeeded();
    await this.prisma.homemadeShop.upsert({
      where: { user_id: userId },
      create: { user_id: userId, ...data },
      update: data,
    });
    return this.shop(userId);
  }

  /** Money KAAJ holds for, or has sent to, this seller. */
  private async money(userId: string) {
    const rows = await this.prisma.homemadePayment.findMany({
      where: {
        order: { seller_user_id: userId },
        status: { in: ["VERIFIED", "PAYOUT_DUE", "PAID_OUT"] },
      },
      include: { order: { select: { number: true, product_title: true } } },
      orderBy: { updated_at: "desc" },
      take: 30,
    });
    const held = rows
      .filter((row) => row.status !== "PAID_OUT")
      .reduce((sum, row) => sum + row.amount_poisha, 0n);
    return {
      heldPoisha: held.toString(),
      items: rows.map((row) => ({
        ...serializePayment(row, false),
        orderId: row.order_id,
        orderNumber: row.order.number,
        title: row.order.product_title,
      })),
    };
  }

  async create(userId: string, input: CreateHomemadeProductDto) {
    if (
      (await this.prisma.homemadeProduct.count({
        where: { seller_user_id: userId, deleted_at: null },
      })) >= MAX_PRODUCTS
    )
      throw homemadeErrors.productLimit();
    const data = await this.productData(userId, input);
    await this.assertPhotos(userId, input.photoIds, null);
    const created = await this.prisma.homemadeProduct.create({
      data: {
        ...data,
        seller_user_id: userId,
        photos: { create: photoRows(input.photoIds) },
      },
      select: { id: true },
    });
    return this.get(userId, created.id);
  }

  async update(userId: string, id: string, input: UpdateHomemadeProductDto) {
    await this.own(userId, id);
    const data = await this.productData(userId, input);
    await this.assertPhotos(userId, input.photoIds, id);
    await this.prisma.$transaction([
      this.prisma.homemadeProductPhoto.deleteMany({
        where: { product_id: id },
      }),
      this.prisma.homemadeProduct.update({
        where: { id },
        data: {
          ...data,
          ...(input.isActive === undefined
            ? {}
            : { is_active: input.isActive }),
          photos: { create: photoRows(input.photoIds) },
        },
      }),
    ]);
    return this.get(userId, id);
  }

  /** Orders already sent go on; the product is no longer offered. */
  async remove(userId: string, id: string) {
    await this.own(userId, id);
    await this.prisma.homemadeProduct.update({
      where: { id },
      data: { deleted_at: this.clock.now(), is_active: false },
    });
    return { deleted: true, id };
  }

  /** Photo files the person uploaded for this and has not used elsewhere. */
  async assertPhotos(
    userId: string,
    ids: readonly string[],
    productId: string | null,
  ) {
    if (!ids.length) return;
    const usable = await this.prisma.document.count({
      where: {
        id: { in: [...ids] },
        user_id: userId,
        kind: HOMEMADE_PHOTO,
        deleted_at: null,
        homemade_wish: null,
        OR: [
          { homemade_photo: null },
          ...(productId ? [{ homemade_photo: { product_id: productId } }] : []),
        ],
      },
    });
    if (usable !== ids.length) throw homemadeErrors.photoUnavailable();
  }

  async photoUrls(
    photos: ReadonlyArray<{
      document_id: string;
      document: { storage_key: string; deleted_at: Date | null };
    }>,
  ) {
    return Promise.all(
      photos
        .filter((photo) => photo.document.deleted_at === null)
        .map(async (photo) => ({
          id: photo.document_id,
          url: (
            await this.storage.createDownloadUrl({
              key: photo.document.storage_key,
              expiresInSeconds: PHOTO_URL_SECONDS,
            })
          ).downloadUrl,
        })),
    );
  }

  isPaused(until: Date | null): boolean {
    return until !== null && asDay(until)! >= dhakaDay(this.clock.now());
  }

  private async cards(rows: ProductRow[], options: { own?: boolean } = {}) {
    if (!rows.length) return [];
    const [taken, ratings] = await Promise.all([
      this.takenThisMonth(rows.map((row) => row.id)),
      this.ratings([...new Set(rows.map((row) => row.seller_user_id))]),
    ]);
    return Promise.all(
      rows.map(async (row) => {
        const shop = row.seller.homemade_shop;
        const profile = row.seller.profile;
        const mask = options.own ? (text: string) => text : maskContactDetails;
        return {
          id: row.id,
          title: mask(row.title),
          kind: {
            id: row.kind.id,
            nameBn: row.kind.name_bn,
            nameEn: row.kind.name_en,
            icon: row.kind.icon,
          },
          area: {
            id: row.location.id,
            nameBn: row.location.name_bn,
            nameEn: row.location.name_en,
          },
          pricePoisha: row.price_poisha.toString(),
          unit: row.unit,
          daysNeeded: row.days_needed,
          monthlyCapacity: row.monthly_capacity,
          leftThisMonth:
            row.monthly_capacity === null
              ? null
              : Math.max(0, row.monthly_capacity - (taken.get(row.id) ?? 0)),
          canPickup: row.can_pickup,
          canDeliver: row.can_deliver,
          womenBuyersOnly: shop?.women_buyers_only ?? false,
          isPaused: this.isPaused(shop?.paused_until ?? null),
          photos: await this.photoUrls(row.photos),
          seller: {
            name: visibleDisplayName(profile?.display_name ?? "", {
              showFullName: profile?.show_full_name ?? false,
              hired: false,
            }),
            isVerified:
              !!profile && VERIFIED_LEVELS.includes(profile.trust_level),
            rating: ratings.get(row.seller_user_id) ?? null,
          },
          ...(options.own
            ? {
                description: row.description,
                isActive: row.is_active,
                isHidden: row.hidden_at !== null,
                hiddenReason: row.hidden_reason,
              }
            : {}),
        };
      }),
    );
  }

  /** How many of each product were agreed to since the month began. */
  private async takenThisMonth(ids: string[]) {
    const rows = await this.prisma.homemadeOrder.groupBy({
      by: ["product_id"],
      where: {
        product_id: { in: ids },
        status: { in: AGREED_ORDERS },
        confirmed_at: dhakaMonth(this.clock.now()),
      },
      _sum: { quantity: true },
    });
    return new Map(rows.map((row) => [row.product_id, row._sum.quantity ?? 0]));
  }

  private async ratings(sellerIds: string[]) {
    const rows = await this.prisma.homemadeOrder.groupBy({
      by: ["seller_user_id"],
      where: {
        seller_user_id: { in: sellerIds },
        rating: { not: null },
        review_hidden_at: null,
      },
      _avg: { rating: true },
      _count: { rating: true },
    });
    return new Map(
      rows.map((row) => [
        row.seller_user_id,
        {
          average: (row._avg.rating ?? 0).toFixed(1),
          count: row._count.rating,
        },
      ]),
    );
  }

  private async hiddenFrom(viewerId: string | null) {
    return viewerId ? this.blocks.hiddenFrom(viewerId) : [];
  }

  private async own(userId: string, id: string) {
    const row = await this.prisma.homemadeProduct.findFirst({
      where: { id, seller_user_id: userId, deleted_at: null },
      select: { id: true },
    });
    if (!row) throw homemadeErrors.notFound();
  }

  private async productData(userId: string, input: CreateHomemadeProductDto) {
    if (!input.canPickup && !input.canDeliver)
      throw homemadeErrors.invalid(
        "canPickup",
        "Choose pick-up, delivery or both.",
      );
    const kind = await this.prisma.homemadeKind.findFirst({
      where: { id: input.kindId, is_active: true },
      select: { units: true },
    });
    if (!kind) throw homemadeErrors.invalid("kindId", "Choose a kind.");
    if (!kind.units.includes(input.unit))
      throw homemadeErrors.invalid("unit", "Choose a unit from the list.");
    const locationId =
      input.locationId ??
      (
        await this.prisma.profile.findUnique({
          where: { user_id: userId },
          select: { primary_location_id: true },
        })
      )?.primary_location_id;
    if (!locationId) throw homemadeErrors.areaNeeded();
    if (
      !(await this.prisma.location.count({
        where: { id: locationId, is_active: true },
      }))
    )
      throw homemadeErrors.invalid("locationId", "Choose an area.");
    return {
      kind_id: input.kindId,
      location_id: locationId,
      title: input.title,
      description: input.description || null,
      price_poisha: BigInt(input.pricePoisha),
      unit: input.unit,
      days_needed: input.daysNeeded,
      monthly_capacity: input.monthlyCapacity ?? null,
      can_pickup: input.canPickup,
      can_deliver: input.canDeliver,
    };
  }
}

const photoRows = (ids: readonly string[]) =>
  ids.map((document_id, sort_order) => ({ document_id, sort_order }));
