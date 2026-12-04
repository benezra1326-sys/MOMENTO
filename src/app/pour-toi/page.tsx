import Link from "next/link";
import { redirect } from "next/navigation";
import { Crown, Sparkles } from "lucide-react";
import { getViewerSafe } from "@/lib/auth";
import { suggestMoments } from "@/server/black";
import { MomentCard } from "@/components/MomentCard";
import { PageTitle } from "@/components/States";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("Moments pour toi");
export const dynamic = "force-dynamic";

/** Upclose Black : les Moments à venir qui te ressemblent, avec la raison de chaque suggestion. Plus de profils. */
export default async function ForYouPage() {
  const viewer = await getViewerSafe();
  if (!viewer) redirect("/connexion?suite=/pour-toi");
  const s = await suggestMoments(viewer);
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle eyebrow="Upclose Black" title="Moments pour toi" />
      {!s.unlocked ? (
        <section className="card space-y-4 p-6 text-center">
          <span className="icon-tile mx-auto h-16 w-16"><Sparkles size={30} aria-hidden /></span>
          <p className="text-ink-2">Avec Upclose Black, Upclose te propose chaque jour les Moments qui te ressemblent à {s.city}, avec la raison de chaque suggestion.</p>
          <Link href="/premium?retour=%2Fpour-toi" className="btn-primary"><Crown size={16} /> Découvrir Upclose Black</Link>
        </section>
      ) : s.items.length === 0 ? (
        <section className="card space-y-4 p-6 text-center">
          <p className="text-muted">Pas encore de Moment pour toi à {s.city}. Lance le tien, il apparaîtra chez les personnes qui ont les mêmes envies.</p>
          <Link href="/creer" className="btn-primary">Propose ton Moment</Link>
        </section>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">Choisis selon tes envies, ta ville et ce que tu as aimé. {s.city}.</p>
          <ul className="grid gap-5 sm:grid-cols-2">
            {s.items.map((m) => (
              <li key={m.id} className="space-y-2">
                <MomentCard moment={m} autoplay={false} signedIn />
                {m.reasons?.length ? (
                  <ul className="space-y-0.5 px-1 text-sm text-muted">
                    {m.reasons.slice(0, 2).map((r) => <li key={r}>· {r}</li>)}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
