/**
 * Piste – additional inputs (questionnaire, environment, Mirwald, flags) and SOC / Talent Card
 */

import { api } from './api';
import { PisteInputsConfig, PisteInputsRow, SocRow } from '../types';

const detail = (error: any, fallback: string) => new Error(error.response?.data?.detail || fallback);

export interface InputsPayload {
  q1?: number | null; q2?: number | null; q3?: number | null; q4?: number | null; q5?: number | null;
  q6?: number | null; q7?: number | null; q8?: number | null; q9?: number | null; q10?: number | null;
  trainingtime?: number | null;
  trainingsince?: number | null;
  environment?: number | null;
  mirwald?: number | null;
  injured?: boolean;
  foreign?: boolean;
  withdrawn?: boolean;
}

export const socService = {
  async getInputsConfig(): Promise<PisteInputsConfig> {
    const response = await api.get<{ data: PisteInputsConfig }>('/piste/inputs/config');
    return response.data;
  },

  async getInputs(year: number): Promise<PisteInputsRow[]> {
    try {
      const response = await api.get<{ data: PisteInputsRow[] }>(`/piste/inputs?year=${year}`);
      return response.data || [];
    } catch (error: any) {
      throw detail(error, 'Could not load inputs');
    }
  },

  async saveInputs(athleteId: string, year: number, data: InputsPayload): Promise<SocRow | null> {
    try {
      const response = await api.put<{ data: SocRow | null }>(`/piste/inputs/${athleteId}/${year}`, data);
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Could not save inputs');
    }
  },

  async getSoc(year: number): Promise<{ rows: SocRow[]; fields: string[] }> {
    try {
      const response = await api.get<{ data: SocRow[]; fields: string[] }>(`/piste/soc?year=${year}`);
      return { rows: response.data || [], fields: response.fields || [] };
    } catch (error: any) {
      throw detail(error, 'Could not compute SOC');
    }
  },

  async publishSoc(year: number): Promise<{ year: number; athletes: number }> {
    try {
      const response = await api.post<{ data: { year: number; athletes: number } }>(`/piste/soc/${year}/publish`, {});
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Publish failed');
    }
  },
};
