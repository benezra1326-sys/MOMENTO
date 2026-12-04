import { writeRoute } from "@/lib/route";
import { assertBo } from "@/server/bo/auth";
import { memberAct } from "@/server/bo/actions";

/** POST /api/bo/membres/:id { action, reason, … } : suspendre, réactiver, bannir, offrir, note interne… */
export const POST = writeRoute<{ id: string }>(async ({ params, body }) => memberAct(await assertBo("act"), params.id, body));
