/**
 * Judges Page - Auto-generated from People with Judge role
 *
 * Shows all people with role: Judge
 * Can edit judge-specific fields: level, last_course_date, certifications
 */

import React, { useState, useEffect } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { EditJudgeForm } from '../components/Judges/EditJudgeForm';
import { useAuth } from '../context/AuthContext';
import { personService } from '../services/personService';
import { Person } from '../types';
import { Loader, Mail, Edit2 } from 'lucide-react';

export const JudgesPage: React.FC = () => {
  const { hasRole } = useAuth();
  const [judges, setJudges] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingJudge, setEditingJudge] = useState<Person | null>(null);

  useEffect(() => {
    loadJudges();
  }, []);

  const loadJudges = async () => {
    setIsLoading(true);
    setError('');
    try {
      const allPeople = await personService.getAll();
      // Filter to only people with Judge role
      const judgeList = allPeople.filter(p => p.role === 'Judge');
      setJudges(judgeList);
    } catch (err) {
      setError('Schiedsrichter konnten nicht geladen werden');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredJudges = judges.filter(j =>
    (j.first_name?.toLowerCase() ?? '').includes(searchTerm.toLowerCase()) ||
    (j.last_name?.toLowerCase() ?? '').includes(searchTerm.toLowerCase()) ||
    j.club.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <MainLayout>
      <div className="mb-8">
        <div>
          <h2 className="text-3xl font-bold text-gray-900">👨‍⚖️ Judges</h2>
          <p className="text-gray-600 mt-1">
            Manage judges and their certifications
          </p>
        </div>
      </div>

      {/* Edit Judge Modal */}
      {editingJudge && (
        <EditJudgeForm
          judge={editingJudge}
          onClose={() => setEditingJudge(null)}
          onSuccess={() => {
            setEditingJudge(null);
            loadJudges();
          }}
        />
      )}

      {/* Info Box */}
      <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <p className="text-sm text-blue-800">
          Judges are automatically generated from People with role "Judge".
          Click Edit to add judge-specific information like level and certifications.
        </p>
      </div>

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
          <p className="text-gray-600">Loading judges...</p>
        </div>
      ) : (
        /* Table */
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-100 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Name</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Club</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Level</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Last Course</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Certifications</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Email</th>
                {hasRole('admin', 'federation') && (
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {filteredJudges.length === 0 ? (
                <tr>
                  <td colSpan={hasRole('admin', 'federation') ? 7 : 6} className="px-6 py-8 text-center text-gray-500">
                    {judges.length === 0
                      ? 'No judges yet. Add people with role "Judge" on the People page.'
                      : 'No judges match your search'}
                  </td>
                </tr>
              ) : (
                filteredJudges.map(judge => (
                  <tr key={judge.id} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-900">
                      {judge.first_name} {judge.last_name}
                    </td>
                    <td className="px-6 py-4 text-gray-600">{judge.club}</td>
                    <td className="px-6 py-4 text-gray-600">{judge.judge_level || '-'}</td>
                    <td className="px-6 py-4 text-gray-600">
                      {judge.last_course_date ? new Date(judge.last_course_date).toLocaleDateString() : '-'}
                    </td>
                    <td className="px-6 py-4 text-gray-600 max-w-xs truncate">
                      {judge.certifications || '-'}
                    </td>
                    <td className="px-6 py-4 text-gray-600">
                      {judge.email ? (
                        <div className="flex items-center gap-1">
                          <Mail size={16} />
                          {judge.email}
                        </div>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    {hasRole('admin', 'federation') && (
                      <td className="px-6 py-4">
                        <button
                          onClick={() => setEditingJudge(judge)}
                          className="text-blue-600 hover:text-blue-800"
                        >
                          <Edit2 size={18} />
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
          Showing {filteredJudges.length} of {judges.length} judges
        </div>
      )}
    </MainLayout>
  );
};
