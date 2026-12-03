import { writeRoute } from "@/lib/route";
import { acceptAllRequests } from "@/server/memberships";

/** L'hôte accepte toutes les demandes en attente, dans la limite des places. */
export const POST = writeRoute<{ id: string }>(async ({ viewer, params }) => acceptAllRequests(viewer, params.id));
