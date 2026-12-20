import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Competition, CompetitionResult, Person, ResultOptions } from '../../types';
import { ResultInput } from '../../services/resultService';
import { formatSwissDate } from '../../utils/date';

interface AddCompetitionResultFormProps {
  competitions: Competition[];
  athletes: Person[];
  options: ResultOptions;
  /** Edit mode: prefill from this result */
  existing?: CompetitionResult | null;
  /** Preselected competition (e.g. from the competition card) */
  defaultCompetitionId?: number | null;
  onSubmit: (data: ResultInput) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600';

export const AddCompetitionResultForm: React.FC<AddCompetitionResultFormProps> = ({
  competitions,
  athletes,
  options,
  existing = null,
  defaultCompetitionId = null,
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const isEdit = !!existing;
  const [athleteSearch, setAthleteSearch] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    athlete_id: existing?.athlete_id ? String(existing.athlete_id) : '',
    competition_id: existing?.competition_id ?? defaultCompetitionId ?? 0,
    discipline: existing?.discipline || options.disciplines[0] || '1m',
    category_start: existing?.kategorie || 'Jugend A',
    prefin: existing?.prefin || 'FinalOnly',
    points: existing?.points != null ? String(existing.points) : '',
    difficulty: existing?.difficulty != null ? String(existing.difficulty) : '',
  });

  const editableCompetitions = useMemo(
    () => competitions.filter(c => c.pisteyear > options.frozen_until_year).sort((a, b) => (b.start_date || '').localeCompare(a.start_date || '')),
    [competitions, options.frozen_until_year]
  );

  const filteredAthletes = useMemo(() => {
    const term = athleteSearch.toLowerCase();
    return athletes
      .filter(a => !term || `${a.first_name} ${a.last_name}`.toLowerCase().includes(term))
      .sort((a, b) => (a.last_name || '').localeCompare(b.last_name || '') || (a.first_name || '').localeCompare(b.first_name || ''));
  }, [athletes, athleteSearch]);

  const selectedAthlete = athletes.find(a => String(a.id) === form.athlete_id);

  // default the start category to the athlete's current category
  const onAthleteChange = (id: string) => {
    const a = athletes.find(x => String(x.id) === id);
    setForm(prev => ({ ...prev, athlete_id: id, category_start: a?.category && options.categories.includes(a.category) ? a.category : prev.category_start }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.athlete_id) return setError('Please select an athlete');
    if (!form.competition_id) return setError('Please select a competition');
    const points = Number(form.points.replace(',', '.'));
    if (!form.points.trim() || Number.isNaN(points) || points <= 0) return setError('Points must be a positive number');
    const diffText = form.difficulty.trim().replace(',', '.');
    const difficulty = diffText === '' ? null : Number(diffText);
    if (difficulty !== null && Number.isNaN(difficulty)) return setError('Difficulty must be a number');
    try {
      await onSubmit({
        athlete_id: form.athlete_id,
        competition_id: Number(form.competition_id),
        discipline: form.discipline,
        category_start: form.category_start,
        prefin: form.prefin,
        points,
        difficulty,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save result');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-green-600 text-white px-6 py-4 flex justify-between items-center">
          <h3 className="text-lg font-bold">{isEdit ? '✏️ Edit Result' : '➕ New Result'}</h3>
          <button onClick={onCancel} className="hover:bg-green-700 p-1 rounded"><X size={24} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">{error}</div>}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Competition *</label>
            <select value={form.competition_id} onChange={e => setForm(p => ({ ...p, competition_id: Number(e.target.value) }))} className={inputClass} required>
              <option value={0}>-- select competition --</option>
              {editableCompetitions.map(c => (
                <option key={c.id} value={c.id}>{c.name} · {formatSwissDate(c.start_date)} · Piste {c.pisteyear}</option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">Only competitions of Piste year {options.frozen_until_year + 1} or later can be changed; older years are frozen.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Search athlete</label>
              <input type="text" value={athleteSearch} onChange={e => setAthleteSearch(e.target.value)} placeholder="Name..." className={inputClass} disabled={isEdit} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Athlete *</label>
              <select value={form.athlete_id} onChange={e => onAthleteChange(e.target.value)} className={inputClass} required disabled={isEdit}>
                <option value="">-- select athlete --</option>
                {filteredAthletes.map(a => (
                  <option key={a.id} value={String(a.id)}>{a.last_name} {a.first_name} ({a.vintage ?? '-'}, {a.club})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Discipline *</label>
              <select value={form.discipline} onChange={e => setForm(p => ({ ...p, discipline: e.target.value }))} className={inputClass}>
                {options.disciplines.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category started *</label>
              <select value={form.category_start} onChange={e => setForm(p => ({ ...p, category_start: e.target.value }))} className={inputClass}>
                {options.categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              {selectedAthlete?.category && selectedAthlete.category !== form.category_start && (
                <p className="text-xs text-amber-600 mt-1">Athlete's current category is {selectedAthlete.category}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Round *</label>
              <select value={form.prefin} onChange={e => setForm(p => ({ ...p, prefin: e.target.value }))} className={inputClass}>
                {options.rounds.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Points *</label>
              <input type="text" inputMode="decimal" value={form.points} onChange={e => setForm(p => ({ ...p, points: e.target.value }))} placeholder="e.g. 312.45" className={inputClass} required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Total difficulty</label>
              <input type="text" inputMode="decimal" value={form.difficulty} onChange={e => setForm(p => ({ ...p, difficulty: e.target.value }))} placeholder="optional" className={inputClass} />
            </div>
          </div>

          <p className="text-xs text-gray-500">
            Average per dive, limit percentages (JEM/EM/WM), team flags and the Piste reference % are calculated automatically when saving.
          </p>

          <div className="flex gap-3 justify-end pt-4 border-t">
            <button type="button" onClick={onCancel} disabled={isLoading} className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={isLoading} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
              {isLoading ? 'Saving...' : isEdit ? 'Save' : 'Add Result'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
