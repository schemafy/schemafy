import { Outlet, useMatch, useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { cn } from '@/lib';
import { Header } from './Header';
import { Footer } from './Footer';

interface AppLayoutProps {
  children: ReactNode;
  isCanvasPage?: boolean;
  isWorkspacePage?: boolean;
}

export const AppLayout = ({
  children,
  isCanvasPage = false,
  isWorkspacePage = false,
}: AppLayoutProps) => (
  <div
    className={cn(
      'layout flex min-h-screen w-full flex-col items-center bg-schemafy-bg',
      !isCanvasPage && 'schemafy-page-gradient',
    )}
  >
    <Header isCanvasPage={isCanvasPage} />
    <main
      className={cn(
        'flex-grow min-h-0 w-full flex',
        !isCanvasPage && !isWorkspacePage && 'max-w-[1120px]',
      )}
    >
      {children}
    </main>
    {!isCanvasPage && !isWorkspacePage && <Footer />}
  </div>
);

export const Layout = () => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const isCanvasPage = useRouterState({
    select: (state) =>
      state.matches.some((match) => match.routeId === '/project/$projectId') &&
      !state.matches.some(
        (match) => match.globalNotFound || match.status === 'notFound',
      ),
  });
  const shareMatch = useMatch({ from: '/share/$code', shouldThrow: false });
  const isWorkspacePage = pathname.startsWith('/workspace');

  if (isCanvasPage) return <Outlet />;

  if (shareMatch) {
    return (
      <div className="layout flex h-dvh w-full flex-col bg-schemafy-bg">
        <Outlet />
      </div>
    );
  }

  return (
    <AppLayout isWorkspacePage={isWorkspacePage}>
      <Outlet />
    </AppLayout>
  );
};
