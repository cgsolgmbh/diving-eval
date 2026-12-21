import { useState, useEffect } from 'react';
import { Person, JudgeEvaluation } from '../../types';
import { judgesService } from '../../services/judgesService';
import { api } from '../../services/api';
import { formatSwissDate, toIsoFormat, toSwissFormat, todayIso } from '../../utils/date';
import { Loader, Trash2, X } from 'lucide-react';

interface JudgeEvaluationsModalProps {
  judge: Person;
  canEdit: boolean;
  onClose: () => void;
  /** Called whenever evaluations changed (so the list can refresh its summary) */
  onChanged?: () => void;
}

const inputClass = 'w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500';

export const JudgeEvaluationsModal = ({ judge, canEdit, onClose, onChanged }: JudgeEvaluationsModalProps) => {
  const [evaluations, setEvaluations] = useState<JudgeEvaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dateText, setDateText] = useState(toSwissFormat(todayIso()));
  const [competition, setCompetition] = useState('');
  const [percent, setPercent] = useState('');
  const [competitions, setCompetitions] = useState<{ id: number; name: string; start_date: string }[]>([]);
  const [passPercent, setPassPercent] = useState(91);

  useEffect(() => {
    api.get<{ data: { id: number; name: string; start_date: string }[] }>('/competitions')
      .then(r => setCompetitions(r.data || []))
      .catch(() => undefined);
    judgesService.getOptions().then(o => setPassPercent(o.pass_percent)).catch(() => undefined);
  }, []);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    judgesService
      .getEvaluations(judge.id)
      .then(setEvaluations)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [judge.id]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const iso = toIsoFormat(dateText);
    if (!iso) {
      setError('Date must be dd.mm.yyyy');
      return;
    }
    const pct = percent.trim() === '' ? null : Number(percent.replace(',', '.'));
    if (pct !== null && (Number.isNaN(pct) || pct < 0 || pct > 100)) {
      setError('Percent must be between 0 and 100');
      return;
    }
    setSaving(true);
    try {
      const list = await judgesService.addEvaluation(judge.id, {
        evaluation_date: iso,
        competition: competition.trim() || undefined,
        percent: pct,
        notes: notes.trim() || undefined,
      });
      setEvaluations(list);
      setCompetition('');
      setPercent('');
      setNotes('');
      onChanged?.();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ev: JudgeEvaluation) => {
    if (!confirm(`Delete evaluation from ${formatSwissDate(ev.evaluation_date)}${ev.competition ? ` (${ev.competition})` : ''}?`)) return;
    setError(null);
    try {
      const list = await judgesService.deleteEvaluation(judge.id, ev.id);
      setEvaluations(list);
      onChanged?.();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full mx-4 my-8 p-6">
        <div className="flex justify-between items-start mb-4">
          <div>
            <h2 className="text-xl font-bold">Evaluations: {judge.first_name} {judge.last_name}</h2>
            <p className="text-sm text-gray-500">
              Passed from {passPercent}% achieved (preliminary rule). Pick a competition from the list or type any text.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-800">
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>
        )}

        {canEdit && (
          <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-6 p-4 bg-gray-50 rounded-lg border">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Date *</label>
              <input type="text" placeholder="dd.mm.yyyy" value={dateText} onChange={e => setDateText(e.target.value)} required className={inputClass} />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Competition</label>
              <input type="text" list="judge-eval-competitions" value={competition} onChange={e => setCompetition(e.target.value)} placeholder="select or type…" className={inputClass} />
              <datalist id="judge-eval-competitions">
                {competitions.map(c => <option key={c.id} value={c.name}>{formatSwissDate(c.start_date)}</option>)}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">% achieved</label>
              <input type="text" inputMode="decimal" value={percent} onChange={e => setPercent(e.target.value)} placeholder="0–100" className={inputClass} />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
              <input type="text" value={notes} onChange={e => setNotes(e.target.value)} className={inputClass} />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={saving} className="w-full px-4 py-2 text-white bg-blue-600 rounded-md hover:bg-blue-700 font-medium disabled:opacity-50">
                {saving ? 'Saving...' : 'Add'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="text-center py-8">
            <Loader className="animate-spin mx-auto" size={24} />
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Date</th>
                <th className="px-3 py-2 text-left font-semibold">Competition</th>
                <th className="px-3 py-2 text-right font-semibold">%</th>
                <th className="px-3 py-2 text-left font-semibold">Result</th>
                <th className="px-3 py-2 text-left font-semibold">Notes</th>
                {canEdit && <th className="px-3 py-2" />}
              </tr>
            </thead>
            <tbody>
              {evaluations.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 6 : 5} className="px-3 py-6 text-center text-gray-500">No evaluations yet</td>
                </tr>
              ) : (
                evaluations.map(ev => (
                  <tr key={ev.id} className="border-b hover:bg-gray-50">
                    <td className="px-3 py-2 whitespace-nowrap">{formatSwissDate(ev.evaluation_date)}</td>
                    <td className="px-3 py-2">{ev.competition || '-'}</td>
                    <td className="px-3 py-2 text-right font-mono">{ev.percent != null ? `${ev.percent}%` : '-'}</td>
                    <td className="px-3 py-2">
                      {ev.passed == null ? <span className="text-gray-400">-</span>
                        : ev.passed ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">passed</span>
                        : <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">failed</span>}
                    </td>
                    <td className="px-3 py-2 text-gray-600">{ev.notes || ''}</td>
                    {canEdit && (
                      <td className="px-3 py-2 text-right">
                        <button onClick={() => handleDelete(ev)} title="Delete" className="p-1 rounded hover:bg-red-100 text-red-600">
                          <Trash2 size={16} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
