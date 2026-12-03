import { readRoute } from "@/lib/route";
import { searchPlaces } from "@/server/places";

/** GET /api/places?q=…&city=… : lieux et adresses proposés pendant la saisie du lieu d'un Moment. */
export const GET = readRoute(async ({ req }) => {
  const sp = new URL(req.url).searchParams;
  return searchPlaces(sp.get("q"), sp.get("city"));
});
