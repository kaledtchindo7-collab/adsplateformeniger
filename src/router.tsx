import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { AppErrorState, AppNotFound, AppPending } from "./components/AppErrorState";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    // Filet de sécurité global : jamais de page blanche.
    defaultErrorComponent: ({ error, reset }) => <AppErrorState error={error as Error} reset={reset} />,
    defaultNotFoundComponent: () => <AppNotFound />,
    defaultPendingComponent: () => <AppPending />,
  });

  return router;
};
