"use client";
import { useState } from "react";

const SOURCES = [["instagram", "Instagram"], ["tiktok", "TikTok"], ["facebook", "Facebook"], ["linkedin", "LinkedIn"], ["newsletter", "Newsletter"], ["autre", "Autre"]] as const;
const MEDIUMS = [["bio", "Lien en bio"], ["post", "Post ou story"], ["paid", "Pub payante"], ["dm", "Message"]] as const;

/** Fabrique un lien suivi : chaque inscription venue de ce lien est rattachée à sa campagne. */
export function LinkBuilder({ base }: { base: string }) {
  const [source, setSource] = useState("instagram");
  const [medium, setMedium] = useState("bio");
  const [campaign, setCampaign] = useState("");
  const [copied, setCopied] = useState(false);
  const slug = campaign.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  const link = `${base}/?utm_source=${source}&utm_medium=${medium}${slug ? `&utm_campaign=${slug}` : ""}`;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-sm"><span className="field-label">Réseau</span><select value={source} onChange={(e) => setSource(e.target.value)} className="input min-h-10 py-2">{SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-sm"><span className="field-label">Type</span><select value={medium} onChange={(e) => setMedium(e.target.value)} className="input min-h-10 py-2">{MEDIUMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-sm"><span className="field-label">Nom de la campagne</span><input value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="ex. lancement décembre" className="input min-h-10 py-2" /></label>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-surface-2 p-3">
        <code className="min-w-0 flex-1 break-all text-sm text-ink-2">{link}</code>
        <button type="button" className="btn-primary min-h-9 px-3 text-sm" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); } }}>{copied ? "Copié ✓" : "Copier"}</button>
      </div>
    </div>
  );
}
