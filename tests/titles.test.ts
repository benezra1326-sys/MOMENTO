import { describe, expect, it } from "vitest";
import { isMeaningfulTitle } from "@/lib/validation";
import { momentSuggestions } from "@/config/fun";

describe("titre d'un Moment", () => {
  it("refuse les titres qui ne veulent rien dire", () => {
    for (const t of ["MMM", "aaa", "...", "123", "  m m  ", "zzzz", "abab"]) expect(isMeaningfulTitle(t)).toBe(false);
  });
  it("accepte les vrais titres, même courts", () => {
    for (const t of ["Spa", "Bar", "Apéro", "Dîner à deux", "Moment 1", "Padel 🎾"]) expect(isMeaningfulTitle(t)).toBe(true);
  });
});

describe("suggestions de Moments", () => {
  it("propose d'abord l'envie choisie quand rien n'est tapé", () => {
    const s = momentSuggestions("", "drinks");
    expect(s.length).toBeGreaterThan(0);
    expect(s.every((x) => x.category === "drinks")).toBe(true);
  });
  it("suit ce qu'on tape, accents compris", () => {
    expect(momentSuggestions("apero", "dinner").map((x) => x.title)).toContain("Apéro en terrasse");
    expect(momentSuggestions("padel", "dinner")[0]).toEqual({ title: "Padel, il manque des joueurs", category: "sport" });
  });
  it("ne propose jamais d'idée 18+ à qui n'est pas dans cette envie", () => {
    expect(momentSuggestions("soiree", "party").some((x) => x.category === "adult")).toBe(false);
  });
});
