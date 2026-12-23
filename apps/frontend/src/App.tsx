import { queryClient, ThemeProvider } from '@/lib';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { LoadingState, Toaster, TooltipProvider } from '@/components';
import { useAuthBootstrap } from '@/features/auth';
import { authStore } from '@/store/auth.store';
import { router } from '@/router';
import { observer } from 'mobx-react-lite';
import { reaction } from 'mobx';
import { Suspense, useEffect } from 'react';

const isProtectedPath = (pathname: string) => {
  return pathname === '/workspace' || pathname.startsWith('/project/');
};

const App = observer(() => {
  useAuthBootstrap();

  useEffect(() => {
    const dispose = reaction(
      () => {
        const hasAuthSession = Boolean(authStore.accessToken && authStore.user);
        return {
          isInitialized: authStore.isInitialized,
          isAuthLoading: authStore.isAuthLoading,
          isAuthenticated: hasAuthSession,
        };
      },
      async ({ isInitialized, isAuthLoading, isAuthenticated }) => {
        if (!isInitialized || isAuthLoading || isAuthenticated) {
          return;
        }

        const { pathname } = router.state.location;
        if (!isProtectedPath(pathname)) {
          return;
        }

        await router.navigate({
          to: '/signin',
          replace: true,
          search: { oauthError: null, authRequired: true },
        });
      },
    );

    return dispose;
  }, []);

  if (
    !authStore.isInitialized &&
    !window.location.pathname.startsWith('/share/')
  ) {
    return (
      <QueryClientProvider client={queryClient}>
        <ThemeProvider defaultTheme="system" storageKey="schemafy-theme">
          <LoadingState className="h-screen" label="Initializing..." />
        </ThemeProvider>
      </QueryClientProvider>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="system" storageKey="schemafy-theme">
        <TooltipProvider>
          <Suspense fallback={<LoadingState label="Loading page..." />}>
            <RouterProvider
              router={router}
              context={{ queryClient, auth: authStore }}
            />
          </Suspense>
          <Toaster />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
});

export default App;
