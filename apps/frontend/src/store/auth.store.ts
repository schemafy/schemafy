import { makeAutoObservable } from 'mobx';
import type { AuthResponse } from '@/features/auth/api';

export class AuthStore {
  accessToken: string | null = null;
  user: AuthResponse | null = null;
  isAuthLoading: boolean = false;
  isInitialized: boolean = false;
  sessionRestoreFailed = false;

  setSessionRestoreFailed(failed: boolean) {
    this.sessionRestoreFailed = failed;
  }

  constructor() {
    makeAutoObservable(this);
  }

  setAccessToken(token: string | null) {
    this.accessToken = token;
  }

  setUser(user: AuthResponse | null) {
    this.user = user;
    this.sessionRestoreFailed = false;
  }

  setAuthLoading(value: boolean) {
    this.isAuthLoading = value;
  }

  setInitialized(value: boolean) {
    this.isInitialized = value;
  }

  clearAccessToken() {
    this.accessToken = null;
  }

  clearUser() {
    this.user = null;
  }

  clearAuth() {
    this.accessToken = null;
    this.user = null;
  }
}

export const authStore = new AuthStore();
