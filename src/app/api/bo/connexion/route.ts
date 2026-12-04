import { z } from "zod";
import { writeRoute } from "@/lib/route";
import { boLogin } from "@/server/bo/auth";

const schema = z.object({ login: z.string().trim().min(1, "Indique ton identifiant.").max(120), password: z.string().min(1, "Indique ton mot de passe.").max(200) });

/** POST /api/bo/connexion { login, password } : ouvre le back-office pour 12 heures. */
export const POST = writeRoute(async ({ body }) => {
  const { login, password } = schema.parse(body);
  return boLogin(login, password);
});
