-- Défense en profondeur : RLS activée sur toutes les tables de l'app.
-- L'app se connecte avec le rôle propriétaire des tables (momento_app), qui n'est pas soumis à la RLS
-- (pas de FORCE) : rien ne change pour elle. Tout autre rôle (API publique Supabase anon/authenticated,
-- par exemple si le schéma était exposé par erreur) ne verrait plus aucune ligne.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PhotoVerification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProfileView" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Moment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MomentMembership" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Report" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Block" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuthToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Upload" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Availability" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MomentMessage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Souvenir" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Rating" ENABLE ROW LEVEL SECURITY;

-- Compteurs anti-abus (limite de requêtes, journal de sécurité) : recherche rapide par fenêtre de temps.
CREATE INDEX IF NOT EXISTS "AuditEvent_targetType_targetId_createdAt_idx" ON "AuditEvent"("targetType", "targetId", "createdAt");
