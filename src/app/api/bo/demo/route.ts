import { writeRoute } from "@/lib/route";
import { assertBo } from "@/server/bo/auth";
import { demoAct } from "@/server/bo/actions";

/** POST /api/bo/demo { action: hide | show, city? } : masque ou réaffiche le contenu démo (réversible). */
export const POST = writeRoute(async ({ body }) => demoAct(await assertBo("settings"), body));
