/**
 * Piste Results Page
 */

import React, { useState, useEffect } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext'; // Correct: pages ist eine Ebene tiefer
import { pisteService } from '../services/pisteService';
import { PisteResult } from '../types';
import { Plus, Loader, Download } from 'lucide-react';

export const PisteResultsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const [results, setResults] = useState<PisteResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterCompetition, setFilterCompetition] = useState('all');

  useEffect(() => {
    loadResults();
  }, []);

  const loadResults = async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await pisteService.getResults();
      setResults(data);
    } catch (err) {
      setError('Failed to load piste results');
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
            <h2 className="text-3xl font-bold text-gray-900">🏊 Piste Results</h2>
            <p className="text-gray-600 mt-1">Platform diving evaluation results</p>
          </div>
          {hasRole('admin', 'federation') && (
            <button className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition">
              <Plus size={20} />
              New Result
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-4 mb-6 flex gap-4">
        <div className="flex-1">
          <label className="block text-sm font-medium text-gray-700 mb-2">Competition</label>
          <select
            value={filterCompetition}
            onChange={(e) => setFilterCompetition(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Competitions</option>
            <option value="2024">2024 Season</option>
            <option value="2025">2025 Season</option>
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
            <Download size={18} />
            Export
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">
          {error}
        </div>
      )}

      {/* Loading */}
      {isLoading ? (
        <div className="text-center py-12">
          <Loader className="animate-spin mx-auto mb-4" size={32} />
          <p className="text-gray-600">Loading results...</p>
        </div>
      ) : (
        /* Results Grid */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {results.length === 0 ? (
            <div className="lg:col-span-2 bg-white rounded-lg shadow p-8 text-center text-gray-500">
              No piste results found
            </div>
          ) : (
            results.map(result => (
              <div key={result.id} className="bg-white rounded-lg shadow hover:shadow-lg transition p-6 border-l-4 border-purple-600">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">{result.full_name}</h3>
                    <p className="text-sm text-gray-600">{result.competition_name}</p>
                  </div>
                  <div className="text-right">
                    <div className="text-3xl font-bold text-purple-600">{result.score.toFixed(2)}</div>
                    <p className="text-xs text-gray-500">Points</p>
                  </div>
                </div>
                <div className="text-sm text-gray-500">
                  {new Date(result.created_at).toLocaleDateString()}
                </div>
                {hasRole('admin', 'federation') && (
                  <div className="mt-4 flex gap-2">
                    <button className="text-blue-600 hover:text-blue-800 text-sm">Edit</button>
                    <button className="text-red-600 hover:text-red-800 text-sm">Delete</button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </MainLayout>
  );
};
