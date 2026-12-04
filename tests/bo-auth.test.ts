import { describe, expect, it } from "vitest";
import { BO_ROLES, generatePassword, normalizeUsername, readCookie } from "@/server/bo/auth";
import { toCsv } from "@/server/bo/data";

describe("accès au back-office", () => {
  it("crée des mots de passe longs, lisibles et tous différents", () => {
    const a = generatePassword();
    expect(a).toMatch(/^[a-zA-Z2-9]{6}-[a-zA-Z2-9]{6}-[a-zA-Z2-9]{6}$/);
    expect(a).not.toMatch(/[01lIoO]/);
    expect(generatePassword()).not.toBe(a);
  });

  it("normalise l'identifiant", () => {
    expect(normalizeUsername("  @Avishay ")).toBe("avishay");
  });

  it("réserve la gestion de l'équipe au propriétaire et les actions aux rôles prévus", () => {
    expect(BO_ROLES.owner.perms).toContain("team");
    expect(BO_ROLES.admin.perms).not.toContain("team");
    expect(BO_ROLES.viewer.perms).not.toContain("act");
    expect(BO_ROLES.moderator.perms).not.toContain("export");
  });

  it("refuse un cookie modifié ou mal formé", () => {
    expect(readCookie(undefined)).toBeNull();
    expect(readCookie("abc.123.456")).toBeNull();
    expect(readCookie(`abc.${Date.now() + 60_000}.1.fausse-signature`)).toBeNull();
  });
});

describe("export CSV", () => {
  it("neutralise les formules et échappe les séparateurs", () => {
    const csv = toCsv([{ nom: "=HYPERLINK(1)", note: 'a;b"c' }]);
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain('"a;b""c"');
  });
});
