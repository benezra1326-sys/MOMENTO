import { writeRoute } from "@/lib/route";
import { setMyTastes } from "@/server/tastes";

export const PUT = writeRoute(async ({ viewer, body }) => setMyTastes(viewer, body));
