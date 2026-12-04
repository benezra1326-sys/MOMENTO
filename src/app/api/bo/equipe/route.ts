import { z } from "zod";
import { writeRoute } from "@/lib/route";
import { assertBo, createAccount } from "@/server/bo/auth";

const schema = z.object({ username: z.string().max(40), name: z.string().max(80), role: z.string().max(20), email: z.string().max(160).optional(), password: z.string().max(200).optional() });

/** POST /api/bo/equipe : crée un accès au back-office (propriétaire seulement). Le mot de passe est renvoyé une seule fois. */
export const POST = writeRoute(async ({ body }) => createAccount(await assertBo("team"), schema.parse(body)));
