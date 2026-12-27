import { TrustLevel, VerificationKind } from "@prisma/client";

import {
  hasTrust,
  highestTrust,
  needsIdentityFirst,
  prerequisiteFor,
  trustForVerification,
} from "../src/modules/verification/trust-level";

describe("verification trust progression", () => {
  it("maps verification kinds and prerequisites through the trust ladder", () => {
    expect(trustForVerification(VerificationKind.IDENTITY)).toBe(
      TrustLevel.IDENTITY,
    );
    expect(prerequisiteFor(VerificationKind.IDENTITY)).toBe(TrustLevel.PHONE);
    // Everything can be sent at once; the decision keeps the order.
    for (const kind of [
      VerificationKind.SKILL,
      VerificationKind.BUSINESS,
      VerificationKind.MENTOR,
    ]) {
      expect(prerequisiteFor(kind)).toBe(TrustLevel.PHONE);
      expect(needsIdentityFirst(kind, TrustLevel.PHONE)).toBe(true);
      expect(needsIdentityFirst(kind, TrustLevel.IDENTITY)).toBe(false);
    }
    expect(
      needsIdentityFirst(VerificationKind.IDENTITY, TrustLevel.PHONE),
    ).toBe(false);
    // A business approval verifies the business, not the person's skills.
    expect(trustForVerification(VerificationKind.BUSINESS)).toBeNull();
  });

  it("never downgrades an existing trust level", () => {
    expect(highestTrust(TrustLevel.SKILL, TrustLevel.PHONE)).toBe(
      TrustLevel.SKILL,
    );
    expect(highestTrust(TrustLevel.PHONE, TrustLevel.IDENTITY)).toBe(
      TrustLevel.IDENTITY,
    );
    expect(hasTrust(TrustLevel.BUSINESS, TrustLevel.IDENTITY)).toBe(true);
    expect(hasTrust(TrustLevel.PHONE, TrustLevel.IDENTITY)).toBe(false);
  });
});
