/**
 * Authentication service
 */

import { api } from './api';
import { User, ApiResponse } from '../types';

export const authService = {
  async login(email: string, password?: string): Promise<{ access_token: string; user: User }> {
    const response = await api.post<any>(
      '/auth/login',
      { email, password }
    );

    // Backend returns: { access_token, token_type, data: { access_token, user } }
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
