import { writeRoute } from "@/lib/route";
import { resumePremium } from "@/server/billing";

/** POST /api/billing/resume — annule une résiliation programmée. */
export const POST = writeRoute(async ({ viewer }) => resumePremium(viewer));
