/**
 * Authentication service
 */

import { api } from './api';
import { User, ApiResponse } from '../types';

export const authService = {
  async login(email: string, password?: string): Promise<{ access_token: string; user: User }> {
    const response = await api.post<ApiResponse<{ access_token: string; user: User }>>(
      '/auth/login',
      { email, password }
    );

    if (response.data.access_token) {
      localStorage.setItem('auth_token', response.data.access_token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
    }

    return response.data;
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
