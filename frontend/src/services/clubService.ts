import { api } from './api';

export interface Club {
  id: number;
  fullName: string;
  shortName: string;
}

export const clubService = {
  async getAll(): Promise<Club[]> {
    try {
      const response = await api.get('/clubs');
      return response.data.data || [];
    } catch (error) {
      console.error('Failed to fetch clubs:', error);
      return [];
    }
  },

  async create(data: Omit<Club, 'id'>): Promise<Club> {
    try {
      const response = await api.post('/clubs', data);
      return response.data.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to create club');
    }
  },

  async update(id: number, data: Partial<Club>): Promise<Club> {
    try {
      const response = await api.put(`/clubs/${id}`, data);
      return response.data.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to update club');
    }
  },

  async delete(id: number): Promise<void> {
    try {
      await api.delete(`/clubs/${id}`);
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to delete club');
    }
  },
};

