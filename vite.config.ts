// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  // @lovable.dev/mcp-js importe dynamiquement « cloudflare:workers » pour lire
  // les liaisons d'environnement sur Cloudflare Workers (avec repli sur process.env
  // si l'import échoue). Ce module n'existe que sur Cloudflare : sur les autres
  // cibles (Vercel, Node), Rollup échoue à le résoudre à la construction.
  // On l'externalise donc côté environnement serveur (SSR/nitro) via la
  // configuration Vite standard ; à l'exécution l'import est intercepté par le
  // repli du paquet et process.env est utilisé.
  vite: {
    environments: {
      ssr: {
        build: {
          rollupOptions: {
            external: ["cloudflare:workers"],
          },
        },
      },
    },
  },
  plugins: [mcpPlugin()],
});
