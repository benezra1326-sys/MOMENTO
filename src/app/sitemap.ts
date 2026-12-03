import type { MetadataRoute } from "next";

const base = (process.env.APP_URL || "https://upclose.world").replace(/\/$/, "");

/** sitemap.xml : les pages publiques d'Upclose. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/inscription", "/connexion", "/cgu", "/confidentialite"].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.5,
  }));
}
