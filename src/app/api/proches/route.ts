import { writeRoute } from "@/lib/route";
import { addCloseFriend, removeCloseFriend } from "@/server/proches";

export const POST = writeRoute(async ({ viewer, body }) => addCloseFriend(viewer, body));
export const DELETE = writeRoute(async ({ viewer, body }) => removeCloseFriend(viewer, body));
