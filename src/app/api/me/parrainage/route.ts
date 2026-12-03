import { readRoute, writeRoute } from "@/lib/route";
import { createInvitation, myInvitations } from "@/server/invitations";

/** GET /api/me/parrainage : mes invitations personnelles (3 par membre). */
export const GET = readRoute(async ({ viewer }) => myInvitations(viewer));

/** POST /api/me/parrainage { note? } : crée un lien d'invitation à usage unique. */
export const POST = writeRoute(async ({ viewer, body }) => createInvitation(viewer, body), { status: 201 });
