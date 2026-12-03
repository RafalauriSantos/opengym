import { readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// The Vite app (../frontend) is bundled as it is. Its build-time constants (vite.config.js define)
// are set here: the version comes from its package.json, the season-clock QA hook is off.
const { version } = JSON.parse(readFileSync(path.join(__dirname, "../frontend/package.json"), "utf8"));
const root = path.resolve(__dirname, "..");

const nextConfig: NextConfig = {
  // The repository root: frontend/ imports ../../../api/coach/core.
  turbopack: {
    root,
    // frontend/ has its own node_modules; one copy of React or hooks break.
    resolveAlias: {
      react: path.join(__dirname, "node_modules/react"),
      "react-dom": path.join(__dirname, "node_modules/react-dom"),
      // api/src and the Neon driver must share this one copy.
      "drizzle-orm": "./node_modules/drizzle-orm",
    },
  },
  compiler: { define: {
    __APP_VERSION__: version,
    __SEASON_CLOCK__: false,
    // Vite sets these at build time; under Next they are off, so the demo and mobile code is dropped.
    "import.meta.env.VITE_DEMO": "undefined",
    "import.meta.env.VITE_MOBILE": "undefined",
  } },
  // Clickjacking and MIME sniffing protection. A full script-src policy needs nonces for Next's own
  // inline scripts, so it is a separate follow-up (docs/BACKLOG.md, phase B3).
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }];
  },
};

export default nextConfig;
