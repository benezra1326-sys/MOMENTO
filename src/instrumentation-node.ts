import { prisma } from "./lib/db";
import { migratePublicSelfies } from "./server/verification";

/**
 * En production, au démarrage (sans effet une fois fait ; n'échoue jamais) :
 * - recopie en base les anciennes planches de vérification encore dans le stockage public, puis supprime les fichiers publics ;
 * - efface les anciennes visites de profil (plus comptées depuis le 2026-12-04).
 * Les deux à la suite, jamais en parallèle (une seule connexion en production).
 */
if (process.env.NODE_ENV === "production") {
  void (async () => {
    const moved = await migratePublicSelfies();
    if (moved) console.info(`[verification] ${moved} planche(s) passée(s) en stockage privé`);
    try {
      const { count } = await prisma.profileView.deleteMany({ where: { target: "profile" } });
      if (count) console.info(`[vues] ${count} ancienne(s) visite(s) de profil effacée(s)`);
    } catch (e) {
      console.warn("[vues] effacement des visites de profil impossible", (e as Error).message);
    }
  })();
}
