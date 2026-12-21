/**
 * Judges Page – everyone with role "Judge" (from the People tables).
 * Shows diploma level, status, last course (+ 2-year due date) and evaluation summary.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MainLayout } from '../components/Layout/MainLayout';
import { EditJudgeForm } from '../components/Judges/EditJudgeForm';
import { JudgeEvaluationsModal } from '../components/Judges/JudgeEvaluationsModal';
import { useAuth } from '../context/AuthContext';
import { judgesService } from '../services/judgesService';
import { Person } from '../types';
import { formatSwissDate } from '../utils/date';
import { Loader, Mail, Edit2, ClipboardList, AlertTriangle, Plus } from 'lucide-react';

export const JudgesPage: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const [judges, setJudges] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [editingJudge, setEditingJudge] = useState<Person | null>(null);
  const [evaluationsJudge, setEvaluationsJudge] = useState<Person | null>(null);

  useEffect(() => {
    loadJudges();
  }, []);

  const loadJudges = async () => {
    setIsLoading(true);
    setError('');
    try {
      setJudges(await judgesService.getAll());
    } catch (err: any) {
      setError(err.message || 'Could not load judges');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredJudges = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return judges.filter(j => {
      if (statusFilter !== 'all' && (j.judge_status || 'active') !== statusFilter) return false;
      if (!term) return true;
      return (
        (j.first_name || '').toLowerCase().includes(term) ||
        (j.last_name || '').toLowerCase().includes(term) ||
        (j.club || '').toLowerCase().includes(term) ||
        (j.judge_level || '').toLowerCase().includes(term)
      );
    });
  }, [judges, searchTerm, statusFilter]);

  const overdueCount = judges.filter(j => (j.judge_status || 'active') === 'active' && j.course_overdue).length;

  return (
    <MainLayout>
      <div className="mb-6 flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold text-gray-900">👨‍⚖️ Judges</h2>
          <p className="text-gray-600 mt-1">Diploma level, course status and evaluations</p>
        </div>
        {isAdmin && (
          <Link
            to="/people/new?role=Judge"
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
          >
            <Plus size={20} />
            Add Judge
          </Link>
        )}
      </div>

      {editingJudge && (
        <EditJudgeForm
          judge={editingJudge}
          onClose={() => setEditingJudge(null)}
          onSuccess={loadJudges}
        />
      )}

      {evaluationsJudge && (
        <JudgeEvaluationsModal
          judge={evaluationsJudge}
          canEdit={isAdmin}
          onClose={() => setEvaluationsJudge(null)}
          onChanged={loadJudges}
        />
      )}

      <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
        Judges are people with the role "Judge" (see People). A refresher course or test is required every 2 years.
        {overdueCount > 0 && (
          <span className="ml-2 inline-flex items-center gap-1 text-amber-700 font-medium">
            <AlertTriangle size={14} /> {overdueCount} active judge{overdueCount > 1 ? 's' : ''} overdue
          </span>
        )}
      </div>

      <div className="mb-6 flex flex-wrap gap-3 items-center">
        <input
          type="text"
          placeholder="Search by name, club or level..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          className="flex-1 min-w-[240px] px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          className="px-3 py-2 border border-gray-300 rounded-lg"
        >
          <option value="active">Active only</option>
          <option value="inactive">Inactive only</option>
          <option value="all">All</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">{error}</div>
      )}

      {isLoading ? (
        <div className="text-center py-12">
          <Loader className="animate-spin mx-auto mb-4" size={32} />
          <p className="text-gray-600">Loading judges...</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-100 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-gray-900">Last name</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-900">First name</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-900">Club</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-900">Level</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-900">Status</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-900">Last course</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-900">Next due</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-900">Last evaluation</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-900">Email</th>
                <th className="px-4 py-3 text-right font-semibold text-gray-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredJudges.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-gray-500">
                    {judges.length === 0
                      ? 'No judges yet. Add a person with role "Judge".'
                      : 'No judges match your filter'}
                  </td>
                </tr>
              ) : (
                filteredJudges.map(judge => {
                  const active = (judge.judge_status || 'active') === 'active';
                  return (
                    <tr key={judge.id} className={`border-b border-gray-200 hover:bg-gray-50 ${!active ? 'text-gray-400' : ''}`}>
                      <td className="px-4 py-3 font-medium">{judge.last_name}</td>
                      <td className="px-4 py-3 font-medium">{judge.first_name}</td>
                      <td className="px-4 py-3">{judge.club || '-'}</td>
                      <td className="px-4 py-3">
                        {(judge.judge_levels || []).length ? (
                          <div className="flex flex-wrap gap-1">
                            {(judge.judge_levels || []).map(l => <span key={l} className="px-1.5 py-0.5 rounded bg-gray-100 text-xs whitespace-nowrap">{l}</span>)}
                          </div>
                        ) : '-'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'}`}>
                          {active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{formatSwissDate(judge.last_course_date)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {judge.course_due_date ? (
                          <span className={judge.course_overdue && active ? 'text-red-600 font-medium' : ''}>
                            {formatSwissDate(judge.course_due_date)}
                            {judge.course_overdue && active && ' (overdue)'}
                          </span>
                        ) : (
                          <span className={active ? 'text-amber-600' : ''}>no course recorded</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {judge.evaluation_count ? (
                          <button onClick={() => setEvaluationsJudge(judge)} className="text-blue-600 hover:underline">
                            {judge.last_evaluation_percent != null ? `${judge.last_evaluation_percent}%` : '-'}
                            {judge.last_evaluation_date ? ` (${formatSwissDate(judge.last_evaluation_date)})` : ''}
                            <span className="text-gray-400"> · {judge.evaluation_count}</span>
                          </button>
                        ) : (
                          <span className="text-gray-400">none</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {judge.email ? (
                          <a href={`mailto:${judge.email}`} className="flex items-center gap-1 text-blue-600 hover:underline">
                            <Mail size={14} /> {judge.email}
                          </a>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => setEvaluationsJudge(judge)}
                          title="Evaluations"
                          className="inline-flex items-center p-2 rounded hover:bg-gray-200 text-gray-700"
                        >
                          <ClipboardList size={16} />
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => setEditingJudge(judge)}
                            title="Edit judge details"
                            className="inline-flex items-center p-2 ml-1 rounded hover:bg-blue-100 text-blue-600"
                          >
                            <Edit2 size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {!isLoading && (
        <div className="mt-6 text-sm text-gray-600">
          Showing {filteredJudges.length} of {judges.length} judges
        </div>
      )}
    </MainLayout>
  );
};
