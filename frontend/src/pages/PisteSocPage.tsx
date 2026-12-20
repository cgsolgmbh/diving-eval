/**
 * Piste – SOC total & Talent Card per athlete and Piste year (computed live).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MainLayout } from '../components/Layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { socService } from '../services/socService';
import { pisteService } from '../services/pisteService';
import { PisteYearStatus, SocField, SocRow } from '../types';
import { Loader, X, ChevronDown, ChevronRight, Upload, AlertTriangle, Lock, Unlock } from 'lucide-react';

const FIELD_LABELS: Record<SocField, { label: string; max: string; title: string }> = {
  competitions: { label: 'Perf.', max: '30', title: 'Competition performance (Top3 Ø % → points)' },
  compenhancement: { label: 'Dev.', max: '6', title: 'Development vs. previous seasons' },
  quality: { label: 'Qual.', max: '5', title: 'Quality (average per dive vs. reference)' },
  piste: { label: 'Sporttest', max: '18', title: 'Sporttest (PisteTotalinPoints)' },
  trainingperf: { label: 'Train.', max: '16', title: 'Training performance Q2–Q5 + Q7–Q10' },
  resilience: { label: 'Resil.', max: '4', title: 'Resilience Q1 + Q6' },
  trainingtime: { label: 'Hours', max: '2', title: 'Training hours per week (reference table by age)' },
  trainingsince: { label: 'Years', max: '2', title: 'Years since training start (reference table by age)' },
  toolenvironment: { label: 'Env.', max: '2', title: 'Environment' },
  bioagevalue: { label: 'Bio', max: '±1', title: 'Birth quarter (q1 −1 … q4 +1)' },
  mirwaldvalue: { label: 'Mirwald', max: '±1', title: 'Biological development stage (1 −1, 2 0, 3 +1)' },
};

const fmt = (v: number | null | undefined, d = 1) => (v == null ? '–' : v.toFixed(d).replace(/\.0$/, ''));

const cardBadge = (card: SocRow['talentcard']) => {
  const cls = card === 'National' ? 'bg-green-600 text-white' : card === 'Regional' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600';
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${cls}`}>{card === 'noCard' ? 'no card' : card}</span>;
};

export const PisteSocPage: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const [searchParams, setSearchParams] = useSearchParams();
  const [years, setYears] = useState<number[]>([]);
  const [year, setYear] = useState<number>(parseInt(searchParams.get('year') || '', 10) || new Date().getFullYear());
  const [rows, setRows] = useState<SocRow[]>([]);
  const [fields, setFields] = useState<SocField[]>([]);
  const [frozen, setFrozen] = useState(false);
  const [yearStatus, setYearStatus] = useState<PisteYearStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [search, setSearch] = useState('');
  const [cardFilter, setCardFilter] = useState<'all' | 'National' | 'Regional' | 'noCard'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    pisteService.getYears().then(ys => {
      setYears(ys);
      if (!searchParams.get('year') && ys.length && !ys.includes(year)) setYear(ys[0]);
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = async () => {
    setIsLoading(true);
    setError('');
    try {
      const res = await socService.getSoc(year);
      setRows(res.rows);
      setFields(res.fields as SocField[]);
      setFrozen(res.frozen);
      setYearStatus(res.yearStatus);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    const next = new URLSearchParams(searchParams);
    next.set('year', String(year));
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const categories = useMemo(() => Array.from(new Set(rows.map(r => r.category))).sort(), [rows]);
  const visible = useMemo(() => {
    const term = search.toLowerCase();
    return rows.filter(r =>
      (cardFilter === 'all' || r.talentcard === cardFilter) &&
      (categoryFilter === 'all' || r.category === categoryFilter) &&
      (!term || `${r.first_name} ${r.last_name}`.toLowerCase().includes(term))
    );
  }, [rows, search, cardFilter, categoryFilter]);

  const counts = useMemo(() => ({
    National: rows.filter(r => r.talentcard === 'National').length,
    Regional: rows.filter(r => r.talentcard === 'Regional').length,
    noCard: rows.filter(r => r.talentcard === 'noCard').length,
  }), [rows]);

  const handlePublish = async () => {
    if (!confirm(`Write the current SOC values of ${year} into the v2 table (socadditionalvalues)? Existing rows of ${year} are overwritten.`)) return;
    setError('');
    setInfo('');
    try {
      const res = await socService.publishSoc(year);
      setInfo(`Published ${res.athletes} athletes for ${res.year}.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleClose = async () => {
    const note = prompt(
      `Close Piste year ${year}?\n\nThe current SOC values and Top 3 are stored as the final snapshot, and the year becomes read-only ` +
      `(no Sporttest / result / input changes, no recalculation). Later changes to score or reference tables will not affect ${year}.\n\nOptional note:`
    );
    if (note === null) return;
    setError('');
    setInfo('');
    try {
      const res = await socService.closeYear(year, note || undefined);
      setInfo(`Piste year ${res.year} closed: ${res.soc_rows} SOC rows and ${res.top3_rows} Top3 rows stored.`);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReopen = async () => {
    if (!confirm(`Reopen Piste year ${year}? Values will be computed live again and can be changed until the year is closed once more.`)) return;
    setError('');
    setInfo('');
    try {
      await socService.reopenYear(year);
      setInfo(`Piste year ${year} reopened.`);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const reopenable = frozen && year > 2026;

  return (
    <MainLayout>
      <div className="mb-6 flex flex-wrap justify-between items-start gap-3">
        <div>
          <h2 className="text-3xl font-bold text-gray-900">🎫 Piste – SOC & Talent Card</h2>
          <p className="text-gray-600 mt-1">
            All Piste components summed per athlete (max 87). A card requires the SOC minimum for the age
            <strong> and</strong> a team flag from a competition of the same Piste year.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {frozen ? (
            <span className="flex items-center gap-1 text-sm text-gray-600 bg-gray-100 border border-gray-200 px-3 py-1.5 rounded-lg" title={yearStatus?.note || ''}>
              <Lock size={14} /> Piste year {year} is closed{yearStatus?.closed_at ? ` (${yearStatus.closed_at.slice(0, 10)}${yearStatus.closed_by ? `, ${yearStatus.closed_by}` : ''})` : ''} – snapshot
            </span>
          ) : (
            <span className="flex items-center gap-1 text-sm text-green-700 bg-green-50 border border-green-200 px-3 py-1.5 rounded-lg">
              <Unlock size={14} /> Piste year {year} is open – values computed live
            </span>
          )}
          {isAdmin && !frozen && (
            <div className="flex gap-2">
              <button onClick={handleClose} title="Store the final snapshot and freeze the year" className="flex items-center gap-2 bg-purple-600 text-white px-3 py-2 rounded-lg hover:bg-purple-700">
                <Lock size={16} /> Close Piste year {year}
              </button>
              <button onClick={handlePublish} title="Write the live values into socadditionalvalues without closing (old tool views)" className="flex items-center gap-2 bg-gray-200 text-gray-700 px-3 py-2 rounded-lg hover:bg-gray-300">
                <Upload size={16} /> Publish to v2 table
              </button>
            </div>
          )}
          {isAdmin && reopenable && (
            <button onClick={handleReopen} className="flex items-center gap-2 bg-gray-200 text-gray-700 px-3 py-2 rounded-lg hover:bg-gray-300">
              <Unlock size={16} /> Reopen {year}
            </button>
          )}
        </div>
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
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Card</label>
          <div className="flex rounded overflow-hidden border text-sm">
            {(['all', 'National', 'Regional', 'noCard'] as const).map(c => (
              <button key={c} onClick={() => setCardFilter(c)} className={`px-3 py-2 ${cardFilter === c ? 'bg-purple-600 text-white' : 'bg-white'}`}>
                {c === 'all' ? `All (${rows.length})` : c === 'noCard' ? `No card (${counts.noCard})` : `${c} (${counts[c]})`}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
          <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="px-3 py-2 border rounded-md">
            <option value="all">All</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex-1 min-w-[180px]">
          <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
          <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name..." className="w-full px-3 py-2 border rounded-md" />
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4 flex justify-between items-center"><span>{error}</span><button onClick={() => setError('')}><X size={16} /></button></div>
      )}
      {info && (
        <div className="bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded mb-4 flex justify-between items-center"><span>{info}</span><button onClick={() => setInfo('')}><X size={16} /></button></div>
      )}

      {isLoading ? (
        <div className="text-center py-12"><Loader className="animate-spin mx-auto mb-4" size={32} /><p className="text-gray-600">Computing SOC {year}...</p></div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-gray-100 border-b">
              <tr>
                <th className="px-1 py-2" />
                <th className="px-2 py-2 text-left sticky left-0 bg-gray-100">Athlete</th>
                <th className="px-2 py-2 text-left">Cat.</th>
                <th className="px-2 py-2 text-right">Age</th>
                {fields.map(f => (
                  <th key={f} className="px-1 py-2 text-right whitespace-nowrap" title={FIELD_LABELS[f]?.title}>
                    {FIELD_LABELS[f]?.label || f}<span className="block text-[10px] font-normal text-gray-400">max {FIELD_LABELS[f]?.max}</span>
                  </th>
                ))}
                <th className="px-2 py-2 text-right font-bold">Total</th>
                <th className="px-2 py-2 text-right" title="Minimum for Regional / National at this age">Min R / N</th>
                <th className="px-2 py-2 text-center" title="Team flag from competition results (Regional / National)">Comp R / N</th>
                <th className="px-2 py-2 text-left">Card</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr><td colSpan={fields.length + 9} className="px-4 py-8 text-center text-gray-500">No athletes for {year}</td></tr>
              ) : visible.map(r => {
                const open = expanded === r.athlete_id;
                return (
                  <React.Fragment key={r.athlete_id}>
                    <tr className="border-b hover:bg-gray-50 cursor-pointer" onClick={() => setExpanded(open ? null : r.athlete_id)}>
                      <td className="px-1 py-1.5 text-gray-400">{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                      <td className="px-2 py-1.5 font-medium whitespace-nowrap sticky left-0 bg-white">
                        {r.last_name} {r.first_name}
                        {r.inputs.injured && <span className="ml-1 text-amber-600" title="injured">🩹</span>}
                        {(r.inputs.foreign || r.foreign_any_year) && <span className="ml-1 text-gray-500" title="foreign (max. Regional)">🌍</span>}
                        {r.inputs.withdrawn && <span className="ml-1 text-gray-500" title={r.inputs.withdrawn === 'full' ? 'withdrawn (no card)' : 'withdrawn from National (Regional possible)'}>{r.inputs.withdrawn === 'full' ? '⛔' : '⛔N'}</span>}
                      </td>
                      <td className="px-2 py-1.5 whitespace-nowrap">{r.category}</td>
                      <td className="px-2 py-1.5 text-right">{r.age}</td>
                      {fields.map(f => {
                        const v = r.values[f];
                        return <td key={f} className={`px-1 py-1.5 text-right ${v == null ? 'text-gray-300' : ''}`}>{fmt(v)}</td>;
                      })}
                      <td className="px-2 py-1.5 text-right font-bold text-purple-700">{fmt(r.total)}</td>
                      <td className="px-2 py-1.5 text-right whitespace-nowrap">
                        <span className={r.pisteminregio ? 'text-green-700 font-semibold' : 'text-gray-400'}>{fmt(r.regio_min, 0)}</span>
                        {' / '}
                        <span className={r.pisteminnational ? 'text-green-700 font-semibold' : 'text-gray-400'}>{r.national_min != null && r.national_min >= 1000 ? '–' : fmt(r.national_min, 0)}</span>
                      </td>
                      <td className="px-2 py-1.5 text-center whitespace-nowrap">
                        <span className={r.comp_regionalteam ? 'text-green-700 font-semibold' : 'text-gray-300'}>R</span>
                        {' / '}
                        <span className={r.comp_nationalteam ? 'text-green-700 font-semibold' : 'text-gray-300'}>N</span>
                      </td>
                      <td className="px-2 py-1.5">{cardBadge(r.talentcard)}</td>
                    </tr>
                    {open && (
                      <tr className="bg-gray-50 border-b">
                        <td />
                        <td colSpan={fields.length + 8} className="px-3 py-3 text-xs">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                              <div className="font-semibold text-gray-700 mb-1">Competition</div>
                              {r.competition ? (
                                <ul className="space-y-0.5 text-gray-700">
                                  <li>Top3 Ø: {fmt(r.competition.refaverage)}% → {fmt(r.values.competitions, 0)} pts ({r.competition.results_count} results)</li>
                                  <li>Development: {r.competition.development_pct == null ? 'no previous season' : `${r.competition.development_pct > 0 ? '+' : ''}${r.competition.development_pct.toFixed(1)}%`} → {fmt(r.values.compenhancement, 0)} pts</li>
                                  <li>Quality: {fmt(r.competition.quality_pct)}% → {fmt(r.values.quality, 0)} pts</li>
                                </ul>
                              ) : <span className="text-gray-400">no evaluable competition results</span>}
                            </div>
                            <div>
                              <div className="font-semibold text-gray-700 mb-1">Training & environment</div>
                              <ul className="space-y-0.5 text-gray-700">
                                <li>Questionnaire: {Object.entries(r.inputs.q).filter(([, v]) => v != null).map(([k, v]) => `${k.toUpperCase()}=${v}`).join(' ') || <span className="text-gray-400">not entered</span>}</li>
                                <li>Hours/week: {r.inputs.trainingtime ?? '–'} → {fmt(r.values.trainingtime)} pts · since {r.inputs.trainingsince ?? '–'} → {fmt(r.values.trainingsince)} pts</li>
                                <li>Environment: {r.inputs.environment ?? '–'} · Mirwald: {r.inputs.mirwald ?? '–'} → {fmt(r.values.mirwaldvalue)} · Bio: {fmt(r.values.bioagevalue)}</li>
                              </ul>
                            </div>
                            <div>
                              <div className="font-semibold text-gray-700 mb-1">Card decision</div>
                              <ul className="space-y-0.5 text-gray-700">
                                <li>Total {fmt(r.total)} ≥ Regional min {fmt(r.regio_min, 0)}: {r.pisteminregio ? 'yes' : 'no'} · ≥ National min {r.national_min != null && r.national_min >= 1000 ? 'n/a' : fmt(r.national_min, 0)}: {r.pisteminnational ? 'yes' : 'no'}</li>
                                <li>Competition team flag: Regional {r.comp_regionalteam ? 'yes' : 'no'} · National {r.comp_nationalteam ? 'yes' : 'no'}</li>
                                {(r.inputs.foreign || r.foreign_any_year) && <li className="text-gray-600">Foreign → National not possible</li>}
                                {r.inputs.withdrawn === 'full' && <li className="text-gray-600">Withdrawn (full) → no card</li>}
                                {r.inputs.withdrawn === 'national' && <li className="text-gray-600">Withdrawn from National → Regional still possible</li>}
                                {r.missing.length > 0 && (
                                  <li className="flex items-center gap-1 text-amber-700"><AlertTriangle size={12} /> missing: {r.missing.map(m => FIELD_LABELS[m as SocField]?.label || m).join(', ')}</li>
                                )}
                              </ul>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          <div className="px-4 py-2 text-xs text-gray-500 border-t">{visible.length} of {rows.length} athletes · click a row for the breakdown · values are computed live from Sporttest, results and inputs</div>
        </div>
      )}
    </MainLayout>
  );
};
