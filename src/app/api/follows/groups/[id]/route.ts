import { writeRoute } from "@/lib/route";
import { deleteGroup, updateGroup } from "@/server/follows";

export const PATCH = writeRoute<{ id: string }>(async ({ viewer, body, params }) => updateGroup(viewer, params.id, body));
export const DELETE = writeRoute<{ id: string }>(async ({ viewer, params }) => deleteGroup(viewer, params.id));
