/**
 * Competition results (compresults) + Piste competition evaluation
 */

import { api } from './api';
import { CompetitionEvaluationRow, ResultOptions } from '../types';

const detail = (error: any, fallback: string) => new Error(error.response?.data?.detail || fallback);

export interface ResultInput {
  athlete_id: string;
  competition_id: number;
  discipline: string;
  category_start: string;
  prefin: string;
  points: number;
  difficulty?: number | null;
}

export interface ResultEvaluation {
  id: number;
  competition_id: number | null;
  pisteyear: number | null;
  sex: string | null;
  category: string;
  age: number | null;
  average_points: number | null;
  jem: string; jem_pct: number | null;
  em: string; em_pct: number | null;
  wm: string; wm_pct: number | null;
  nationalteam: string;
  regionalteam: string;
  ref_pct: number | null;
  ref_value: number | null;
  warnings: string[];
}

export const resultService = {
  async getOptions(): Promise<ResultOptions> {
    const response = await api.get<{ data: ResultOptions }>('/competition-results/options');
    return response.data;
  },

  async create(data: ResultInput): Promise<ResultEvaluation> {
    try {
      const response = await api.post<{ data: ResultEvaluation }>('/competition-results', data);
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Could not create result');
    }
  },

  async update(id: number, data: ResultInput): Promise<ResultEvaluation> {
    try {
      const response = await api.put<{ data: ResultEvaluation }>(`/competition-results/${id}`, data);
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Could not update result');
    }
  },

  async delete(id: number): Promise<void> {
    try {
      await api.delete(`/competition-results/${id}`);
    } catch (error: any) {
      throw detail(error, 'Could not delete result');
    }
  },

  async recalculateYear(year: number): Promise<{ year: number; results: number }> {
    try {
      const response = await api.post<{ data: { year: number; results: number } }>(`/competition-results/recalculate/${year}`, {});
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Recalculation failed');
    }
  },

  async getEvaluation(year: number, top3By: 'ref_pct' | 'points' = 'ref_pct', qualityMethod: 'per_result' | 'top_discipline' = 'per_result') {
    try {
      const response = await api.get<{ data: CompetitionEvaluationRow[]; settings: Record<string, unknown>; count: number }>(
        `/piste/competition-evaluation?year=${year}&top3_by=${top3By}&quality_method=${qualityMethod}`
      );
      return response;
    } catch (error: any) {
      throw detail(error, 'Could not load evaluation');
    }
  },

  async getEvaluationYears(): Promise<number[]> {
    const response = await api.get<{ data: number[] }>('/piste/competition-evaluation/years');
    return response.data || [];
  },
};
