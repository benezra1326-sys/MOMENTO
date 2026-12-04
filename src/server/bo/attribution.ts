import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

/**
 * Source d'une inscription (lien de pub, de post ou de bio : ?utm_source=instagram&utm_campaign=…),
 * lue dans le cookie posé par le middleware et rangée dans AuditEvent (action « signup.source »).
 * Ne bloque jamais l'inscription.
 */
const LABELS: Record<string, string> = { instagram: "Instagram", ig: "Instagram", tiktok: "TikTok", tt: "TikTok", facebook: "Facebook", fb: "Facebook", linkedin: "LinkedIn", google: "Google", newsletter: "Newsletter" };

export function sourceLabel(raw: string): string {
  const [src, medium, campaign] = raw.split("|");
  const name = LABELS[src] ?? (src ? src.charAt(0).toUpperCase() + src.slice(1) : "Inconnu");
  const kind = medium === "paid" || medium === "cpc" || medium === "ads" ? " (pub)" : "";
  return `${name}${kind}${campaign ? ` · ${campaign}` : ""}`;
}

export async function recordSignupSource(userId: string) {
  try {
    const raw = (await cookies()).get("upclose_src")?.value;
    if (!raw) return;
    await prisma.auditEvent.create({ data: { actorId: userId, action: "signup.source", targetType: "user", targetId: userId, note: sourceLabel(raw).slice(0, 120) } });
  } catch {
    // L'attribution est un bonus : jamais d'erreur visible.
  }
}
