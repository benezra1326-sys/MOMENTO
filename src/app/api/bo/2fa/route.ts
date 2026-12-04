import { z } from "zod";
import { writeRoute } from "@/lib/route";
import { checkCode } from "@/server/bo/auth";

const schema = z.object({ code: z.string().max(10) });

/** POST /api/bo/2fa { code } : vérifie le code TOTP et ouvre le back-office pour 12 heures. */
export const POST = writeRoute(async ({ viewer, body }) => checkCode(viewer, schema.parse(body).code));
