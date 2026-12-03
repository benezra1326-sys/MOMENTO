import { writeRoute } from "@/lib/route";
import { revokeAccess } from "@/server/invitations";

/** POST /api/admin/membres/:userId : retire l'accès d'un membre (notes ou signalements). */
export const POST = writeRoute<{ id: string }>(async ({ viewer, params }) => revokeAccess(viewer, params.id));
