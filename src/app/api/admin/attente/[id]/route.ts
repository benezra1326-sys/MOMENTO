import { writeRoute } from "@/lib/route";
import { reviewWaitlist } from "@/server/invitations";

/** POST /api/admin/attente/:userId { approve } : accepte ou refuse une demande d'entrée. */
export const POST = writeRoute<{ id: string }>(async ({ viewer, params, body }) => reviewWaitlist(viewer, params.id, body));
