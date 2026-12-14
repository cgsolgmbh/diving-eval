/**
 * Athletes List Page
 */

import React, { useState, useEffect } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { athleteService } from '../services/athleteService';
import { Athlete } from '../types';
import { Plus, Edit2, Trash2, Loader } from 'lucide-react';

export const AthletesPage: React.FC = () => {
  const { hasRole } = useAuth();
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    loadAthletes();
  }, []);

  const loadAthletes = async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await athleteService.getAll();
      setAthletes(data);
    } catch (err) {
      setError('Failed to load athletes');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredAthletes = athletes.filter(a =>
    a.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.club.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <MainLayout>
      <div className="mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">👥 Athletes</h2>
            <p className="text-gray-600 mt-1">Manage diving athletes</p>
          </div>
          {hasRole('admin', 'federation', 'club') && (
            <button
              onClick={() => setShowForm(!showForm)}
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
            >
              <Plus size={20} />
              Add Athlete
            </button>
          )}
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && hasRole('admin', 'federation', 'club') && (
        <div className="bg-white rounded-lg shadow p-6 mb-6 border-l-4 border-blue-600">
          <h3 className="text-lg font-semibold mb-4">New Athlete</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              // TODO: Save athlete
              setShowForm(false);
            }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <input type="text" placeholder="Full Name" required className="border border-gray-300 rounded px-3 py-2" />
            <select className="border border-gray-300 rounded px-3 py-2">
              <option>M</option>
              <option>F</option>
            </select>
            <input type="number" placeholder="Year of Birth" className="border border-gray-300 rounded px-3 py-2" />
            <input type="text" placeholder="Club" className="border border-gray-300 rounded px-3 py-2" />
            <div className="md:col-span-2 flex gap-2">
              <button type="submit" className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700">
                Save
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="bg-gray-300 text-gray-700 px-4 py-2 rounded hover:bg-gray-400">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Search */}
      <div className="mb-6">
        <input
          type="text"
          placeholder="Search by name or club..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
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
          <p className="text-gray-600">Loading athletes...</p>
        </div>
      ) : (
        /* Table */
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-100 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Name</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Sex</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Born</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Category</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Club</th>
                {hasRole('admin', 'federation', 'club') && (
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {filteredAthletes.length === 0 ? (
                <tr>
                  <td colSpan={hasRole('admin', 'federation', 'club') ? 6 : 5} className="px-6 py-8 text-center text-gray-500">
                    No athletes found
                  </td>
                </tr>
              ) : (
                filteredAthletes.map(athlete => (
                  <tr key={athlete.id} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-900">{athlete.full_name}</td>
                    <td className="px-6 py-4 text-gray-600">{athlete.sex}</td>
                    <td className="px-6 py-4 text-gray-600">{athlete.vintage}</td>
                    <td className="px-6 py-4 text-sm bg-blue-50 text-blue-700 rounded px-2 py-1 inline-block">{athlete.category}</td>
                    <td className="px-6 py-4 text-gray-600">{athlete.club}</td>
                    {hasRole('admin', 'federation', 'club') && (
                      <td className="px-6 py-4 flex gap-2">
                        <button className="text-blue-600 hover:text-blue-800">
                          <Edit2 size={18} />
                        </button>
                        <button className="text-red-600 hover:text-red-800">
                          <Trash2 size={18} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Summary */}
      {!isLoading && (
        <div className="mt-6 text-sm text-gray-600">
          Showing {filteredAthletes.length} of {athletes.length} athletes
        </div>
      )}
    </MainLayout>
  );
};
