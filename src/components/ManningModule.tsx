import { useState } from 'react';
import { Users, Pencil, Save, X, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { StatCard } from './StatCard';
import { updateUnitManning } from '../lib/dataService';
import {
  buildUnitTreeList,
  calcPercent,
  canEditModule,
  formatDateTime,
  formatPercent,
  getRateTone,
  getScopedUnits,
} from '../lib/format';
import type { DashboardBundle, Unit, UserProfile } from '../types';

interface ManningModuleProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onChanged: () => Promise<void>;
}

export function ManningModule({
  profile,
  bundle,
  selectedUnitId,
  onChanged,
}: ManningModuleProps) {
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [authorized, setAuthorized] = useState(0);
  const [current, setCurrent] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const scopedUnits = getScopedUnits(bundle.units, selectedUnitId);
  const scopedTree = buildUnitTreeList(scopedUnits);

  const rows = scopedTree.map(({ unit, depth }) => {
    const rec = bundle.manning.find((m) => m.unit_id === unit.id);
    const rosterCount = bundle.roster.filter((r) => r.unit_id === unit.id).length;
    return {
      unit,
      depth,
      rosterCount,
      authorized_count: rec?.authorized_count ?? 0,
      current_count: rec?.current_count ?? 0,
      notes: rec?.notes ?? '',
      updated_at: rec?.updated_at ?? null,
    };
  });

  const sumAuth = rows.reduce((s, r) => s + r.authorized_count, 0);
  const sumCurr = rows.reduce((s, r) => s + r.current_count, 0);
  const totalPct = calcPercent(sumCurr, sumAuth);

  function startEdit(unit: Unit, authVal: number, currVal: number, noteVal: string) {
    setFeedback(null);
    setEditingUnitId(unit.id);
    setAuthorized(authVal);
    setCurrent(currVal);
    setNotes(noteVal);
  }

  async function handleSave(unit: Unit) {
    setSaving(true);
    setFeedback(null);
    try {
      await updateUnitManning(profile, unit, {
        authorized_count: authorized,
        current_count: current,
        notes,
      });
      await onChanged();
      setEditingUnitId(null);
      setFeedback({ type: 'ok', text: `已儲存「${unit.name}」單位編現資料` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '儲存失敗',
      });
    } finally {
      setSaving(false);
    }
  }

  const editable = canEditModule(profile, 'manning');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
            <Users className="w-6 h-6 text-sky-400" />
            單位編現管理
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            管理各單位「編制數」、「現員數」，系統即時自動計算編現比（現員 ÷ 編制）
          </p>
        </div>

        <span
          className={`self-start sm:self-auto inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-xl border ${
            editable
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-800 text-slate-300 border-slate-700'
          }`}
        >
          {editable ? <Pencil className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
          {editable ? '具備本模組編輯權限' : '唯讀檢視模式'}
        </span>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 彙總 KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="合計編制數" value={sumAuth.toLocaleString()} subtitle="單位法定編制總人數" accent="slate" />
        <StatCard title="合計現員數" value={sumCurr.toLocaleString()} subtitle={`缺額／超溢：${sumCurr - sumAuth >= 0 ? `+${sumCurr - sumAuth}` : sumCurr - sumAuth} 人`} accent="sky" />
        <StatCard
          title="平均編現比"
          value={formatPercent(sumCurr, sumAuth)}
          subtitle="計算公式：現員 ÷ 編制 × 100%"
          accent={totalPct === null ? 'slate' : totalPct >= 85 ? 'emerald' : totalPct >= 70 ? 'amber' : 'rose'}
          progressPct={totalPct}
        />
      </div>

      {/* 各單位編現表格 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-sm text-left">
            <thead className="bg-slate-950/80 text-xs text-slate-400 border-b border-slate-800 whitespace-nowrap">
              <tr>
                <th className="px-5 py-3.5 font-medium">單位</th>
                <th className="px-4 py-3.5 font-medium text-right">編制</th>
                <th className="px-4 py-3.5 font-medium text-right">現員</th>
                <th className="px-4 py-3.5 font-medium text-right">編現比</th>
                <th className="px-4 py-3.5 font-medium">備註說明</th>
                <th className="px-4 py-3.5 font-medium">最後更新</th>
                <th className="px-5 py-3.5 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {rows.map((row) => {
                const isEditing = editingUnitId === row.unit.id;
                const rowEditable = canEditModule(profile, 'manning', row.unit.id, bundle.units);
                const livePct = isEditing
                  ? calcPercent(current, authorized)
                  : calcPercent(row.current_count, row.authorized_count);
                const tone = getRateTone(livePct);

                return (
                  <tr key={row.unit.id} className={isEditing ? 'bg-sky-950/25' : 'hover:bg-slate-800/40'}>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div
                        className="flex items-center gap-2"
                        style={{ paddingLeft: `${row.depth * 18}px` }}
                      >
                        {row.depth > 0 && <span className="text-slate-600 text-xs">└</span>}
                        <div>
                          <div className="font-semibold text-white flex items-center gap-1.5">
                            <span>{row.unit.name}</span>
                            {row.rosterCount > 0 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 whitespace-nowrap shrink-0">
                                名冊同步
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">{row.unit.code}</div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4 text-right tabular-nums">
                      {isEditing ? (
                        <input
                          type="number"
                          min={0}
                          value={authorized}
                          onChange={(e) => setAuthorized(Math.max(0, Number(e.target.value) || 0))}
                          className="w-24 text-right rounded-lg bg-slate-950 border border-sky-500/60 px-2.5 py-1.5 text-white focus:outline-none"
                        />
                      ) : (
                        <span className="text-slate-200">{row.authorized_count}</span>
                      )}
                    </td>

                    <td className="px-4 py-4 text-right tabular-nums">
                      {isEditing ? (
                        <input
                          type="number"
                          min={0}
                          value={current}
                          onChange={(e) => setCurrent(Math.max(0, Number(e.target.value) || 0))}
                          className="w-24 text-right rounded-lg bg-slate-950 border border-sky-500/60 px-2.5 py-1.5 text-white focus:outline-none"
                        />
                      ) : (
                        <span className="text-white font-semibold">{row.current_count}</span>
                      )}
                    </td>

                    <td className="px-4 py-4 text-right tabular-nums">
                      <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-md border ${tone.badge}`}>
                        {isEditing
                          ? formatPercent(current, authorized)
                          : formatPercent(row.current_count, row.authorized_count)}
                      </span>
                    </td>

                    <td className="px-4 py-4 max-w-xs">
                      {isEditing ? (
                        <input
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="輸入異動原因或備註..."
                          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                        />
                      ) : (
                        <span className="text-xs text-slate-400">{row.notes || '—'}</span>
                      )}
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(row.updated_at)}
                    </td>

                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleSave(row.unit)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            儲存
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => setEditingUnitId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                          >
                            <X className="w-3.5 h-3.5" />
                            取消
                          </button>
                        </div>
                      ) : rowEditable ? (
                        <button
                          type="button"
                          onClick={() =>
                            startEdit(row.unit, row.authorized_count, row.current_count, row.notes)
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-sky-600 text-slate-200 hover:text-white text-xs font-medium transition"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          編輯
                        </button>
                      ) : (
                        <span className="text-xs text-slate-600">唯讀</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
