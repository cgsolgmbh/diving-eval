import React, { useState } from 'react';
import { X } from 'lucide-react';

interface AddCompetitionFormProps {
  onSubmit: (data: CompetitionFormData) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export interface CompetitionFormData {
  name: string;
  start_date: string;
  location: string;
  type: 'National' | 'International';
  pisteyear: number;
  qual_regional: boolean;
  qual_national: boolean;
  qual_jem: boolean;
  qual_em: boolean;
  qual_wm: boolean;
  qual_piste: boolean;
}

// Convert ISO date (YYYY-MM-DD) to Swiss format (DD.MM.YYYY)
const toSwissFormat = (isoDate: string): string => {
  if (!isoDate) return '';
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
};

// Convert Swiss format (DD.MM.YYYY) to ISO format (YYYY-MM-DD)
const toIsoFormat = (swissDate: string): string => {
  if (!swissDate) return '';
  const parts = swissDate.split('.');
  if (parts.length !== 3) return '';
  const [day, month, year] = parts;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

export const AddCompetitionForm: React.FC<AddCompetitionFormProps> = ({
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const [formData, setFormData] = useState<CompetitionFormData>({
    name: '',
    start_date: new Date().toISOString().split('T')[0],
    location: '',
    type: 'National',
    pisteyear: new Date().getFullYear(),
    qual_regional: false,
    qual_national: false,
    qual_jem: false,
    qual_em: false,
    qual_wm: false,
    qual_piste: false,
  });

  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!formData.name.trim()) {
      setError('Competition name is required');
      return;
    }

    if (!formData.location.trim()) {
      setError('Location is required');
      return;
    }

    if (!formData.start_date) {
      setError('Date is required');
      return;
    }

    try {
      await onSubmit(formData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create competition');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked :
              type === 'number' ? parseInt(value) : value,
    }));
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const swissDate = e.target.value;
    const isoDate = toIsoFormat(swissDate);
    setFormData(prev => ({ ...prev, start_date: isoDate }));
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-blue-600 text-white px-6 py-4 flex justify-between items-center">
          <h3 className="text-lg font-bold">➕ New Competition</h3>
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

          {/* Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Competition Name *
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g., Swiss National Championship"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Location *
              </label>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={handleChange}
                placeholder="e.g., Zurich"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Date * (dd.mm.yyyy)
              </label>
              <input
                type="text"
                placeholder="dd.mm.yyyy"
                value={toSwissFormat(formData.start_date)}
                onChange={handleDateChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Type *
              </label>
              <select
                name="type"
                value={formData.type}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="National">National</option>
                <option value="International">International</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Piste Year *
              </label>
              <input
                type="number"
                name="pisteyear"
                value={formData.pisteyear}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Qualifications */}
          <div className="bg-gray-50 p-4 rounded-lg">
            <label className="block text-sm font-bold text-gray-900 mb-4">
              Qualifications (Checkboxes)
            </label>
            <div className="space-y-3">
              {[
                { key: 'qual_regional', label: '🏆 qual-Regional' },
                { key: 'qual_national', label: '🇨🇭 qual-National' },
                { key: 'qual_jem', label: '🏅 qual-JEM (Junior European)' },
                { key: 'qual_em', label: '🌍 qual-EM (European)' },
                { key: 'qual_wm', label: '🌐 qual-WM (World)' },
                { key: 'qual_piste', label: '🏊 qual-Piste' },
              ].map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    name={key}
                    checked={formData[key as keyof typeof formData] as boolean}
                    onChange={handleChange}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-2 focus:ring-blue-600"
                  />
                  <span className="text-sm text-gray-700">{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Buttons */}
          <div className="flex gap-3 justify-end pt-4 border-t">
            <button
              type="button"
              onClick={onCancel}
              disabled={isLoading}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Creating...' : 'Create Competition'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
