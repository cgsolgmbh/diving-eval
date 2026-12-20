import { SPORTTEST_NOT_PERFORMED } from '../types';

export const NA_TEXT = 'n/a';

/** Raw DB value -> text for an input field ('' = not entered, 'n/a' = not performed) */
export const rawToInput = (raw: number | null | undefined): string => {
  if (raw == null) return '';
  if (raw >= SPORTTEST_NOT_PERFORMED) return NA_TEXT;
  return String(raw);
};

/**
 * Input text -> value for the API.
 *  ''            -> null  (not entered / remove)
 *  'n/a','na','x','-' -> 9999 (not performed / injured)
 *  number        -> number
 *  anything else -> 'invalid'
 */
export const inputToRaw = (text: string): number | null | 'invalid' => {
  const t = text.trim().toLowerCase().replace(',', '.');
  if (t === '') return null;
  if (['n/a', 'na', 'x', '-', 'nv', 'verletzt', 'injured'].includes(t)) return SPORTTEST_NOT_PERFORMED;
  const num = Number(t);
  if (Number.isNaN(num)) return 'invalid';
  if (num >= SPORTTEST_NOT_PERFORMED) return SPORTTEST_NOT_PERFORMED;
  return num;
};

export const isNotPerformed = (raw: number | null | undefined) => raw != null && raw >= SPORTTEST_NOT_PERFORMED;
