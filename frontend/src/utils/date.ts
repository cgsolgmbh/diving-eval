/** Swiss date helpers (dd.mm.yyyy <-> ISO yyyy-mm-dd) */

export const formatSwissDate = (iso?: string | null): string => {
  if (!iso) return '-';
  const [year, month, day] = iso.slice(0, 10).split('-');
  if (!year || !month || !day) return iso;
  return `${day}.${month}.${year}`;
};

/** ISO -> dd.mm.yyyy, empty string when missing (for inputs) */
export const toSwissFormat = (iso?: string | null): string => {
  if (!iso) return '';
  const [year, month, day] = iso.slice(0, 10).split('-');
  if (!year || !month || !day) return '';
  return `${day}.${month}.${year}`;
};

/** dd.mm.yyyy -> ISO yyyy-mm-dd, empty string when not parseable */
export const toIsoFormat = (swiss: string): string => {
  if (!swiss) return '';
  const parts = swiss.trim().split('.');
  if (parts.length !== 3) return '';
  const [day, month, year] = parts;
  if (!/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !/^\d{4}$/.test(year)) return '';
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

export const todayIso = (): string => new Date().toISOString().slice(0, 10);
