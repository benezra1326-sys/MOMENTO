import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Politique de sécurité du contenu (CSP) : le navigateur ne charge que nos propres scripts,
 * nos médias (Vercel Blob) et rien d'autre. Next.js a besoin de scripts « inline » pour démarrer
 * la page, d'où 'unsafe-inline' sur script-src ; tout script venu d'un autre site reste bloqué.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.public.blob.vercel-storage.com https://*.cdninstagram.com https://*.fbcdn.net",
  "media-src 'self' blob: https://*.public.blob.vercel-storage.com",
  "font-src 'self' data:",
  `connect-src 'self' https://vercel.com https://*.blob.vercel-storage.com${isDev ? " ws: http://localhost:*" : ""}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // HTTPS imposé pendant 2 ans, sous-domaines compris (le HTTP redirige déjà vers HTTPS).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Caméra : selfie de certification ; position : filtre « Autour de moi ». Le reste est coupé.
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  // Ne pas annoncer la technologie utilisée.
  poweredByHeader: false,
  // Pas de cartes du code source publiées en production.
  productionBrowserSourceMaps: false,
  images: {
    // Seuls nos propres médias sont affichés : visuels démo (locaux) et fichiers Vercel Blob.
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com", pathname: "/media/**" }],
  },
  // Adresse du back-office : son propre favicon et son manifeste (icône sur l’écran d’accueil) (icône distincte de l'app).
  async rewrites() {
    const admin = [{ type: "host" as const, value: "admin\\..*" }];
    return {
      beforeFiles: [
        { source: "/favicon.ico", has: admin, destination: "/bo-favicon.ico" },
        { source: "/manifest.webmanifest", has: admin, destination: "/bo-manifest.webmanifest" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // L'API ne doit jamais être mise en cache ni appelée depuis un autre site (aucun en-tête CORS n'est émis).
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
};

export default nextConfig;
