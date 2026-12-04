import { migratePublicSelfies } from "./server/verification";

/**
 * En production : recopie en base les anciennes planches de vérification encore dans le stockage public,
 * puis supprime les fichiers publics. Sans effet une fois fait ; n'échoue jamais.
 */
if (process.env.NODE_ENV === "production") {
  void migratePublicSelfies().then((moved) => {
    if (moved) console.info(`[verification] ${moved} planche(s) passée(s) en stockage privé`);
  });
}
