import { useMemo, useState, type FormEvent } from 'react';
import {
  Building2,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { createUnit, deleteUnit, updateUnit } from '../lib/dataService';
import { buildUnitTreeList, getSubtreeUnitIds, getUnitLevelLabel } from '../lib/format';
import type { Unit, UnitLevel, UserProfile } from '../types';

interface AdminUnitsPanelProps {
  currentUser: UserProfile;
  units: Unit[];
  onChanged: () => Promise<void>;
}

export function AdminUnitsPanel({
  currentUser,
  units,
  onChanged,
}: AdminUnitsPanelProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [level, setLevel] = useState<UnitLevel>('company');
  const [parentId, setParentId] = useState<string>('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState<number>(units.length + 1);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const unitTree = useMemo(() => buildUnitTreeList(units), [units]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await createUnit(currentUser, {
        code,
        name,
        level,
        parent_id: parentId || null,
        description,
        sort_order: sortOrder,
      });
      setCode('');
      setName('');
      setParentId('');
      setDescription('');
      setSortOrder(units.length + 2);
      await onChanged();
      setFeedback({ type: 'ok', text: '已新增單位並自動初始化編現、現員與裝備資料列' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '新增單位失敗',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdate() {
    if (!editingUnit) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await updateUnit(currentUser, editingUnit);
      setEditingUnit(null);
      await onChanged();
      setFeedback({ type: 'ok', text: `已更新單位「${editingUnit.name}」` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '更新單位失敗',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(unit: Unit) {
    const confirmed = window.confirm(
      `確定要刪除單位「[${unit.code}] ${unit.name}」嗎？\n此操作將一併移除該單位的編現、現員狀態與主戰裝備紀錄，無法復原。`
    );
    if (!confirmed) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      await deleteUnit(currentUser, unit);
      await onChanged();
      setFeedback({ type: 'ok', text: `已刪除單位「${unit.name}」` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '刪除單位失敗',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
          <Building2 className="w-6 h-6 text-sky-400" />
          單位架構管理
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          維護多單位清單與隸屬關係；新建單位時系統會自動建立編現、現員狀態與五類裝備初始紀錄
        </p>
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

      {/* 新增單位表單 */}
      <form
        onSubmit={handleCreate}
        className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <div className="text-sm font-semibold text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-sky-400" />
          新增單位
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">單位代號 *</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="例如：CAB1-TK3"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white font-mono uppercase focus:outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">單位名稱 *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：戰車三連"
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">階層層級</label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as UnitLevel)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
            >
              <option value="brigade">旅級</option>
              <option value="battalion">營級</option>
              <option value="company">連級</option>
              <option value="platoon">排／組</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">上級單位（選填）</label>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
            >
              <option value="">無（頂層單位）</option>
              {unitTree.map((item) => (
                <option key={item.unit.id} value={item.unit.id}>
                  {'　'.repeat(item.depth)}[{item.unit.code}] {item.unit.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">排序編號</label>
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">單位說明</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="任務性質說明..."
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            建立單位
          </button>
        </div>
      </form>

      {/* 現有單位清單 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-sm text-left">
            <thead className="bg-slate-950/80 text-xs text-slate-400 border-b border-slate-800 whitespace-nowrap">
              <tr>
                <th className="px-5 py-3.5 font-medium">排序</th>
                <th className="px-4 py-3.5 font-medium">代號</th>
                <th className="px-4 py-3.5 font-medium">單位名稱</th>
                <th className="px-4 py-3.5 font-medium">上級單位</th>
                <th className="px-4 py-3.5 font-medium">說明</th>
                <th className="px-5 py-3.5 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {unitTree.map(({ unit: u, depth }) => {
                const isEditing = editingUnit?.id === u.id;
                const parent = units.find((p) => p.id === u.parent_id);

                return (
                  <tr key={u.id} className={isEditing ? 'bg-sky-950/25' : 'hover:bg-slate-800/40'}>
                    <td className="px-5 py-3.5 tabular-nums text-slate-400">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editingUnit.sort_order}
                          onChange={(e) =>
                            setEditingUnit({
                              ...editingUnit,
                              sort_order: Number(e.target.value) || 0,
                            })
                          }
                          className="w-16 rounded-lg bg-slate-950 border border-sky-500/60 px-2 py-1 text-white"
                        />
                      ) : (
                        u.sort_order
                      )}
                    </td>

                    <td className="px-4 py-3.5 font-mono text-sky-300">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editingUnit.code}
                          onChange={(e) =>
                            setEditingUnit({ ...editingUnit, code: e.target.value.toUpperCase() })
                          }
                          className="w-28 rounded-lg bg-slate-950 border border-sky-500/60 px-2 py-1 text-white uppercase"
                        />
                      ) : (
                        u.code
                      )}
                    </td>

                    <td className="px-4 py-3.5 font-semibold text-white">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingUnit.name}
                            onChange={(e) =>
                              setEditingUnit({ ...editingUnit, name: e.target.value })
                            }
                            className="w-36 rounded-lg bg-slate-950 border border-sky-500/60 px-2 py-1 text-white"
                          />
                          <select
                            value={editingUnit.level ?? 'company'}
                            onChange={(e) =>
                              setEditingUnit({
                                ...editingUnit,
                                level: e.target.value as UnitLevel,
                              })
                            }
                            className="rounded-lg bg-slate-950 border border-slate-700 px-1.5 py-1 text-xs text-white"
                          >
                            <option value="brigade">旅級</option>
                            <option value="battalion">營級</option>
                            <option value="company">連級</option>
                            <option value="platoon">排／組</option>
                          </select>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5" style={{ paddingLeft: `${depth * 18}px` }}>
                          {depth > 0 && <span className="text-slate-600 text-xs">└</span>}
                          <span>{u.name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-normal">
                            {getUnitLevelLabel(u.level)}
                          </span>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs text-slate-300">
                      {isEditing ? (
                        <select
                          value={editingUnit.parent_id ?? ''}
                          onChange={(e) =>
                            setEditingUnit({
                              ...editingUnit,
                              parent_id: e.target.value || null,
                            })
                          }
                          className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                        >
                          <option value="">無</option>
                          {(() => {
                            const forbiddenIds = getSubtreeUnitIds(units, u.id);
                            return units
                              .filter((cand) => !forbiddenIds.has(cand.id))
                              .map((cand) => (
                                <option key={cand.id} value={cand.id}>
                                  [{cand.code}] {cand.name}
                                </option>
                              ));
                          })()}
                        </select>
                      ) : parent ? (
                        `[${parent.code}] ${parent.name}`
                      ) : (
                        '—'
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs text-slate-400">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editingUnit.description}
                          onChange={(e) =>
                            setEditingUnit({ ...editingUnit, description: e.target.value })
                          }
                          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                        />
                      ) : (
                        u.description || '—'
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleUpdate()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
                          >
                            <Save className="w-3.5 h-3.5" />
                            儲存
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUnit(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                          >
                            <X className="w-3.5 h-3.5" />
                            取消
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingUnit({ ...u })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-sky-600 text-slate-200 hover:text-white text-xs transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            編輯
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleDelete(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white text-xs transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            刪除
                          </button>
                        </div>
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
