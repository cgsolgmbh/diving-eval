/**
 * Dashboard/Home Page
 */

import React from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext'; // Correct: pages ist eine Ebene tiefer

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();

  return (
    <MainLayout>
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-gray-900">Welcome, {user?.email}!</h2>
        <p className="text-gray-600 mt-2">Role: <span className="font-semibold">{user?.role.toUpperCase()}</span></p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Quick Stats Card */}
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-blue-600">
          <h3 className="text-lg font-semibold text-gray-900">👥 Athletes</h3>
          <p className="text-3xl font-bold text-blue-600 mt-2">-</p>
          <p className="text-sm text-gray-600 mt-1">Total athletes in system</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-green-600">
          <h3 className="text-lg font-semibold text-gray-900">🏆 Competitions</h3>
          <p className="text-3xl font-bold text-green-600 mt-2">-</p>
          <p className="text-sm text-gray-600 mt-1">Active competitions</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-purple-600">
          <h3 className="text-lg font-semibold text-gray-900">🏊 Piste Results</h3>
          <p className="text-3xl font-bold text-purple-600 mt-2">-</p>
          <p className="text-sm text-gray-600 mt-1">Total evaluations</p>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="mt-8 bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h3>
        <p className="text-gray-600 text-center py-8">No recent activity. Get started with Athletes or Competitions!</p>
      </div>
    </MainLayout>
  );
};
