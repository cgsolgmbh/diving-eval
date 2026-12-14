/**
 * Admin service
 */

import { api } from './api';
import { ApiResponse } from '../types';

export interface GuestInvite {
  email: string;
  role: string;
  invite_link?: string;
}

export const adminService = {
  async getSettings(): Promise<Record<string, unknown>> {
    const response = await api.get<ApiResponse<Record<string, unknown>>>('/admin/settings');
    return response.data;
  },

  async updateSettings(settings: Record<string, unknown>): Promise<Record<string, unknown>> {
    const response = await api.put<ApiResponse<Record<string, unknown>>>('/admin/settings', settings);
    return response.data;
  },

  async getUsers(): Promise<unknown[]> {
    const response = await api.get<ApiResponse<unknown[]>>('/admin/users');
    return response.data;
  },

  async inviteGuest(email: string, role: string): Promise<GuestInvite> {
    const response = await api.post<ApiResponse<GuestInvite>>('/admin/guests/invite', {
      email,
      role,
    });
    return response.data;
  },
};
