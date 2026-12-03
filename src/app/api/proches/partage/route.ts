import { writeRoute } from "@/lib/route";
import { createSafetyShare } from "@/server/proches";

export const POST = writeRoute(async ({ viewer, body }) => createSafetyShare(viewer, body), { status: 201 });
