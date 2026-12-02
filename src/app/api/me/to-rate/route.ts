import { readRoute } from "@/lib/route";
import { momentsToRate } from "@/server/ratings";

export const dynamic = "force-dynamic";

/** GET /api/me/to-rate — Moments terminés où il reste des personnes à noter (apps natives, onglet Activité). */
export const GET = readRoute(async ({ viewer }) => momentsToRate(viewer));
