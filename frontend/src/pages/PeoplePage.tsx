import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MainLayout } from '../components/Layout/MainLayout';
import { AddPersonForm } from '../components/People/AddPersonForm';
import { EditPersonForm } from '../components/People/EditPersonForm';
import { useAuth } from '../context/AuthContext';
import { personService } from '../services/personService';
import { Person, PersonRole } from '../types';
import { formatSwissDate } from '../utils/date';
import { Plus, Loader, ArrowUp, ArrowDown, ArrowUpDown, Search, X, Pencil, Trash2 } from 'lucide-react';

type ColumnKey = 'last_name' | 'first_name' | 'roles' | 'birth_date' | 'vintage' | 'category' | 'sex' | 'club' | 'email' | 'phone' | 'nationalteam' | 'active';

interface ColumnDef {
  key: ColumnKey;
  label: string;
  /** Value used for display and filtering */
  display: (p: Person) => string;
  /** Value used for sorting (defaults to display) */
  sortValue?: (p: Person) => string | number;
}

const rolesOf = (p: Person): PersonRole[] => p.roles && p.roles.length ? p.roles : [p.role];

const COLUMNS: ColumnDef[] = [
  { key: 'last_name', label: 'Last name', display: p => p.last_name || '' },
  { key: 'first_name', label: 'First name', display: p => p.first_name || '' },
  { key: 'roles', label: 'Roles', display: p => rolesOf(p).join(', ') },
  {
    key: 'birth_date',
    label: 'Date of birth',
    display: p => formatSwissDate(p.birth_date),
    sortValue: p => p.birth_date || '',
  },
  { key: 'vintage', label: 'Year', display: p => (p.vintage != null ? String(p.vintage) : ''), sortValue: p => p.vintage ?? 0 },
  { key: 'category', label: 'Category', display: p => p.category || '' },
  { key: 'sex', label: 'Sex', display: p => p.sex || '' },
  { key: 'club', label: 'Club', display: p => p.club || '' },
  { key: 'email', label: 'Email', display: p => p.email || '' },
  { key: 'phone', label: 'Phone', display: p => p.phone || '' },
  { key: 'nationalteam', label: 'National team', display: p => (p.nationalteam === 'yes' ? 'Yes' : p.nationalteam === 'no' ? 'No' : '') },
  { key: 'active', label: 'Status', display: p => (p.active === false ? 'Inactive' : 'Active') },
];

type SortDir = 'asc' | 'desc';

interface PeoplePageProps {
  /** Open the "Neue Person" form immediately (used by the /people/new route) */
  openAddForm?: boolean;
}

export const PeoplePage: React.FC<PeoplePageProps> = ({ openAddForm = false }) => {
  const { hasRole } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const roleParam = searchParams.get('role') as PersonRole | null;
  const initialRole: PersonRole | undefined =
    roleParam && ['Athlete', 'Judge', 'Coach', 'Chef of Sport', 'President', 'Club Contact'].includes(roleParam)
      ? roleParam
      : undefined;
  const [people, setPeople] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(openAddForm);
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [deletingId, setDeletingId] = useState<string | number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const isAdmin = hasRole('admin');
  const [sortKey, setSortKey] = useState<ColumnKey>('last_name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnFilters, setColumnFilters] = useState<Partial<Record<ColumnKey, string>>>({});

  useEffect(() => {
    loadPeople();
  }, []);

  useEffect(() => {
    setShowAddForm(openAddForm);
  }, [openAddForm]);

  const loadPeople = async () => {
    setIsLoading(true);
    setActionError(null);
    try {
      const data = await personService.getAll();
      setPeople(data);
    } catch (err: any) {
      console.error('Failed to load people:', err);
      setActionError(err.message || 'Could not load people');
    } finally {
      setIsLoading(false);
    }
  };

  const closeAddForm = () => {
    setShowAddForm(false);
    // When opened via /people/new, go back to the plain list URL
    if (openAddForm) navigate('/people', { replace: true });
  };

  const handleDelete = async (person: Person) => {
    const isAthlete = rolesOf(person).includes('Athlete');
    const label = `${person.first_name} ${person.last_name}` + (person.birth_date ? ` (${formatSwissDate(person.birth_date)})` : '');
    const confirmed = window.confirm(
      `Delete ${label} permanently?\n\n` +
        (isAthlete
          ? 'All Piste results of this athlete will be deleted as well. This cannot be undone.'
          : 'All roles, judge data and evaluations of this person will be deleted as well. This cannot be undone.')
    );
    if (!confirmed) return;

    setActionError(null);
    setDeletingId(person.id);
    try {
      await personService.delete(person.id);
      setPeople(prev => prev.filter(p => p.id !== person.id));
    } catch (err: any) {
      setActionError(err.message || 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const toggleSort = (key: ColumnKey) => {
    if (sortKey === key) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const setColumnFilter = (key: ColumnKey, value: string) => {
    setColumnFilters(prev => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => {
    setGlobalFilter('');
    setColumnFilters({});
  };

  const hasActiveFilters = globalFilter.trim() !== '' || Object.values(columnFilters).some(v => v && v.trim() !== '');

  const visiblePeople = useMemo(() => {
    const global = globalFilter.trim().toLowerCase();

    const filtered = people.filter(p => {
      // Per-column filters (all must match)
      for (const col of COLUMNS) {
        const f = (columnFilters[col.key] || '').trim().toLowerCase();
        if (f && !col.display(p).toLowerCase().includes(f)) return false;
      }
      // Global filter: any column (incl. email) must match
      if (global) {
        const haystack = [...COLUMNS.map(c => c.display(p)), p.email || ''].join(' ').toLowerCase();
        if (!haystack.includes(global)) return false;
      }
      return true;
    });

    const col = COLUMNS.find(c => c.key === sortKey)!;
    const getSort = col.sortValue ?? col.display;
    const dir = sortDir === 'asc' ? 1 : -1;
    const collator = new Intl.Collator('de-CH', { sensitivity: 'base', numeric: true });

    return [...filtered].sort((a, b) => {
      const va = getSort(a);
      const vb = getSort(b);
      let cmp: number;
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb;
      } else {
        cmp = collator.compare(String(va), String(vb));
      }
      // Stable secondary order: last name, then first name
      if (cmp === 0 && sortKey !== 'last_name') cmp = collator.compare(a.last_name || '', b.last_name || '');
      if (cmp === 0 && sortKey !== 'first_name') cmp = collator.compare(a.first_name || '', b.first_name || '');
      return cmp * dir;
    });
  }, [people, globalFilter, columnFilters, sortKey, sortDir]);

  const SortIcon = ({ column }: { column: ColumnKey }) => {
    if (sortKey !== column) return <ArrowUpDown size={14} className="inline ml-1 text-gray-400" />;
    return sortDir === 'asc'
      ? <ArrowUp size={14} className="inline ml-1 text-blue-600" />
      : <ArrowDown size={14} className="inline ml-1 text-blue-600" />;
  };

  return (
    <MainLayout>
      <div className="mb-6 flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold text-gray-900">👥 People</h2>
          <p className="text-gray-600 mt-1">Manage athletes, coaches, and club contacts</p>
        </div>
        {isAdmin && (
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
          initialRole={initialRole}
          onClose={closeAddForm}
          onSuccess={() => {
            loadPeople();
          }}
        />
      )}

      {editingPerson && (
        <EditPersonForm
          person={editingPerson}
          onClose={() => setEditingPerson(null)}
          onSuccess={() => {
            loadPeople();
          }}
        />
      )}

      {actionError && (
        <div className="mb-4 p-3 bg-red-100 text-red-700 rounded flex justify-between items-center gap-3">
          <span>{actionError}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={loadPeople} className="px-3 py-1 text-sm bg-white border border-red-300 rounded hover:bg-red-50">
              Retry
            </button>
            <button onClick={() => setActionError(null)} className="text-red-700 hover:text-red-900">
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Global search */}
      <div className="mb-4 flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={globalFilter}
            onChange={e => setGlobalFilter(e.target.value)}
            placeholder="Search all columns..."
            className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900"
          >
            <X size={16} /> Reset filters
          </button>
        )}
        <span className="text-sm text-gray-500 ml-auto">
          {visiblePeople.length} of {people.length}
        </span>
      </div>

      {isLoading ? (
        <div className="text-center py-12">
          <Loader className="animate-spin mx-auto mb-4" size={32} />
          <p>Loading...</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                {COLUMNS.map(col => (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    className="px-4 py-3 text-left font-semibold cursor-pointer select-none hover:bg-gray-200 whitespace-nowrap"
                    title="Click to sort"
                  >
                    {col.label}
                    <SortIcon column={col.key} />
                  </th>
                ))}
                {isAdmin && <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">Actions</th>}
              </tr>
              <tr className="bg-gray-50">
                {COLUMNS.map(col => (
                  <th key={col.key} className="px-2 py-2">
                    <input
                      type="text"
                      value={columnFilters[col.key] || ''}
                      onChange={e => setColumnFilter(col.key, e.target.value)}
                      placeholder="Filter..."
                      className="w-full px-2 py-1 text-xs font-normal border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </th>
                ))}
                {isAdmin && <th className="px-2 py-2" />}
              </tr>
            </thead>
            <tbody>
              {visiblePeople.map(person => (
                <tr key={person.id} className="border-b hover:bg-gray-50">
                  {COLUMNS.map(col => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 whitespace-nowrap ${col.key === 'last_name' || col.key === 'first_name' ? 'font-medium' : ''}`}
                    >
                      {col.display(person) || '-'}
                    </td>
                  ))}
                  {isAdmin && (
                    <td className="px-4 py-2 whitespace-nowrap text-right">
                      <button
                        onClick={() => setEditingPerson(person)}
                        title="Edit"
                        className="inline-flex items-center p-2 rounded hover:bg-blue-100 text-blue-600"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(person)}
                        disabled={deletingId === person.id}
                        title="Delete"
                        className="inline-flex items-center p-2 ml-1 rounded hover:bg-red-100 text-red-600 disabled:opacity-50"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {visiblePeople.length === 0 && (
                <tr>
                  <td colSpan={COLUMNS.length + (isAdmin ? 1 : 0)} className="px-4 py-8 text-center text-gray-500">
                    No people found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </MainLayout>
  );
};
