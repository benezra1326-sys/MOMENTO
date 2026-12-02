import { writeRoute } from "@/lib/route";
import { exchangeHandoff } from "@/server/mobile-auth";

/** POST /api/auth/mobile/exchange { code, verifier } — fin de la connexion Google/Facebook/Apple des apps. */
export const POST = writeRoute(async ({ body }) => exchangeHandoff(body));
