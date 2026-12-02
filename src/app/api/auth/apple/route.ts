import { createSession } from "@/lib/auth";
import { writeRoute } from "@/lib/route";
import { appleSignIn } from "@/server/apple";

/** POST /api/auth/apple { identityToken, nonce, name? } — « Se connecter avec Apple » (app iPhone). */
export const POST = writeRoute(async ({ body }) => {
  const user = await appleSignIn(body);
  return { ...(await createSession(user.id)), isNew: user.isNew };
});
