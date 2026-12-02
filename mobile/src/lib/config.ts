import Constants from "expo-constants";

/** Adresse du serveur Upclose (le même que le site). Modifiable dans app.json > extra.apiUrl. */
/** EXPO_PUBLIC_API_URL permet de pointer vers un serveur de test (ex. http://192.168.1.20:3000). */
export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL || (Constants.expoConfig?.extra?.apiUrl as string | undefined) || "https://upclose.world";

/** Rend absolue une adresse de média renvoyée par l'API (« /uploads/… » → « https://upclose.world/uploads/… »). */
export function mediaUri(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  return `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}
