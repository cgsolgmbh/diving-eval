import { api } from './api';
import { Person, PersonRole } from '../types';

/** Judge-specific fields (stored in table `judges`) */
export interface JudgeFieldsInput {
  judge_level?: string[];  // diploma levels (multi-select)
  status?: 'active' | 'inactive';
  last_course_date?: string; // ISO yyyy-mm-dd
  notes?: string;
}

/** Payload for POST /people. roles ["Athlete"] -> athletes table, any other roles -> people table */
export interface PersonCreateInput {
  first_name: string;
  last_name: string;
  roles: PersonRole[];
  sex?: 'M' | 'F';
  birth_date?: string; // ISO yyyy-mm-dd (required for athletes)
  email?: string;
  phone?: string;
  club?: string; // team ShortName (required for athletes)
  notes?: string;
  judge?: JudgeFieldsInput;
  nationalteam?: 'yes' | 'no';
}

/** Payload for PUT /people/{id} */
export interface PersonUpdateInput {
  first_name?: string;
  last_name?: string;
  roles?: PersonRole[];
  sex?: 'M' | 'F';
  birth_date?: string;
  email?: string;
  phone?: string;
  club?: string;
  active?: boolean;
  notes?: string;
  judge?: JudgeFieldsInput;
  nationalteam?: 'yes' | 'no';
}

export const personService = {
  async getAll(): Promise<Person[]> {
    try {
      const response = await api.get<{ data: Person[] }>('/people');
      return response.data || [];
    } catch (error: any) {
      console.error('Failed to fetch people:', error);
      // Surface the backend message (e.g. "database is waking up") instead of silently returning []
      throw new Error(error.response?.data?.detail || 'Could not load people');
    }
  },

  async getById(id: number | string): Promise<Person> {
    try {
      const response = await api.get<{ data: Person }>(`/people/${id}`);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to fetch person');
    }
  },

  async create(data: PersonCreateInput): Promise<Person> {
    try {
      const response = await api.post<{ data: Person }>('/people', data);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to create person');
    }
  },

  async update(id: number | string, data: PersonUpdateInput): Promise<Person> {
    try {
      const response = await api.put<{ data: Person }>(`/people/${id}`, data);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to update person');
    }
  },

  async delete(id: number | string): Promise<void> {
    try {
      await api.delete(`/people/${id}`);
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to delete person');
    }
  },

  // Filter people by role (for Judges page, etc.)
  async getByRole(role: PersonRole): Promise<Person[]> {
    try {
      const allPeople = await this.getAll();
      return allPeople.filter(p => (p.roles || [p.role]).includes(role));
    } catch (error) {
      console.error('Failed to filter people by role:', error);
      return [];
    }
  },
};
