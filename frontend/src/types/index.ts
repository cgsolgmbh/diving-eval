/**
 * Type definitions for Diving Evaluation v3
 */

export type UserRole = 'admin' | 'federation' | 'club' | 'athlete' | 'guest';

export type PersonRole = 'Athlete' | 'Coach' | 'Judge' | 'Chef of Sport' | 'President' | 'Club Contact';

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

export interface Person {
  id: number;
  first_name: string;
  last_name: string;
  email?: string;
  sex: 'M' | 'F';
  birth_date?: string;
  club: string;
  role: PersonRole;
  vintage?: number;
  category: string;
  full_name?: string;
  // Judge-specific fields (only when role="Judge")
  judge_level?: string;
  last_course_date?: string;
  certifications?: string;
}

// Backward compatibility alias
export type Athlete = Person;

export interface Competition {
  id: number;
  name: string;
  year: number;
  pisteyear: number;
  location: string;
  start_date: string;
  type?: 'National' | 'International';
  counts_for_piste?: boolean;
  qual_regional?: boolean;
  qual_national?: boolean;
  qual_jem?: boolean;
  qual_em?: boolean;
  qual_wm?: boolean;
  qual_piste?: boolean;
}

export interface CompetitionResult {
  id: number;
  athlete_id: number;
  competition_id: number;
  athlete_name: string;
  discipline: 'Springbrett 1m' | 'Springbrett 3m' | 'Plattform' | 'Synchro 1m' | 'Synchro 3m' | 'Synchro Plattform' | 'High Diving' | 'High Diving 20m' | 'High Diving 27m';
  kategorie: 'Jugend A' | 'Jugend B' | 'Jugend C' | 'Jugend D' | 'Elite';
  prefin: 'Vorkampf' | '1/2 Finale' | 'Finale' | 'FinalOnly';
  points: number;
  difficulty?: number;
  percentage_to_limit: number;
  rank_in_year?: number;
  is_top3?: boolean;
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
