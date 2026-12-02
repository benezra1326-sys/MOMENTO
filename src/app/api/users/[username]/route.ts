import { readRoute } from "@/lib/route";
import { getPublicProfile } from "@/server/accounts";

export const dynamic = "force-dynamic";

/** GET /api/users/:username — profil public d'un membre (apps natives). */
export const GET = readRoute<{ username: string }>(async ({ viewer, params }) => getPublicProfile(viewer, params.username));
