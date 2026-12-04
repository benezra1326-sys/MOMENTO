import { z } from "zod";
import { writeRoute } from "@/lib/route";
import { assertBo, changeOwnPassword } from "@/server/bo/auth";

const schema = z.object({ current: z.string().max(200), next: z.string().max(200) });

/** POST /api/bo/mot-de-passe { current, next } : change son propre mot de passe du back-office. */
export const POST = writeRoute(async ({ body }) => {
  const v = await assertBo();
  const { current, next } = schema.parse(body);
  return changeOwnPassword(v, current, next);
});
