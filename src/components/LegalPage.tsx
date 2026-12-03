import Link from "next/link";
import { legal } from "@/config/legal";
import type { LegalDoc } from "@/lib/legal-content";

/** Mise en page commune des textes juridiques (CGU, confidentialité). */
export function LegalPage({ doc, locale, links }: { doc: LegalDoc; locale: string; links: { href: string; label: string }[] }) {
  const date = new Date(`${legal.updatedAt}T12:00:00Z`).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <article className="card mx-auto max-w-2xl p-6 sm:p-8">
      <h1 className="font-display text-3xl">{doc.title}</h1>
      <p className="mt-1 text-muted">{doc.intro}</p>
      <p className="mt-1 text-xs text-muted">
        {doc.updated} : {date}
      </p>
      {doc.sections.map((s) => (
        <section key={s.title} id={s.id} className="mt-6 scroll-mt-20">
          <h2 className="text-lg font-semibold">{s.title}</h2>
          {s.paragraphs.map((p) => (
            <p key={p} className="mt-2 text-[15px] leading-relaxed text-ink/85">
              {p}
            </p>
          ))}
        </section>
      ))}
      <p className="mt-8 flex flex-wrap justify-center gap-x-4 gap-y-1 text-center text-sm text-muted">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="font-semibold text-accent underline-offset-2 hover:underline">
            {l.label}
          </Link>
        ))}
      </p>
    </article>
  );
}
