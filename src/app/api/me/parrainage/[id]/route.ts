import { writeRoute } from "@/lib/route";
import { revokeInvitation } from "@/server/invitations";

/** DELETE /api/me/parrainage/:id : annule une invitation pas encore utilisée. */
export const DELETE = writeRoute<{ id: string }>(async ({ viewer, params }) => revokeInvitation(viewer, params.id));
