import { ChargeDayRunner } from "../src/modules/subscriptions/charge-day.runner";

const NOW = new Date("2026-12-28T04:00:00Z");

function runner(people: string[], answers: (id: string) => boolean) {
  let now = NOW;
  const findMany = jest.fn(
    async ({ where }: { where: { user_id: { notIn: string[] } } }) =>
      people
        .filter((id) => !where.user_id.notIn.includes(id))
        .map((user_id) => ({ user_id })),
  );
  const checkOperatorNow = jest.fn(async (id: string) => answers(id));
  return {
    checkOperatorNow,
    findMany,
    later: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
    service: new ChargeDayRunner(
      { userOperatorIdentity: { findMany } } as never,
      { checkOperatorNow } as never,
      { managesRemoteBilling: true } as never,
      { now: () => now },
    ),
  };
}

describe("the daily question about each running subscription", () => {
  it("asks only about those not yet asked today, Bangladesh time", async () => {
    const { findMany, service } = runner(["a", "b"], () => true);
    await expect(service.run()).resolves.toEqual({ checked: 2, failed: 0 });
    expect(findMany.mock.calls[0]![0].where).toMatchObject({
      OR: [
        { last_checked_at: null },
        { last_checked_at: { lt: new Date("2026-12-27T18:00:00Z") } },
      ],
      provider_status: { in: ["REGISTERED", "CHARGE_PENDING"] },
    });
  });

  it("leaves someone the operator can't answer for alone for an hour", async () => {
    const { checkOperatorNow, later, service } = runner(
      ["bad", "good"],
      (id) => id === "good",
    );
    await expect(service.run()).resolves.toEqual({ checked: 1, failed: 1 });
    await service.run();
    expect(checkOperatorNow.mock.calls.flat()).toEqual(["bad", "good", "good"]);
    later(61 * 60_000);
    await service.run();
    expect(checkOperatorNow).toHaveBeenLastCalledWith("good");
    expect(
      checkOperatorNow.mock.calls.flat().filter((id) => id === "bad"),
    ).toHaveLength(2);
  });

  it("stops after five failures in a row", async () => {
    const { checkOperatorNow, service } = runner(
      Array.from({ length: 12 }, (_, index) => `u${index}`),
      () => false,
    );
    await expect(service.run()).resolves.toEqual({ checked: 0, failed: 5 });
    expect(checkOperatorNow).toHaveBeenCalledTimes(5);
  });
});
