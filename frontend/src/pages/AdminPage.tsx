/**
 * Admin Settings Page
 */

import React, { useState } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext'; // Correct: pages ist eine Ebene tiefer
import { Mail, AlertCircle } from 'lucide-react';

export const AdminPage: React.FC = () => {
  const { user } = useAuth();
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('club');
  const [inviteSent, setInviteSent] = useState(false);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    // TODO: Call admin service
    setInviteSent(true);
    setInviteEmail('');
    setTimeout(() => setInviteSent(false), 3000);
  };

  return (
    <MainLayout>
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-gray-900">⚙️ Admin Panel</h2>
        <p className="text-gray-600 mt-1">System configuration and management</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* System Settings */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">System Settings</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">App Version</label>
              <div className="mt-1 text-lg font-semibold text-gray-900">3.0.0</div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Environment</label>
              <div className="mt-1 text-lg font-semibold text-blue-600">Production</div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Database</label>
              <div className="mt-1 text-sm text-gray-600">Azure SQL Database</div>
            </div>
          </div>
        </div>

        {/* Invite Guest User */}
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-purple-600">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Mail size={20} />
            Invite Guest User
          </h3>
          <form onSubmit={handleInvite} className="space-y-4">
            {inviteSent && (
              <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded flex items-center gap-2">
                ✓ Invitation sent!
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700">Email</label>
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="president@vzw.ch"
                required
                className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Role</label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-600"
              >
                <option value="guest">Guest (Read-only)</option>
                <option value="club">Club</option>
                <option value="federation">Federation</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full bg-purple-600 text-white py-2 rounded-lg hover:bg-purple-700 font-medium transition"
            >
              Send Invitation
            </button>
          </form>
        </div>

        {/* Users */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Users</h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center p-3 bg-gray-50 rounded">
              <div>
                <p className="font-medium text-gray-900">{user?.email}</p>
                <p className="text-sm text-gray-600">{user?.role.toUpperCase()}</p>
              </div>
              <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">You</span>
            </div>
          </div>
          <p className="text-sm text-gray-600 mt-4">More users will appear here as they join</p>
        </div>

        {/* Activity Log */}
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Recent Activity</h3>
          <div className="text-sm text-gray-600 py-8 text-center">
            <AlertCircle className="mx-auto mb-2 opacity-30" size={32} />
            <p>No activity yet</p>
          </div>
        </div>
      </div>
    </MainLayout>
  );
};
