import React, { useState, useMemo, useEffect } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { Competition, CompetitionResult } from '../types';
import { api } from '../services/api';
import { formatSwissDate } from '../utils/date';
import { Plus, Calendar, Trophy, Loader, Pencil, Trash2, X } from 'lucide-react';
import { AddCompetitionForm, CompetitionFormData } from '../components/Competitions/AddCompetitionForm';

interface ListResponse<T> {
  status: string;
  count: number;
  data: T[];
}

const errorText = (err: any, fallback: string) => err?.response?.data?.detail || err?.message || fallback;

const pct = (value?: number | null) => (value == null ? '-' : `${value.toFixed(1)}%`);

export const CompetitionsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [results, setResults] = useState<CompetitionResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [athleteSearch, setAthleteSearch] = useState('');
  const [showOnlyTop3, setShowOnlyTop3] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingCompetition, setEditingCompetition] = useState<Competition | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    setError('');
    try {
      const [compsRes, resultsRes] = await Promise.all([
        api.get<ListResponse<Competition>>('/competitions'),
        api.get<ListResponse<CompetitionResult>>('/competition-results'),
      ]);
      const comps = compsRes.data || [];
      setCompetitions(comps);
      setResults(resultsRes.data || []);
      // Default to the most recent piste year so the page stays fast and relevant
      if (selectedYear === null && comps.length > 0) {
        setSelectedYear(Math.max(...comps.map(c => c.pisteyear || 0)));
      }
    } catch (err: any) {
      console.error('Failed to load data:', err);
      setError(errorText(err, 'Could not load competitions'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddCompetition = async (formData: CompetitionFormData) => {
    setIsSubmitting(true);
    try {
      const res = await api.post<{ data: Competition }>('/competitions', formData);
      setCompetitions(prev => [res.data, ...prev]);
      setShowAddForm(false);
      setSelectedYear(res.data.pisteyear);
    } catch (err: any) {
      throw new Error(errorText(err, 'Failed to create competition'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditCompetition = async (formData: CompetitionFormData) => {
    if (!editingCompetition) return;
    setIsSubmitting(true);
    try {
      const res = await api.put<{ data: Competition }>(`/competitions/${editingCompetition.id}`, formData);
      setCompetitions(prev => prev.map(c => (c.id === res.data.id ? res.data : c)));
      // Results are linked by name – reflect a rename locally
      if (editingCompetition.name !== res.data.name) {
        setResults(prev => prev.map(r => (r.competition_id === res.data.id ? { ...r, competition_name: res.data.name } : r)));
      }
      setEditingCompetition(null);
    } catch (err: any) {
      throw new Error(errorText(err, 'Failed to update competition'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCompetition = async (comp: Competition) => {
    const linked = results.filter(r => r.competition_id === comp.id).length;
    if (linked > 0) {
      setError(`Cannot delete "${comp.name}": ${linked} result(s) are linked to it.`);
      return;
    }
    if (!confirm(`Delete competition "${comp.name}" (${formatSwissDate(comp.start_date)})?`)) return;
    setError('');
    try {
      await api.delete(`/competitions/${comp.id}`);
      setCompetitions(prev => prev.filter(c => c.id !== comp.id));
    } catch (err: any) {
      setError(errorText(err, 'Failed to delete competition'));
    }
  };

  const pisteYears = useMemo(
    () => Array.from(new Set(competitions.map(c => c.pisteyear).filter(Boolean))).sort((a, b) => b - a),
    [competitions]
  );

  const competitionById = useMemo(() => new Map(competitions.map(c => [c.id, c])), [competitions]);

  // Top3 per athlete (by name, since some results belong to athletes no longer in the athletes table)
  const top3ResultIds = useMemo(() => {
    if (!showOnlyTop3 || !selectedYear) return null;
    const perAthlete = new Map<string, CompetitionResult[]>();
    results.forEach(r => {
      const comp = r.competition_id != null ? competitionById.get(r.competition_id) : undefined;
      if (!comp || comp.pisteyear !== selectedYear || !comp.counts_for_piste) return;
      const key = r.athlete_name.toLowerCase();
      if (!perAthlete.has(key)) perAthlete.set(key, []);
      perAthlete.get(key)!.push(r);
    });
    const ids = new Set<number>();
    perAthlete.forEach(list => {
      list
        .sort((a, b) => b.percentage_to_limit - a.percentage_to_limit)
        .slice(0, 3)
        .forEach(r => ids.add(r.id));
    });
    return ids;
  }, [results, competitionById, showOnlyTop3, selectedYear]);

  const displayResults = useMemo(() => {
    let filtered = results;
    if (athleteSearch) {
      const term = athleteSearch.toLowerCase();
      filtered = filtered.filter(r => r.athlete_name.toLowerCase().includes(term));
    }
    if (top3ResultIds) {
      filtered = filtered.filter(r => top3ResultIds.has(r.id));
    }
    return filtered;
  }, [results, athleteSearch, top3ResultIds]);

  const resultsByCompetition = useMemo(() => {
    const map = new Map<number, CompetitionResult[]>();
    displayResults.forEach(r => {
      if (r.competition_id == null) return;
      if (!map.has(r.competition_id)) map.set(r.competition_id, []);
      map.get(r.competition_id)!.push(r);
    });
    return map;
  }, [displayResults]);

  const filteredComps = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return competitions.filter(comp => {
      if (selectedYear && comp.pisteyear !== selectedYear) return false;
      if (term && !comp.name.toLowerCase().includes(term)) return false;
      // With an athlete search or Top3 active, only show competitions that still have results
      if ((athleteSearch || showOnlyTop3) && !(resultsByCompetition.get(comp.id)?.length)) return false;
      return true;
    });
  }, [competitions, selectedYear, searchTerm, athleteSearch, showOnlyTop3, resultsByCompetition]);

  if (isLoading) {
    return (
      <MainLayout>
        <div className="text-center py-12">
          <Loader className="animate-spin mx-auto mb-4" size={32} />
          <p>Loading competitions...</p>
        </div>
      </MainLayout>
    );
  }

  return (
    <>
      {showAddForm && (
        <AddCompetitionForm
          onSubmit={handleAddCompetition}
          onCancel={() => setShowAddForm(false)}
          isLoading={isSubmitting}
        />
      )}

      {editingCompetition && (
        <AddCompetitionForm
          competition={editingCompetition}
          onSubmit={handleEditCompetition}
          onCancel={() => setEditingCompetition(null)}
          isLoading={isSubmitting}
        />
      )}

      <MainLayout>
        <div className="mb-8">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-3xl font-bold text-gray-900">🏆 Competitions</h2>
              <p className="text-gray-600 mt-1">{competitions.length} competitions, {results.length} results</p>
            </div>
            {isAdmin && (
              <button onClick={() => setShowAddForm(true)} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
                <Plus size={20} />
                New Competition
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Piste year</label>
              <div className="flex gap-2 flex-wrap">
                <button onClick={() => setSelectedYear(null)} className={`px-3 py-2 rounded text-sm ${!selectedYear ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>All</button>
                {pisteYears.map(year => (
                  <button key={year} onClick={() => setSelectedYear(year)} className={`px-3 py-2 rounded text-sm ${selectedYear === year ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>{year}</button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Search competition</label>
              <input type="text" placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full px-3 py-2 border rounded-md" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Search athlete</label>
              <input type="text" placeholder="Name..." value={athleteSearch} onChange={(e) => setAthleteSearch(e.target.value)} className="w-full px-3 py-2 border rounded-md" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">&nbsp;</label>
              <button onClick={() => setShowOnlyTop3(!showOnlyTop3)} className={`w-full px-3 py-2 rounded font-medium ${showOnlyTop3 ? 'bg-yellow-500 text-white' : 'bg-gray-200'}`}>
                {showOnlyTop3 ? '🏆 Top3 only' : 'All results'}
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6 flex justify-between items-center">
            <span>{error}</span>
            <button onClick={() => setError('')} className="text-red-700 hover:text-red-900"><X size={16} /></button>
          </div>
        )}

        {showOnlyTop3 && !selectedYear && (
          <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-6 text-yellow-700">
            <p className="font-medium">💡 The Top3 filter needs a piste year</p>
            <p className="text-sm">Select a year above to see each athlete's best three results of competitions that count for Piste.</p>
          </div>
        )}

        <div className="space-y-6">
          {filteredComps.length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-lg">
              <p className="text-gray-600">No competitions found</p>
            </div>
          ) : (
            filteredComps.map(comp => {
              const compResults = resultsByCompetition.get(comp.id) || [];
              const totalResults = results.filter(r => r.competition_id === comp.id).length;
              return (
                <div key={comp.id} className="bg-white rounded-lg shadow p-6">
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <h3 className="text-lg font-bold mb-2">{comp.name}</h3>
                      <div className="flex flex-wrap gap-3 text-sm text-gray-600 mb-4 items-center">
                        <span><Calendar size={14} className="inline mr-1" />{formatSwissDate(comp.start_date)}</span>
                        <span className="px-2 py-1 rounded text-xs bg-blue-100 text-blue-800">{comp.type || '-'}</span>
                        <span className="px-2 py-1 rounded text-xs bg-gray-100 text-gray-700">Piste year {comp.pisteyear}</span>
                        <span className={`px-2 py-1 rounded text-xs ${comp.counts_for_piste ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'}`}>
                          {comp.counts_for_piste ? '✓ counts for Piste' : '○ not for Piste'}
                        </span>
                        {comp.qual_regional && <span className="px-2 py-1 rounded text-xs bg-gray-100">Regional</span>}
                        {comp.qual_national && <span className="px-2 py-1 rounded text-xs bg-gray-100">National</span>}
                        {comp.qual_jem && <span className="px-2 py-1 rounded text-xs bg-gray-100">JEM</span>}
                        {comp.qual_em && <span className="px-2 py-1 rounded text-xs bg-gray-100">EM</span>}
                        {comp.qual_wm && <span className="px-2 py-1 rounded text-xs bg-gray-100">WM</span>}
                        <span className="text-gray-400"><Trophy size={14} className="inline mr-1" />{totalResults} results</span>
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex gap-1 shrink-0">
                        <button onClick={() => setEditingCompetition(comp)} title="Edit competition" className="p-2 rounded hover:bg-blue-100 text-blue-600">
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => handleDeleteCompetition(comp)}
                          title={totalResults > 0 ? 'Cannot delete: results are linked' : 'Delete competition'}
                          disabled={totalResults > 0}
                          className="p-2 rounded hover:bg-red-100 text-red-600 disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </div>

                  {compResults.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b">
                          <tr>
                            <th className="px-3 py-2 text-left">Athlete</th>
                            <th className="px-3 py-2 text-left">Discipline</th>
                            <th className="px-3 py-2 text-left">Category</th>
                            <th className="px-3 py-2 text-left">Round</th>
                            <th className="px-3 py-2 text-right">Points</th>
                            <th className="px-3 py-2 text-right">Ø / dive</th>
                            <th className="px-3 py-2 text-right">% JEM</th>
                            <th className="px-3 py-2 text-right">% EM</th>
                            <th className="px-3 py-2 text-right">% WM</th>
                          </tr>
                        </thead>
                        <tbody>
                          {compResults.map(r => (
                            <tr key={r.id} className={`border-b last:border-0 ${top3ResultIds ? 'bg-yellow-50' : 'hover:bg-gray-50'}`}>
                              <td className="px-3 py-2 font-medium">
                                {r.athlete_name}
                                {r.athlete_id == null && <span className="ml-1 text-xs text-gray-400" title="Athlete no longer in the athletes table">(no athlete record)</span>}
                              </td>
                              <td className="px-3 py-2">{r.discipline}</td>
                              <td className="px-3 py-2">{r.kategorie}</td>
                              <td className="px-3 py-2">{r.prefin}</td>
                              <td className="px-3 py-2 text-right font-semibold">{r.points != null ? r.points.toFixed(2) : '-'}</td>
                              <td className="px-3 py-2 text-right text-gray-600">{r.average_points != null ? r.average_points.toFixed(2) : '-'}</td>
                              <td className={`px-3 py-2 text-right ${r.jem === 'yes' ? 'font-bold text-green-700' : ''}`}>{pct(r.jem_pct)}</td>
                              <td className={`px-3 py-2 text-right ${r.em === 'yes' ? 'font-bold text-green-700' : ''}`}>{pct(r.em_pct)}</td>
                              <td className={`px-3 py-2 text-right ${r.wm === 'yes' ? 'font-bold text-green-700' : ''}`}>{pct(r.wm_pct)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-gray-500 text-sm">No results{athleteSearch ? ' for this athlete' : ''}</p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </MainLayout>
    </>
  );
};
