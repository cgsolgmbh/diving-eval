import React, { useState, useEffect } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { clubService, Club } from '../services/clubService';
import { Plus, Edit2, Trash2, Loader } from 'lucide-react';

export const ClubsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const [clubs, setClubs] = useState<Club[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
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
      setError('Vereine konnten nicht geladen werden');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      if (editingId) {
        await clubService.update(editingId, formData);
      } else {
        await clubService.create(formData);
      }
      setFormData({ fullName: '', shortName: '' });
      setShowForm(false);
      setEditingId(null);
      await loadClubs();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleEdit = (club: Club) => {
    setFormData({ fullName: club.fullName, shortName: club.shortName });
    setEditingId(club.id);
    setShowForm(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Klub wirklich löschen?')) return;
    try {
      await clubService.delete(id);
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
          Keine Berechtigung
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">🏢 Clubs / Vereine</h2>
            <p className="text-gray-600 mt-1">Clubs verwalten</p>
          </div>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
          >
            <Plus size={20} />
            Neuer Club
          </button>
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <div className="bg-white rounded-lg shadow p-6 mb-6 border-l-4 border-blue-600">
          <h3 className="text-lg font-semibold mb-4">
            {editingId ? 'Club bearbeiten' : 'Neuer Club'}
          </h3>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              placeholder="Vollständiger Name"
              value={formData.fullName}
              onChange={(e) =>
                setFormData({ ...formData, fullName: e.target.value })
              }
              required
              className="border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              placeholder="Kurzname"
              value={formData.shortName}
              onChange={(e) =>
                setFormData({ ...formData, shortName: e.target.value })
              }
              required
              className="border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="md:col-span-2 flex gap-2">
              <button
                type="submit"
                className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 font-medium"
              >
                Speichern
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="bg-gray-300 text-gray-700 px-4 py-2 rounded hover:bg-gray-400 font-medium"
              >
                Abbrechen
              </button>
            </div>
          </form>
        </div>
      )}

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
          <p className="text-gray-600">Vereine werden geladen...</p>
        </div>
      ) : (
        /* Table */
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-100 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                  Vollständiger Name
                </th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                  Kurzname
                </th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                  Aktionen
                </th>
              </tr>
            </thead>
            <tbody>
              {clubs.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-6 py-8 text-center text-gray-500">
                    Keine Clubs gefunden
                  </td>
                </tr>
              ) : (
                clubs.map((club) => (
                  <tr
                    key={club.id}
                    className="border-b border-gray-200 hover:bg-gray-50"
                  >
                    <td className="px-6 py-4 font-medium text-gray-900">
                      {club.fullName}
                    </td>
                    <td className="px-6 py-4 text-gray-600">
                      <span className="inline-block bg-blue-100 text-blue-800 px-2 py-1 rounded font-mono text-sm">
                        {club.shortName}
                      </span>
                    </td>
                    <td className="px-6 py-4 flex gap-2">
                      <button
                        onClick={() => handleEdit(club)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        <Edit2 size={18} />
                      </button>
                      <button
                        onClick={() => handleDelete(club.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        <Trash2 size={18} />
                      </button>
                    </td>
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
          {clubs.length} Clubs insgesamt
        </div>
      )}
    </MainLayout>
  );
};
