import { useState, useEffect } from 'react';
import { personService, PersonCreateInput } from '../../services/personService';
import { clubService, Club } from '../../services/clubService';
import { PersonRole } from '../../types';
import { toSwissFormat, toIsoFormat } from '../../utils/date';

interface AddPersonFormProps {
  onClose: () => void;
  onSuccess: () => void;
  /** Pre-select a role (e.g. from the "Add Judge" menu entry) */
  initialRole?: PersonRole;
}

const NON_ATHLETE_ROLES: PersonRole[] = ['Judge', 'Coach', 'Chef of Sport', 'President', 'Club Contact'];

const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500';

export const AddPersonForm = ({ onClose, onSuccess, initialRole }: AddPersonFormProps) => {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roles, setRoles] = useState<PersonRole[]>([initialRole || 'Athlete']);
  const [birthDateText, setBirthDateText] = useState(initialRole && initialRole !== 'Athlete' ? '' : '01.01.2008');
  const [lastCourseText, setLastCourseText] = useState('');
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    sex: 'M' as 'M' | 'F',
    club: '',
    judge_level: '',
    judge_status: 'active' as 'active' | 'inactive',
  });

  const isAthlete = roles.includes('Athlete');
  const isJudge = roles.includes('Judge');

  useEffect(() => {
    const loadClubs = async () => {
      try {
        const clubList = await clubService.getAll();
        setClubs(clubList);
        if (clubList.length > 0) {
          // DB stores the club ShortName (e.g. "VZW")
          setFormData(prev => ({ ...prev, club: prev.club || clubList[0].shortName }));
        }
      } catch (err) {
        console.error('Failed to load clubs:', err);
        setError('Clubs could not be loaded');
      }
    };
    loadClubs();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const toggleRole = (role: PersonRole) => {
    // Every person can have any combination of roles (e.g. Athlete + Judge, Coach + President)
    setRoles(prev => (prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (roles.length === 0) {
      setError('Please select at least one role');
      return;
    }
    const birthIso = toIsoFormat(birthDateText);
    if (birthDateText && !birthIso) {
      setError('Date of birth must be dd.mm.yyyy');
      return;
    }
    if (isAthlete && !birthIso) {
      setError('Date of birth is required for athletes');
      return;
    }
    if (isAthlete && !formData.club) {
      setError('Club is required for athletes');
      return;
    }
    const courseIso = toIsoFormat(lastCourseText);
    if (lastCourseText && !courseIso) {
      setError('Last course date must be dd.mm.yyyy');
      return;
    }

    const payload: PersonCreateInput = {
      first_name: formData.first_name.trim(),
      last_name: formData.last_name.trim(),
      roles,
      sex: formData.sex,
      birth_date: birthIso || undefined,
      email: formData.email.trim() || undefined,
      phone: formData.phone.trim() || undefined,
      club: formData.club || undefined,
    };
    if (isJudge) {
      payload.judge = {
        judge_level: formData.judge_level.trim() || undefined,
        status: formData.judge_status,
        last_course_date: courseIso || undefined,
      };
    }

    setLoading(true);
    try {
      await personService.create(payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create person');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-lg max-w-lg w-full mx-4 my-8 p-6">
        <h2 className="text-xl font-bold mb-4">New Person</h2>

        {error && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Roles */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Roles *</label>
            <div className="flex flex-wrap gap-2">
              <label className={`px-3 py-1.5 rounded-full border cursor-pointer text-sm select-none ${isAthlete ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
                <input type="checkbox" className="hidden" checked={isAthlete} onChange={() => toggleRole('Athlete')} />
                Athlete
              </label>
              {NON_ATHLETE_ROLES.map(role => {
                const checked = roles.includes(role);
                return (
                  <label
                    key={role}
                    className={`px-3 py-1.5 rounded-full border cursor-pointer text-sm select-none ${checked ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                  >
                    <input type="checkbox" className="hidden" checked={checked} onChange={() => toggleRole(role)} />
                    {role}
                  </label>
                );
              })}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              A person can have any combination of roles, e.g. Athlete + Judge or Coach + President.
              {isAthlete && ' Athletes need sex, date of birth and club.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">First name *</label>
              <input type="text" name="first_name" value={formData.first_name} onChange={handleChange} required className={inputClass} placeholder="e.g. Alice" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Last name *</label>
              <input type="text" name="last_name" value={formData.last_name} onChange={handleChange} required className={inputClass} placeholder="e.g. Müller" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sex {isAthlete && '*'}</label>
              <select name="sex" value={formData.sex} onChange={handleChange} className={inputClass}>
                <option value="M">Male</option>
                <option value="F">Female</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date of birth (dd.mm.yyyy) {isAthlete && '*'}</label>
              <input
                type="text"
                placeholder="dd.mm.yyyy"
                value={birthDateText}
                onChange={e => setBirthDateText(e.target.value)}
                required={isAthlete}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Club {isAthlete && '*'}</label>
            <select name="club" value={formData.club} onChange={handleChange} required={isAthlete} className={inputClass}>
              <option value="">-- select club --</option>
              {clubs.map(club => (
                <option key={club.id} value={club.shortName}>
                  {club.fullName} ({club.shortName})
                </option>
              ))}
            </select>
          </div>

          {!isAthlete && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input type="email" name="email" value={formData.email} onChange={handleChange} className={inputClass} placeholder="name@example.com" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input type="text" name="phone" value={formData.phone} onChange={handleChange} className={inputClass} placeholder="+41 79 ..." />
              </div>
            </div>
          )}

          {isJudge && (
            <div className="border-t pt-4">
              <h3 className="text-sm font-semibold text-gray-800 mb-3">Judge details</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Diploma level</label>
                  <input type="text" name="judge_level" value={formData.judge_level} onChange={handleChange} className={inputClass} placeholder="e.g. Regional, National" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select name="judge_status" value={formData.judge_status} onChange={handleChange} className={inputClass}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Last course / test (dd.mm.yyyy)</label>
                  <input
                    type="text"
                    placeholder="dd.mm.yyyy"
                    value={lastCourseText}
                    onChange={e => setLastCourseText(e.target.value)}
                    className={inputClass}
                  />
                  <p className="text-xs text-gray-500 mt-1">A refresher course or test is required every 2 years.</p>
                </div>
              </div>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-gray-700 bg-gray-200 rounded-md hover:bg-gray-300 font-medium">
              Cancel
            </button>
            <button type="submit" disabled={loading} className="flex-1 px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 font-medium disabled:opacity-50">
              {loading ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Re-exported for callers that still use the old helpers
export { toSwissFormat, toIsoFormat };
