/**
 * Piste service
 */

import { api } from './api';
import { PisteResult, ApiResponse } from '../types';

export const pisteService = {
  async getResults(): Promise<PisteResult[]> {
    const response = await api.get<ApiResponse<PisteResult[]>>('/piste/results');
    return response.data;
  },

  async getResultsByCompetition(competitionId: number): Promise<PisteResult[]> {
    const response = await api.get<ApiResponse<PisteResult[]>>(
      `/piste/results/competition/${competitionId}`
    );
    return response.data;
  },

  async getReferenceData() {
    const refComp = await api.get<ApiResponse<unknown>>('/piste/reference/comp-results');
    const minPoints = await api.get<ApiResponse<unknown>>('/piste/reference/min-points');
    return {
      comp_results: refComp.data,
      min_points: minPoints.data,
    };
  },

  async createResult(result: unknown): Promise<PisteResult> {
    const response = await api.post<ApiResponse<PisteResult>>('/piste/results', result);
    return response.data;
  },
};
