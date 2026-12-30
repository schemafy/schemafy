import { useEffect, useRef } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { observer } from 'mobx-react-lite';
import { authStore } from '@/store/auth.store';
import { takeOAuthShareCode } from '@/features/auth/lib/oauth';
import { LoadingState } from '@/components';

export const OAuthCallbackPage = observer(() => {
  const navigate = useNavigate();
  const { error: oAuthError } = useSearch({ from: '/oauth/callback' });

  const { isInitialized, isAuthLoading, user } = authStore;

  const handled = useRef(false);
  useEffect(() => {
    if (handled.current || !isInitialized || isAuthLoading) return;
    handled.current = true;
    const shareCode = takeOAuthShareCode();
    if (oAuthError || !user) {
      navigate({
        to: '/signin',
        replace: true,
        search: { oauthError: oAuthError, shareCode },
      });
      return;
    }
    if (shareCode) {
      navigate({
        to: '/share/$code',
        params: { code: shareCode },
        replace: true,
      });
    } else {
      navigate({ to: '/', replace: true });
    }
  }, [isInitialized, isAuthLoading, user, navigate, oAuthError]);

  return <LoadingState className="py-16" label="Processing GitHub login..." />;
});
