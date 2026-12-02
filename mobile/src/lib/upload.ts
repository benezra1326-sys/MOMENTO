import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { api, ApiError } from "./api";

/** Choisit une photo dans la galerie et l'envoie au serveur (ré-encodée en WebP, EXIF supprimés côté serveur). */
export async function pickAndUpload(purpose: "cover" | "avatar"): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: purpose === "avatar" ? [1, 1] : [4, 5],
    quality: 0.8,
    // iPhone : convertit les photos HEIC en JPEG, le seul format que le serveur lit avec PNG et WebP.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (res.canceled || !res.assets[0]) return null;
  const asset = res.assets[0];
  if (asset.type && asset.type !== "image") throw new ApiError("VALIDATION", "Choisis une photo (pas de vidéo).", 400);
  const form = new FormData();
  form.append("purpose", purpose);
  if (Platform.OS === "web") {
    const blob = await (await fetch(asset.uri)).blob();
    form.append("file", blob, "photo.jpg");
  } else {
    // React Native accepte { uri, name, type } comme fichier dans un FormData.
    form.append("file", { uri: asset.uri, name: asset.fileName ?? "photo.jpg", type: asset.mimeType && /^image\/(jpeg|png|webp)$/.test(asset.mimeType) ? asset.mimeType : "image/jpeg" } as unknown as Blob);
  }
  const out = await api<{ url: string }>("/api/uploads", { form });
  return out.url;
}
