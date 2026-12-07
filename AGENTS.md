# Architecture
- Digital product uploads use a private storage bucket; only authenticated server download functions issue short-lived buyer links.
- Web Push uses a dedicated messaging worker without offline caching, with subscriptions scoped to the authenticated user.
- Public shop catalogs use products_publics with both shop and seller filters; public contact details are opt-in shop fields, never private profile data.
- Shop edits use authenticated server functions and column-scoped owner permissions; publication binds products to the seller's own shop.- Policies that call is_admin/has_role/est_admin are scoped TO authenticated; visitor (anon) reads get their own simple policy, because anon cannot execute those functions and public pages would crash.
- Tests use vitest (`bunx vitest run`), never bun:test, because the build typecheck cannot resolve bun:test.

- Public commerce pages share the catalog tiles and theme-scoped semantic tokens; storefront previews use only that shop’s published product photos to keep seller identity and styling consistent.
