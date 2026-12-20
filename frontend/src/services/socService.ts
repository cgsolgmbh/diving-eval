/**
 * Piste – additional inputs (questionnaire, environment, Mirwald, flags), SOC / Talent Card, year status
 */

import { api } from './api';
import { PisteInputsConfig, PisteInputsRow, PisteYearStatus, SocRow, WithdrawnLevel } from '../types';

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
  withdrawn?: WithdrawnLevel | '';
}

export interface SocResponse {
  rows: SocRow[];
  fields: string[];
  frozen: boolean;
  source: 'live' | 'snapshot';
  yearStatus: PisteYearStatus | null;
}

export const socService = {
  async getInputsConfig(): Promise<PisteInputsConfig> {
    const response = await api.get<{ data: PisteInputsConfig }>('/piste/inputs/config');
    return response.data;
  },

  async getInputs(year: number): Promise<{ rows: PisteInputsRow[]; frozen: boolean }> {
    try {
      const response = await api.get<{ data: PisteInputsRow[]; frozen: boolean }>(`/piste/inputs?year=${year}`);
      return { rows: response.data || [], frozen: !!response.frozen };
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

  async getSoc(year: number): Promise<SocResponse> {
    try {
      const response = await api.get<{ data: SocRow[]; fields: string[]; frozen: boolean; source: 'live' | 'snapshot'; year_status: PisteYearStatus | null }>(`/piste/soc?year=${year}`);
      return { rows: response.data || [], fields: response.fields || [], frozen: !!response.frozen, source: response.source, yearStatus: response.year_status };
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

  async getYearStatus(): Promise<Record<string, PisteYearStatus>> {
    const response = await api.get<{ data: Record<string, PisteYearStatus> }>('/piste/years/status');
    return response.data || {};
  },

  async closeYear(year: number, note?: string): Promise<{ year: number; soc_rows: number; top3_rows: number; closed_at: string }> {
    try {
      const response = await api.post<{ data: { year: number; soc_rows: number; top3_rows: number; closed_at: string } }>(`/piste/years/${year}/close`, { note: note || null });
      return response.data;
    } catch (error: any) {
      throw detail(error, 'Could not close year');
    }
  },

  async reopenYear(year: number): Promise<void> {
    try {
      await api.post(`/piste/years/${year}/reopen`, {});
    } catch (error: any) {
      throw detail(error, 'Could not reopen year');
    }
  },
};
