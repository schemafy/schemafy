import { isAxiosError } from 'axios';
import { queryClient } from '@/lib';
import { authStore } from '@/store/auth.store';

export const clearAuthSession = (error?: unknown) => {
  authStore.setSessionRestoreFailed(
    error !== undefined &&
      !(isAxiosError(error) && error.response?.status === 401),
  );
  authStore.clearAuth();
  queryClient.clear();
};
