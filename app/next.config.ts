import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

export function activePack(): string {
  const wantsLa = process.env.NEXT_PUBLIC_DEMO_PACK === "la";
  const hasRealBackend = Boolean(process.env.NEXT_PUBLIC_REDASH_URL);

  if (wantsLa && hasRealBackend) {
    throw new Error(
      "NEXT_PUBLIC_DEMO_PACK=la but NEXT_PUBLIC_REDASH_URL is also set. These contradict " +
        "each other: a real-backend build ships no fixture pack at all (see " +
        "src/lib/mock-data/packs/empty.ts), so requesting the la pack in that mode means " +
        "one of the two env vars is a mistake. Unset NEXT_PUBLIC_DEMO_PACK for a " +
        "real-backend build, or unset NEXT_PUBLIC_REDASH_URL for a mock-mode tenant demo " +
        "build. (The Dockerfile defaults NEXT_PUBLIC_REDASH_URL=1, so an overlay build must " +
        "override it, not only NEXT_PUBLIC_DEMO_PACK.)",
    );
  }

  if (wantsLa) {
    const laIndex = "./src/lib/mock-data/packs/la/index.ts";
    if (!existsSync(join(__dirname, "src/lib/mock-data/packs/la/index.ts"))) {
      throw new Error(
        "NEXT_PUBLIC_DEMO_PACK=la but src/lib/mock-data/packs/la is not on disk. " +
          "This pack is not part of the public repo: the private tenant overlay's " +
          "build-overlay.sh must copy it back into src/lib/mock-data/packs/la before " +
          "`pnpm build` runs. Refusing to fall back to the neutral pack silently.",
      );
    }
    return laIndex;
  }

  if (hasRealBackend) return "./src/lib/mock-data/packs/empty.ts";

  return "./src/lib/mock-data/packs/neutral/index.ts";
}

function securityHeaders() {
  const headers = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
  ];

  if (process.env.NODE_ENV === "production") {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    });
  }

  return headers;
}

const nextConfig: NextConfig = {
  output: "standalone",

  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders() },
      { source: "/geo/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
      { source: "/icons/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
    ];
  },

  turbopack: {
    resolveAlias: {
      "@/lib/mock-data/packs/active": activePack(),
    },
  },

  reactCompiler: true,
  images: {
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
};

export default nextConfig;
