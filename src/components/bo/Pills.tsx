import { Pill } from "./Page";

export function accessPill(u: { status: string; accessStatus: string; waitlistAppliedAt?: Date | null }) {
  if (u.status === "SUSPENDED") return <Pill tone="bad">Suspendu</Pill>;
  if (u.accessStatus === "DECLINED") return <Pill tone="bad">Accès retiré</Pill>;
  if (u.accessStatus === "WAITLIST") return <Pill tone="violet">{u.waitlistAppliedAt ? "Demande d'entrée" : "Inscrit sans demande"}</Pill>;
  return <Pill tone="ok">Membre</Pill>;
}

export function planPill(u: { premiumUntil: Date | null; premiumPlan: string | null; premiumSource?: string | null }) {
  if (!u.premiumUntil || u.premiumUntil < new Date()) return <Pill>Gratuit</Pill>;
  return <Pill tone="violet">{u.premiumPlan === "black" ? "Black" : "Upclose+"}{u.premiumSource === "offert" ? " offert" : u.premiumSource === "test" ? " test" : ""}</Pill>;
}

