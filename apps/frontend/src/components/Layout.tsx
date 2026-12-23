import { Outlet, useMatch, useRouterState } from '@tanstack/react-router';
import { cn } from '@/lib';
import { Header } from './Header';
import { Footer } from './Footer';

export const Layout = () => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const isCanvasPage = pathname.startsWith('/project/');
  const shareMatch = useMatch({ from: '/share/$code', shouldThrow: false });
  const isWorkspacePage = pathname.startsWith('/workspace');

  if (shareMatch) {
    return (
      <div className="layout flex h-dvh w-full flex-col bg-schemafy-bg">
        <Outlet />
      </div>
    );
  }

  const showFooter = !isCanvasPage && !isWorkspacePage;

  return (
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
          showFooter && 'max-w-[1120px]',
        )}
      >
        <Outlet />
      </main>
      {showFooter && <Footer />}
    </div>
  );
};
