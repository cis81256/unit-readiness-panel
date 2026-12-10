import { useState } from 'react';
import {
  HeartPulse,
  Pencil,
  Save,
  X,
  Lock,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  UserSquare2,
} from 'lucide-react';
import { updatePersonnelStatus } from '../lib/dataService';
import {
  buildUnitTreeList,
  canEditModule,
  canViewModule,
  formatDateTime,
  formatPercent,
  getScopedUnits,
  sumPersonnelStatus,
} from '../lib/format';
import type { DashboardBundle, PersonnelStatus, Unit, UserProfile } from '../types';

interface PersonnelModuleProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onChanged: () => Promise<void>;
  onJumpToRoster?: (unitId: string) => void;
}

interface EditDraft {
  alive_count: number;
  minor_injury_count: number;
  severe_injury_count: number;
  deceased_count: number;
  missing_count: number;
  captured_count: number;
  notes: string;
}

export function PersonnelModule({
  profile,
  bundle,
  selectedUnitId,
  onChanged,
  onJumpToRoster,
}: PersonnelModuleProps) {
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft>({
    alive_count: 0,
    minor_injury_count: 0,
    severe_injury_count: 0,
    deceased_count: 0,
    missing_count: 0,
    captured_count: 0,
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const scopedUnits = getScopedUnits(bundle.units, selectedUnitId);
  const scopedTree = buildUnitTreeList(scopedUnits);

  const showManningCheck = canViewModule(profile, 'manning');
  const editable = canEditModule(profile, 'personnel');

  const rows = scopedTree.map(({ unit, depth }) => {
    const rec = bundle.personnel.find((p) => p.unit_id === unit.id);
    const manningRec = bundle.manning.find((m) => m.unit_id === unit.id);
    const rosterCount = bundle.roster.filter((r) => r.unit_id === unit.id).length;
    return {
      unit,
      depth,
      rosterCount,
      status:
        rec ??
        ({
          unit_id: unit.id,
          alive_count: 0,
          minor_injury_count: 0,
          severe_injury_count: 0,
          deceased_count: 0,
          missing_count: 0,
          captured_count: 0,
          notes: '',
          updated_by: null,
          updated_at: '',
        } as PersonnelStatus),
      currentManning: manningRec?.current_count ?? null,
    };
  });

  const totals = rows.reduce(
    (acc, r) => ({
      alive: acc.alive + r.status.alive_count,
      minor: acc.minor + r.status.minor_injury_count,
      severe: acc.severe + r.status.severe_injury_count,
      deceased: acc.deceased + r.status.deceased_count,
      missing: acc.missing + r.status.missing_count,
      captured: acc.captured + (r.status.captured_count ?? 0),
    }),
    { alive: 0, minor: 0, severe: 0, deceased: 0, missing: 0, captured: 0 }
  );
  const grandTotal =
    totals.alive + totals.minor + totals.severe + totals.deceased + totals.missing + totals.captured;

  function startEdit(unit: Unit, s: PersonnelStatus) {
    setFeedback(null);
    setEditingUnitId(unit.id);
    setDraft({
      alive_count: s.alive_count,
      minor_injury_count: s.minor_injury_count,
      severe_injury_count: s.severe_injury_count,
      deceased_count: s.deceased_count,
      missing_count: s.missing_count,
      captured_count: s.captured_count ?? 0,
      notes: s.notes,
    });
  }

  async function handleSave(unit: Unit) {
    setSaving(true);
    setFeedback(null);
    try {
      await updatePersonnelStatus(profile, unit, draft);
      await onChanged();
      setEditingUnitId(null);
      setFeedback({ type: 'ok', text: `已更新「${unit.name}」現員狀態資料` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '儲存失敗',
      });
    } finally {
      setSaving(false);
    }
  }

  const statItems = [
    { label: '存活', count: totals.alive, color: 'text-emerald-400', bar: 'bg-emerald-500', box: 'border-emerald-500/30 bg-emerald-500/10' },
    { label: '輕傷', count: totals.minor, color: 'text-amber-300', bar: 'bg-amber-400', box: 'border-amber-500/30 bg-amber-500/10' },
    { label: '重傷', count: totals.severe, color: 'text-orange-400', bar: 'bg-orange-500', box: 'border-orange-500/30 bg-orange-500/10' },
    { label: '死亡', count: totals.deceased, color: 'text-rose-400', bar: 'bg-rose-500', box: 'border-rose-500/30 bg-rose-500/10' },
    { label: '失蹤', count: totals.missing, color: 'text-purple-300', bar: 'bg-purple-500', box: 'border-purple-500/30 bg-purple-500/10' },
    { label: '被俘', count: totals.captured, color: 'text-indigo-300', bar: 'bg-indigo-500', box: 'border-indigo-500/30 bg-indigo-500/10' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
            <HeartPulse className="w-6 h-6 text-emerald-400" />
            現員狀態管理
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            追蹤各單位人員「存活、輕傷、重傷、死亡、失蹤」即時動態，並協助核對總員額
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

      {/* 五大狀態彙總卡片與比例長條圖 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
          {statItems.map((item, idx) => (
            <div
              key={item.label}
              className={`rounded-xl border p-4 ${item.box} ${idx === 0 ? 'col-span-2 sm:col-span-1' : ''}`}
            >
              <div className="text-xs font-medium text-slate-300">{item.label}</div>
              <div className={`mt-1.5 text-2xl font-bold tabular-nums ${item.color}`}>
                {item.count.toLocaleString()}
              </div>
              <div className="text-xs text-slate-400 mt-1 tabular-nums">
                占比 {formatPercent(item.count, grandTotal)}
              </div>
            </div>
          ))}
        </div>

        {/* 堆疊比例條 */}
        <div>
          <div className="flex justify-between text-xs text-slate-400 mb-1.5">
            <span>人員狀態組成比例</span>
            <span className="tabular-nums">狀態合計：{grandTotal.toLocaleString()} 人</span>
          </div>
          <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden flex">
            {grandTotal > 0 &&
              statItems.map((item) => {
                const widthPct = (item.count / grandTotal) * 100;
                if (widthPct <= 0) return null;
                return (
                  <div
                    key={item.label}
                    className={`${item.bar} h-full transition-all`}
                    style={{ width: `${widthPct}%` }}
                    title={`${item.label}：${item.count} 人 (${widthPct.toFixed(1)}%)`}
                  />
                );
              })}
          </div>
        </div>
      </div>

      {/* 各單位現員狀態表格 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm text-left">
            <thead className="bg-slate-950/80 text-xs text-slate-400 border-b border-slate-800 whitespace-nowrap">
              <tr>
                <th className="px-5 py-3.5 font-medium">單位</th>
                <th className="px-3 py-3.5 font-medium text-right text-emerald-400">存活</th>
                <th className="px-3 py-3.5 font-medium text-right text-amber-300">輕傷</th>
                <th className="px-3 py-3.5 font-medium text-right text-orange-400">重傷</th>
                <th className="px-3 py-3.5 font-medium text-right text-rose-400">死亡</th>
                <th className="px-3 py-3.5 font-medium text-right text-purple-300">失蹤</th>
                <th className="px-3 py-3.5 font-medium text-right text-indigo-300">被俘</th>
                <th className="px-4 py-3.5 font-medium text-right">合計</th>
                <th className="px-4 py-3.5 font-medium">備註</th>
                <th className="px-5 py-3.5 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {rows.map(({ unit, depth, rosterCount, status, currentManning }) => {
                const isEditing = editingUnitId === unit.id;
                const rowEditable = canEditModule(profile, 'personnel', unit.id, bundle.units);
                const rowSum = isEditing
                  ? draft.alive_count +
                    draft.minor_injury_count +
                    draft.severe_injury_count +
                    draft.deceased_count +
                    draft.missing_count +
                    draft.captured_count
                  : sumPersonnelStatus(status);
                const mismatch =
                  showManningCheck && currentManning !== null && currentManning !== rowSum;

                return (
                  <tr key={unit.id} className={isEditing ? 'bg-sky-950/25' : 'hover:bg-slate-800/40'}>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div
                        className="flex items-center gap-2"
                        style={{ paddingLeft: `${depth * 18}px` }}
                      >
                        {depth > 0 && <span className="text-slate-600 text-xs">└</span>}
                        <div>
                          <div className="font-semibold text-white flex items-center gap-1.5">
                            <span>{unit.name}</span>
                            {rosterCount > 0 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 whitespace-nowrap shrink-0">
                                名冊自動同步 ({rosterCount}員)
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">
                            {unit.code} · {formatDateTime(status.updated_at)}
                          </div>
                        </div>
                      </div>
                    </td>

                    {(
                      [
                        ['alive_count', 'text-emerald-400'],
                        ['minor_injury_count', 'text-amber-300'],
                        ['severe_injury_count', 'text-orange-400'],
                        ['deceased_count', 'text-rose-400'],
                        ['missing_count', 'text-purple-300'],
                        ['captured_count', 'text-indigo-300'],
                      ] as const
                    ).map(([field, colorCls]) => (
                      <td key={field} className="px-3 py-4 text-right tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            value={draft[field]}
                            onChange={(e) =>
                              setDraft((prev) => ({
                                ...prev,
                                [field]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-16 text-right rounded-lg bg-slate-950 border border-sky-500/60 px-2 py-1 text-white focus:outline-none"
                          />
                        ) : (
                          <span className={`font-semibold ${colorCls}`}>{status[field] ?? 0}</span>
                        )}
                      </td>
                    ))}

                    <td className="px-4 py-4 text-right tabular-nums">
                      <div className="font-semibold text-white">{rowSum}</div>
                      {mismatch && (
                        <div
                          className="inline-flex items-center gap-1 text-[11px] text-amber-300 mt-0.5"
                          title={`編現模組之現員數為 ${currentManning} 人`}
                        >
                          <AlertTriangle className="w-3 h-3" />
                          現員 {currentManning}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-4 max-w-[200px]">
                      {isEditing ? (
                        <input
                          type="text"
                          value={draft.notes}
                          onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
                          placeholder="備註..."
                          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-white focus:outline-none focus:border-sky-500"
                        />
                      ) : (
                        <span className="text-xs text-slate-400">{status.notes || '—'}</span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleSave(unit)}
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
                      ) : rosterCount > 0 && onJumpToRoster ? (
                        <button
                          type="button"
                          onClick={() => onJumpToRoster(unit.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600 text-sky-300 hover:text-white border border-sky-500/30 text-xs font-medium transition"
                        >
                          <UserSquare2 className="w-3.5 h-3.5" />
                          前往名冊標記
                        </button>
                      ) : rowEditable ? (
                        <button
                          type="button"
                          onClick={() => startEdit(unit, status)}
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
