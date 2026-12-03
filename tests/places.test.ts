import { describe, expect, it } from "vitest";
import { parsePhoton } from "@/server/places";

const sample = {
  features: [
    { geometry: { coordinates: [-4.9547, 36.4851] }, properties: { osm_type: "N", osm_id: 111, name: "Nobu Marbella", street: "Bulevar Príncipe Alfonso von Hohenlohe", postcode: "29602", city: "Marbella", district: "Golden Mile", osm_value: "restaurant" } },
    { geometry: { coordinates: [-4.953, 36.484] }, properties: { osm_type: "N", osm_id: 111, name: "Nobu Marbella", street: "Bulevar Príncipe Alfonso von Hohenlohe", postcode: "29602", city: "Marbella", district: "Golden Mile" } },
    { geometry: { coordinates: [-4.697, 36.488] }, properties: { osm_type: "W", osm_id: 333, name: "Playa de Cabopino", city: "Marbella", locality: "Cabopino" } },
    { geometry: {}, properties: { name: "Sans coordonnées" } },
    { geometry: { coordinates: [-4.9, 36.5] }, properties: { street: "Calle Ancha", housenumber: "4", city: "Marbella" } },
  ],
};

describe("suggestions de lieux (Photon / OpenStreetMap)", () => {
  it("donne nom, quartier, ville, adresse et point, sans doublon ni lieu sans coordonnées", () => {
    const hits = parsePhoton(sample);
    expect(hits.map((h) => h.name)).toEqual(["Nobu Marbella", "Playa de Cabopino", "Calle Ancha 4"]);
    expect(hits[0]).toMatchObject({ area: "Golden Mile", city: "Marbella", address: "Bulevar Príncipe Alfonso von Hohenlohe, 29602, Marbella", lat: 36.4851, lng: -4.9547 });
    expect(hits[1].area).toBe("Cabopino");
  });

  it("ignore une réponse inattendue", () => {
    expect(parsePhoton(null)).toEqual([]);
    expect(parsePhoton({ features: "x" as unknown })).toEqual([]);
  });
});
