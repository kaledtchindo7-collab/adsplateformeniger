# Architecture
- Digital product uploads use a private storage bucket; only authenticated server download functions issue short-lived buyer links.
- Web Push uses a dedicated messaging worker without offline caching, with subscriptions scoped to the authenticated user.
- Public shop catalogs use products_publics with both shop and seller filters; public contact details are opt-in shop fields, never private profile data.
- Shop edits use authenticated server functions and column-scoped owner permissions; publication binds products to the seller's own shop.