import { NotFoundException } from "@nestjs/common";
import { AdminRole, Prisma } from "@prisma/client";

import { AdminActor } from "../admin-auth/admin-auth.types";

const { ADMIN, FINANCE, MODERATOR, SUPPORT } = AdminRole;

/** Who may see a part of a page; the lists those parts come from say the same. */
export const seesSafety = (actor: AdminActor) =>
  ([ADMIN, MODERATOR, SUPPORT] as AdminRole[]).includes(actor.role);
export const seesSubscriptionMoney = (actor: AdminActor) =>
  ([ADMIN, FINANCE] as AdminRole[]).includes(actor.role);

export const person = {
  select: { id: true, profile: { select: { display_name: true } } },
} satisfies Prisma.UserDefaultArgs;

type Person = Prisma.UserGetPayload<typeof person>;

export const personOf = (user: Person) => ({
  id: user.id,
  name: user.profile?.display_name ?? "",
});

export const money = (poisha: bigint | null | undefined) =>
  poisha === null || poisha === undefined ? null : poisha.toString();

export function found<T>(row: T | null): T {
  if (!row) throw new NotFoundException();
  return row;
}
