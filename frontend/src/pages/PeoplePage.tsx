import React, { useState, useEffect } from 'react';
import { MainLayout } from '../components/Layout/MainLayout';
import { AddPersonForm } from '../components/People/AddPersonForm';
import { useAuth } from '../context/AuthContext';
import { personService } from '../services/personService';
import { Person } from '../types';
import { Plus, Edit2, Mail, Loader } from 'lucide-react';

export const PeoplePage: React.FC = () => {
  const { hasRole } = useAuth();
  const [people, setPeople] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    loadPeople();
  }, []);

  const loadPeople = async () => {
    setIsLoading(true);
    try {
      const data = await personService.getAll();
      setPeople(data);
    } catch (err) {
      console.error('Failed to load people:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <MainLayout>
      <div className="mb-8 flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold text-gray-900">👥 People</h2>
          <p className="text-gray-600 mt-1">Manage athletes, coaches, and club contacts</p>
        </div>
        {hasRole('admin', 'federation', 'club') && (
          <button
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
          >
            <Plus size={20} />
            Add Person
          </button>
        )}
      </div>

      {showAddForm && (
        <AddPersonForm
          onClose={() => setShowAddForm(false)}
          onSuccess={() => {
            setShowAddForm(false);
            loadPeople();
          }}
        />
      )}

      {isLoading ? (
        <div className="text-center py-12">
          <Loader className="animate-spin mx-auto mb-4" size={32} />
          <p>Loading...</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-100">
              <tr>
                <th className="px-6 py-3 text-left font-semibold">Name</th>
                <th className="px-6 py-3 text-left font-semibold">Role</th>
                <th className="px-6 py-3 text-left font-semibold">Email</th>
                <th className="px-6 py-3 text-left font-semibold">Club</th>
              </tr>
            </thead>
            <tbody>
              {people.map(person => (
                <tr key={person.id} className="border-b hover:bg-gray-50">
                  <td className="px-6 py-4 font-medium">{person.first_name} {person.last_name}</td>
                  <td className="px-6 py-4">{person.role}</td>
                  <td className="px-6 py-4">{person.email || '-'}</td>
                  <td className="px-6 py-4">{person.club}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </MainLayout>
  );
};
