import path from "node:path"
import url from "node:url"
import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Agent rules live in the root AGENTS.md; stop `next dev` from writing apps/web/AGENTS.md
  agentRules: false,
  experimental: { agentUpgrade: false },
  output: "standalone",
  outputFileTracingRoot: path.join(url.fileURLToPath(new URL(".", import.meta.url)), "../../"),
  typedRoutes: true,
  transpilePackages: ["@taxdom/ui", "@taxdom/types"],
}

export default nextConfig
