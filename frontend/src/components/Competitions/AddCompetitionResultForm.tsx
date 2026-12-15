import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { Competition, Person } from '../../types';

interface AddCompetitionResultFormProps {
  competitions: Competition[];
  athletes: Person[];
  onSubmit: (data: CompetitionResultFormData) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export interface CompetitionResultFormData {
  competition_id: number;
  athlete_id: number;
  discipline: string;
  kategorie: string;
  prefin: string;
  points: number;
  difficulty?: number;
}

const DISCIPLINES = [
  '1m',
  '3m',
  'Platform',
  '1m Synchro',
  '3m Synchro',
  'Platform Synchro',
  '1m Synchro Mixed',
  '3m Synchro Mixed',
  'Platform Synchro Mixed',
  'High Diving',
  'High Diving 20m',
  'High Diving 27m',
];

const CATEGORIES = [
  'Jugend A',
  'Jugend B',
  'Jugend C',
  'Jugend D',
  'Elite',
];

const PREFIN_OPTIONS = [
  { value: 'Vorkampf', label: 'Vorkampf (Qualification)' },
  { value: '1/2 Finale', label: '1/2 Finale (Semi-Final)' },
  { value: 'Finale', label: 'Finale (Final)' },
  { value: 'FinalOnly', label: 'FinalOnly (Direct Final)' },
];

export const AddCompetitionResultForm: React.FC<AddCompetitionResultFormProps> = ({
  competitions,
  athletes,
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const [formData, setFormData] = useState<CompetitionResultFormData>({
    competition_id: competitions.length > 0 ? competitions[0].id : 0,
    athlete_id: athletes.length > 0 ? athletes[0].id : 0,
    discipline: DISCIPLINES[0],
    kategorie: 'Elite',
    prefin: 'Vorkampf',
    points: 0,
    difficulty: undefined,
  });

  const [error, setError] = useState('');
  const [selectedAthlete, setSelectedAthlete] = useState<Person | null>(
    athletes.length > 0 ? athletes[0] : null
  );

  useEffect(() => {
    // Update selected athlete when athlete_id changes
    const athlete = athletes.find(a => a.id === formData.athlete_id);
    setSelectedAthlete(athlete || null);
  }, [formData.athlete_id, athletes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!formData.competition_id) {
      setError('Competition is required');
      return;
    }

    if (!formData.athlete_id) {
      setError('Athlete is required');
      return;
    }

    if (!formData.points || formData.points < 0) {
      setError('Points must be a positive number');
      return;
    }

    try {
      await onSubmit(formData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create result');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'points' || name === 'difficulty' ? parseFloat(value) || 0 : value,
    }));
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-green-600 text-white px-6 py-4 flex justify-between items-center">
          <h3 className="text-lg font-bold">➕ Add Competition Result</h3>
          <button onClick={onCancel} className="hover:bg-green-700 p-1 rounded">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}

          {/* Basic Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Competition *
              </label>
              <select
                name="competition_id"
                value={formData.competition_id}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
              >
                <option value="">-- Select Competition --</option>
                {competitions.map(comp => (
                  <option key={comp.id} value={comp.id}>
                    {comp.name} ({new Date(comp.start_date).getFullYear()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Athlete *
              </label>
              <select
                name="athlete_id"
                value={formData.athlete_id}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
              >
                <option value="">-- Select Athlete --</option>
                {athletes.map(athlete => (
                  <option key={athlete.id} value={athlete.id}>
                    {athlete.first_name} {athlete.last_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Discipline *
              </label>
              <select
                name="discipline"
                value={formData.discipline}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
              >
                {DISCIPLINES.map(disc => (
                  <option key={disc} value={disc}>
                    {disc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Category *
              </label>
              <select
                name="kategorie"
                value={formData.kategorie}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
              >
                {CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                PreFin *
              </label>
              <select
                name="prefin"
                value={formData.prefin}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
              >
                {PREFIN_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Points & Difficulty */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Points (Punkte) *
              </label>
              <input
                type="number"
                name="points"
                value={formData.points}
                onChange={handleChange}
                step="0.01"
                min="0"
                placeholder="e.g., 425.50"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
              />
              <p className="text-xs text-gray-500 mt-1">Format: 2 decimal places</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Difficulty (optional)
              </label>
              <input
                type="number"
                name="difficulty"
                value={formData.difficulty || ''}
                onChange={handleChange}
                step="0.1"
                min="0"
                placeholder="e.g., 3.5"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
              />
            </div>
          </div>

          {/* Info Box */}
          <div className="bg-gray-50 p-4 rounded-lg">
            <p className="text-xs text-gray-600">
              💡 <strong>Note:</strong> One athlete can have multiple results per competition (different disciplines).
              Each result is saved separately.
            </p>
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
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Saving...' : 'Save Result'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
