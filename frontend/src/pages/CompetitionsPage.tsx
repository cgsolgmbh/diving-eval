/**
 * Competitions Page
 */

import React, { useState, useEffect } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { Plus, Loader, Users, Calendar } from 'lucide-react';

interface Competition {
  id: number;
  name: string;
  year: number;
  location: string;
  start_date: string;
  status?: 'upcoming' | 'ongoing' | 'finished';
}

export const CompetitionsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterYear, setFilterYear] = useState(new Date().getFullYear());

  useEffect(() => {
    loadCompetitions();
  }, []);

  const loadCompetitions = async () => {
    setIsLoading(true);
    try {
      // TODO: Call competitionService.getAll()
      setCompetitions([
        {
          id: 1,
          name: 'Swiss National Championship',
          year: 2025,
          location: 'Zurich',
          start_date: '2025-06-15',
          status: 'upcoming',
        },
      ]);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <MainLayout>
      <div className="mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">🏆 Competitions</h2>
            <p className="text-gray-600 mt-1">Manage diving competitions</p>
          </div>
          {hasRole('admin', 'federation') && (
            <button className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition">
              <Plus size={20} />
              New Competition
            </button>
          )}
        </div>
      </div>

      {/* Filter */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">Year</label>
        <select
          value={filterYear}
          onChange={(e) => setFilterYear(parseInt(e.target.value))}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value={2024}>2024</option>
          <option value={2025}>2025</option>
          <option value={2026}>2026</option>
        </select>
      </div>

      {/* Loading */}
      {isLoading ? (
        <div className="text-center py-12">
          <Loader className="animate-spin mx-auto mb-4" size={32} />
          <p className="text-gray-600">Loading competitions...</p>
        </div>
      ) : (
        /* Cards */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {competitions.map(comp => (
            <div key={comp.id} className="bg-white rounded-lg shadow hover:shadow-lg transition overflow-hidden border-t-4 border-green-600">
              <div className="p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-2">{comp.name}</h3>
                <div className="space-y-2 text-sm text-gray-600 mb-4">
                  <div className="flex items-center gap-2">
                    <Calendar size={16} />
                    {new Date(comp.start_date).toLocaleDateString()}
                  </div>
                  <div>{comp.location}</div>
                </div>

                <div className="flex gap-2 mb-4">
                  <span className="inline-block px-2 py-1 bg-green-100 text-green-800 text-xs font-semibold rounded">
                    {comp.status?.toUpperCase()}
                  </span>
                  <span className="inline-block px-2 py-1 bg-blue-100 text-blue-800 text-xs font-semibold rounded">
                    {comp.year}
                  </span>
                </div>

                <div className="flex gap-2 pt-4 border-t border-gray-200">
                  <button className="flex-1 text-center text-blue-600 hover:text-blue-800 py-2 font-medium hover:bg-blue-50 rounded transition">
                    View Results
                  </button>
                  {hasRole('admin', 'federation') && (
                    <button className="flex-1 text-center text-gray-600 hover:text-gray-800 py-2 font-medium hover:bg-gray-50 rounded transition">
                      Edit
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </MainLayout>
  );
};
