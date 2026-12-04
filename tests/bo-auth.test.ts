import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, totpAt, verifyTotp } from "@/server/bo/auth";
import { toCsv } from "@/server/bo/data";

describe("double authentification du back-office (TOTP)", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));

  it("encode et décode le base32 sans perte", () => {
    expect(base32Decode(secret).toString()).toBe("12345678901234567890");
  });

  it("suit les vecteurs de test de la RFC 6238 (SHA-1, 6 chiffres)", () => {
    expect(totpAt(secret, Math.floor(59 / 30))).toBe("287082");
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe("081804");
    expect(totpAt(secret, Math.floor(1234567890 / 30))).toBe("005924");
  });

  it("accepte le code courant et celui d'à côté, refuse le reste", () => {
    const now = 1_700_000_000_000;
    const c = Math.floor(now / 30_000);
    expect(verifyTotp(secret, totpAt(secret, c), now)).toBe(true);
    expect(verifyTotp(secret, totpAt(secret, c - 1), now)).toBe(true);
    expect(verifyTotp(secret, totpAt(secret, c + 5), now)).toBe(false);
    expect(verifyTotp(secret, "abc123", now)).toBe(false);
  });
});

describe("export CSV", () => {
  it("neutralise les formules et échappe les séparateurs", () => {
    const csv = toCsv([{ nom: "=HYPERLINK(1)", note: 'a;b"c' }]);
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain('"a;b""c"');
  });
});
