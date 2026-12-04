import { writeRoute } from "@/lib/route";
import { assertBo } from "@/server/bo/auth";
import { momentAct } from "@/server/bo/actions";

/** POST /api/bo/moments/:id { action: cancel | restore, reason } */
export const POST = writeRoute<{ id: string }>(async ({ params, body }) => momentAct(await assertBo("act"), params.id, body));
