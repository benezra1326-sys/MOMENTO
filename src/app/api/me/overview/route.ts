import { readRoute } from "@/lib/route";
import { getMyProfile, getPublicProfile } from "@/server/accounts";

export const dynamic = "force-dynamic";

/** GET /api/me/overview — réglages du compte et profil tel que les autres le voient (apps natives, onglet Profil). */
export const GET = readRoute(async ({ viewer }) => {
  // Requêtes séquentielles : une seule connexion à la base en production.
  const me = await getMyProfile(viewer);
  const profile = await getPublicProfile(viewer, me.username);
  return { me, profile };
});
