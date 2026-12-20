import { useContext, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';

import { deleteAccount } from '@/features/auth/api';
import { clearAuthSession } from '@/features/auth/lib/auth-session';
import { reportUnexpectedError } from '@/lib';
import { ThemeProviderContext, type Theme } from '@/lib/config';
import { authStore } from '@/store/auth.store';

export const useSettingsForm = () => {
  const { theme, setTheme } = useContext(ThemeProviderContext);
  const navigate = useNavigate();
  const user = authStore.user;

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const handleThemeChange = (value: string) => {
    setTheme(value as Theme);
  };

  const openDeleteDialog = () => {
    setIsDeleteDialogOpen(true);
  };

  const confirmDeleteAccount = async () => {
    try {
      await deleteAccount();
      clearAuthSession();
      await navigate({
        to: '/signin',
        replace: true,
        search: { oauthError: null },
      });
    } catch (error) {
      reportUnexpectedError(error, {
        context: 'Unexpected account deletion failure.',
        userMessage: 'Failed to delete account. Please try again.',
      });
      throw error;
    }
  };

  return {
    theme,
    handleThemeChange,
    name,
    setName,
    email,
    setEmail,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    isDeleteDialogOpen,
    setIsDeleteDialogOpen,
    openDeleteDialog,
    confirmDeleteAccount,
  };
};
