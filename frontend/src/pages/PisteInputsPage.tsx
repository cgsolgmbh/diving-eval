/**
 * Piste – Inputs: training questionnaire (Q1–Q10), training hours & start year, environment, Mirwald stage,
 * flags (injured / foreign / withdrawn). One row per junior athlete, saved per row (admin).
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { socService, InputsPayload } from '../services/socService';
import { pisteService } from '../services/pisteService';
import { PisteInputsConfig, PisteInputsRow } from '../types';
import { Loader, Save, X, Lock } from 'lucide-react';

type Draft = Record<string, string | boolean>;

const NUMERIC_KEYS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'trainingtime', 'trainingsince', 'environment', 'mirwald'];
const FLAG_KEYS = ['injured', 'foreign'] as const;

export const PisteInputsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const [searchParams, setSearchParams] = useSearchParams();
  const [config, setConfig] = useState<PisteInputsConfig | null>(null);
  const [years, setYears] = useState<number[]>([]);
  const [year, setYear] = useState<number>(parseInt(searchParams.get('year') || '', 10) || new Date().getFullYear());
  const [rows, setRows] = useState<PisteInputsRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [frozen, setFrozen] = useState(false);

  useEffect(() => {
    Promise.all([socService.getInputsConfig(), pisteService.getYears()])
      .then(([cfg, ys]) => {
        setConfig(cfg);
        setYears(ys);
        if (!searchParams.get('year') && ys.length && !ys.includes(year)) setYear(ys[0]);
      })
      .catch(err => { setError(err.message || 'Could not load configuration'); setIsLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async () => {
    if (!config) return;
    setIsLoading(true);
    setError('');
    try {
      const res = await socService.getInputs(year);
      setRows(res.rows);
      setFrozen(res.frozen);
      setDrafts({});
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [config, year]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    next.set('year', String(year));
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const canEdit = isAdmin && !frozen;

  const visible = useMemo(() => {
    const term = search.toLowerCase();
    return rows.filter(r => !term || `${r.first_name} ${r.last_name}`.toLowerCase().includes(term) || (r.club || '').toLowerCase().includes(term));
  }, [rows, search]);

  const value = (r: PisteInputsRow, key: string): string | boolean => {
    const d = drafts[r.athlete_id]?.[key];
    if (d !== undefined) return d;
    const v = r[key];
    if (FLAG_KEYS.includes(key as typeof FLAG_KEYS[number])) return !!v;
    if (key === 'withdrawn') return v == null ? '' : String(v);
    return v == null ? '' : String(v);
  };

  const setDraft = (r: PisteInputsRow, key: string, v: string | boolean) =>
    setDrafts(prev => ({ ...prev, [r.athlete_id]: { ...(prev[r.athlete_id] || {}), [key]: v } }));

  const isDirty = (r: PisteInputsRow) => Object.keys(drafts[r.athlete_id] || {}).length > 0;

  const saveRow = async (r: PisteInputsRow) => {
    const changes = drafts[r.athlete_id] || {};
    const payload: InputsPayload = {};
    for (const [key, v] of Object.entries(changes)) {
      if (FLAG_KEYS.includes(key as typeof FLAG_KEYS[number])) {
        (payload as Record<string, unknown>)[key] = !!v;
        continue;
      }
      if (key === 'withdrawn') {
        (payload as Record<string, unknown>)[key] = String(v);
        continue;
      }
      const text = String(v).trim().replace(',', '.');
      if (text === '') {
        (payload as Record<string, unknown>)[key] = null;
        continue;
      }
      const num = Number(text);
      if (Number.isNaN(num)) {
        setError(`${r.first_name} ${r.last_name}: "${text}" is not a number`);
        return;
      }
      (payload as Record<string, unknown>)[key] = num;
    }
    setSaving(r.athlete_id);
    setError('');
    try {
      await socService.saveInputs(r.athlete_id, year, payload);
      const fresh = await socService.getInputs(year);
      setRows(fresh.rows);
      setDrafts(prev => { const n = { ...prev }; delete n[r.athlete_id]; return n; });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(null);
    }
  };

  const numInput = (r: PisteInputsRow, key: string, opts: { min?: number; max?: number; step?: number; width?: string; placeholder?: string } = {}) => (
    <input
      type="text"
      inputMode="decimal"
      value={String(value(r, key))}
      onChange={e => setDraft(r, key, e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveRow(r); } }}
      disabled={!canEdit}
      placeholder={opts.placeholder}
      className={`${opts.width || 'w-14'} px-1.5 py-1 border rounded text-sm text-right focus:outline-none focus:ring-2 focus:ring-purple-600 disabled:bg-gray-50 disabled:text-gray-500`}
    />
  );

  const selectInput = (r: PisteInputsRow, key: string, choices: number[]) => (
    <select
      value={String(value(r, key))}
      onChange={e => setDraft(r, key, e.target.value)}
      disabled={!canEdit}
      className="px-1.5 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 disabled:bg-gray-50"
    >
      <option value="">–</option>
      {choices.map(c => <option key={c} value={String(c)}>{c}</option>)}
    </select>
  );

  return (
    <MainLayout>
      <div className="mb-6">
        <h2 className="text-3xl font-bold text-gray-900">📝 Piste – Inputs</h2>
        <p className="text-gray-600 mt-1">
          Training questionnaire (each item 0–2, in 0.5 steps; Q2–Q5 and Q7–Q10 = training performance, Q1 + Q6 = resilience),
          training hours per week, year of training start, environment (0–2), Mirwald stage (1–3) and status flags.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Piste year</label>
          <div className="flex gap-2 flex-wrap">
            {years.map(y => (
              <button key={y} onClick={() => setYear(y)} className={`px-3 py-2 rounded text-sm ${year === y ? 'bg-purple-600 text-white' : 'bg-gray-200'}`}>{y}</button>
            ))}
          </div>
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
          <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or club..." className="w-full px-3 py-2 border rounded-md" />
        </div>
        {frozen && (
          <span className="flex items-center gap-1 text-sm text-gray-500 pb-2"><Lock size={14} /> Piste year {year} is closed (read-only)</span>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4 flex justify-between items-center">
          <span>{error}</span><button onClick={() => setError('')}><X size={16} /></button>
        </div>
      )}

      {isLoading || !config ? (
        <div className="text-center py-12"><Loader className="animate-spin mx-auto mb-4" size={32} /><p className="text-gray-600">Loading inputs {year}...</p></div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-gray-100 border-b">
              <tr>
                <th className="px-2 py-2 text-left sticky left-0 bg-gray-100">Athlete</th>
                <th className="px-2 py-2 text-left">Cat.</th>
                {config.questionnaire.map(q => (
                  <th key={q.key} className={`px-1 py-2 text-right ${q.group === 'resilience' ? 'text-blue-700' : ''}`} title={q.group === 'resilience' ? 'Resilience item' : 'Training performance item'}>{q.key.toUpperCase()}</th>
                ))}
                <th className="px-1 py-2 text-right" title="Training hours per week">h/week</th>
                <th className="px-1 py-2 text-right" title="Year the athlete started training">since</th>
                <th className="px-1 py-2 text-left" title="Environment 0–2">Env.</th>
                <th className="px-1 py-2 text-left" title="Mirwald biological development stage 1–3">Mirwald</th>
                <th className="px-1 py-2 text-center" title="Information only – no effect on the card">Injured</th>
                <th className="px-1 py-2 text-center" title="No National card possible (max. Regional)">Foreign</th>
                <th className="px-1 py-2 text-left" title="Full = no card; National only = Regional card still possible">Withdrawn</th>
                {canEdit && <th className="px-2 py-2" />}
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr><td colSpan={20} className="px-4 py-8 text-center text-gray-500">No junior athletes for {year}</td></tr>
              ) : visible.map(r => {
                const dirty = isDirty(r);
                return (
                  <tr key={r.athlete_id} className={`border-b ${dirty ? 'bg-yellow-50' : r.has_data ? 'hover:bg-gray-50' : 'text-gray-400 hover:bg-gray-50'}`}>
                    <td className="px-2 py-1 font-medium whitespace-nowrap sticky left-0 bg-white">{r.last_name} {r.first_name}</td>
                    <td className="px-2 py-1 whitespace-nowrap">{r.category}</td>
                    {config.questionnaire.map(q => <td key={q.key} className="px-1 py-1">{numInput(r, q.key, { width: 'w-12' })}</td>)}
                    <td className="px-1 py-1">{numInput(r, 'trainingtime', { width: 'w-14' })}</td>
                    <td className="px-1 py-1">{numInput(r, 'trainingsince', { width: 'w-16', placeholder: 'yyyy' })}</td>
                    <td className="px-1 py-1">{selectInput(r, 'environment', config.environment)}</td>
                    <td className="px-1 py-1">{selectInput(r, 'mirwald', config.mirwald)}</td>
                    {FLAG_KEYS.map(k => (
                      <td key={k} className="px-1 py-1 text-center">
                        <input type="checkbox" checked={!!value(r, k)} onChange={e => setDraft(r, k, e.target.checked)} disabled={!canEdit} />
                      </td>
                    ))}
                    <td className="px-1 py-1">
                      <select
                        value={String(value(r, 'withdrawn'))}
                        onChange={e => setDraft(r, 'withdrawn', e.target.value)}
                        disabled={!canEdit}
                        className="px-1.5 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 disabled:bg-gray-50"
                      >
                        {config.withdrawn_options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </td>
                    {canEdit && (
                      <td className="px-2 py-1 text-right">
                        <button onClick={() => saveRow(r)} disabled={!dirty || saving === r.athlete_id} title="Save row" className="p-1.5 rounded bg-purple-600 text-white disabled:opacity-30 hover:bg-purple-700">
                          {saving === r.athlete_id ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="px-4 py-2 text-xs text-gray-500 border-t">
            {rows.filter(r => r.has_data).length} of {rows.length} athletes have inputs for {year}. Press Enter or the save button to store a row.
          </div>
        </div>
      )}
    </MainLayout>
  );
};
