import { writeRoute } from "@/lib/route";
import { reviewVerification } from "@/server/verification";
import { boModerator } from "@/server/bo/auth";

/** POST /api/admin/verifications/:id { approve: boolean, reason? } */
export const POST = writeRoute<{ id: string }>(async ({ viewer, params, body }) => reviewVerification(viewer ?? (await boModerator()), params.id, body));
