/**
 * Authentication service
 *  - dev mode: mock login with e-mail (JWT in localStorage)
 *  - easyauth mode (production): Microsoft / Entra sign-in handled by Azure App Service;
 *    the session is a cookie, the backend reads the user from the X-MS-CLIENT-PRINCIPAL header.
 */

import { api } from './api';
import { User } from '../types';

export interface AuthConfig {
  mode: 'dev' | 'easyauth';
  login_url: string;
  logout_url: string;
}

let cachedConfig: AuthConfig | null = null;

export const authService = {
  async getConfig(): Promise<AuthConfig> {
    if (cachedConfig) return cachedConfig;
    try {
      cachedConfig = await api.get<AuthConfig>('/auth/config');
    } catch {
      // Production builds must never fall back to the mock login
      cachedConfig = import.meta.env.PROD
        ? { mode: 'easyauth', login_url: '/.auth/login/aad?post_login_redirect_uri=/', logout_url: '/.auth/logout?post_logout_redirect_uri=/' }
        : { mode: 'dev', login_url: '', logout_url: '' };
    }
    return cachedConfig;
  },

  /** easyauth: current user from the server session (null = not signed in) */
  async fetchMe(): Promise<User | null> {
    try {
      const res = await api.get<{ data: User }>('/auth/me');
      return res.data;
    } catch (error: any) {
      if (error?.response?.status === 401) return null;
      throw error;
    }
  },

  /** easyauth: redirect to the Microsoft sign-in page */
  redirectToMicrosoftLogin(config: AuthConfig, returnTo = '/') {
    const url = config.login_url.replace('post_login_redirect_uri=/', `post_login_redirect_uri=${encodeURIComponent(returnTo)}`);
    window.location.href = url;
  },

  async login(email: string, password?: string): Promise<{ access_token: string; user: User }> {
    const response = await api.post<any>('/auth/login', { email, password });
    const data = response.data || response;
    const token = data.access_token || data.token;
    const user = data.data?.user || data.user || { email, role: 'athlete', user_id: email, is_guest: false };
    if (token) {
      localStorage.setItem('auth_token', token);
      localStorage.setItem('user', JSON.stringify(user));
    }
    return { access_token: token, user };
  },

  async logout(): Promise<void> {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user');
    const config = await this.getConfig();
    if (config.mode === 'easyauth') {
      window.location.href = config.logout_url;
    }
  },

  getCurrentUser(): User | null {
    const user = localStorage.getItem('user');
    return user ? JSON.parse(user) : null;
  },

  getToken(): string | null {
    return localStorage.getItem('auth_token');
  },

  isAuthenticated(): boolean {
    return !!localStorage.getItem('auth_token');
  },
};
