import { describe, expect, it } from "vitest";
import { requireCertified, type Viewer } from "@/lib/auth";

const base = {
  id: "u1", role: "USER", status: "ACTIVE", name: "Inès", username: "ines", photoUrl: "/demo/people/david.webp", isDemo: false, city: "Málaga",
  emailVerifiedAt: null, phoneVerifiedAt: null, showAdult: true, adultConfirmedAt: null, premiumUntil: null, premiumPlan: null, photoVerifiedAt: null,
} as unknown as Viewer;

describe("Vérification du profil exigée", () => {
  it("sans vérification : on demande la vidéo", () => {
    expect(() => requireCertified(base)).toThrow(expect.objectContaining({ code: "CERTIFICATION_REQUIRED" }));
  });
  it("vérification en attente : message distinct, pas de nouvelle vidéo", () => {
    expect(() => requireCertified({ ...base, verificationPending: true })).toThrow(expect.objectContaining({ code: "CERTIFICATION_PENDING" }));
  });
  it("vérifié : passe", () => {
    expect(requireCertified({ ...base, photoVerifiedAt: new Date() }).id).toBe("u1");
  });
});
