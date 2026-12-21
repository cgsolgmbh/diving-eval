/**
 * Type definitions for Diving Evaluation v3
 */

export type UserRole = 'admin' | 'federation' | 'club' | 'athlete' | 'guest';

export type PersonRole = 'Athlete' | 'Coach' | 'Judge' | 'Chef of Sport' | 'President' | 'Club Contact';

export interface User {
  user_id: string;
  email: string;
  name?: string | null;
  role: UserRole;
  is_guest: boolean;
  auth?: 'dev' | 'entra';
}

export interface AuthContext {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => void;
}

export interface Person {
  id: number | string;
  first_name: string;
  last_name: string;
  email?: string;
  phone?: string;
  sex: 'M' | 'F';
  birth_date?: string;
  club: string;
  /** Primary role (first of `roles`) – kept for backward compatibility */
  role: PersonRole;
  /** All roles of this person. Athletes always have exactly ["Athlete"]. */
  roles?: PersonRole[];
  vintage?: number;
  category: string;
  category_stored?: string;
  nationalteam?: string;
  full_name?: string;
  active?: boolean;
  notes?: string;
  /** 'athletes' (v2 table) or 'people' (v3 table) */
  source?: 'athletes' | 'people';
  // Judge-specific fields (only when roles include "Judge")
  judge_level?: string;
  judge_levels?: string[];
  judge_status?: 'active' | 'inactive';
  last_course_date?: string;
  judge_notes?: string;
  course_due_date?: string;
  course_overdue?: boolean;
  evaluation_count?: number;
  last_evaluation_percent?: number | null;
  last_evaluation_date?: string | null;
  certifications?: string;
}

export interface JudgeEvaluation {
  id: number;
  evaluation_date: string;
  competition?: string | null;
  competition_id?: number | null;
  percent?: number | null;
  passed?: boolean | null;
  notes?: string | null;
  created_at?: string;
}

// Backward compatibility alias
export type Athlete = Person;

export type CompetitionType = 'Regional' | 'National' | 'International';

export interface Competition {
  id: number;
  name: string;
  year: number;
  pisteyear: number;
  location?: string;
  start_date: string;
  type?: CompetitionType;
  counts_for_piste?: boolean;
  qual_regional?: boolean;
  qual_national?: boolean;
  qual_jem?: boolean;
  qual_em?: boolean;
  qual_wm?: boolean;
  qual_piste?: boolean;
}

/** One row of the v2 table `compresults` (linked to competitions and athletes by name) */
export interface CompetitionResult {
  id: number;
  /** athletes.id (GUID) – null when the athlete no longer exists in the athletes table */
  athlete_id: string | number | null;
  competition_id: number | null;
  competition_name?: string;
  athlete_name: string;
  first_name?: string;
  last_name?: string;
  discipline: string;      // '1m', '3m', 'platform', '1m Synchro', ... (v2 values)
  kategorie: string;       // 'Jugend A'..'Jugend D', 'Elite'
  prefin: string;          // 'Preliminary', '1/2 Finale', 'Final', 'FinalOnly'
  points: number | null;
  difficulty?: number | null;
  average_points?: number | null;
  jem_pct?: number | null;
  em_pct?: number | null;
  wm_pct?: number | null;
  jem?: string;
  em?: string;
  wm?: string;
  /** first available limit %, JEM > EM > WM (used for Top3) */
  percentage_to_limit: number;
  sex?: string;
  timestamp?: string;
  regionalteam?: string;
  nationalteam?: string;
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

// ---- Piste / Sporttest (v3) ----

export interface PisteStation {
  key: string;
  label: string;
}

export interface PisteDiscipline {
  name: string;       // pistedisciplines.name, e.g. "102c", "JumpHeight"
  label: string;
  station: string;    // PisteStation.key
  scored: boolean;    // false for pure measurements (BodySize, ...)
  step: number;
  min?: number;
  max?: number;
  unit?: string | null;
  order: number;
  exists: boolean;
  /** categories for which this discipline is not part of the test (e.g. 302c/402c for Jugend C/D) */
  not_applicable_for?: string[];
}

export interface PisteDisciplineConfig {
  stations: PisteStation[];
  disciplines: PisteDiscipline[];
}

export interface SporttestValue {
  raw: number | null;
  points: number | null;
  category?: string | null;
  /** raw 9999 = not performed / injured (v2 convention): 0 points, excluded from totals */
  not_performed?: boolean;
}

/** Marker value stored for "not performed" (kept from v2 for compatibility) */
export const SPORTTEST_NOT_PERFORMED = 9999;

export interface SporttestRow {
  athlete_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  club?: string | null;
  sex: 'M' | 'F' | string;
  vintage?: number | null;
  category?: string | null;
  age?: number | null;
  values: Record<string, SporttestValue | null>;
  total: number | null;
  average: number | null;
  piste_points: number | null;
  count: number;
  has_results: boolean;
}

// ---- Competition results / Piste competition evaluation ----

export interface ResultOptions {
  disciplines: string[];
  categories: string[];
  rounds: string[];
  frozen_until_year: number;
}

export interface EvaluatedResult {
  result_id: number;
  competition: string;
  competition_id: number;
  discipline: string;
  category: string;
  prefin: string;
  points: number;
  ref_value: number;
  ref_pct: number;
  average_points: number | null;
  quality_ref: number | null;
  quality_pct: number | null;
}

export interface CompetitionEvaluationRow {
  athlete_id: string;
  first_name: string;
  last_name: string;
  sex: string;
  age: number;
  category: string | null;
  year: number;
  results_count: number;
  top3: EvaluatedResult[];
  all_results: EvaluatedResult[];
  refaverage: number;
  competition_points: number | null;
  quality_pct: number | null;
  quality_points: number | null;
  previous_refaverages: number[];
  development_pct: number | null;
  development_points: number | null;
}

// ---- Piste inputs & SOC ----

/** "full" = no card at all, "national" = no National card (Regional still possible) */
export type WithdrawnLevel = 'full' | 'national';

export interface PisteYearStatus {
  year: number;
  status: 'open' | 'closed';
  closed_at?: string | null;
  closed_by?: string | null;
  note?: string | null;
}

export interface PisteInputsConfig {
  questionnaire: { key: string; label: string; group: 'trainingperf' | 'resilience' }[];
  item_min: number;
  item_max: number;
  item_step: number;
  environment: number[];
  mirwald: number[];
  withdrawn_options: { value: '' | WithdrawnLevel; label: string }[];
  frozen_until_year: number;
  years: Record<string, PisteYearStatus>;
}

export interface PisteInputsRow {
  athlete_id: string;
  first_name: string;
  last_name: string;
  club?: string | null;
  sex: string;
  age: number;
  category: string;
  q1: number | null; q2: number | null; q3: number | null; q4: number | null; q5: number | null;
  q6: number | null; q7: number | null; q8: number | null; q9: number | null; q10: number | null;
  trainingtime: number | null;
  trainingsince: number | null;
  environment: number | null;
  mirwald: number | null;
  injured: boolean;
  foreign: boolean;
  withdrawn: WithdrawnLevel | null;
  has_data: boolean;
  [key: string]: unknown;
}

export type SocField =
  | 'competitions' | 'compenhancement' | 'quality' | 'piste' | 'trainingperf' | 'resilience'
  | 'trainingtime' | 'trainingsince' | 'toolenvironment' | 'bioagevalue' | 'mirwaldvalue';

export interface SocRow {
  athlete_id: string;
  first_name: string;
  last_name: string;
  sex: string;
  age: number;
  category: string;
  year: number;
  values: Record<SocField, number | null>;
  total: number;
  missing: string[];
  inputs: {
    q: Record<string, number | null>;
    trainingtime: number | null;
    trainingsince: number | null;
    environment: number | null;
    mirwald: number | null;
    injured: boolean;
    foreign: boolean;
    withdrawn: WithdrawnLevel | null;
  };
  competition: { refaverage: number | null; development_pct: number | null; quality_pct: number | null; results_count: number } | null;
  regio_min: number | null;
  national_min: number | null;
  pisteminregio: boolean;
  pisteminnational: boolean;
  comp_nationalteam: boolean;
  comp_regionalteam: boolean;
  talentcard: 'National' | 'Regional' | 'noCard';
  foreign_any_year?: boolean;
  /** true when the row comes from the closed-year snapshot (socadditionalvalues) */
  snapshot?: boolean;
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
