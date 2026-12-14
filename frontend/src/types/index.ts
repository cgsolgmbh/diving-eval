/**
 * Type definitions for Diving Evaluation v3
 */

export type UserRole = 'admin' | 'federation' | 'club' | 'athlete' | 'guest';

export interface User {
  user_id: string;
  email: string;
  role: UserRole;
  is_guest: boolean;
}

export interface AuthContext {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => void;
}

export interface Athlete {
  id: number;
  full_name: string;
  sex: 'M' | 'F';
  vintage: number;
  category: string;
  club: string;
}

export interface Competition {
  id: number;
  name: string;
  year: number;
  location: string;
  start_date: string;
}

export interface PisteResult {
  id: number;
  athlete_id: number;
  competition_id: number;
  full_name: string;
  competition_name: string;
  score: number;
  created_at: string;
}

export interface Judge {
  id: number;
  name: string;
  status: 'active' | 'inactive' | 'retired';
  specialty?: string;
}

export interface ApiResponse<T> {
  status: 'success' | 'error';
  message?: string;
  count?: number;
  data: T;
}
