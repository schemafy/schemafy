import { isAxiosError } from 'axios';
import { ensureAuthInitialized } from '@/features/auth/lib/auth-bootstrap';
import type { ApiError } from '@/lib/api';
import { authStore } from '@/store/auth.store';
import { getProject, getShareLinkAccess } from '../api';

export const resolveShareAccess = async (code: string, signal: AbortSignal) => {
  const [link, authenticated] = await Promise.all([
    getShareLinkAccess(code, signal),
    ensureAuthInitialized({ retryFailed: true }),
  ]);
  signal.throwIfAborted();
  if (authStore.sessionRestoreFailed) throw new Error('Session unavailable');
  if (!authenticated) return { link };

  try {
    const project = await getProject(link.projectId, {
      signal,
      errorPolicy: 'bypass',
    });
    return { link, project };
  } catch (error) {
    if (isAxiosError<ApiError>(error)) {
      const response = error.response;
      if (
        response?.status === 403 &&
        response.data?.code === 'PROJECT_ACCESS_DENIED'
      ) {
        return { link };
      }
      if (
        response?.status === 401 &&
        !authStore.accessToken &&
        !authStore.sessionRestoreFailed
      ) {
        return { link };
      }
    }
    throw error;
  }
};
