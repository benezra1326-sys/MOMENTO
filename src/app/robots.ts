import type { MetadataRoute } from "next";

const base = (process.env.APP_URL || "https://upclose.world").replace(/\/$/, "");

/** robots.txt : seules les pages publiques sont à indexer ; l'app connectée et l'API ne le sont pas. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/connexion", "/inscription", "/cgu", "/confidentialite", "/moments/"], disallow: ["/api/", "/admin", "/moi", "/u/"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
