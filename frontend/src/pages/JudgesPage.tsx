/**
 * Judges Page (NEW module)
 */

import React, { useState } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { Plus, Edit2, Trash2 } from 'lucide-react';

interface Judge {
  id: number;
  name: string;
  status: 'active' | 'inactive' | 'retired';
  specialty?: string;
}

export const JudgesPage: React.FC = () => {
  const { hasRole } = useAuth();
  const [judges, setJudges] = useState<Judge[]>([
    { id: 1, name: 'John Smith', status: 'active', specialty: 'Platform 10m' },
    { id: 2, name: 'Marie Dupont', status: 'active', specialty: 'Springboard 3m' },
  ]);
  const [filterStatus, setFilterStatus] = useState('all');

  const filteredJudges = judges.filter(j => filterStatus === 'all' || j.status === filterStatus);

  return (
    <MainLayout>
      <div className="mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">👨‍⚖️ Judges</h2>
            <p className="text-gray-600 mt-1">Manage judge assignments and status</p>
          </div>
          {hasRole('admin', 'federation') && (
            <button className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition">
              <Plus size={20} />
              Add Judge
            </button>
          )}
        </div>
      </div>

      {/* Filter */}
      <div className="mb-6">
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="retired">Retired</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-100 border-b border-gray-200">
            <tr>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Name</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Status</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Specialty</th>
              {hasRole('admin', 'federation') && (
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Actions</th>
              )}
            </tr>
          </thead>
          <tbody>
            {filteredJudges.map(judge => (
              <tr key={judge.id} className="border-b border-gray-200 hover:bg-gray-50">
                <td className="px-6 py-4 font-medium text-gray-900">{judge.name}</td>
                <td className="px-6 py-4">
                  <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    judge.status === 'active' ? 'bg-green-100 text-green-800' :
                    judge.status === 'inactive' ? 'bg-yellow-100 text-yellow-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {judge.status.toUpperCase()}
                  </span>
                </td>
                <td className="px-6 py-4 text-gray-600">{judge.specialty || '-'}</td>
                {hasRole('admin', 'federation') && (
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
            ))}
          </tbody>
        </table>
      </div>
    </MainLayout>
  );
};
