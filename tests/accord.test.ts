import { describe, expect, it } from "vitest";
import { accord, defaultGrammar } from "@/lib/i18n/accord";
import { makeT } from "@/lib/i18n/core";

describe("accord des textes", () => {
  it("accorde au féminin, au masculin, et laisse le neutre", () => {
    const s = "Je suis prêt(e), Ponctuel(le), Respectueux(se), Nouveau(elle) sur Upclose, Bienveillant(e)";
    expect(accord(s, "f")).toBe("Je suis prête, Ponctuelle, Respectueuse, Nouvelle sur Upclose, Bienveillante");
    expect(accord(s, "m")).toBe("Je suis prêt, Ponctuel, Respectueux, Nouveau sur Upclose, Bienveillant");
    expect(accord(s, "n")).toBe(s);
    expect(accord(s, null)).toBe(s);
  });

  it("ne touche pas aux autres parenthèses", () => {
    expect(accord("Pour qui ? (ex. Julie du padel)", "f")).toBe("Pour qui ? (ex. Julie du padel)");
  });

  it("t() accorde avec _g sans l'afficher", () => {
    const t = makeT("fr");
    expect(t("{name} n'est pas venu(e)", { name: "Léa", _g: "f" })).toBe("Léa n'est pas venue");
    expect(t("Je suis prêt(e)")).toBe("Je suis prêt(e)");
  });

  it("propose l'accord selon le genre", () => {
    expect(defaultGrammar("woman")).toBe("f");
    expect(defaultGrammar("man")).toBe("m");
    expect(defaultGrammar("nonbinary")).toBe("n");
    expect(defaultGrammar(null)).toBe("n");
  });
});
