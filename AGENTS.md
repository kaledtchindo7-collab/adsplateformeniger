# Architecture
- Digital product uploads use a private storage bucket; only authenticated server download functions issue short-lived buyer links.
- Web Push uses a dedicated messaging worker without offline caching, with subscriptions scoped to the authenticated user.