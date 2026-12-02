# Upclose : apps iPhone et Android

Application native React Native (Expo SDK 58, Expo Router, TypeScript). Un seul code pour iPhone et Android.
Elle parle à la même API que le site (https://upclose.world) : mêmes comptes, mêmes Moments.

## Écrans
- Ouverture : animation du logo (les deux traits se rejoignent, « On se retrouve en vrai. »).
- Connexion et inscription (e-mail). Google et Apple arriveront avec les builds natifs.
- Onglets : Feed (invitations), Dispos, Créer (assistant IA), Activité, Profil.
- Fiche Moment : rejoindre, invitations, demandes côté hôte, discussion de groupe, souvenirs.
- Notes privées après un Moment, profil public, signalement et blocage, suppression du compte.

## Lancer en local
```bash
cd mobile
npm install
npx expo start          # puis scanner le QR code avec Expo Go
```
Pour viser un serveur de test : `EXPO_PUBLIC_API_URL=http://192.168.1.20:3000 npx expo start`.

## Session
Les apps envoient `X-Upclose-Client: mobile` à la connexion : le serveur renvoie alors `sessionToken`,
gardé dans le trousseau (expo-secure-store) et envoyé en `Authorization: Bearer`. Le site, lui, ne reçoit jamais ce jeton.

## Publier
Le workflow `.github/workflows/mobile.yml` vérifie l'app, publie un aperçu Expo Go (secret `EXPO_TOKEN` requis)
et fabrique un APK Android installable (artefact du workflow). Les builds App Store et Play Store passeront par EAS Build
une fois les comptes Apple Developer et Google Play ouverts.

Vérifications : `npx tsc --noEmit` et `npx expo export --platform ios --platform android`.
