/**
 * Competitions service
 */

import { api } from './api';
import { Competition, ApiResponse } from '../types';

export interface Competition extends ApiResponse<unknown> {
  id: number;
  name: string;
  year: number;
  location: string;
  start_date: string;
}

export const competitionService = {
  async getAll(): Promise<Competition[]> {
    const response = await api.get<ApiResponse<Competition[]>>('/competitions');
    return response.data;
  },

  async getById(id: number): Promise<Competition> {
    const response = await api.get<ApiResponse<Competition>>(`/competitions/${id}`);
    return response.data;
  },

  async create(competition: Partial<Competition>): Promise<Competition> {
    const response = await api.post<ApiResponse<Competition>>('/competitions', competition);
    return response.data;
  },

  async update(id: number, competition: Partial<Competition>): Promise<Competition> {
    const response = await api.put<ApiResponse<Competition>>(`/competitions/${id}`, competition);
    return response.data;
  },

  async delete(id: number): Promise<void> {
    await api.delete(`/competitions/${id}`);
  },
};
