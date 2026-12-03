import { writeRoute } from "@/lib/route";
import { acceptSafetyShare } from "@/server/proches";

export const POST = writeRoute(async ({ viewer, body }) => acceptSafetyShare(viewer, body));
