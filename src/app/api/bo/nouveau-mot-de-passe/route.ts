import { z } from "zod";
import { writeRoute } from "@/lib/route";
import { resetBoPassword } from "@/server/bo/auth";

const schema = z.object({ token: z.string().min(20).max(200), password: z.string().max(200) });

/** POST /api/bo/nouveau-mot-de-passe { token, password } : nouveau mot de passe depuis le lien reçu par e-mail. */
export const POST = writeRoute(async ({ body }) => {
  const { token, password } = schema.parse(body);
  return resetBoPassword(token, password);
});
