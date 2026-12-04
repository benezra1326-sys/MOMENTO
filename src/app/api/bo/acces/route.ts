import { writeRoute } from "@/lib/route";
import { assertBo } from "@/server/bo/auth";
import { bulkWaitlist } from "@/server/bo/actions";

/** POST /api/bo/acces { ids, approve } : accepte ou refuse plusieurs demandes d'entrée. */
export const POST = writeRoute(async ({ body }) => bulkWaitlist(await assertBo("act"), body));
