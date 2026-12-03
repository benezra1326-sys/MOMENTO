import { CITY, haversineKm, type LatLng } from "@/lib/geo";

/** Un lieu proposé pendant la saisie : de quoi remplir le nom, le quartier, la ville, l'adresse et le point sur la carte. */
export type PlaceHit = {
  id: string;
  name: string;
  /** Ligne secondaire lisible : « Avenida X 12, Puerto Banús, Marbella ». */
  label: string;
  area: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  kind: string;
};

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, string | number | undefined>;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** Transforme une réponse Photon (OpenStreetMap) en lieux lisibles, sans doublons. */
export function parsePhoton(json: unknown, limit = 6): PlaceHit[] {
  const feats = (json as { features?: PhotonFeature[] })?.features ?? [];
  const out: PlaceHit[] = [];
  const seen = new Set<string>();
  for (const f of feats) {
    const p = f.properties ?? {};
    const c = f.geometry?.coordinates;
    if (!c || typeof c[0] !== "number" || typeof c[1] !== "number") continue;
    const street = [str(p.street), str(p.housenumber)].filter(Boolean).join(" ");
    const city = str(p.city) || str(p.town) || str(p.village) || str(p.county);
    const area = str(p.district) || str(p.locality) || str(p.suburb) || "";
    const name = str(p.name) || street;
    if (!name) continue;
    const address = [street, str(p.postcode), city].filter(Boolean).join(", ");
    const label = [street && street !== name ? street : "", area && area !== name ? area : "", city !== name ? city : ""].filter(Boolean).join(", ");
    const key = `${name}|${label}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `${str(p.osm_type)}${str(p.osm_id)}` || key,
      name: name.slice(0, 80),
      label,
      area: area.slice(0, 60),
      city: city.slice(0, 60),
      address: address.slice(0, 200),
      lat: Math.round(c[1] * 1e5) / 1e5,
      lng: Math.round(c[0] * 1e5) / 1e5,
      kind: str(p.osm_value),
    });
    if (out.length >= limit) break;
  }
  return out;
}

const cityCenter = (city: string | null | undefined): LatLng | null => {
  const k = (city ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return CITY[k] ?? null;
};

/** Recherche de lieux et d'adresses (OpenStreetMap via Photon, gratuit, sans clé), centrée sur la ville du Moment. */
export async function searchPlaces(q: string | null, city: string | null): Promise<PlaceHit[]> {
  const query = (q ?? "").trim().slice(0, 100);
  if (query.length < 2) return [];
  const center = cityCenter(city);
  const url = new URL(process.env.PLACES_URL || "https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "10");
  if (center) {
    url.searchParams.set("lat", String(center.lat));
    url.searchParams.set("lon", String(center.lng));
    url.searchParams.set("location_bias_scale", "0.6");
  }
  try {
    const res = await fetch(url, { headers: { "user-agent": "Upclose/1.0 (+https://upclose.world)" }, signal: AbortSignal.timeout(4000), next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const hits = parsePhoton(await res.json(), 10);
    // Les lieux proches de la ville d'abord, puis le reste.
    return (center ? hits.sort((a, b) => haversineKm(center, a) - haversineKm(center, b)) : hits).slice(0, 6);
  } catch {
    return [];
  }
}
