import { writeRoute } from "@/lib/route";
import { redeemForViewer } from "@/server/invitations";

/** POST /api/me/attente/code { code } : entre avec un code ou un lien d'invitation. */
export const POST = writeRoute(async ({ viewer, body }) => redeemForViewer(viewer, body));
