/** Cadre des pages publiques du back-office (connexion, mot de passe oublié). */
export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/bo-icon.svg" alt="" width={40} height={40} className="rounded-xl" />
        <div><div className="font-display text-2xl font-bold">Upclose</div><div className="text-sm text-muted">Back-office, accès réservé</div></div>
      </div>
      <div className="rounded-3xl bg-surface p-6">
        <h1 className="mb-5 font-display text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </div>
  );
}
