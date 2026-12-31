import { createStart, createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

/**
 * Protection CSRF sur les fonctions serveur (appels internes du client ADS).
 *
 * Règle appliquée aux méthodes qui modifient l'état (POST / PUT / PATCH / DELETE) :
 *  - si un en-tête `Origin` est présent, son hôte doit correspondre à l'hôte de
 *    la requête ou au domaine officiel du site (SITE_URL) ;
 *  - si `Sec-Fetch-Site: cross-site` est déclaré par le navigateur, la requête
 *    est rejetée d'office.
 *
 * Les appels légitimes sans ces en-têtes (webhooks fournisseurs comme SasPay,
 * intégrations serveur, curl) ne passent PAS par ce middleware : seules les
 * fonctions serveur TanStack Start sont filtrées, jamais les routes API.
 */
const csrfMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const request = getRequest();
  if (request) {
    const method = request.method.toUpperCase();
    const modifiesState = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
    if (modifiesState) {
      // 1) Indication navigateur : un appel inter-sites est bloquant.
      const fetchSite = request.headers.get("sec-fetch-site");
      if (
        fetchSite &&
        fetchSite !== "same-origin" &&
        fetchSite !== "same-site" &&
        fetchSite !== "none"
      ) {
        throw new Error("Requête interdite (CSRF)");
      }
      // 2) Origin déclaré : l'hôte doit être celui de la requête ou du site.
      const origin = request.headers.get("origin");
      if (origin) {
        try {
          const originHost = new URL(origin).host;
          const requestHost = new URL(request.url).host;
          const siteHost = process.env.SITE_URL ? new URL(process.env.SITE_URL).host : null;
          if (originHost !== requestHost && originHost !== siteHost) {
            throw new Error("Origine non autorisée (CSRF)");
          }
        } catch (error) {
          if (error instanceof Error && error.message.includes("CSRF")) throw error;
          throw new Error("Origine invalide (CSRF)");
        }
      }
    }
  }
  return next();
});

export const startInstance = createStart(() => ({
  functionMiddleware: [csrfMiddleware, attachSupabaseAuth],
  requestMiddleware: [errorMiddleware],
}));
