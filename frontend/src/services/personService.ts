import { api } from './api';
import { Person } from '../types';

export const personService = {
  async getAll(): Promise<Person[]> {
    try {
      const response = await api.get('/people');
      return response.data || [];
    } catch (error) {
      console.error('Failed to fetch people:', error);
      return [];
    }
  },

  async getById(id: number): Promise<Person> {
    try {
      const response = await api.get(`/people/${id}`);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to fetch person');
    }
  },

  async create(data: Omit<Person, 'id'>): Promise<Person> {
    try {
      const response = await api.post('/people', data);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to create person');
    }
  },

  async update(id: number, data: Partial<Person>): Promise<Person> {
    try {
      const response = await api.put(`/people/${id}`, data);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to update person');
    }
  },

  async delete(id: number): Promise<void> {
    try {
      await api.delete(`/people/${id}`);
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to delete person');
    }
  },

  // Filter people by role (for Judges page, etc.)
  async getByRole(role: string): Promise<Person[]> {
    try {
      const allPeople = await this.getAll();
      return allPeople.filter(p => p.role === role);
    } catch (error) {
      console.error('Failed to filter people by role:', error);
      return [];
    }
  },
};
