import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserCog,
  CheckCircle2,
  AlertCircle,
  Shield,
  SlidersHorizontal,
  Save,
  X,
  UserCheck,
  UserX,
} from 'lucide-react';
import { fetchAllUsers, updateUserPermissions } from '../lib/dataService';
import { buildUnitTreeList, getUnitLevelLabel } from '../lib/format';
import type { Unit, UserProfile } from '../types';

interface AdminUsersPanelProps {
  currentUser: UserProfile;
  units: Unit[];
  onSelfUpdated: () => Promise<void>;
}

export function AdminUsersPanel({
  currentUser,
  units,
  onSelfUpdated,
}: AdminUsersPanelProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const unitTree = useMemo(() => buildUnitTreeList(units), [units]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAllUsers();
      setUsers(list);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '讀取使用者失敗',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  function applyPreset(preset: 'readonly' | 's1' | 's4' | 'carrier' | 'medic' | 'admin') {
    setEditing((prev) => {
      if (!prev) return prev;
      if (preset === 'medic') {
        return {
          ...prev,
          role: 'member',
          is_active: true,
          all_units: true,
          can_view_manning: false,
          can_edit_manning: false,
          can_view_personnel: true,
          can_edit_personnel: true,
          can_view_equipment: false,
          can_edit_equipment: false,
          can_view_roster: true,
          can_edit_roster: false,
          can_view_mortuary: true,
          can_edit_mortuary: true,
          can_view_s1_ops: false,
          can_edit_s1_ops: false,
          is_civil_carrier: false,
          is_medic: true,
          can_manage_units: false,
          can_manage_users: false,
        };
      }
      if (preset === 'carrier') {
        return {
          ...prev,
          role: 'member',
          is_active: true,
          all_units: true,
          can_view_manning: false,
          can_edit_manning: false,
          can_view_personnel: false,
          can_edit_personnel: false,
          can_view_equipment: false,
          can_edit_equipment: false,
          can_view_roster: false,
          can_edit_roster: false,
          can_view_mortuary: true,
          can_edit_mortuary: true,
          can_view_s1_ops: false,
          can_edit_s1_ops: false,
          is_civil_carrier: true,
          is_medic: false,
          can_manage_units: false,
          can_manage_users: false,
        };
      }
      if (preset === 'admin') {
        return {
          ...prev,
          role: 'admin',
          is_active: true,
          all_units: true,
          is_civil_carrier: false,
          is_medic: false,
          can_view_manning: true,
          can_edit_manning: true,
          can_view_personnel: true,
          can_edit_personnel: true,
          can_view_equipment: true,
          can_edit_equipment: true,
          can_view_roster: true,
          can_edit_roster: true,
          can_view_mortuary: true,
          can_edit_mortuary: true,
          can_view_s1_ops: true,
          can_edit_s1_ops: true,
          can_manage_units: true,
          can_manage_users: true,
        };
      }
      if (preset === 'readonly') {
        return {
          ...prev,
          role: 'member',
          is_active: true,
          all_units: true,
          is_civil_carrier: false,
          is_medic: false,
          can_view_manning: true,
          can_edit_manning: false,
          can_view_personnel: true,
          can_edit_personnel: false,
          can_view_equipment: true,
          can_edit_equipment: false,
          can_view_roster: true,
          can_edit_roster: false,
          can_view_mortuary: true,
          can_edit_mortuary: false,
          can_view_s1_ops: true,
          can_edit_s1_ops: false,
          can_manage_units: false,
          can_manage_users: false,
        };
      }
      if (preset === 's1') {
        return {
          ...prev,
          role: 'member',
          is_active: true,
          is_civil_carrier: false,
          is_medic: false,
          can_view_manning: true,
          can_edit_manning: true,
          can_view_personnel: true,
          can_edit_personnel: true,
          can_view_equipment: false,
          can_edit_equipment: false,
          can_view_roster: true,
          can_edit_roster: true,
          can_view_mortuary: true,
          can_edit_mortuary: true,
          can_view_s1_ops: true,
          can_edit_s1_ops: true,
          can_manage_units: false,
          can_manage_users: false,
        };
      }
      return {
        ...prev,
        role: 'member',
        is_active: true,
        is_civil_carrier: false,
        is_medic: false,
        can_view_manning: false,
        can_edit_manning: false,
        can_view_personnel: false,
        can_edit_personnel: false,
        can_view_equipment: true,
        can_edit_equipment: true,
        can_view_roster: false,
        can_edit_roster: false,
        can_view_mortuary: false,
        can_edit_mortuary: false,
        can_view_s1_ops: false,
        can_edit_s1_ops: false,
        can_manage_units: false,
        can_manage_users: false,
      };
    });
  }

  function toggleUnitPermission(unitId: string) {
    setEditing((prev) => {
      if (!prev) return prev;
      const exists = prev.allowed_unit_ids.includes(unitId);
      const nextIds = exists
        ? prev.allowed_unit_ids.filter((id) => id !== unitId)
        : [...prev.allowed_unit_ids, unitId];
      return { ...prev, allowed_unit_ids: nextIds };
    });
  }

  async function handleSave() {
    if (!editing) return;
    const isSelf = editing.id === currentUser.id;
    if (isSelf && (!editing.is_active || (editing.role !== 'admin' && !editing.can_manage_users))) {
      setFeedback({
        type: 'err',
        text: '為避免後台鎖死，不可將自己設為停用或移除自己的管理權限',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await updateUserPermissions(currentUser, editing);
      await loadUsers();
      if (isSelf) {
        await onSelfUpdated();
      }
      setEditing(null);
      setFeedback({
        type: 'ok',
        text: `已更新「${editing.display_name || editing.email}」的權限設定`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '儲存失敗',
      });
    } finally {
      setSaving(false);
    }
  }

  function renderPermTag(canView: boolean, canEdit: boolean, label: string) {
    if (canEdit) {
      return (
        <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          {label}：讀寫
        </span>
      );
    }
    if (canView) {
      return (
        <span className="text-[11px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
          {label}：唯讀
        </span>
      );
    }
    return (
      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800/80 text-slate-500 border border-slate-800">
        {label}：無
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
          <UserCog className="w-6 h-6 text-sky-400" />
          使用者權限管理
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          審核新註冊帳號，並依個別使用者精細設定「單位存取範圍」、特殊作業模式與六大模組之檢視與編輯權限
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

      {/* 使用者清單 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm text-left">
            <thead className="bg-slate-950/80 text-xs text-slate-400 border-b border-slate-800 whitespace-nowrap">
              <tr>
                <th className="px-5 py-3.5 font-medium">人員／帳號</th>
                <th className="px-4 py-3.5 font-medium">狀態與角色</th>
                <th className="px-4 py-3.5 font-medium">授權單位範圍</th>
                <th className="px-4 py-3.5 font-medium">各模組管理權限</th>
                <th className="px-5 py-3.5 font-medium text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    讀取使用者資料中...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    尚無任何使用者資料
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const unitNames = u.all_units || u.role === 'admin'
                    ? '全部單位'
                    : units
                        .filter((unit) => u.allowed_unit_ids.includes(unit.id))
                        .map((unit) => unit.name)
                        .join('、') || '尚未指派單位';

                  return (
                    <tr key={u.id} className="hover:bg-slate-800/40 transition">
                      <td className="px-5 py-4">
                        <div className="font-semibold text-white flex items-center gap-2">
                          <span>{u.display_name || '未命名使用者'}</span>
                          {u.id === currentUser.id && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                              目前登入
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">{u.title || '—'}</div>
                        <div className="text-xs text-slate-500 font-mono mt-0.5">{u.email}</div>
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex flex-col gap-1.5 items-start">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md border ${
                              u.is_active
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {u.is_active ? (
                              <UserCheck className="w-3 h-3" />
                            ) : (
                              <UserX className="w-3 h-3" />
                            )}
                            {u.is_active ? '已啟用' : '待審核／停用'}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border ${
                              u.role === 'admin'
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                : 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            <Shield className="w-3 h-3" />
                            {u.role === 'admin' ? '系統管理員' : '一般使用者'}
                          </span>
                          {u.is_civil_carrier && (
                            <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border bg-sky-500/15 text-sky-300 border-sky-500/35">
                              民間冷鏈承運
                            </span>
                          )}
                          {u.is_medic && (
                            <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border bg-emerald-500/15 text-emerald-300 border-emerald-500/35">
                              醫務檢傷模式
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4 max-w-[200px]">
                        <div className="text-xs text-slate-300 leading-relaxed">{unitNames}</div>
                      </td>

                      <td className="px-4 py-4">
                        {u.role === 'admin' ? (
                          <span className="text-xs text-sky-300">全模組與後台最高權限</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {renderPermTag(u.can_view_roster, u.can_edit_roster, '名冊')}
                            {renderPermTag(Boolean(u.can_view_s1_ops), Boolean(u.can_edit_s1_ops), '人事作業')}
                            {renderPermTag(Boolean(u.can_view_mortuary), Boolean(u.can_edit_mortuary), '軍墓')}
                            {renderPermTag(u.can_view_manning, u.can_edit_manning, '編現')}
                            {renderPermTag(u.can_view_personnel, u.can_edit_personnel, '現員')}
                            {renderPermTag(u.can_view_equipment, u.can_edit_equipment, '裝備')}
                            {u.can_manage_units && (
                              <span className="text-[11px] px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                單位管理
                              </span>
                            )}
                            {u.can_manage_users && (
                              <span className="text-[11px] px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                權限管理
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setFeedback(null);
                            setEditing({
                              ...u,
                              can_view_roster: Boolean(u.can_view_roster),
                              can_edit_roster: Boolean(u.can_edit_roster),
                              can_view_mortuary: Boolean(u.can_view_mortuary),
                              can_edit_mortuary: Boolean(u.can_edit_mortuary),
                              can_view_s1_ops: Boolean(u.can_view_s1_ops),
                              can_edit_s1_ops: Boolean(u.can_edit_s1_ops),
                              is_civil_carrier: Boolean(u.is_civil_carrier),
                              is_medic: Boolean(u.is_medic),
                              allowed_unit_ids: [...u.allowed_unit_ids],
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-sky-600 text-slate-200 hover:text-white text-xs font-medium transition"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          編輯權限
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 權限編輯彈窗 */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="sticky top-0 z-10 bg-slate-900 px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">編輯使用者權限</h2>
                <div className="text-xs text-slate-400 font-mono mt-0.5">{editing.email}</div>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* 基本資料 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">顯示名稱</label>
                  <input
                    type="text"
                    value={editing.display_name}
                    onChange={(e) => setEditing({ ...editing, display_name: e.target.value })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">職稱／承辦業務</label>
                  <input
                    type="text"
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    placeholder="例如：戰車一連 人事承辦"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {/* 狀態與角色 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-white">帳號啟用狀態</div>
                    <div className="text-xs text-slate-400">關閉後該使用者無法進入面板</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={editing.is_active}
                    onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                    className="w-5 h-5 accent-sky-500 rounded"
                  />
                </label>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">系統角色</label>
                  <select
                    value={editing.role}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        role: e.target.value === 'admin' ? 'admin' : 'member',
                      })
                    }
                    className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  >
                    <option value="member">一般使用者（依下方細粒度權限控管）</option>
                    <option value="admin">系統管理員（擁有全部單位與後台權限）</option>
                  </select>
                </div>

                <label className="sm:col-span-2 flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-sky-300">民間冷鏈承運商隔離模式（精簡視圖）</div>
                    <div className="text-xs text-slate-400">
                      啟用後僅顯示「交接點位置、點交單號與承運簽收欄」，強制隔離部隊編制、戰力與兵籍個資
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(editing.is_civil_carrier)}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        is_civil_carrier: e.target.checked,
                        ...(e.target.checked
                          ? {
                              all_units: true,
                              is_medic: false,
                              can_view_mortuary: true,
                              can_edit_mortuary: true,
                              can_view_manning: false,
                              can_edit_manning: false,
                              can_view_personnel: false,
                              can_edit_personnel: false,
                              can_view_equipment: false,
                              can_edit_equipment: false,
                              can_view_roster: false,
                              can_edit_roster: false,
                              can_view_s1_ops: false,
                              can_edit_s1_ops: false,
                            }
                          : {}),
                      })
                    }
                    className="w-5 h-5 accent-sky-500 rounded"
                  />
                </label>

                <label className="sm:col-span-2 flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-emerald-300">醫務人員／軍醫檢傷判定模式</div>
                    <div className="text-xs text-slate-400">
                      啟用後開放全旅人員極速檢傷（存活／輕傷／重傷／死亡），死亡判定自動寫入軍墓點交表與操作帳號紀錄
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(editing.is_medic)}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        is_medic: e.target.checked,
                        ...(e.target.checked
                          ? {
                              all_units: true,
                              is_civil_carrier: false,
                              can_view_roster: true,
                              can_view_personnel: true,
                              can_edit_personnel: true,
                              can_view_mortuary: true,
                              can_edit_mortuary: true,
                            }
                          : {}),
                      })
                    }
                    className="w-5 h-5 accent-emerald-500 rounded"
                  />
                </label>
              </div>

              {/* 快速權限範本 */}
              <div>
                <div className="text-xs font-semibold text-slate-400 mb-2">快速套用權限範本</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => applyPreset('readonly')}
                    className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                  >
                    全區唯讀長官
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('s1')}
                    className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                  >
                    人事承辦（編現＋現員）
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('s4')}
                    className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                  >
                    裝備承辦（僅主戰裝備）
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('carrier')}
                    className="text-xs px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/40"
                  >
                    冷鏈承運商（軍民隔離視圖）
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('medic')}
                    className="text-xs px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40"
                  >
                    醫務人員／軍醫（全旅檢傷）
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('admin')}
                    className="text-xs px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/30"
                  >
                    系統管理員
                  </button>
                </div>
              </div>

              {editing.role === 'member' && (
                <>
                  {/* 單位授權範圍 */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold text-white">授權單位範圍</div>
                      <label className="inline-flex items-center gap-2 text-xs text-sky-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editing.all_units}
                          onChange={(e) => setEditing({ ...editing, all_units: e.target.checked })}
                          className="accent-sky-500"
                        />
                        允許存取全部單位
                      </label>
                    </div>

                    {!editing.all_units && (
                      <div className="space-y-2">
                        <p className="text-[11px] text-sky-300/80">
                          階層授權提示：勾選上級單位（例如「聯兵一營」或「火力連」）將自動向下繼承其所屬所有連／排／組之名冊與數據存取權限。
                        </p>
                        <div className="max-h-56 overflow-y-auto space-y-1 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                          {unitTree.map(({ unit: u, depth }) => {
                            const checked = editing.allowed_unit_ids.includes(u.id);
                            return (
                              <label
                                key={u.id}
                                style={{ marginLeft: `${depth * 16}px` }}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border cursor-pointer text-xs transition ${
                                  checked
                                    ? 'bg-sky-500/15 border-sky-500/40 text-white'
                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleUnitPermission(u.id)}
                                  className="accent-sky-500"
                                />
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                                  {getUnitLevelLabel(u.level)}
                                </span>
                                <span className="font-mono text-slate-400">[{u.code}]</span>
                                <span className="font-medium">{u.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 六大模組細粒度權限矩陣 */}
                  <div className="space-y-3">
                    <div className="text-sm font-semibold text-white">各內容模組獨立權限</div>
                    <div className="bg-slate-950/70 border border-slate-800 rounded-xl divide-y divide-slate-800">
                      {[
                        {
                          label: '人事官作業（戰鬥人員日報表、兵員補充申請附件八／九與 A4 列印）',
                          viewKey: 'can_view_s1_ops' as const,
                          editKey: 'can_edit_s1_ops' as const,
                        },
                        {
                          label: '單位人員名冊（個人資料、血型、生日、增刪與狀態標記）',
                          viewKey: 'can_view_roster' as const,
                          editKey: 'can_edit_roster' as const,
                        },
                        {
                          label: '軍墓勤務管制（三段式點交、24h離場倒數、冷鏈與葬務場地防呆）',
                          viewKey: 'can_view_mortuary' as const,
                          editKey: 'can_edit_mortuary' as const,
                        },
                        {
                          label: '單位編現（編制、現員、編現比）',
                          viewKey: 'can_view_manning' as const,
                          editKey: 'can_edit_manning' as const,
                        },
                        {
                          label: '現員狀態（存活、輕傷、重傷、死亡、失蹤、被俘與標記同步）',
                          viewKey: 'can_view_personnel' as const,
                          editKey: 'can_edit_personnel' as const,
                        },
                        {
                          label: '主戰裝備現況（戰車、甲車、砲車、輪車、無人機）',
                          viewKey: 'can_view_equipment' as const,
                          editKey: 'can_edit_equipment' as const,
                        },
                      ].map((mod) => (
                        <div
                          key={mod.viewKey}
                          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <span className="text-xs font-medium text-slate-200">{mod.label}</span>
                          <div className="flex items-center gap-5">
                            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(editing[mod.viewKey])}
                                onChange={(e) =>
                                  setEditing({
                                    ...editing,
                                    [mod.viewKey]: e.target.checked,
                                    [mod.editKey]: e.target.checked ? Boolean(editing[mod.editKey]) : false,
                                  })
                                }
                                className="accent-sky-500"
                              />
                              可檢視
                            </label>
                            <label className="inline-flex items-center gap-2 text-xs text-emerald-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(editing[mod.editKey])}
                                onChange={(e) =>
                                  setEditing({
                                    ...editing,
                                    [mod.editKey]: e.target.checked,
                                    [mod.viewKey]: e.target.checked ? true : Boolean(editing[mod.viewKey]),
                                  })
                                }
                                className="accent-emerald-500"
                              />
                              可編輯
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 後台進階委派權限 */}
                  <div className="space-y-2">
                    <div className="text-sm font-semibold text-white">後台進階管理權限</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                      <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editing.can_manage_units}
                          onChange={(e) =>
                            setEditing({ ...editing, can_manage_units: e.target.checked })
                          }
                          className="accent-sky-500"
                        />
                        可新增／編輯／刪除單位架構
                      </label>
                      <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editing.can_manage_users}
                          onChange={(e) =>
                            setEditing({ ...editing, can_manage_users: e.target.checked })
                          }
                          className="accent-sky-500"
                        />
                        可管理其他使用者權限與異動紀錄
                      </label>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="sticky bottom-0 bg-slate-900 px-6 py-4 border-t border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium"
              >
                取消
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? '儲存中...' : '儲存權限設定'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
