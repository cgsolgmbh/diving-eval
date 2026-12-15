import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Person } from '../../types';

interface AddSporttestFormProps {
  athletes: Person[];
  onSubmit: (data: SporttestFormData) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export interface SporttestFormData {
  athlete_id: number;
  test_name: string; // e.g., "Winter Sporttest 2026", "Spring Training Test"
  pisteyear: number; // e.g., 2026, 2027
  test_date: string;
  bodysize: number; // CM
  upper_body_size: number; // CM
  jump_height: number; // CM (2 decimals)
  c102: number; // 0-5 (1 decimal) - Punkte
  c202: number; // 0-5 (1 decimal) - Punkte
  c302: number; // 0-5 (1 decimal) - Punkte
  c402: number; // 0-5 (1 decimal) - Punkte
  abs_wallbar: number; // Anzahl
  shoulder_level: number; // 0-5 (Punkte)
  shoulder_ext: number; // 0-5 (Punkte)
  pike_position: number; // CM
  split: number; // 0-5 (Punkte)
  handstand: number; // seconds
  pullup: number; // Anzahl
  global_core: number; // seconds
}

export const AddSporttestForm: React.FC<AddSporttestFormProps> = ({
  athletes,
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const [formData, setFormData] = useState<SporttestFormData>({
    athlete_id: athletes.length > 0 ? athletes[0].id : 0,
    test_name: `Pistetest ${new Date().getFullYear()}`,
    pisteyear: new Date().getFullYear(),
    test_date: new Date().toISOString().split('T')[0],
    bodysize: 0,
    upper_body_size: 0,
    jump_height: 0,
    c102: 0,
    c202: 0,
    c302: 0,
    c402: 0,
    abs_wallbar: 0,
    shoulder_level: 0,
    shoulder_ext: 0,
    pike_position: 0,
    split: 0,
    handstand: 0,
    pullup: 0,
    global_core: 0,
  });

  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!formData.athlete_id) {
      setError('Athlete is required');
      return;
    }

    if (!formData.test_name.trim()) {
      setError('Test name is required');
      return;
    }

    if (!formData.test_date) {
      setError('Test date is required');
      return;
    }

    try {
      await onSubmit(formData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create sporttest result');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;

    setFormData(prev => {
      const updated = {
        ...prev,
        [name]: value === '' ? (name === 'pisteyear' ? new Date().getFullYear() : 0) :
                name === 'pisteyear' ? parseInt(value) : parseFloat(value),
      };

      // Auto-fill test_name when pisteyear changes: "Pistetest 2027"
      if (name === 'pisteyear' && updated.pisteyear) {
        updated.test_name = `Pistetest ${updated.pisteyear}`;
      }

      return updated;
    });
  };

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

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const swissDate = e.target.value;
    const isoDate = toIsoFormat(swissDate);
    setFormData(prev => ({
      ...prev,
      test_date: isoDate,
    }));
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-purple-600 text-white px-6 py-4 flex justify-between items-center">
          <h3 className="text-lg font-bold">➕ Add Sporttest Result</h3>
          <button onClick={onCancel} className="hover:bg-purple-700 p-1 rounded">
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}

          {/* Athlete, Name, PisteYear & Date */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Athlete *
              </label>
              <select
                name="athlete_id"
                value={formData.athlete_id}
                onChange={handleChange}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-600"
              >
                <option value="">-- Select Athlete --</option>
                {athletes.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.first_name} {a.last_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Test Name * (e.g., "Winter Sporttest 2026")
              </label>
              <input
                type="text"
                name="test_name"
                value={formData.test_name}
                onChange={handleChange}
                placeholder="e.g., Winter Sporttest 2026"
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Piste Year *
              </label>
              <select
                name="pisteyear"
                value={formData.pisteyear}
                onChange={handleChange}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-600"
              >
                <option value="">-- Select Year --</option>
                {[2024, 2025, 2026, 2027, 2028].map(year => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Test Date * (dd.mm.yyyy)
              </label>
              <input
                type="text"
                placeholder="dd.mm.yyyy"
                value={toSwissFormat(formData.test_date)}
                onChange={handleDateChange}
                className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>
          </div>

          {/* Physical Measurements */}
          <div>
            <h4 className="text-sm font-bold text-gray-900 mb-3 bg-purple-100 px-3 py-2 rounded">
              📏 Physical Measurements
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  BodySize (CM)
                </label>
                <input
                  type="number"
                  name="bodysize"
                  value={formData.bodysize || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Upper Body Size (CM)
                </label>
                <input
                  type="number"
                  name="upper_body_size"
                  value={formData.upper_body_size || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Jump Height (CM) [2 decimals]
                </label>
                <input
                  type="number"
                  name="jump_height"
                  step="0.01"
                  value={formData.jump_height || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Pike Position (CM)
                </label>
                <input
                  type="number"
                  name="pike_position"
                  value={formData.pike_position || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
            </div>
          </div>

          {/* Diving Notes (Points - 1 decimal each) */}
          <div>
            <h4 className="text-sm font-bold text-gray-900 mb-3 bg-purple-100 px-3 py-2 rounded">
              🎯 Diving Notes (Points: 0-5, 1 decimal)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[
                { key: 'c102', label: '102c' },
                { key: 'c202', label: '202c' },
                { key: 'c302', label: '302c' },
                { key: 'c402', label: '402c' },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    {label}
                  </label>
                  <input
                    type="number"
                    name={key}
                    step="0.1"
                    min="0"
                    max="5"
                    value={formData[key as keyof SporttestFormData] || ''}
                    onChange={handleChange}
                    className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Strength & Flexibility (Points - no decimals) */}
          <div>
            <h4 className="text-sm font-bold text-gray-900 mb-3 bg-purple-100 px-3 py-2 rounded">
              💪 Strength & Flexibility (Points: 0-5)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Shoulder Level
                </label>
                <input
                  type="number"
                  name="shoulder_level"
                  min="0"
                  max="5"
                  value={formData.shoulder_level || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Shoulder Ext
                </label>
                <input
                  type="number"
                  name="shoulder_ext"
                  min="0"
                  max="5"
                  value={formData.shoulder_ext || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Split
                </label>
                <input
                  type="number"
                  name="split"
                  min="0"
                  max="5"
                  value={formData.split || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
            </div>
          </div>

          {/* Endurance & Performance */}
          <div>
            <h4 className="text-sm font-bold text-gray-900 mb-3 bg-purple-100 px-3 py-2 rounded">
              ⚡ Endurance & Performance
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  ABS Wallbar (Anzahl)
                </label>
                <input
                  type="number"
                  name="abs_wallbar"
                  value={formData.abs_wallbar || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Handstand (seconds)
                </label>
                <input
                  type="number"
                  name="handstand"
                  value={formData.handstand || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  PullUp (Anzahl)
                </label>
                <input
                  type="number"
                  name="pullup"
                  value={formData.pullup || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Global Core (seconds)
                </label>
                <input
                  type="number"
                  name="global_core"
                  value={formData.global_core || ''}
                  onChange={handleChange}
                  className="w-full px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex gap-3 justify-end pt-4 border-t">
            <button
              type="button"
              onClick={onCancel}
              disabled={isLoading}
              className="px-4 py-2 text-gray-700 border rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Saving...' : 'Save Sporttest'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
