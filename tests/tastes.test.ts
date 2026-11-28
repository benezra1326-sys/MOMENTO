import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getFeed } from "@/server/moments";
import { createAvailability, listAvailabilities } from "@/server/availability";
import { setMyTastes } from "@/server/tastes";
import { makeMoment, makeUser, resetDb } from "./helpers";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

function tomorrow() {
  const d = new Date(Date.now() + 86400_000);
  return d.toISOString().slice(0, 10);
}

describe("goûts : le feed ne montre que les types de Moments choisis", () => {
  it("filtre le feed et les dispos, « Tout voir » montre tout, un filtre explicite reste possible", async () => {
    const host = await makeUser("Hôte");
    await makeMoment(host, { title: "Dîner entre amis", category: "dinner" });
    await makeMoment(host, { title: "Balade des chiens", category: "walk" });
    const me = await makeUser("Moi");

    const titles = async (q: Record<string, string> = {}) => (await getFeed(me, q)).items.map((m) => m.title).sort();
    expect(await titles()).toEqual(["Balade des chiens", "Dîner entre amis"]); // rien choisi : tout

    await expect(setMyTastes(me, { categories: [] })).rejects.toThrow();
    await setMyTastes(me, { categories: ["dinner", "drinks"] });
    expect(await titles()).toEqual(["Dîner entre amis"]);
    expect(await titles({ all: "1" })).toEqual(["Balade des chiens", "Dîner entre amis"]);
    expect(await titles({ category: "walk" })).toEqual(["Balade des chiens"]);

    const other = await makeUser("Dispo");
    await createAvailability(other, { date: tomorrow(), slot: "evening", city: "Marbella", categories: ["walk"], timezone: "Europe/Madrid" });
    const friend = await makeUser("Ami");
    await createAvailability(friend, { date: tomorrow(), slot: "evening", city: "Marbella", categories: ["drinks"], timezone: "Europe/Madrid" });
    const names = (await listAvailabilities(me, {})).map((a) => a.person.name);
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^Ami/);
  });
});
