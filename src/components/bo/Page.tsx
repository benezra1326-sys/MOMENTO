import Link from "next/link";

export function PageHead({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[30px] font-bold leading-tight sm:text-[38px]">{title}</h1>
        {sub && <p className="mt-1 text-[15px] text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function RangeTabs({ base, current, options = [7, 30, 90, 365] }: { base: string; current: number; options?: number[] }) {
  const label = (n: number) => (n === 365 ? "1 an" : `${n} j`);
  return (
    <div className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
      {options.map((n) => (
        <Link key={n} href={`${base}?periode=${n}`} className={`rounded-full px-3 py-1.5 text-sm ${n === current ? "bg-ink font-semibold text-night" : "text-ink-2 hover:bg-surface-2"}`}>{label(n)}</Link>
      ))}
    </div>
  );
}

export function Tabs({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
      {items.map((it) => (
        <Link key={it.href} href={it.href} className={`rounded-full px-3 py-1.5 text-sm ${it.active ? "bg-ink font-semibold text-night" : "text-ink-2 hover:bg-surface-2"}`}>{it.label}</Link>
      ))}
    </div>
  );
}

export function Pill({ tone = "muted", children }: { tone?: "ok" | "warn" | "bad" | "violet" | "muted"; children: React.ReactNode }) {
  const cls = { ok: "bg-success-soft text-success", warn: "bg-warn-soft text-warn", bad: "bg-danger-soft text-danger", violet: "bg-accent/15 text-accent", muted: "bg-surface-2 text-ink-2" }[tone];
  return <span className={`pill whitespace-nowrap ${cls}`}>{children}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-surface-2/50 px-4 py-6 text-center text-sm text-muted">{children}</p>;
}

export function parseRange(v: string | undefined): 7 | 30 | 90 | 365 {
  const n = Number(v);
  return n === 7 || n === 90 || n === 365 ? n : 30;
}

export const dateFr = (d: Date | string | null | undefined, withTime = false) =>
  d ? new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "2-digit", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}) }) : "—";

export function ago(d: Date | null | undefined): string {
  if (!d) return "—";
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 60) return `il y a ${Math.max(1, m)} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.round(h / 24);
  return j < 60 ? `il y a ${j} j` : dateFr(d);
}
