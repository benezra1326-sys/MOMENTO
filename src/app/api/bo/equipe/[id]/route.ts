import { z } from "zod";
import { writeRoute } from "@/lib/route";
import { assertBo, updateAccount } from "@/server/bo/auth";

const schema = z.object({ action: z.enum(["role", "disable", "enable", "reset", "email"]), role: z.string().max(20).optional(), email: z.string().max(160).optional() });

/** POST /api/bo/equipe/:id : rôle, désactivation, réactivation ou nouveau mot de passe (propriétaire seulement). */
export const POST = writeRoute<{ id: string }>(async ({ params, body }) => updateAccount(await assertBo("team"), params.id, schema.parse(body)));
