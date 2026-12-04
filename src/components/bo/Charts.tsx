/** Graphiques du back-office, dessinés côté serveur en SVG (aucune librairie). */

type Line = { values: number[]; color: string; label: string; area?: boolean };

const fmt = (n: number) => n.toLocaleString("fr-FR");

function niceMax(v: number) {
  if (v <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p) * p;
}

export function LineChart({ lines, labels, forecast, unit = "", height = 240 }: { lines: Line[]; labels: string[]; forecast?: { value: number; low: number; high: number; label?: string }[]; unit?: string; height?: number }) {
  const W = 760, H = height, l = 44, r = 16, t = 16, b = 28;
  const n = labels.length + (forecast?.length ?? 0);
  const all = [...lines.flatMap((x) => x.values), ...(forecast?.map((f) => f.high) ?? [])];
  const M = niceMax(Math.max(1, ...all));
  const x = (i: number) => l + (i * (W - l - r)) / Math.max(1, n - 1);
  const y = (v: number) => t + (H - t - b) * (1 - v / M);
  const path = (vals: number[], offset = 0) => vals.map((v, i) => `${i ? "L" : "M"}${x(i + offset).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const step = Math.max(1, Math.ceil(n / 7));
  const allLabels = [...labels, ...(forecast?.map((f, i) => f.label ?? `+${i + 1}`) ?? [])];
  const main = lines[0];
  const lastI = main ? main.values.length - 1 : 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={lines.map((x) => x.label).join(", ")}>
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k}>
          <line x1={l} x2={W - r} y1={y((M * k) / 4)} y2={y((M * k) / 4)} stroke="var(--color-border)" />
          <text x={l - 8} y={y((M * k) / 4) + 4} textAnchor="end" fontSize="12" fill="var(--color-muted)">{fmt(Math.round((M * k) / 4))}{unit}</text>
        </g>
      ))}
      {allLabels.map((L, i) => (i % step === 0 || i === allLabels.length - 1 ? <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--color-muted)">{L}</text> : null))}
      {forecast && main && (
        <>
          <path d={`${path([main.values[lastI], ...forecast.map((f) => f.high)], lastI)}${[main.values[lastI], ...forecast.map((f) => f.low)].map((v, i) => [i, v] as const).reverse().map(([i, v]) => `L${x(lastI + i)},${y(v)}`).join("")}Z`} fill="var(--color-accent)" opacity={0.15} />
          <path d={path([main.values[lastI], ...forecast.map((f) => f.value)], lastI)} fill="none" stroke="var(--color-accent)" strokeWidth={2.5} strokeDasharray="7 6" />
          <text x={x(n - 1) - 4} y={y(forecast[forecast.length - 1].high) - 8} textAnchor="end" fontSize="13" fontWeight={700} fill="var(--color-ink)">≈ {fmt(forecast[forecast.length - 1].value)}</text>
        </>
      )}
      {lines.map((ln, k) => (
        <g key={k}>
          {ln.area && <path d={`${path(ln.values)}L${x(ln.values.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={ln.color} opacity={0.16} />}
          <path d={path(ln.values)} fill="none" stroke={ln.color} strokeWidth={k ? 2 : 2.75} strokeLinejoin="round" />
        </g>
      ))}
      {main && main.values.length > 0 && (
        <>
          <circle cx={x(lastI)} cy={y(main.values[lastI])} r={4.5} fill={main.color} />
          <text x={x(lastI) - 8} y={y(main.values[lastI]) - 10} textAnchor="end" fontSize="13" fontWeight={700} fill="var(--color-ink)" stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">{fmt(main.values[lastI])}{unit}</text>
        </>
      )}
    </svg>
  );
}

export function Legend({ items }: { items: { color: string; label: string; dashed?: boolean }[] }) {
  return (
    <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-[3px] w-4 rounded" style={{ background: it.dashed ? `repeating-linear-gradient(90deg, ${it.color} 0 4px, transparent 4px 7px)` : it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

export function Bars({ rows, color = "var(--color-primary)", suffix }: { rows: { label: string; value: number; note?: string }[]; color?: string; suffix?: (v: number, total: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((s, r) => s + r.value, 0);
  if (!rows.length || total === 0) return <p className="text-sm text-muted">Pas encore de données.</p>;
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[minmax(120px,1.4fr)_minmax(0,2fr)_auto] items-center gap-3 text-sm">
          <span className="truncate text-ink-2" title={r.label}>{r.label}</span>
          <span className="block h-3 rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: color }} />
          <span className="whitespace-nowrap tabular-nums text-ink-2">{r.note ?? (suffix ? suffix(r.value, total) : fmt(r.value))}</span>
        </div>
      ))}
    </div>
  );
}

export function Kpi({ label, value, delta, hint, invert }: { label: string; value: string; delta?: number | null; hint?: string; invert?: boolean }) {
  const good = delta == null ? null : invert ? delta <= 0 : delta >= 0;
  return (
    <div className="rounded-2xl bg-surface px-4 py-3.5">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="mt-1 whitespace-nowrap font-display text-[28px] font-bold leading-tight">{value}</div>
      <div className="text-[13px] font-semibold">
        {delta != null && <span className={good ? "text-success" : "text-danger"}>{delta > 0 ? "+" : ""}{delta} % </span>}
        {hint && <span className="font-normal text-muted">{hint}</span>}
      </div>
    </div>
  );
}

export function Card({ title, sub, children, className = "" }: { title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl bg-surface p-4 sm:p-5 ${className}`}>
      <h2 className="font-display text-lg font-bold">{title}</h2>
      {sub && <p className="mb-3 text-[13px] text-muted">{sub}</p>}
      {!sub && <div className="mb-3" />}
      {children}
    </section>
  );
}

export const euros = (cents: number) => (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: cents % 100 ? 2 : 0 });
export const shortDay = (d: string) => {
  const [, m, j] = d.split("-");
  return `${Number(j)}/${Number(m)}`;
};
