/**
 * Instagram (API Graph de Meta) pour le back-office : abonnés, posts, likes et commentaires.
 * Branché quand IG_ACCESS_TOKEN (jeton longue durée) et IG_USER_ID (id du compte professionnel) existent.
 * Les abonnés sont relevés une fois par jour dans AuditEvent (« mkt.ig.followers ») pour suivre l'évolution.
 */
import { prisma } from "@/lib/db";
import { dayKey } from "./stats";

const GRAPH = "https://graph.facebook.com/v21.0";

export type IgPost = { id: string; caption: string; type: string; permalink: string; timestamp: string; likes: number; comments: number; image: string | null };
export type IgData = { connected: false } | { connected: true; error?: string; username?: string; followers?: number; mediaCount?: number; posts: IgPost[]; history: { day: string; value: number }[] };

export function instagramConfigured() {
  return !!(process.env.IG_ACCESS_TOKEN && process.env.IG_USER_ID);
}

async function graph<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${GRAPH}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("access_token", process.env.IG_ACCESS_TOKEN!);
  const res = await fetch(url, { next: { revalidate: 900 } });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message ?? `Erreur Instagram ${res.status}`);
  return data as T;
}

export async function instagram(): Promise<IgData> {
  if (!instagramConfigured()) return { connected: false };
  const id = process.env.IG_USER_ID!;
  const historyRows = async () => (await prisma.auditEvent.findMany({ where: { action: "mkt.ig.followers" }, orderBy: { createdAt: "asc" }, take: 400, select: { targetId: true, note: true } })).map((r) => ({ day: r.targetId, value: Number(r.note) || 0 }));
  try {
    const profile = await graph<{ username: string; followers_count: number; media_count: number }>(id, { fields: "username,followers_count,media_count" });
    const media = await graph<{ data: { id: string; caption?: string; media_type: string; permalink: string; timestamp: string; like_count?: number; comments_count?: number; media_url?: string; thumbnail_url?: string }[] }>(`${id}/media`, { fields: "id,caption,media_type,permalink,timestamp,like_count,comments_count,media_url,thumbnail_url", limit: "30" });
    const today = dayKey(new Date());
    const already = await prisma.auditEvent.findFirst({ where: { action: "mkt.ig.followers", targetId: today }, select: { id: true } });
    if (!already) await prisma.auditEvent.create({ data: { actorId: "system", action: "mkt.ig.followers", targetType: "instagram", targetId: today, note: String(profile.followers_count) } });
    return {
      connected: true,
      username: profile.username,
      followers: profile.followers_count,
      mediaCount: profile.media_count,
      posts: media.data.map((m) => ({ id: m.id, caption: (m.caption ?? "").slice(0, 140), type: m.media_type, permalink: m.permalink, timestamp: m.timestamp, likes: m.like_count ?? 0, comments: m.comments_count ?? 0, image: m.thumbnail_url ?? m.media_url ?? null })),
      history: await historyRows(),
    };
  } catch (e) {
    return { connected: true, error: e instanceof Error ? e.message : "Erreur Instagram", posts: [], history: await historyRows().catch(() => []) };
  }
}
