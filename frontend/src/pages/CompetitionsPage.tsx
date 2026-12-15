import React, { useState, useMemo, useEffect } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { Competition, CompetitionResult, Person } from '../types';
import { api } from '../services/api';
import { Plus, Search, Calendar, MapPin, Trophy, Loader } from 'lucide-react';
import { AddCompetitionForm, CompetitionFormData } from '../components/Competitions/AddCompetitionForm';
import { AddCompetitionResultForm, CompetitionResultFormData } from '../components/Competitions/AddCompetitionResultForm';
import { EditCompetitionResultsPanel } from '../components/Competitions/EditCompetitionResultsPanel';

export const CompetitionsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [results, setResults] = useState<CompetitionResult[]>([]);
  const [athletes, setAthletes] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [athleteSearch, setAthleteSearch] = useState('');
  const [showOnlyTop3, setShowOnlyTop3] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showAddResultForm, setShowAddResultForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [compsRes, resultsRes, athletesRes] = await Promise.all([
        api.get('/competitions'),
        api.get('/competition-results'),
        api.get('/people'),
      ]);
      setCompetitions(compsRes.data || []);
      setResults(resultsRes.data || []);
      setAthletes(athletesRes.data || []);
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddCompetition = async (formData: CompetitionFormData) => {
    setIsSubmitting(true);
    try {
      // TODO: Send to backend API
      // const response = await api.post('/competitions', formData);
      // For now, add to local state with mock ID
      const newCompetition: Competition = {
        id: Math.max(...competitions.map(c => c.id), 0) + 1,
        name: formData.name,
        location: formData.location,
        year: new Date(formData.start_date).getFullYear(),
        start_date: formData.start_date,
        pisteyear: formData.pisteyear,
        type: formData.type,
        qual_regional: formData.qual_regional,
        qual_national: formData.qual_national,
        qual_jem: formData.qual_jem,
        qual_em: formData.qual_em,
        qual_wm: formData.qual_wm,
        qual_piste: formData.qual_piste,
        counts_for_piste: formData.qual_piste,
      };

      setCompetitions([...competitions, newCompetition]);
      setShowAddForm(false);
    } catch (err) {
      console.error('Failed to create competition:', err);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddResult = async (formData: CompetitionResultFormData) => {
    setIsSubmitting(true);
    try {
      // TODO: Send to backend API
      // const response = await api.post('/competition-results', formData);
      // For now, add to local state with mock data
      const athlete = athletes.find(a => a.id === formData.athlete_id);
      const newResult: CompetitionResult = {
        id: Math.max(...results.map(r => r.id), 0) + 1,
        athlete_id: formData.athlete_id,
        competition_id: formData.competition_id,
        athlete_name: athlete ? `${athlete.first_name} ${athlete.last_name}` : 'Unknown',
        discipline: formData.discipline,
        kategorie: formData.kategorie,
        prefin: formData.prefin,
        points: formData.points,
        difficulty: formData.difficulty,
        percentage_to_limit: 95.0, // TODO: Calculate from reference table
      };

      setResults([...results, newResult]);
      setShowAddResultForm(false);
    } catch (err) {
      console.error('Failed to create result:', err);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateResult = async (updatedResult: CompetitionResult) => {
    try {
      // TODO: Send to backend API
      // await api.put(`/competition-results/${updatedResult.id}`, updatedResult);

      // For now, update local state
      setResults(results.map(r => r.id === updatedResult.id ? updatedResult : r));
    } catch (err) {
      console.error('Failed to update result:', err);
      throw err;
    }
  };

  const handleDeleteResult = async (resultId: number) => {
    try {
      // TODO: Send to backend API
      // await api.delete(`/competition-results/${resultId}`);

      // For now, update local state
      setResults(results.filter(r => r.id !== resultId));
    } catch (err) {
      console.error('Failed to delete result:', err);
      throw err;
    }
  };

  const pisteYears = Array.from(new Set(competitions.map(c => c.pisteyear))).sort((a, b) => b - a);

  const getTop3PerAthlete = (athleteId: number, pisteyear: number) => {
    const resultsInYear = results.filter(r => {
      const comp = competitions.find(c => c.id === r.competition_id);
      return r.athlete_id === athleteId && comp?.pisteyear === pisteyear && comp?.counts_for_piste;
    });
    return resultsInYear.sort((a, b) => b.percentage_to_limit - a.percentage_to_limit).slice(0, 3).map(r => r.id);
  };

  // displayResults MUST be defined before filteredComps
  const displayResults = useMemo(() => {
    let filtered = results;

    if (athleteSearch) {
      filtered = filtered.filter(r => r.athlete_name.toLowerCase().includes(athleteSearch.toLowerCase()));
    }

    // Top3 filter: only works with a specific year selected
    if (showOnlyTop3 && selectedYear) {
      const top3Ids = new Set<number>();
      const athleteIds = Array.from(new Set(filtered.map(r => r.athlete_id)));
      athleteIds.forEach(id => {
        getTop3PerAthlete(id, selectedYear).forEach(rid => top3Ids.add(rid));
      });
      filtered = filtered.filter(r => top3Ids.has(r.id));
    }

    return filtered;
  }, [results, athleteSearch, showOnlyTop3, selectedYear, competitions]);

  const filteredComps = useMemo(() => {
    let filtered = competitions.filter(comp => {
      const yearMatch = !selectedYear || comp.pisteyear === selectedYear;
      const searchMatch = comp.name.toLowerCase().includes(searchTerm.toLowerCase());
      return yearMatch && searchMatch;
    });

    // If Top3 filter is active, only show competitions that have at least 1 top3 result
    if (showOnlyTop3) {
      const top3CompIds = new Set<number>();
      displayResults.forEach(r => {
        top3CompIds.add(r.competition_id);
      });
      filtered = filtered.filter(comp => top3CompIds.has(comp.id));
    }

    return filtered;
  }, [selectedYear, searchTerm, competitions, showOnlyTop3, displayResults]);

  if (isLoading) {
    return (
      <MainLayout>
        <div className="text-center py-12">
          <Loader className="animate-spin mx-auto mb-4" size={32} />
          <p>Loading...</p>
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

      {showAddResultForm && (
        <AddCompetitionResultForm
          competitions={competitions}
          athletes={athletes}
          onSubmit={handleAddResult}
          onCancel={() => setShowAddResultForm(false)}
          isLoading={isSubmitting}
        />
      )}

      <MainLayout>
      <div className="mb-8">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-3xl font-bold text-gray-900">🏆 Competitions</h2>
          {hasRole('admin', 'federation') && (
            <div className="flex gap-2">
              <button onClick={() => setShowAddForm(true)} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
                <Plus size={20} />
                Add Competition
              </button>
              <button onClick={() => setShowAddResultForm(true)} className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">
                <Plus size={20} />
                Add Results
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Year</label>
            <div className="flex gap-2 flex-wrap">
              <button onClick={() => setSelectedYear(null)} className={`px-3 py-2 rounded text-sm ${!selectedYear ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>All</button>
              {pisteYears.map(year => (
                <button key={year} onClick={() => setSelectedYear(year)} className={`px-3 py-2 rounded text-sm ${selectedYear === year ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>{year}</button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Search Competition</label>
            <input type="text" placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full px-3 py-2 border rounded-md" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Search Athlete</label>
            <input type="text" placeholder="Name..." value={athleteSearch} onChange={(e) => setAthleteSearch(e.target.value)} className="w-full px-3 py-2 border rounded-md" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">&nbsp;</label>
            <button onClick={() => setShowOnlyTop3(!showOnlyTop3)} className={`w-full px-3 py-2 rounded font-medium ${showOnlyTop3 ? 'bg-yellow-500 text-white' : 'bg-gray-200'}`}>
              {showOnlyTop3 ? '🏆 Top3 Only' : 'All Results'}
            </button>
          </div>
        </div>
      </div>

      {/* Top3 Warning */}
      {showOnlyTop3 && !selectedYear && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mb-6">
          <div className="flex">
            <div className="text-yellow-700">
              <p className="font-medium">💡 Top3 Filter requires a year selection</p>
              <p className="text-sm">Please select a specific year (2026, 2027, etc.) to see Top3 results</p>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-6">
        {filteredComps.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 rounded-lg">
            <p className="text-gray-600">No competitions found</p>
          </div>
        ) : (
          filteredComps.map(comp => {
            const compResults = displayResults.filter(r => r.competition_id === comp.id);
            return (
              <div key={comp.id} className="bg-white rounded-lg shadow p-6">
                <h3 className="text-lg font-bold mb-2">{comp.name}</h3>
                <div className="flex gap-4 text-sm text-gray-600 mb-4">
                  <span><Calendar size={14} className="inline" /> {new Date(comp.start_date).toLocaleDateString()}</span>
                  <span><MapPin size={14} className="inline" /> {comp.location}</span>
                  <span className={`px-2 py-1 rounded text-xs ${comp.counts_for_piste ? 'bg-green-100 text-green-800' : 'bg-gray-100'}`}>
                    {comp.counts_for_piste ? '✓ Piste' : '○ Demo'}
                  </span>
                </div>

                {compResults.length > 0 ? (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b">
                      <tr>
                        <th className="px-4 py-2 text-left">Athlete</th>
                        <th className="px-4 py-2 text-left">Discipline</th>
                        <th className="px-4 py-2 text-left">Category</th>
                        <th className="px-4 py-2 text-left">PreFin</th>
                        <th className="px-4 py-2 text-right">Points</th>
                        <th className="px-4 py-2 text-right">% JEM</th>
                      </tr>
                    </thead>
                    <tbody>
                      {compResults.map(r => (
                        <tr key={r.id} className={showOnlyTop3 ? 'bg-yellow-50' : ''}>
                          <td className="px-4 py-3">{r.athlete_name}</td>
                          <td className="px-4 py-3 text-sm">{r.discipline}</td>
                          <td className="px-4 py-3 text-sm">{r.kategorie}</td>
                          <td className="px-4 py-3 text-sm">{r.prefin}</td>
                          <td className="px-4 py-3 text-right font-semibold">{r.points}</td>
                          <td className="px-4 py-3 text-right"><span className="font-bold">{r.percentage_to_limit.toFixed(1)}%</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-gray-600 text-sm">No results {athleteSearch ? 'for this athlete' : ''}</p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Edit Results Panel (Admin Only) */}
      {hasRole('admin') && (
        <EditCompetitionResultsPanel
          competitions={competitions}
          results={results}
          athletes={athletes}
          onUpdateResult={handleUpdateResult}
          onDeleteResult={handleDeleteResult}
          isLoading={isSubmitting}
        />
      )}
    </MainLayout>
    </>
  );
};
