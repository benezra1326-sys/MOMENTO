import QRCode from "qrcode";
import { redirect } from "next/navigation";
import { getViewerSafe } from "@/lib/auth";
import { boViewer, pendingSecret, totpState } from "@/server/bo/auth";
import { logSecurityEvent } from "@/server/security";
import { TwoFactorForm } from "@/components/bo/TwoFactorForm";

export const metadata = { title: "Connexion" };
export const dynamic = "force-dynamic";

export default async function BoLogin() {
  if (await boViewer()) redirect("/bo");
  const viewer = await getViewerSafe();
  const box = (children: React.ReactNode) => (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="h-10 w-10 rounded-xl bg-signature" aria-hidden />
        <div><div className="font-display text-2xl font-bold">Upclose</div><div className="text-sm text-muted">Back-office, accès réservé</div></div>
      </div>
      <div className="rounded-3xl bg-surface p-6">{children}</div>
    </div>
  );
  if (!viewer) {
    return box(
      <>
        <h1 className="font-display text-2xl font-bold">Connexion</h1>
        <p className="mb-5 mt-1 text-sm text-muted">Connecte-toi avec ton compte Upclose administrateur, puis entre ton code de double authentification.</p>
        <a href="/api/auth/google?suite=/bo/connexion" className="btn-ink w-full">Continuer avec Google</a>
        <a href="/connexion?suite=/bo/connexion" className="btn-secondary mt-3 w-full">Avec mon e-mail ou mon téléphone</a>
      </>,
    );
  }
  if (viewer.role !== "ADMIN") {
    await logSecurityEvent("admin_denied", { userId: viewer.id, path: "/bo/connexion" });
    return box(<><h1 className="font-display text-2xl font-bold">Accès refusé</h1><p className="mt-2 text-sm text-muted">Ce compte n&apos;a pas accès au back-office.</p></>);
  }
  const state = await totpState(viewer.id);
  if (state?.enrolled) {
    return box(
      <>
        <h1 className="font-display text-2xl font-bold">Code de sécurité</h1>
        <p className="mb-5 mt-1 text-sm text-muted">Bonjour {viewer.name}. Ouvre ton appli d&apos;authentification et entre le code à 6 chiffres « Upclose back-office ».</p>
        <TwoFactorForm />
      </>,
    );
  }
  const secret = await pendingSecret(viewer.id);
  const uri = `otpauth://totp/${encodeURIComponent(`Upclose back-office:${viewer.username}`)}?secret=${secret}&issuer=${encodeURIComponent("Upclose back-office")}&algorithm=SHA1&digits=6&period=30`;
  const qr = await QRCode.toDataURL(uri, { margin: 1, width: 220, color: { dark: "#1d1626", light: "#faf6f0" } });
  return box(
    <>
      <h1 className="font-display text-2xl font-bold">Active la double authentification</h1>
      <ol className="mb-4 mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-2">
        <li>Installe Google Authenticator (ou Authy, ou l&apos;appli Mots de passe de l&apos;iPhone).</li>
        <li>Dans l&apos;appli, touche « + » puis « Scanner un code QR », et scanne ce code.</li>
        <li>Entre ci-dessous le code à 6 chiffres qui s&apos;affiche.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="Code QR à scanner avec l'appli d'authentification" width={220} height={220} className="mx-auto rounded-2xl" />
      <p className="mb-4 mt-3 break-all text-center text-xs text-muted">Sans appareil photo, saisis cette clé : <span className="font-mono text-ink-2">{secret.replace(/(.{4})/g, "$1 ").trim()}</span></p>
      <TwoFactorForm />
    </>,
  );
}
