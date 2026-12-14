/**
 * Judges service
 */

import { api } from './api';
import { ApiResponse } from '../types';

export interface Judge {
  id: number;
  name: string;
  status: 'active' | 'inactive' | 'retired';
  specialty?: string;
}

export const judgesService = {
  async getAll(): Promise<Judge[]> {
    const response = await api.get<ApiResponse<Judge[]>>('/judges');
    return response.data;
  },

  async getById(id: number): Promise<Judge> {
    const response = await api.get<ApiResponse<Judge>>(`/judges/${id}`);
    return response.data;
  },

  async create(judge: Partial<Judge>): Promise<Judge> {
    const response = await api.post<ApiResponse<Judge>>('/judges', judge);
    return response.data;
  },

  async updateStatus(id: number, status: string): Promise<Judge> {
    const response = await api.put<ApiResponse<Judge>>(`/judges/${id}/status`, { status });
    return response.data;
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/judges/${id}`);
  },
};
