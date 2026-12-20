/**
 * Piste – Competition evaluation per athlete & Piste year
 * Top 3 results (by % of the age reference), competition points (max 30),
 * development vs. previous seasons (max 6), quality (max 5). Computed live by the backend.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MainLayout } from '../components/Layout/MainLayout';
import { resultService } from '../services/resultService';
import { CompetitionEvaluationRow } from '../types';
import { Loader, X, ChevronDown, ChevronRight } from 'lucide-react';

const fmt = (v: number | null | undefined, d = 1) => (v == null ? '-' : v.toFixed(d));
const pct = (v: number | null | undefined) => (v == null ? '-' : `${v.toFixed(1)}%`);

export const PisteCompetitionPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [years, setYears] = useState<number[]>([]);
  const [year, setYear] = useState<number>(parseInt(searchParams.get('year') || '', 10) || new Date().getFullYear());
  const [rows, setRows] = useState<CompetitionEvaluationRow[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [frozen, setFrozen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    resultService.getEvaluationYears().then(ys => {
      setYears(ys);
      if (!searchParams.get('year') && ys.length && !ys.includes(year)) setYear(ys[0]);
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError('');
    resultService
      .getEvaluation(year)
      .then(res => {
        if (cancelled) return;
        setRows(res.data || []);
        setSettings(res.settings || {});
        setFrozen(!!(res as unknown as { frozen?: boolean }).frozen);
      })
      .catch(err => !cancelled && setError(err.message))
      .finally(() => !cancelled && setIsLoading(false));
    const next = new URLSearchParams(searchParams);
    next.set('year', String(year));
    setSearchParams(next, { replace: true });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  const categories = useMemo(() => Array.from(new Set(rows.map(r => r.category || '-'))).sort(), [rows]);

  const visible = useMemo(() => {
    const term = search.toLowerCase();
    return rows.filter(r =>
      (categoryFilter === 'all' || (r.category || '-') === categoryFilter) &&
      (!term || `${r.first_name} ${r.last_name}`.toLowerCase().includes(term))
    );
  }, [rows, search, categoryFilter]);

  return (
    <MainLayout>
      <div className="mb-6">
        <h2 className="text-3xl font-bold text-gray-900">🏅 Piste – Competition evaluation</h2>
        <p className="text-gray-600 mt-1">
          Best three results of the season compared with the age reference → competition points (max 30),
          development vs. the previous seasons (max 6) and quality per dive (max 5).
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
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
          <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="px-3 py-2 border rounded-md">
            <option value="all">All</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="block text-sm font-medium text-gray-700 mb-1">Search athlete</label>
          <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name..." className="w-full px-3 py-2 border rounded-md" />
        </div>
      </div>

      {frozen && (
        <div className="mb-3 p-3 bg-gray-100 border border-gray-200 rounded text-xs text-gray-700">
          🔒 Piste year {year} is closed – this is the snapshot written at closing time (same data as the old tool), not a live calculation.
        </div>
      )}
      <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded text-xs text-blue-800">
        Rules: Top 3 by {settings.top3_by === 'points' ? 'raw points' : '% of the age reference'} across all heights ·
        quality {settings.quality_method === 'top_discipline' ? 'with the reference of the best result\'s discipline' : 'per result with its own discipline reference'} ·
        development window {String(settings.development_window_seasons ?? 3)} seasons · Elite and 1m/3m synchro of Jugend C/D excluded.
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-4 flex justify-between items-center">
          <span>{error}</span><button onClick={() => setError('')}><X size={16} /></button>
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-12"><Loader className="animate-spin mx-auto mb-4" size={32} /><p className="text-gray-600">Evaluating {year}...</p></div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-100 border-b">
              <tr>
                <th className="px-2 py-2" />
                <th className="px-3 py-2 text-left">Athlete</th>
                <th className="px-3 py-2 text-left">Cat.</th>
                <th className="px-3 py-2 text-right">Age</th>
                <th className="px-3 py-2 text-right">Results</th>
                <th className="px-3 py-2 text-right" title="Mean reference % of the best 3 results">Top3 Ø %</th>
                <th className="px-3 py-2 text-right font-bold" title="Competition performance points (max 30)">Perf. pts</th>
                <th className="px-3 py-2 text-right" title="Change of Top3 Ø % vs. mean of previous seasons">Development</th>
                <th className="px-3 py-2 text-right font-bold" title="Development points (max 6)">Dev. pts</th>
                <th className="px-3 py-2 text-right" title="Average points per dive vs. quality reference">Quality %</th>
                <th className="px-3 py-2 text-right font-bold" title="Quality points (max 5)">Qual. pts</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr><td colSpan={11} className="px-4 py-8 text-center text-gray-500">No evaluable results for {year}</td></tr>
              ) : visible.map(r => {
                const open = expanded === r.athlete_id;
                return (
                  <React.Fragment key={r.athlete_id}>
                    <tr className="border-b hover:bg-gray-50 cursor-pointer" onClick={() => setExpanded(open ? null : r.athlete_id)}>
                      <td className="px-2 py-2 text-gray-400">{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                      <td className="px-3 py-2 font-medium whitespace-nowrap">{r.last_name} {r.first_name}</td>
                      <td className="px-3 py-2">{r.category || '-'}</td>
                      <td className="px-3 py-2 text-right">{r.age}</td>
                      <td className="px-3 py-2 text-right text-gray-500">{r.results_count}</td>
                      <td className="px-3 py-2 text-right">{pct(r.refaverage)}</td>
                      <td className="px-3 py-2 text-right font-bold text-purple-700">{fmt(r.competition_points, 0)}</td>
                      <td className={`px-3 py-2 text-right ${r.development_pct == null ? 'text-gray-400' : r.development_pct < 0 ? 'text-red-600' : 'text-green-700'}`}>
                        {r.development_pct == null ? 'no previous season' : `${r.development_pct > 0 ? '+' : ''}${r.development_pct.toFixed(1)}%`}
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-purple-700">{fmt(r.development_points, 0)}</td>
                      <td className="px-3 py-2 text-right">{pct(r.quality_pct)}</td>
                      <td className="px-3 py-2 text-right font-bold text-purple-700">{fmt(r.quality_points, 0)}</td>
                    </tr>
                    {open && (
                      <tr className="bg-gray-50 border-b">
                        <td />
                        <td colSpan={10} className="px-3 py-3">
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div>
                              <div className="text-xs font-semibold text-gray-600 mb-1">Top 3 (count for the evaluation)</div>
                              <table className="w-full text-xs">
                                <thead><tr className="text-gray-500"><th className="text-left py-1">Competition</th><th className="text-left">Discipline</th><th className="text-right">Points</th><th className="text-right">Ref.</th><th className="text-right">%</th><th className="text-right">Ø/dive</th><th className="text-right">Qual. %</th></tr></thead>
                                <tbody>
                                  {r.top3.map(x => (
                                    <tr key={x.result_id} className="border-t">
                                      <td className="py-1">{x.competition}</td><td>{x.discipline}</td>
                                      <td className="text-right">{x.points.toFixed(2)}</td><td className="text-right text-gray-500">{x.ref_value.toFixed(1)}</td>
                                      <td className="text-right font-semibold">{x.ref_pct.toFixed(1)}%</td>
                                      <td className="text-right">{fmt(x.average_points, 2)}</td><td className="text-right">{pct(x.quality_pct)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <div>
                              <div className="text-xs font-semibold text-gray-600 mb-1">
                                All evaluable results {year} ({r.all_results.length})
                                {r.previous_refaverages.length > 0 && <span className="font-normal text-gray-500"> · previous seasons Top3 Ø: {r.previous_refaverages.map(v => `${v.toFixed(1)}%`).join(', ')}</span>}
                              </div>
                              <table className="w-full text-xs">
                                <tbody>
                                  {r.all_results.map(x => (
                                    <tr key={x.result_id} className="border-t">
                                      <td className="py-1">{x.competition}</td><td>{x.discipline}</td><td className="text-right">{x.points.toFixed(2)}</td><td className="text-right">{x.ref_pct.toFixed(1)}%</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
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
          <div className="px-4 py-2 text-xs text-gray-500 border-t">{visible.length} of {rows.length} athletes · click a row for details</div>
        </div>
      )}
    </MainLayout>
  );
};
