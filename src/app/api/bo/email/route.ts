import { z } from "zod";
import { writeRoute } from "@/lib/route";
import { assertBo, setOwnEmail } from "@/server/bo/auth";

const schema = z.object({ email: z.string().max(160) });

/** POST /api/bo/email { email } : adresse de son propre accès (pour « Mot de passe oublié »). */
export const POST = writeRoute(async ({ body }) => setOwnEmail(await assertBo(), schema.parse(body).email));
