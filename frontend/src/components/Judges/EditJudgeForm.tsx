import { useState } from 'react';
import { Person } from '../../types';
import { judgesService } from '../../services/judgesService';
import { toSwissFormat, toIsoFormat } from '../../utils/date';

interface EditJudgeFormProps {
  judge: Person;
  onClose: () => void;
  onSuccess: () => void;
}

const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500';

export const EditJudgeForm = ({ judge, onClose, onSuccess }: EditJudgeFormProps) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCourseText, setLastCourseText] = useState(toSwissFormat(judge.last_course_date));
  const [formData, setFormData] = useState({
    judge_level: judge.judge_level || '',
    status: (judge.judge_status || 'active') as 'active' | 'inactive',
    notes: judge.judge_notes || '',
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const courseIso = toIsoFormat(lastCourseText);
    if (lastCourseText && !courseIso) {
      setError('Last course date must be dd.mm.yyyy');
      return;
    }
    setLoading(true);
    try {
      await judgesService.update(judge.id, {
        judge_level: formData.judge_level.trim(),
        status: formData.status,
        last_course_date: courseIso || '',
        notes: formData.notes.trim(),
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-lg max-w-md w-full mx-4 p-6">
        <h2 className="text-xl font-bold mb-4">Edit Judge: {judge.first_name} {judge.last_name}</h2>

        {error && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Diploma level</label>
            <input
              type="text"
              name="judge_level"
              value={formData.judge_level}
              onChange={handleChange}
              placeholder="e.g. Regional, National, FINA"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select name="status" value={formData.status} onChange={handleChange} className={inputClass}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div>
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

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea name="notes" value={formData.notes} onChange={handleChange} rows={3} className={inputClass} />
          </div>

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
