import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Person, PisteDisciplineConfig, SporttestRow } from '../../types';
import { rawToInput, inputToRaw, NA_TEXT } from '../../utils/sporttest';

interface AddSporttestFormProps {
  athletes: Person[];
  config: PisteDisciplineConfig;
  year: number;
  /** When set, the form edits this athlete's values (athlete selection is locked) */
  existing?: SporttestRow | null;
  onSubmit: (athleteId: string, values: Record<string, number | null>) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

const inputClass = 'w-full px-2 py-1.5 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600';

export const AddSporttestForm: React.FC<AddSporttestFormProps> = ({
  athletes,
  config,
  year,
  existing = null,
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const [athleteId, setAthleteId] = useState<string>(existing?.athlete_id || '');
  const [athleteSearch, setAthleteSearch] = useState('');
  const [error, setError] = useState('');
  // text state per discipline so partial input like "3." works; '' = not performed
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    config.disciplines.forEach(d => {
      init[d.name] = rawToInput(existing?.values?.[d.name]?.raw);
    });
    return init;
  });

  const filteredAthletes = useMemo(() => {
    const term = athleteSearch.toLowerCase();
    return athletes
      .filter(a => !term || `${a.first_name} ${a.last_name}`.toLowerCase().includes(term))
      .sort((a, b) => (a.last_name || '').localeCompare(b.last_name || '') || (a.first_name || '').localeCompare(b.first_name || ''));
  }, [athletes, athleteSearch]);

  const selectedAthlete = athletes.find(a => String(a.id) === athleteId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!athleteId) {
      setError('Please select an athlete');
      return;
    }
    const payload: Record<string, number | null> = {};
    for (const d of config.disciplines) {
      const parsed = inputToRaw(values[d.name] ?? '');
      if (parsed === 'invalid') {
        setError(`${d.label}: "${values[d.name]}" is not a number (use ${NA_TEXT} for "not performed")`);
        return;
      }
      if (parsed === null) {
        // only send null (= remove) when editing and a value existed before
        if (existing?.values?.[d.name]?.raw != null) payload[d.name] = null;
        continue;
      }
      if (parsed < 9999 && (parsed < 0 || (d.max != null && parsed > d.max))) {
        setError(`${d.label}: value must be between ${d.min ?? 0} and ${d.max ?? '∞'}`);
        return;
      }
      payload[d.name] = parsed;
    }
    if (Object.keys(payload).length === 0) {
      setError('Please enter at least one value');
      return;
    }
    try {
      await onSubmit(athleteId, payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Sporttest');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-purple-600 text-white px-6 py-4 flex justify-between items-center z-10">
          <h3 className="text-lg font-bold">
            {existing ? `✏️ Sporttest ${year}: ${existing.first_name} ${existing.last_name}` : `➕ New Sporttest ${year}`}
          </h3>
          <button onClick={onCancel} className="hover:bg-purple-700 p-1 rounded">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">{error}</div>
          )}

          {!existing && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Search athlete</label>
                <input
                  type="text"
                  value={athleteSearch}
                  onChange={e => setAthleteSearch(e.target.value)}
                  placeholder="Name..."
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Athlete *</label>
                <select value={athleteId} onChange={e => setAthleteId(e.target.value)} className={inputClass} required>
                  <option value="">-- select athlete --</option>
                  {filteredAthletes.map(a => (
                    <option key={a.id} value={String(a.id)}>
                      {a.last_name} {a.first_name} ({a.vintage ?? '-'}, {a.club})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {(selectedAthlete || existing) && (
            <p className="text-sm text-gray-600">
              Category for {year}: <strong>{existing?.category || selectedAthlete?.category || '-'}</strong>
              {' · '}Sex: <strong>{existing?.sex || selectedAthlete?.sex}</strong>
              {' · '}Empty = not entered yet · <strong>{NA_TEXT}</strong> = not performed / injured (excluded from the average) · 0 = performed with 0 points (counts).
            </p>
          )}

          {config.stations.map(station => {
            const discs = config.disciplines.filter(d => d.station === station.key);
            if (discs.length === 0) return null;
            return (
              <div key={station.key}>
                <h4 className="text-sm font-bold text-gray-900 mb-3 bg-purple-100 px-3 py-2 rounded">{station.label}</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {discs.map(d => {
                    const current = existing?.values?.[d.name];
                    const category = existing?.category || selectedAthlete?.category || '';
                    const notApplicable = !!category && (d.not_applicable_for || []).includes(category);
                    if (notApplicable) {
                      return (
                        <div key={d.name}>
                          <label className="block text-xs font-medium text-gray-400 mb-1">{d.label}</label>
                          <div className="px-2 py-1.5 border border-dashed rounded text-sm text-gray-400 bg-gray-50" title={`Not part of the test for ${category}`}>
                            – not for {category}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div key={d.name}>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                          {d.label} {d.unit ? <span className="text-gray-400">({d.unit})</span> : null}
                          {!d.scored && <span className="text-gray-400"> · no points</span>}
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={values[d.name] ?? ''}
                            onChange={e => setValues(prev => ({ ...prev, [d.name]: e.target.value }))}
                            placeholder={d.max != null ? `0–${d.max}` : ''}
                            className={inputClass}
                          />
                          {d.scored && (
                            <button
                              type="button"
                              onClick={() => setValues(prev => ({ ...prev, [d.name]: prev[d.name] === NA_TEXT ? '' : NA_TEXT }))}
                              title="Not performed / injured (excluded from the average)"
                              className={`px-1.5 py-1 text-xs rounded border ${values[d.name] === NA_TEXT ? 'bg-gray-700 text-white border-gray-700' : 'text-gray-500 border-gray-300 hover:bg-gray-100'}`}
                            >
                              {NA_TEXT}
                            </button>
                          )}
                        </div>
                        {current?.points != null && d.scored && !current.not_performed && (
                          <p className="text-xs text-gray-400 mt-0.5">current: {current.points} pts</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="flex gap-3 justify-end pt-4 border-t">
            <button type="button" onClick={onCancel} disabled={isLoading} className="px-4 py-2 text-gray-700 border rounded-lg hover:bg-gray-50 disabled:opacity-50">
              Cancel
            </button>
            <button type="submit" disabled={isLoading} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed">
              {isLoading ? 'Saving...' : 'Save Sporttest'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
