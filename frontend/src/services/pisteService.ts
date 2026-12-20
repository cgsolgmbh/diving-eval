/**
 * Piste / Sporttest service
 */

import { api } from './api';
import { PisteDisciplineConfig, SporttestRow } from '../types';

const detail = (error: any, fallback: string) => new Error(error.response?.data?.detail || fallback);

export const pisteService = {
  async getDisciplines(): Promise<PisteDisciplineConfig> {
    const response = await api.get<{ data: PisteDisciplineConfig }>('/piste/disciplines');
    return response.data;
  },

  async getYears(): Promise<number[]> {
    const response = await api.get<{ data: number[] }>('/piste/years');
    return response.data || [];
  },

  async getSporttest(year: number, includeAll = false): Promise<SporttestRow[]> {
    try {
      const response = await api.get<{ data: SporttestRow[] }>(`/piste/sporttest?year=${year}&include_all=${includeAll}`);
      return response.data || [];
    } catch (error: any) {
      throw detail(error, 'Could not load Sporttest results');
    }
  },

  /** Save values for one athlete & year. Only the given disciplines are touched; null removes a value. */
  async saveSporttest(athleteId: string, year: number, values: Record<string, number | null>): Promise<SporttestRow> {
    try {
      const response = await api.post<{ data: SporttestRow }>('/piste/sporttest', { athlete_id: athleteId, year, values });
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Could not save Sporttest');
    }
  },

  async deleteSporttest(athleteId: string, year: number): Promise<void> {
    try {
      await api.delete(`/piste/sporttest/${athleteId}/${year}`);
    } catch (error: any) {
      throw detail(error, 'Could not delete Sporttest');
    }
  },

  async recalculateYear(year: number): Promise<{ rows_updated: number; athletes: number }> {
    try {
      const response = await api.post<{ data: { rows_updated: number; athletes: number } }>(`/piste/recalculate/${year}`, {});
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Recalculation failed');
    }
  },
};
