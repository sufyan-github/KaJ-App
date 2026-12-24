import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LocationType, PrismaClient } from "@prisma/client";

import { areaCentres } from "../prisma/reference-data";
import { distanceMetres } from "../src/modules/attendance/geofence";

const databaseDescribe =
  process.env.AUTH_DATABASE_E2E === "1" ? describe : describe.skip;

const sql = (file: string) =>
  readFileSync(
    join(
      __dirname,
      "../prisma/migrations/20261225100000_correct_area_centres",
      file,
    ),
    "utf8",
  );

describe("reference area centres", () => {
  it("puts Novotheatre at the planetarium, beside Court and Laxmipur", () => {
    const planetarium = { lat: 24.3689, lng: 88.57146 };
    expect(distanceMetres(areaCentres.Novotheatre!, planetarium)).toBeLessThan(
      100,
    );
    for (const name of ["Court", "Laxmipur"])
      expect(
        distanceMetres(areaCentres.Novotheatre!, areaCentres[name]!),
      ).toBeLessThan(1_500);
  });
});

databaseDescribe("moving existing area centres", () => {
  const db = new PrismaClient();
  afterAll(() => db.$disconnect());

  it("moves old reference centres, keeps an administrator's, and undoes", async () => {
    const rollback = new Error("rollback");
    await expect(
      db.$transaction(async (tx) => {
        const area = async (name: string) => {
          const row = await tx.location.findFirstOrThrow({
            where: { type: LocationType.AREA, name_en: name },
          });
          return [Number(row.lat), Number(row.lng)];
        };
        const set = (name: string, lat: number, lng: number) =>
          tx.location.updateMany({
            where: { type: LocationType.AREA, name_en: name },
            data: { lat, lng },
          });
        await set("Novotheatre", 24.392, 88.62);
        await set("Uposhohor", 24.38, 88.6);
        await tx.$executeRawUnsafe(sql("migration.sql"));
        expect(await area("Novotheatre")).toEqual([24.3689, 88.5715]);
        expect(await area("Uposhohor")).toEqual([24.38, 88.6]);
        await tx.$executeRawUnsafe(sql("down.sql"));
        expect(await area("Novotheatre")).toEqual([24.392, 88.62]);
        // Leaves the shared test database as it was.
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  });
});
