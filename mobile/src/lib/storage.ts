import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

/** Jeton de session : trousseau chiffré sur iPhone et Android, stockage local sur l'aperçu web. */
const KEY = "upclose.session";

export async function readToken(): Promise<string | null> {
  try {
    if (Platform.OS === "web") return globalThis.localStorage?.getItem(KEY) ?? null;
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function writeToken(token: string | null): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (token) globalThis.localStorage?.setItem(KEY, token);
      else globalThis.localStorage?.removeItem(KEY);
      return;
    }
    if (token) await SecureStore.setItemAsync(KEY, token);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Pas de trousseau disponible : la session tiendra jusqu'à la fermeture de l'appli.
  }
}
