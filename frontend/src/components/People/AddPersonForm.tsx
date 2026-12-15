import { useState, useEffect } from 'react';
import { personService } from '../../services/personService';
import { clubService } from '../../services/clubService';
import { Club } from '../../services/clubService';
import { PersonRole } from '../../types';

interface AddPersonFormProps {
  onClose: () => void;
  onSuccess: () => void;
}

const PERSON_ROLES: PersonRole[] = ['Athlete', 'Coach', 'Judge', 'Chef of Sport', 'President', 'Club Contact'];

// Convert ISO date (YYYY-MM-DD) to Swiss format (DD.MM.YYYY)
const toSwissFormat = (isoDate: string): string => {
  if (!isoDate) return '';
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
};

// Convert Swiss format (DD.MM.YYYY) to ISO format (YYYY-MM-DD)
const toIsoFormat = (swissDate: string): string => {
  if (!swissDate) return '';
  const parts = swissDate.split('.');
  if (parts.length !== 3) return '';
  const [day, month, year] = parts;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

export const AddPersonForm = ({ onClose, onSuccess }: AddPersonFormProps) => {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    sex: 'M' as const,
    birth_date: '2008-01-01',
    club: '',
    role: 'Athlete' as PersonRole,
  });

  useEffect(() => {
    const loadClubs = async () => {
      try {
        const clubList = await clubService.getAll();
        setClubs(clubList);
        if (clubList.length > 0 && !formData.club) {
          setFormData(prev => ({ ...prev, club: clubList[0].fullName }));
        }
      } catch (err) {
        console.error('Failed to load clubs:', err);
        setError('Vereine konnten nicht geladen werden');
      }
    };
    loadClubs();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const swissDate = e.target.value;
    const isoDate = toIsoFormat(swissDate);
    setFormData(prev => ({ ...prev, birth_date: isoDate }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await personService.create({
        ...formData,
        email: formData.email || undefined, // Convert empty string to undefined
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Fehler beim Erstellen der Person');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-lg max-w-md w-full mx-4 p-6">
        <h2 className="text-xl font-bold mb-4">Neue Person</h2>

        {error && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Vorname *
            </label>
            <input
              type="text"
              name="first_name"
              value={formData.first_name}
              onChange={handleChange}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500"
              placeholder="z.B. Alice"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nachname *
            </label>
            <input
              type="text"
              name="last_name"
              value={formData.last_name}
              onChange={handleChange}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500"
              placeholder="z.B. Müller"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email (optional)
            </label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500"
              placeholder="z.B. alice@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Rolle / Funktion *
            </label>
            <select
              name="role"
              value={formData.role}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500"
            >
              {PERSON_ROLES.map(role => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Geschlecht *
            </label>
            <select
              name="sex"
              value={formData.sex}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500"
            >
              <option value="M">Männlich</option>
              <option value="F">Weiblich</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Geburtsdatum (dd.mm.yyyy)
            </label>
            <input
              type="text"
              placeholder="dd.mm.yyyy"
              value={toSwissFormat(formData.birth_date)}
              onChange={handleDateChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Klub *
            </label>
            <select
              name="club"
              value={formData.club}
              onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500"
            >
              <option value="">-- Klub auswählen --</option>
              {clubs.map(club => (
                <option key={club.id} value={club.fullName}>
                  {club.fullName} ({club.shortName})
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300 font-medium"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 font-medium disabled:opacity-50"
            >
              {loading ? 'Wird gespeichert...' : 'Speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
