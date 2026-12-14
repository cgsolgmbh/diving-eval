/**
 * Athletes service
 */

import { api } from './api';
import { Athlete, ApiResponse } from '../types';

export const athleteService = {
  async getAll(): Promise<Athlete[]> {
    const response = await api.get<ApiResponse<Athlete[]>>('/athletes');
    return response.data;
  },

  async getById(id: number): Promise<Athlete> {
    const response = await api.get<ApiResponse<Athlete>>(`/athletes/${id}`);
    return response.data;
  },

  async create(athlete: Partial<Athlete>): Promise<Athlete> {
    const response = await api.post<ApiResponse<Athlete>>('/athletes', athlete);
    return response.data;
  },

  async update(id: number, athlete: Partial<Athlete>): Promise<Athlete> {
    const response = await api.put<ApiResponse<Athlete>>(`/athletes/${id}`, athlete);
    return response.data;
  },
};
