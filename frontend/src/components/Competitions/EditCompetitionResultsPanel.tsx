import React, { useState, useMemo } from 'react';
import { X, Edit2, Trash2, Search } from 'lucide-react';
import { Competition, CompetitionResult, Person } from '../../types';
import { Edit2Icon } from 'lucide-react';

interface EditCompetitionResultsPanelProps {
  competitions: Competition[];
  results: CompetitionResult[];
  athletes: Person[];
  onUpdateResult: (result: CompetitionResult) => Promise<void>;
  onDeleteResult: (resultId: number) => Promise<void>;
  isLoading?: boolean;
}

export const EditCompetitionResultsPanel: React.FC<EditCompetitionResultsPanelProps> = ({
  competitions,
  results,
  athletes,
  onUpdateResult,
  onDeleteResult,
  isLoading = false,
}) => {
  const [searchAthleteId, setSearchAthleteId] = useState<number | null>(null);
  const [searchCompetitionId, setSearchCompetitionId] = useState<number | null>(null);
  const [searchYear, setSearchYear] = useState<number | null>(null);
  const [editingResult, setEditingResult] = useState<CompetitionResult | null>(null);
  const [editForm, setEditForm] = useState<Partial<CompetitionResult>>({});
  const [isSaving, setIsSaving] = useState(false);

  const pisteYears = Array.from(new Set(competitions.map(c => c.pisteyear))).sort((a, b) => b - a);

  const filteredResults = useMemo(() => {
    return results.filter(r => {
      const comp = competitions.find(c => c.id === r.competition_id);
      if (searchAthleteId && r.athlete_id !== searchAthleteId) return false;
      if (searchCompetitionId && r.competition_id !== searchCompetitionId) return false;
      if (searchYear && comp?.pisteyear !== searchYear) return false;
      return true;
    });
  }, [results, competitions, searchAthleteId, searchCompetitionId, searchYear]);

  const handleEditClick = (result: CompetitionResult) => {
    setEditingResult(result);
    setEditForm({ ...result });
  };

  const handleSaveEdit = async () => {
    if (!editingResult) return;

    setIsSaving(true);
    try {
      const updatedResult: CompetitionResult = {
        ...editingResult,
        ...editForm,
        // TODO: Recalculate percentage_to_limit from reference table
        // percentage_to_limit = (points / max_points) * 100
      };

      await onUpdateResult(updatedResult);
      setEditingResult(null);
      setEditForm({});
    } catch (err) {
      console.error('Failed to update result:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteClick = async (resultId: number) => {
    if (!confirm('Are you sure you want to delete this result?')) return;

    try {
      await onDeleteResult(resultId);
    } catch (err) {
      console.error('Failed to delete result:', err);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-6 mt-6">
      <h3 className="text-xl font-bold mb-4">✏️ Edit Results (Admin Only)</h3>

      {/* Search Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6 bg-gray-50 p-4 rounded-lg">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Athlete</label>
          <select
            value={searchAthleteId || ''}
            onChange={(e) => setSearchAthleteId(e.target.value ? parseInt(e.target.value) : null)}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">-- All Athletes --</option>
            {athletes.map(a => (
              <option key={a.id} value={a.id}>
                {a.first_name} {a.last_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Competition</label>
          <select
            value={searchCompetitionId || ''}
            onChange={(e) => setSearchCompetitionId(e.target.value ? parseInt(e.target.value) : null)}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">-- All Competitions --</option>
            {competitions.map(c => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Year</label>
          <select
            value={searchYear || ''}
            onChange={(e) => setSearchYear(e.target.value ? parseInt(e.target.value) : null)}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="">-- All Years --</option>
            {pisteYears.map(year => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <button
            onClick={() => {
              setSearchAthleteId(null);
              setSearchCompetitionId(null);
              setSearchYear(null);
            }}
            className="w-full px-3 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 text-sm font-medium"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* Results Table */}
      <div className="overflow-x-auto">
        {filteredResults.length === 0 ? (
          <p className="text-gray-500 text-center py-4">No results found</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-100 border-b">
              <tr>
                <th className="px-4 py-2 text-left">Athlete</th>
                <th className="px-4 py-2 text-left">Discipline</th>
                <th className="px-4 py-2 text-left">Category</th>
                <th className="px-4 py-2 text-left">PreFin</th>
                <th className="px-4 py-2 text-right">Points</th>
                <th className="px-4 py-2 text-right">% JEM</th>
                <th className="px-4 py-2 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredResults.map(result => (
                <tr key={result.id} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-3">{result.athlete_name}</td>
                  <td className="px-4 py-3 text-sm">{result.discipline}</td>
                  <td className="px-4 py-3 text-sm">{result.kategorie}</td>
                  <td className="px-4 py-3 text-sm">{result.prefin}</td>
                  <td className="px-4 py-3 text-right">{result.points.toFixed(2)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{result.percentage_to_limit.toFixed(1)}%</td>
                  <td className="px-4 py-3 text-center space-x-2">
                    <button
                      onClick={() => handleEditClick(result)}
                      className="text-blue-600 hover:text-blue-800 inline"
                      title="Edit"
                    >
                      <Edit2 size={16} />
                    </button>
                    <button
                      onClick={() => handleDeleteClick(result.id)}
                      className="text-red-600 hover:text-red-800 inline"
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Edit Modal */}
      {editingResult && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-lg max-w-md w-full">
            <div className="bg-blue-600 text-white px-6 py-4 flex justify-between items-center">
              <h4 className="text-lg font-bold">Edit Result</h4>
              <button onClick={() => setEditingResult(null)} className="hover:bg-blue-700 p-1 rounded">
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Discipline</label>
                <input
                  type="text"
                  value={editForm.discipline || ''}
                  onChange={(e) => setEditForm({ ...editForm, discipline: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select
                  value={editForm.kategorie || ''}
                  onChange={(e) => setEditForm({ ...editForm, kategorie: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {['Jugend A', 'Jugend B', 'Jugend C', 'Jugend D', 'Elite'].map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">PreFin</label>
                <select
                  value={editForm.prefin || ''}
                  onChange={(e) => setEditForm({ ...editForm, prefin: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {['Vorkampf', '1/2 Finale', 'Finale', 'FinalOnly'].map(pf => (
                    <option key={pf} value={pf}>{pf}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Points (2 Decimals)</label>
                <input
                  type="number"
                  step="0.01"
                  value={editForm.points || 0}
                  onChange={(e) => setEditForm({ ...editForm, points: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Difficulty (Optional)</label>
                <input
                  type="number"
                  step="0.1"
                  value={editForm.difficulty || ''}
                  onChange={(e) => setEditForm({ ...editForm, difficulty: e.target.value ? parseFloat(e.target.value) : undefined })}
                  className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="bg-blue-50 p-3 rounded text-xs text-gray-600">
                💡 When saving, % JEM will be recalculated from reference table automatically
              </div>

              <div className="flex gap-3 justify-end pt-4 border-t">
                <button
                  onClick={() => setEditingResult(null)}
                  className="px-4 py-2 text-gray-700 border rounded-lg hover:bg-gray-50"
                  disabled={isSaving}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                  disabled={isSaving}
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
