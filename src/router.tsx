import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { ConvexQueryClient } from "@convex-dev/react-query";
import { AppConvexProvider, hasConvexUrl } from "./lib/auth";
import { createLocalConvexClient } from "./lib/local-convex-engine";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const useRemoteConvex = hasConvexUrl();

  let queryClient: QueryClient;
  let client: ReturnType<typeof createLocalConvexClient>;

  if (useRemoteConvex) {
    const convexQueryClient = new ConvexQueryClient(import.meta.env.VITE_CONVEX_URL as string);
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          queryKeyHashFn: convexQueryClient.hashFn(),
          queryFn: convexQueryClient.queryFn(),
        },
      },
    });
    convexQueryClient.connect(queryClient);
    client = convexQueryClient.convexClient;
  } else {
    queryClient = new QueryClient();
    client = createLocalConvexClient();
  }

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    Wrap: ({ children }) => (
      <AppConvexProvider client={client} isLocal={!useRemoteConvex}>
        {children}
      </AppConvexProvider>
    ),
  });
  setupRouterSsrQueryIntegration({ router, queryClient });

  return router;
};
