import { api } from './api';
import { Person, JudgeEvaluation } from '../types';
import { JudgeFieldsInput } from './personService';

export interface EvaluationInput {
  evaluation_date: string; // ISO yyyy-mm-dd
  competition?: string;
  competition_id?: number | null;
  percent?: number | null;
  passed?: boolean | null;
  notes?: string;
}

const detail = (error: any, fallback: string) => new Error(error.response?.data?.detail || fallback);

export interface JudgeOptions {
  levels: string[];
  pass_percent: number;
}

export const judgesService = {
  async getOptions(): Promise<JudgeOptions> {
    const response = await api.get<{ data: JudgeOptions }>('/judges/options');
    return response.data;
  },

  async getAll(): Promise<Person[]> {
    const response = await api.get<{ data: Person[] }>('/judges');
    return response.data || [];
  },

  async getById(id: string | number): Promise<Person & { evaluations: JudgeEvaluation[] }> {
    try {
      const response = await api.get<{ data: Person & { evaluations: JudgeEvaluation[] } }>(`/judges/${id}`);
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Failed to load judge');
    }
  },

  async update(id: string | number, data: JudgeFieldsInput): Promise<Person> {
    try {
      const response = await api.put<{ data: Person }>(`/judges/${id}`, data);
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Failed to update judge');
    }
  },

  async getEvaluations(id: string | number): Promise<JudgeEvaluation[]> {
    try {
      const response = await api.get<{ data: JudgeEvaluation[] }>(`/judges/${id}/evaluations`);
      return response.data || [];
    } catch (error: any) {
      throw detail(error, 'Failed to load evaluations');
    }
  },

  async addEvaluation(id: string | number, data: EvaluationInput): Promise<JudgeEvaluation[]> {
    try {
      const response = await api.post<{ data: JudgeEvaluation[] }>(`/judges/${id}/evaluations`, data);
      return response.data || [];
    } catch (error: any) {
      throw detail(error, 'Failed to add evaluation');
    }
  },

  async deleteEvaluation(id: string | number, evaluationId: number): Promise<JudgeEvaluation[]> {
    try {
      const response = await api.delete<{ data: JudgeEvaluation[] }>(`/judges/${id}/evaluations/${evaluationId}`);
      return response.data || [];
    } catch (error: any) {
      throw detail(error, 'Failed to delete evaluation');
    }
  },
};
