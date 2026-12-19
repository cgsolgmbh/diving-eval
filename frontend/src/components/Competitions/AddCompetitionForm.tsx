import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Competition, CompetitionType } from '../../types';
import { toSwissFormat, toIsoFormat, todayIso } from '../../utils/date';

interface AddCompetitionFormProps {
  onSubmit: (data: CompetitionFormData) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  /** When set, the form edits this competition instead of creating a new one */
  competition?: Competition | null;
}

export interface CompetitionFormData {
  name: string;
  start_date: string; // ISO yyyy-mm-dd
  type: CompetitionType;
  pisteyear: number;
  qual_regional: boolean;
  qual_national: boolean;
  qual_jem: boolean;
  qual_em: boolean;
  qual_wm: boolean;
  qual_piste: boolean;
}

export const AddCompetitionForm: React.FC<AddCompetitionFormProps> = ({
  onSubmit,
  onCancel,
  isLoading = false,
  competition = null,
}) => {
  const isEdit = !!competition;
  const [formData, setFormData] = useState<CompetitionFormData>({
    name: competition?.name || '',
    start_date: competition?.start_date || todayIso(),
    type: competition?.type || 'National',
    pisteyear: competition?.pisteyear || new Date().getFullYear(),
    qual_regional: competition?.qual_regional || false,
    qual_national: competition?.qual_national || false,
    qual_jem: competition?.qual_jem || false,
    qual_em: competition?.qual_em || false,
    qual_wm: competition?.qual_wm || false,
    qual_piste: competition?.qual_piste || false,
  });
  const [dateText, setDateText] = useState(toSwissFormat(formData.start_date));
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!formData.name.trim()) {
      setError('Competition name is required');
      return;
    }
    const iso = toIsoFormat(dateText);
    if (!iso) {
      setError('Date must be dd.mm.yyyy');
      return;
    }

    try {
      await onSubmit({ ...formData, name: formData.name.trim(), start_date: iso });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save competition');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked :
              type === 'number' ? parseInt(value) || 0 : value,
    }));
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const swiss = e.target.value;
    setDateText(swiss);
    const iso = toIsoFormat(swiss);
    if (iso) {
      // Default the piste year to the competition year (can be overridden)
      setFormData(prev => ({ ...prev, start_date: iso, pisteyear: isEdit ? prev.pisteyear : parseInt(iso.slice(0, 4)) }));
    }
  };

  const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600';

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-blue-600 text-white px-6 py-4 flex justify-between items-center">
          <h3 className="text-lg font-bold">{isEdit ? '✏️ Edit Competition' : '➕ New Competition'}</h3>
          <button onClick={onCancel} className="hover:bg-blue-700 p-1 rounded">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">Competition name *</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g. JSM Sommer 27"
                className={inputClass}
              />
              {isEdit && (
                <p className="text-xs text-gray-500 mt-1">Results are linked by name. Renaming updates all linked results.</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Date * (dd.mm.yyyy)</label>
              <input type="text" placeholder="dd.mm.yyyy" value={dateText} onChange={handleDateChange} className={inputClass} />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Type *</label>
              <select name="type" value={formData.type} onChange={handleChange} className={inputClass}>
                <option value="Regional">Regional</option>
                <option value="National">National</option>
                <option value="International">International</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Piste year *</label>
              <input type="number" name="pisteyear" value={formData.pisteyear} onChange={handleChange} min={2000} max={2100} className={inputClass} />
              <p className="text-xs text-gray-500 mt-1">Season the results count for (e.g. a December competition counts for the next year).</p>
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg">
            <label className="block text-sm font-bold text-gray-900 mb-4">Qualifications</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { key: 'qual_regional', label: '🏆 qual-Regional' },
                { key: 'qual_national', label: '🇨🇭 qual-National' },
                { key: 'qual_jem', label: '🏅 qual-JEM (Junior European)' },
                { key: 'qual_em', label: '🌍 qual-EM (European)' },
                { key: 'qual_wm', label: '🌐 qual-WM (World)' },
                { key: 'qual_piste', label: '🏊 qual-Piste (counts for Piste)' },
              ].map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    name={key}
                    checked={formData[key as keyof CompetitionFormData] as boolean}
                    onChange={handleChange}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-2 focus:ring-blue-600"
                  />
                  <span className="text-sm text-gray-700">{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-4 border-t">
            <button type="button" onClick={onCancel} disabled={isLoading} className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">
              Cancel
            </button>
            <button type="submit" disabled={isLoading} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">
              {isLoading ? 'Saving...' : isEdit ? 'Save' : 'Create Competition'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
