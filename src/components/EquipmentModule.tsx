import { useState } from 'react';
import { Shield, Pencil, Save, X, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { updateEquipmentBatch } from '../lib/dataService';
import {
  buildUnitTreeList,
  calcPercent,
  canEditModule,
  formatDateTime,
  formatPercent,
  getEquipmentRateTone,
  getScopedUnits,
  getUnitFullPath,
} from '../lib/format';
import {
  EQUIPMENT_CATEGORIES,
  type DashboardBundle,
  type EquipmentCategory,
  type Unit,
  type UserProfile,
} from '../types';

interface EquipmentModuleProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onChanged: () => Promise<void>;
}

type CategoryDraft = Record<
  EquipmentCategory,
  { total_count: number; operational_count: number; notes: string }
>;

export function EquipmentModule({
  profile,
  bundle,
  selectedUnitId,
  onChanged,
}: EquipmentModuleProps) {
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CategoryDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const scopedUnits = getScopedUnits(bundle.units, selectedUnitId);
  const scopedTree = buildUnitTreeList(scopedUnits);
  const scopedIds = new Set(scopedUnits.map((u) => u.id));
  const editable = canEditModule(profile, 'equipment');

  // 五大類別彙總
  const categorySummary = EQUIPMENT_CATEGORIES.map((cat) => {
    const items = bundle.equipment.filter(
      (e) => scopedIds.has(e.unit_id) && e.category === cat.key
    );
    const total = items.reduce((s, r) => s + r.total_count, 0);
    const operational = items.reduce((s, r) => s + r.operational_count, 0);
    return {
      ...cat,
      total,
      operational,
      pct: calcPercent(operational, total),
    };
  });

  function startEdit(unit: Unit) {
    setFeedback(null);
    const init = {} as CategoryDraft;
    for (const cat of EQUIPMENT_CATEGORIES) {
      const found = bundle.equipment.find(
        (e) => e.unit_id === unit.id && e.category === cat.key
      );
      init[cat.key] = {
        total_count: found?.total_count ?? 0,
        operational_count: found?.operational_count ?? 0,
        notes: found?.notes ?? '',
      };
    }
    setDraft(init);
    setEditingUnitId(unit.id);
  }

  function updateDraftField(
    cat: EquipmentCategory,
    field: 'total_count' | 'operational_count' | 'notes',
    value: number | string
  ) {
    setDraft((prev) => {
      if (!prev) return prev;
      const cur = prev[cat];
      if (field === 'notes') {
        return { ...prev, [cat]: { ...cur, notes: String(value) } };
      }
      const num = Math.max(0, Number(value) || 0);
      if (field === 'total_count') {
        return {
          ...prev,
          [cat]: {
            ...cur,
            total_count: num,
            operational_count: Math.min(cur.operational_count, num),
          },
        };
      }
      return {
        ...prev,
        [cat]: {
          ...cur,
          operational_count: Math.min(num, cur.total_count),
        },
      };
    });
  }

  async function handleSave(unit: Unit) {
    if (!draft) return;
    setSaving(true);
    setFeedback(null);
    try {
      const payload = EQUIPMENT_CATEGORIES.map((cat) => ({
        category: cat.key,
        total_count: draft[cat.key].total_count,
        operational_count: draft[cat.key].operational_count,
        notes: draft[cat.key].notes,
      }));
      await updateEquipmentBatch(profile, unit, payload);
      await onChanged();
      setEditingUnitId(null);
      setDraft(null);
      setFeedback({ type: 'ok', text: `已儲存「${unit.name}」主戰裝備現況` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '儲存失敗',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
            <Shield className="w-6 h-6 text-amber-400" />
            主戰裝備現況管理
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            依「戰車、甲車、砲車、輪車、無人機」五大類別分別管理現有數、妥善數與妥善率（妥善數 ÷ 現有數）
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

      {/* 五大類別彙總卡片 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {categorySummary.map((cat) => {
          const tone = getEquipmentRateTone(cat.pct);
          return (
            <div key={cat.key} className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">{cat.label}</span>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${tone.badge}`}>
                  {formatPercent(cat.operational, cat.total)}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800/80 rounded-xl p-3">
                <div>
                  <div className="text-[11px] text-slate-400">現有數</div>
                  <div className="text-xl font-bold text-slate-100 tabular-nums mt-0.5">
                    {cat.total}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">妥善數</div>
                  <div className={`text-xl font-bold tabular-nums mt-0.5 ${tone.text}`}>
                    {cat.operational}
                  </div>
                </div>
              </div>

              <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${tone.bar}`}
                  style={{ width: `${cat.pct ?? 0}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* 各單位裝備明細卡片清單 */}
      <div className="space-y-4">
        {scopedTree.map(({ unit }) => {
          const isEditing = editingUnitId === unit.id && draft !== null;
          const rowEditable = canEditModule(profile, 'equipment', unit.id, bundle.units);
          const unitRows = EQUIPMENT_CATEGORIES.map((cat) => {
            const found = bundle.equipment.find(
              (e) => e.unit_id === unit.id && e.category === cat.key
            );
            return {
              category: cat.key,
              label: cat.label,
              total_count: found?.total_count ?? 0,
              operational_count: found?.operational_count ?? 0,
              notes: found?.notes ?? '',
              updated_at: found?.updated_at ?? null,
            };
          });

          const unitTotal = isEditing
            ? EQUIPMENT_CATEGORIES.reduce((s, c) => s + draft[c.key].total_count, 0)
            : unitRows.reduce((s, r) => s + r.total_count, 0);
          const unitOp = isEditing
            ? EQUIPMENT_CATEGORIES.reduce((s, c) => s + draft[c.key].operational_count, 0)
            : unitRows.reduce((s, r) => s + r.operational_count, 0);
          const unitTone = getEquipmentRateTone(calcPercent(unitOp, unitTotal));

          const latestUpdated = unitRows
            .map((r) => r.updated_at)
            .filter((v): v is string => Boolean(v))
            .sort()
            .pop();

          return (
            <div
              key={unit.id}
              className={`bg-slate-900 border rounded-2xl overflow-hidden transition ${
                isEditing ? 'border-sky-500/60 ring-1 ring-sky-500/30' : 'border-slate-800'
              }`}
            >
              <div className="px-5 py-4 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-white">
                        {getUnitFullPath(bundle.units, unit.id)}
                      </h3>
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {unit.code}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      最後更新：{formatDateTime(latestUpdated)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-xs text-slate-400 tabular-nums">
                    單位總妥善：
                    <span className="text-white font-semibold ml-1">
                      {unitOp}/{unitTotal}
                    </span>
                    <span className={`ml-2 px-2 py-0.5 rounded-md border font-semibold ${unitTone.badge}`}>
                      {formatPercent(unitOp, unitTotal)}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSave(unit)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        儲存全部
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          setEditingUnitId(null);
                          setDraft(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                      >
                        <X className="w-3.5 h-3.5" />
                        取消
                      </button>
                    </div>
                  ) : rowEditable ? (
                    <button
                      type="button"
                      onClick={() => startEdit(unit)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-sky-600 text-slate-200 hover:text-white text-xs font-medium transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      編輯裝備
                    </button>
                  ) : (
                    <span className="text-xs text-slate-600">唯讀</span>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-sm text-left">
                  <thead className="bg-slate-950/40 text-xs text-slate-400 border-b border-slate-800/80 whitespace-nowrap">
                    <tr>
                      <th className="px-5 py-2.5 font-medium w-32">裝備類別</th>
                      <th className="px-4 py-2.5 font-medium text-right w-32">現有數</th>
                      <th className="px-4 py-2.5 font-medium text-right w-32">妥善數</th>
                      <th className="px-4 py-2.5 font-medium text-right w-32">妥善率</th>
                      <th className="px-5 py-2.5 font-medium">保修／備註說明</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {unitRows.map((row) => {
                      const activeTotal = isEditing ? draft[row.category].total_count : row.total_count;
                      const activeOp = isEditing
                        ? draft[row.category].operational_count
                        : row.operational_count;
                      const activeNotes = isEditing ? draft[row.category].notes : row.notes;
                      const pct = calcPercent(activeOp, activeTotal);
                      const tone = getEquipmentRateTone(pct);

                      return (
                        <tr key={row.category} className="hover:bg-slate-800/30">
                          <td className="px-5 py-3 font-medium text-slate-200 whitespace-nowrap">{row.label}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {isEditing ? (
                              <input
                                type="number"
                                min={0}
                                value={activeTotal}
                                onChange={(e) =>
                                  updateDraftField(row.category, 'total_count', e.target.value)
                                }
                                className="w-20 text-right rounded-lg bg-slate-950 border border-sky-500/60 px-2 py-1 text-white focus:outline-none"
                              />
                            ) : (
                              <span className="text-slate-200">{activeTotal}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {isEditing ? (
                              <input
                                type="number"
                                min={0}
                                max={activeTotal}
                                value={activeOp}
                                onChange={(e) =>
                                  updateDraftField(row.category, 'operational_count', e.target.value)
                                }
                                className="w-20 text-right rounded-lg bg-slate-950 border border-sky-500/60 px-2 py-1 text-white focus:outline-none"
                              />
                            ) : (
                              <span className="text-white font-semibold">{activeOp}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-md border ${tone.badge}`}>
                              {formatPercent(activeOp, activeTotal)}
                            </span>
                          </td>
                          <td className="px-5 py-3">
                            {isEditing ? (
                              <input
                                type="text"
                                value={activeNotes}
                                onChange={(e) =>
                                  updateDraftField(row.category, 'notes', e.target.value)
                                }
                                placeholder="例如：1輛二級保養中..."
                                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-white focus:outline-none focus:border-sky-500"
                              />
                            ) : (
                              <span className="text-xs text-slate-400">{activeNotes || '—'}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
