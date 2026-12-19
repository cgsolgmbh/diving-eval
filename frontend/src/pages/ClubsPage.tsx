import React, { useState, useEffect } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { clubService, Club } from '../services/clubService';
import { Plus, Edit2, Trash2, Loader, X } from 'lucide-react';

export const ClubsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const [clubs, setClubs] = useState<Club[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState({ fullName: '', shortName: '' });

  useEffect(() => {
    loadClubs();
  }, []);

  const loadClubs = async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await clubService.getAll();
      setClubs(data);
    } catch (err) {
      setError('Could not load clubs');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSaving(true);

    try {
      const payload = { fullName: formData.fullName.trim(), shortName: formData.shortName.trim() };
      if (editingId) {
        await clubService.update(editingId, payload);
      } else {
        await clubService.create(payload);
      }
      setFormData({ fullName: '', shortName: '' });
      setShowForm(false);
      setEditingId(null);
      await loadClubs();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (club: Club) => {
    setFormData({ fullName: club.fullName, shortName: club.shortName });
    setEditingId(club.id);
    setShowForm(true);
  };

  const handleDelete = async (club: Club) => {
    if (!confirm(`Delete club "${club.fullName}" (${club.shortName})?\n\nThis is only possible if no athletes are assigned to it.`)) return;
    setError('');
    try {
      await clubService.delete(club.id);
      await loadClubs();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({ fullName: '', shortName: '' });
  };

  if (!hasRole('admin', 'federation')) {
    return (
      <MainLayout>
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
          No permission
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">🏢 Clubs</h2>
            <p className="text-gray-600 mt-1">Manage clubs</p>
          </div>
          {isAdmin && (
            <button
              onClick={() => (showForm ? handleCancel() : setShowForm(true))}
              className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
            >
              <Plus size={20} />
              New Club
            </button>
          )}
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && isAdmin && (
        <div className="bg-white rounded-lg shadow p-6 mb-6 border-l-4 border-blue-600">
          <h3 className="text-lg font-semibold mb-4">
            {editingId ? 'Edit Club' : 'New Club'}
          </h3>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full name *</label>
              <input
                type="text"
                placeholder="e.g. Schwimmklub Thun"
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                required
                maxLength={255}
                className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Short name *</label>
              <input
                type="text"
                placeholder="e.g. SKT"
                value={formData.shortName}
                onChange={(e) => setFormData({ ...formData, shortName: e.target.value })}
                required
                maxLength={100}
                className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="text-xs text-gray-500 mt-1">
                The short name is stored on each athlete. Renaming it updates all assigned athletes.
              </p>
            </div>
            <div className="md:col-span-2 flex gap-2">
              <button
                type="submit"
                disabled={isSaving}
                className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 font-medium disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="bg-gray-300 text-gray-700 px-4 py-2 rounded hover:bg-gray-400 font-medium"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6 flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError('')} className="text-red-700 hover:text-red-900">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Loading */}
      {isLoading ? (
        <div className="text-center py-12">
          <Loader className="animate-spin mx-auto mb-4" size={32} />
          <p className="text-gray-600">Loading clubs...</p>
        </div>
      ) : (
        /* Table */
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-100 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Full name</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Short name</th>
                {isAdmin && (
                  <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {clubs.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 3 : 2} className="px-6 py-8 text-center text-gray-500">
                    No clubs found
                  </td>
                </tr>
              ) : (
                clubs.map((club) => (
                  <tr key={club.id} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-900">{club.fullName}</td>
                    <td className="px-6 py-4 text-gray-600">
                      <span className="inline-block bg-blue-100 text-blue-800 px-2 py-1 rounded font-mono text-sm">
                        {club.shortName}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => handleEdit(club)}
                          title="Edit"
                          className="inline-flex items-center p-2 rounded hover:bg-blue-100 text-blue-600"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(club)}
                          title="Delete"
                          className="inline-flex items-center p-2 ml-1 rounded hover:bg-red-100 text-red-600"
                        >
                          <Trash2 size={16} />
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
          {clubs.length} clubs total
        </div>
      )}
    </MainLayout>
  );
};
