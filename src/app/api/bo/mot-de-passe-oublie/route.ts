import { z } from "zod";
import { writeRoute } from "@/lib/route";
import { requestBoReset } from "@/server/bo/auth";

const schema = z.object({ login: z.string().trim().min(1, "Indique ton identifiant ou ton e-mail.").max(160) });

/** POST /api/bo/mot-de-passe-oublie { login } : envoie un lien de réinitialisation à l'adresse de l'accès. */
export const POST = writeRoute(async ({ body }) => requestBoReset(schema.parse(body).login));
