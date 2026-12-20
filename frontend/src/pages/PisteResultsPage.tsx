/**
 * Piste – Sporttest page
 *  - Overview: matrix athletes × disciplines (points, raw as tooltip) with totals per year
 *  - Station entry (admin): pick a station, enter raw values for all athletes of the year, save per row
 *  - Single athlete form (admin): all disciplines at once (add / edit)
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { pisteService } from '../services/pisteService';
import { api } from '../services/api';
import { Person, PisteDisciplineConfig, SporttestRow } from '../types';
import { Plus, Loader, Pencil, Trash2, X, Save, RefreshCw } from 'lucide-react';
import { AddSporttestForm } from '../components/Piste/AddSporttestForm';
import { rawToInput, inputToRaw, isNotPerformed, NA_TEXT } from '../utils/sporttest';

type Mode = 'overview' | 'station';

const fmt = (v: number | null | undefined, digits = 1) => (v == null ? '-' : v.toFixed(digits));

export const PisteResultsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const [searchParams, setSearchParams] = useSearchParams();

  const [config, setConfig] = useState<PisteDisciplineConfig | null>(null);
  const [years, setYears] = useState<number[]>([]);
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [rows, setRows] = useState<SporttestRow[]>([]);
  const [athletes, setAthletes] = useState<Person[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [mode, setMode] = useState<Mode>((searchParams.get('mode') as Mode) === 'station' && isAdmin ? 'station' : 'overview');
  const [station, setStation] = useState<string>('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingRow, setEditingRow] = useState<SporttestRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // station entry: draft text per athlete/discipline + dirty flags
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [savingAthlete, setSavingAthlete] = useState<string | null>(null);

  const disciplines = config?.disciplines ?? [];
  const stationDisciplines = useMemo(() => disciplines.filter(d => d.station === station), [disciplines, station]);

  // ---- loading -------------------------------------------------------------
  useEffect(() => {
    (async () => {
      try {
        const [cfg, yrs, athletesRes] = await Promise.all([
          pisteService.getDisciplines(),
          pisteService.getYears(),
          api.get<{ data: Person[] }>('/athletes'),
        ]);
        setConfig(cfg);
        setYears(yrs);
        setAthletes(athletesRes.data || []);
        if (cfg.stations.length) setStation(cfg.stations[0].key);
        const paramYear = parseInt(searchParams.get('year') || '', 10);
        if (paramYear) setYear(paramYear);
        else if (yrs.length && !yrs.includes(year)) setYear(yrs[0]);
      } catch (err: any) {
        setError(err.message || 'Could not load Piste configuration');
        setIsLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadRows = useCallback(async () => {
    if (!config) return;
    setIsLoading(true);
    setError('');
    try {
      // station mode needs all junior athletes (also those without results yet)
      const data = await pisteService.getSporttest(year, mode === 'station' || showAll);
      setRows(data);
      setDrafts({});
    } catch (err: any) {
      setError(err.message || 'Could not load Sporttest results');
    } finally {
      setIsLoading(false);
    }
  }, [config, year, mode, showAll]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    next.set('year', String(year));
    if (mode === 'station') next.set('mode', 'station'); else next.delete('mode');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, mode]);

  // ---- derived -------------------------------------------------------------
  const visibleRows = useMemo(() => {
    const term = search.toLowerCase();
    return rows.filter(r => !term || r.full_name.toLowerCase().includes(term) || (r.club || '').toLowerCase().includes(term));
  }, [rows, search]);

  const juniorCount = rows.filter(r => r.has_results).length;

  // ---- actions -------------------------------------------------------------
  const handleSaveForm = async (athleteId: string, values: Record<string, number | null>) => {
    setIsSubmitting(true);
    try {
      await pisteService.saveSporttest(athleteId, year, values);
      setShowAddForm(false);
      setEditingRow(null);
      await loadRows();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (row: SporttestRow) => {
    if (!confirm(`Delete all Sporttest values ${year} of ${row.first_name} ${row.last_name}?`)) return;
    setError('');
    try {
      await pisteService.deleteSporttest(row.athlete_id, year);
      await loadRows();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRecalculate = async () => {
    if (!confirm(`Recalculate all points and totals for ${year} with the current score tables?`)) return;
    setError('');
    setInfo('');
    try {
      const res = await pisteService.recalculateYear(year);
      setInfo(`Recalculated ${res.rows_updated} values of ${res.athletes} athletes.`);
      await loadRows();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const draftValue = (row: SporttestRow, name: string): string => {
    const d = drafts[row.athlete_id]?.[name];
    if (d !== undefined) return d;
    return rawToInput(row.values[name]?.raw);
  };

  const setDraft = (row: SporttestRow, name: string, text: string) =>
    setDrafts(prev => ({ ...prev, [row.athlete_id]: { ...(prev[row.athlete_id] || {}), [name]: text } }));

  const isDirty = (row: SporttestRow) => Object.keys(drafts[row.athlete_id] || {}).length > 0;

  const saveStationRow = async (row: SporttestRow) => {
    const changes = drafts[row.athlete_id] || {};
    const payload: Record<string, number | null> = {};
    for (const [name, text] of Object.entries(changes)) {
      const parsed = inputToRaw(text);
      if (parsed === 'invalid') {
        setError(`${row.full_name}: "${text}" is not a number (use ${NA_TEXT} for "not performed")`);
        return;
      }
      if (parsed === null) {
        if (row.values[name]?.raw != null) payload[name] = null;
        continue;
      }
      payload[name] = parsed;
    }
    if (Object.keys(payload).length === 0) {
      setDrafts(prev => { const n = { ...prev }; delete n[row.athlete_id]; return n; });
      return;
    }
    setSavingAthlete(row.athlete_id);
    setError('');
    try {
      const updated = await pisteService.saveSporttest(row.athlete_id, year, payload);
      setRows(prev => prev.map(r => (r.athlete_id === updated.athlete_id ? updated : r)));
      setDrafts(prev => { const n = { ...prev }; delete n[row.athlete_id]; return n; });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingAthlete(null);
    }
  };

  const onStationKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, row: SporttestRow) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveStationRow(row);
    }
  };

  // ---- render --------------------------------------------------------------
  return (
    <>
      {config && (showAddForm || editingRow) && (
        <AddSporttestForm
          athletes={athletes.filter(a => showAll || ['Jugend A', 'Jugend B', 'Jugend C', 'Jugend D'].includes(a.category))}
          config={config}
          year={year}
          existing={editingRow}
          onSubmit={handleSaveForm}
          onCancel={() => { setShowAddForm(false); setEditingRow(null); }}
          isLoading={isSubmitting}
        />
      )}

      <MainLayout>
        <div className="mb-6 flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">🏊 Piste – Sporttest</h2>
            <p className="text-gray-600 mt-1">
              Physical tests per athlete and year. Points come from the score tables; totals are updated on every save.
            </p>
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <button onClick={() => setShowAddForm(true)} className="flex items-center gap-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700">
                <Plus size={18} /> New Sporttest
              </button>
              <button onClick={handleRecalculate} title="Only needed after score table / age category changes" className="flex items-center gap-2 bg-gray-200 text-gray-700 px-3 py-2 rounded-lg hover:bg-gray-300">
                <RefreshCw size={16} /> Recalculate {year}
              </button>
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="mb-4 flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Piste year</label>
            <div className="flex gap-2 flex-wrap">
              {years.map(y => (
                <button key={y} onClick={() => setYear(y)} className={`px-3 py-2 rounded text-sm ${year === y ? 'bg-purple-600 text-white' : 'bg-gray-200'}`}>{y}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">View</label>
            <div className="flex rounded overflow-hidden border">
              <button onClick={() => setMode('overview')} className={`px-3 py-2 text-sm ${mode === 'overview' ? 'bg-purple-600 text-white' : 'bg-white'}`}>Overview</button>
              {isAdmin && (
                <button onClick={() => setMode('station')} className={`px-3 py-2 text-sm ${mode === 'station' ? 'bg-purple-600 text-white' : 'bg-white'}`}>Station entry</button>
              )}
            </div>
          </div>
          {mode === 'station' && config && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Station</label>
              <div className="flex gap-2 flex-wrap">
                {config.stations.map(s => (
                  <button key={s.key} onClick={() => setStation(s.key)} className={`px-3 py-2 rounded text-sm ${station === s.key ? 'bg-purple-600 text-white' : 'bg-gray-200'}`}>{s.label}</button>
                ))}
              </div>
            </div>
          )}
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or club..." className="w-full px-3 py-2 border rounded-md" />
          </div>
          {mode === 'overview' && (
            <label className="flex items-center gap-2 text-sm text-gray-700 pb-2">
              <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} />
              Show juniors without results
            </label>
          )}
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4 flex justify-between items-center">
            <span>{error}</span>
            <button onClick={() => setError('')}><X size={16} /></button>
          </div>
        )}
        {info && (
          <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded mb-4 flex justify-between items-center">
            <span>{info}</span>
            <button onClick={() => setInfo('')}><X size={16} /></button>
          </div>
        )}

        {isLoading || !config ? (
          <div className="text-center py-12">
            <Loader className="animate-spin mx-auto mb-4" size={32} />
            <p className="text-gray-600">Loading Sporttest {year}...</p>
          </div>
        ) : mode === 'overview' ? (
          /* ---------------- Overview matrix ---------------- */
          <div className="bg-white rounded-lg shadow overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-100 border-b">
                <tr>
                  <th className="px-2 py-2 text-left sticky left-0 bg-gray-100">Athlete</th>
                  <th className="px-2 py-2 text-left">Cat.</th>
                  <th className="px-2 py-2 text-left">Club</th>
                  {disciplines.map(d => (
                    <th key={d.name} className={`px-1 py-2 text-right whitespace-nowrap ${!d.scored ? 'text-gray-400' : ''}`} title={`${d.label}${d.unit ? ` (${d.unit})` : ''}${d.scored ? '' : ' – measurement only'}`}>
                      {d.label}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-right font-bold">Total</th>
                  <th className="px-2 py-2 text-right font-bold">Ø</th>
                  <th className="px-2 py-2 text-right font-bold" title="Piste points for the SOC total (from the PisteTotalinPoints score table)">Piste</th>
                  <th className="px-2 py-2 text-right">n</th>
                  {isAdmin && <th className="px-2 py-2" />}
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr><td colSpan={disciplines.length + 8} className="px-4 py-8 text-center text-gray-500">No Sporttest results for {year}</td></tr>
                ) : (
                  visibleRows.map(r => (
                    <tr key={r.athlete_id} className={`border-b hover:bg-gray-50 ${!r.has_results ? 'text-gray-400' : ''}`}>
                      <td className="px-2 py-1.5 font-medium whitespace-nowrap sticky left-0 bg-white">{r.last_name} {r.first_name}</td>
                      <td className="px-2 py-1.5 whitespace-nowrap">{r.category || '-'}</td>
                      <td className="px-2 py-1.5">{r.club || '-'}</td>
                      {disciplines.map(d => {
                        const v = r.values[d.name];
                        if (r.category && (d.not_applicable_for || []).includes(r.category)) {
                          return <td key={d.name} className="px-1 py-1.5 text-right text-gray-300" title={`${d.label}: not part of the test for ${r.category}`}>–</td>;
                        }
                        if (!v || v.raw == null) return <td key={d.name} className="px-1 py-1.5 text-right text-gray-300">·</td>;
                        if (isNotPerformed(v.raw)) return <td key={d.name} className="px-1 py-1.5 text-right text-gray-400" title={`${d.label}: not performed / injured`}>{NA_TEXT}</td>;
                        return (
                          <td key={d.name} className="px-1 py-1.5 text-right" title={`${d.label}: ${v.raw}${d.unit ? ' ' + d.unit : ''}`}>
                            {d.scored ? <span className={v.points === 0 ? 'text-red-500' : ''}>{fmt(v.points, 0)}</span> : <span className="text-gray-500">{v.raw}</span>}
                          </td>
                        );
                      })}
                      <td className="px-2 py-1.5 text-right font-bold">{fmt(r.total, 1)}</td>
                      <td className="px-2 py-1.5 text-right font-bold">{fmt(r.average, 2)}</td>
                      <td className="px-2 py-1.5 text-right font-bold text-purple-700">{fmt(r.piste_points, 0)}</td>
                      <td className="px-2 py-1.5 text-right text-gray-500">{r.count}</td>
                      {isAdmin && (
                        <td className="px-2 py-1 text-right whitespace-nowrap">
                          <button onClick={() => setEditingRow(r)} title="Edit all values" className="p-1 rounded hover:bg-blue-100 text-blue-600"><Pencil size={14} /></button>
                          {r.has_results && (
                            <button onClick={() => handleDelete(r)} title="Delete year" className="p-1 ml-1 rounded hover:bg-red-100 text-red-600"><Trash2 size={14} /></button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <div className="px-4 py-2 text-xs text-gray-500 border-t">
              {juniorCount} athletes with results in {year}. Cells show points (hover for the raw value); grey values are measurements without points; red 0 = performed with 0 points (counts); {NA_TEXT} = not performed / injured (excluded from the average).
            </div>
          </div>
        ) : (
          /* ---------------- Station entry ---------------- */
          <div className="bg-white rounded-lg shadow overflow-x-auto">
            <div className="px-4 py-3 text-sm text-gray-600 border-b bg-purple-50">
              Enter the raw values of <strong>{config.stations.find(s => s.key === station)?.label}</strong> for {year}.
              Press <kbd className="px-1 border rounded bg-white">Enter</kbd> or click save to store a row; points and totals are calculated immediately.
              Empty = not performed.
            </div>
            <table className="w-full text-sm">
              <thead className="bg-gray-100 border-b">
                <tr>
                  <th className="px-3 py-2 text-left">Athlete</th>
                  <th className="px-3 py-2 text-left">Cat.</th>
                  <th className="px-3 py-2 text-left">Club</th>
                  {stationDisciplines.map(d => (
                    <th key={d.name} className="px-2 py-2 text-left whitespace-nowrap">
                      {d.label} {d.unit && <span className="font-normal text-gray-400">({d.unit})</span>}
                    </th>
                  ))}
                  <th className="px-2 py-2 text-right">Ø</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {visibleRows.map(r => {
                  const dirty = isDirty(r);
                  return (
                    <tr key={r.athlete_id} className={`border-b ${dirty ? 'bg-yellow-50' : 'hover:bg-gray-50'}`}>
                      <td className="px-3 py-1.5 font-medium whitespace-nowrap">{r.last_name} {r.first_name}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap text-gray-600">{r.category || '-'}</td>
                      <td className="px-3 py-1.5 text-gray-600">{r.club || '-'}</td>
                      {stationDisciplines.map(d => {
                        const v = r.values[d.name];
                        if (r.category && (d.not_applicable_for || []).includes(r.category)) {
                          return <td key={d.name} className="px-2 py-1 text-gray-400 text-xs" title={`Not part of the test for ${r.category}`}>–</td>;
                        }
                        return (
                          <td key={d.name} className="px-2 py-1">
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={draftValue(r, d.name)}
                                onChange={e => setDraft(r, d.name, e.target.value)}
                                onKeyDown={e => onStationKeyDown(e, r)}
                                className="w-20 px-2 py-1 border rounded text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                              />
                              {d.scored && (
                                <button
                                  type="button"
                                  onClick={() => setDraft(r, d.name, draftValue(r, d.name) === NA_TEXT ? '' : NA_TEXT)}
                                  title="Not performed / injured (excluded from the average)"
                                  className={`px-1.5 py-1 text-xs rounded border ${draftValue(r, d.name) === NA_TEXT ? 'bg-gray-700 text-white border-gray-700' : 'text-gray-400 border-gray-300 hover:bg-gray-100'}`}
                                >
                                  {NA_TEXT}
                                </button>
                              )}
                              {d.scored && v?.points != null && !dirty && !v.not_performed && (
                                <span className={`text-xs ${v.points === 0 ? 'text-red-500' : 'text-gray-500'}`}>{fmt(v.points, 0)}p</span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-2 py-1.5 text-right font-semibold">{fmt(r.average, 2)}</td>
                      <td className="px-2 py-1 text-right">
                        <button
                          onClick={() => saveStationRow(r)}
                          disabled={!dirty || savingAthlete === r.athlete_id}
                          title="Save row"
                          className="p-1.5 rounded bg-purple-600 text-white disabled:opacity-30 hover:bg-purple-700"
                        >
                          {savingAthlete === r.athlete_id ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </MainLayout>
    </>
  );
};
