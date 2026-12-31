// Génère l'arborescence des routes TanStack (routeTree.gen.ts) hors build Vite.
import path from "node:path";
import { Generator, getConfig } from "@tanstack/router-generator";

const root = process.cwd();
const config = await getConfig({
  target: "react",
  routesDirectory: path.join(root, "src/routes"),
  generatedRouteTree: path.join(root, "src/routeTree.gen.ts"),
  routeFileIgnorePrefix: "-",
  quoteStyle: "double",
  semicolons: true,
});
const gen = new Generator({ config });
await gen.run();
console.log("routeTree.gen.ts régénéré");
