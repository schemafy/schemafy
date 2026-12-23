import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
} from '@tanstack/react-router';
import type { QueryClient } from '@tanstack/react-query';
import { Layout } from '@/components';
import { NotFoundPage, SettingsPage } from '@/pages';
import type { AuthStore } from '@/store/auth.store';
import { ensureAuthInitialized } from '@/features/auth/lib/auth-bootstrap';
import { publicShareQueries } from '@/features/project/hooks/public-share-queries';
import { projectKeys } from '@/features/project/hooks/query-keys';
import { resolveShareAccess } from '@/features/project/lib/resolveShareAccess';
import { SharePage, ShareError, SharePending } from '@/pages/SharePage';
import { lazy } from 'react';

const LandingPage = lazy(() =>
  import('@/pages/LandingPage').then((module) => ({
    default: module.LandingPage,
  })),
);
const SignInPage = lazy(() =>
  import('@/pages/SignInPage').then((module) => ({
    default: module.SignInPage,
  })),
);
const SignUpPage = lazy(() =>
  import('@/pages/SignUpPage').then((module) => ({
    default: module.SignUpPage,
  })),
);
const OAuthCallbackPage = lazy(() =>
  import('@/pages/OAuthCallbackPage').then((module) => ({
    default: module.OAuthCallbackPage,
  })),
);
const WorkspacePage = lazy(() =>
  import('@/pages/WorkspacePage').then((module) => ({
    default: module.WorkspacePage,
  })),
);
const CanvasPage = lazy(() =>
  import('@/pages/CanvasPage').then((module) => ({
    default: module.CanvasPage,
  })),
);

export interface RouterContext {
  queryClient: QueryClient;
  auth: AuthStore;
}

type SignInSearch = {
  oauthError: string | null;
  authRequired?: boolean;
  shareCode?: string;
};

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Layout,
  notFoundComponent: NotFoundPage,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LandingPage,
});

const signinRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signin',
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    oauthError:
      typeof search.oauthError === 'string' ? search.oauthError : null,
    shareCode:
      typeof search.shareCode === 'string' ? search.shareCode : undefined,
    authRequired:
      search.authRequired === true || search.authRequired === 'true'
        ? true
        : undefined,
  }),
  component: SignInPage,
});

const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signup',
  component: SignUpPage,
});

const oauthCallbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/oauth/callback',
  validateSearch: (search: Record<string, unknown>) => ({
    error: typeof search.error === 'string' ? search.error : null,
  }),
  component: OAuthCallbackPage,
});

const requireAuth = async () => {
  const authenticated = await ensureAuthInitialized();

  if (!authenticated) {
    throw redirect({
      to: '/signin',
      replace: true,
      search: { oauthError: null, authRequired: true },
    });
  }
};

const workspaceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/workspace',
  beforeLoad: requireAuth,
  component: WorkspacePage,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  beforeLoad: requireAuth,
  component: SettingsPage,
});

const shareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/share/$code',
  preload: false,
  beforeLoad: async ({ params, context, abortController }) => {
    const access = await resolveShareAccess(
      params.code,
      abortController.signal,
    );
    if (access.project) {
      context.queryClient.setQueryData(
        projectKeys.detail(access.project.id),
        access.project,
      );
      throw redirect({
        to: '/project/$projectId',
        params: { projectId: access.project.id },
        replace: true,
      });
    }
    return { share: access.link };
  },
  loader: ({ context, params }) =>
    context.queryClient.fetchQuery(publicShareQueries.erd(params.code)),
  gcTime: 0,
  pendingMs: 200,
  pendingComponent: SharePending,
  errorComponent: ShareError,
  component: SharePage,
});

const projectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/project/$projectId',
  beforeLoad: requireAuth,
  component: CanvasPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  signinRoute,
  signupRoute,
  oauthCallbackRoute,
  workspaceRoute,
  settingsRoute,
  shareRoute,
  projectRoute,
]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  context: undefined!,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
