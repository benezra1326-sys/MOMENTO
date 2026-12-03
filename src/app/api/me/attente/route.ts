import { readRoute, writeRoute } from "@/lib/route";
import { applyToWaitlist, myWaitlist } from "@/server/invitations";

/** GET /api/me/attente : état de ma demande d'entrée. */
export const GET = readRoute(async ({ viewer }) => myWaitlist(viewer));

/** POST /api/me/attente { instagram, note?, city? } : envoie ma demande d'entrée. */
export const POST = writeRoute(async ({ viewer, body }) => applyToWaitlist(viewer, body));
