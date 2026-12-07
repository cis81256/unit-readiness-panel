import {
  Users,
  HeartPulse,
  Shield,
  ArrowRight,
  AlertTriangle,
  Activity,
} from 'lucide-react';
import { StatCard } from './StatCard';
import {
  buildUnitTreeList,
  calcPercent,
  canViewModule,
  formatPercent,
  getRateTone,
  getScopedUnits,
  getUnitFullPath,
  getUnitLevelLabel,
  sumPersonnelStatus,
} from '../lib/format';
import {
  EQUIPMENT_CATEGORIES,
  type DashboardBundle,
  type NavTab,
  type UserProfile,
} from '../types';

interface OverviewDashboardProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewDashboard({
  profile,
  bundle,
  selectedUnitId,
  onNavigate,
}: OverviewDashboardProps) {
  const showManning = canViewModule(profile, 'manning');
  const showPersonnel = canViewModule(profile, 'personnel');
  const showEquipment = canViewModule(profile, 'equipment');
  const showRoster = canViewModule(profile, 'roster');

  const scopedUnits = getScopedUnits(bundle.units, selectedUnitId);
  const scopedTree = buildUnitTreeList(scopedUnits);
  const scopedIds = new Set(scopedUnits.map((u) => u.id));

  // 1. 單位編現彙總
  const manningRows = bundle.manning.filter((m) => scopedIds.has(m.unit_id));
  const totalAuthorized = manningRows.reduce((s, r) => s + r.authorized_count, 0);
  const totalCurrent = manningRows.reduce((s, r) => s + r.current_count, 0);
  const manningPct = calcPercent(totalCurrent, totalAuthorized);

  // 2. 現員狀態彙總
  const personnelRows = bundle.personnel.filter((p) => scopedIds.has(p.unit_id));
  const personnelTotals = personnelRows.reduce(
    (acc, r) => ({
      alive: acc.alive + r.alive_count,
      minor: acc.minor + r.minor_injury_count,
      severe: acc.severe + r.severe_injury_count,
      deceased: acc.deceased + r.deceased_count,
      missing: acc.missing + r.missing_count,
    }),
    { alive: 0, minor: 0, severe: 0, deceased: 0, missing: 0 }
  );
  const personnelTrackedTotal =
    personnelTotals.alive +
    personnelTotals.minor +
    personnelTotals.severe +
    personnelTotals.deceased +
    personnelTotals.missing;
  const alivePct = calcPercent(personnelTotals.alive, personnelTrackedTotal);

  // 3. 主戰裝備彙總
  const equipmentRows = bundle.equipment.filter((e) => scopedIds.has(e.unit_id));
  const eqByCategory = EQUIPMENT_CATEGORIES.map((cat) => {
    const rows = equipmentRows.filter((e) => e.category === cat.key);
    const total = rows.reduce((s, r) => s + r.total_count, 0);
    const operational = rows.reduce((s, r) => s + r.operational_count, 0);
    return {
      ...cat,
      total,
      operational,
      pct: calcPercent(operational, total),
    };
  });
  const totalEqCount = eqByCategory.reduce((s, c) => s + c.total, 0);
  const totalEqOperational = eqByCategory.reduce((s, c) => s + c.operational, 0);
  const totalEqPct = calcPercent(totalEqOperational, totalEqCount);

  const selectedUnitObj = bundle.units.find((u) => u.id === selectedUnitId);
  const selectedUnitLabel =
    selectedUnitId === 'ALL'
      ? `全部授權單位（共 ${scopedUnits.length} 個階層節點）`
      : selectedUnitObj
        ? `${getUnitFullPath(bundle.units, selectedUnitObj.id)}（含下級共 ${scopedUnits.length} 個單位）`
        : '未選取單位';

  return (
    <div className="space-y-6">
      {/* 標題區 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            綜合戰力總覽
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            統計範圍：<span className="text-slate-200 font-medium">{selectedUnitLabel}</span>
          </p>
        </div>
      </div>

      {/* 關鍵指標 KPI 卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {showManning && (
          <StatCard
            title="總體編現比（現員／編制）"
            value={formatPercent(totalCurrent, totalAuthorized)}
            subtitle={`現員 ${totalCurrent.toLocaleString()} 人 ／ 編制 ${totalAuthorized.toLocaleString()} 人`}
            icon={<Users className="w-5 h-5" />}
            accent={manningPct === null ? 'slate' : manningPct >= 85 ? 'emerald' : manningPct >= 70 ? 'amber' : 'rose'}
            progressPct={manningPct}
          />
        )}

        {showPersonnel && (
          <StatCard
            title="現員存活率（存活／狀態總計）"
            value={formatPercent(personnelTotals.alive, personnelTrackedTotal)}
            subtitle={`存活 ${personnelTotals.alive} ｜ 傷 ${personnelTotals.minor + personnelTotals.severe} ｜ 亡 ${personnelTotals.deceased} ｜ 失蹤 ${personnelTotals.missing}`}
            icon={<HeartPulse className="w-5 h-5" />}
            accent={alivePct === null ? 'slate' : alivePct >= 90 ? 'emerald' : alivePct >= 75 ? 'amber' : 'rose'}
            progressPct={alivePct}
          />
        )}

        {showEquipment && (
          <StatCard
            title="主戰裝備總妥善率（妥善／現有）"
            value={formatPercent(totalEqOperational, totalEqCount)}
            subtitle={`妥善 ${totalEqOperational.toLocaleString()} 輛（門／架）／ 現有 ${totalEqCount.toLocaleString()} 輛（門／架）`}
            icon={<Shield className="w-5 h-5" />}
            accent={totalEqPct === null ? 'slate' : totalEqPct >= 85 ? 'sky' : totalEqPct >= 70 ? 'amber' : 'rose'}
            progressPct={totalEqPct}
          />
        )}
      </div>

      {/* 三大模組重點摘錄 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* 現員狀態五項明細 */}
        {showPersonnel && (
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <h2 className="text-base font-semibold text-white">現員狀態分布</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('personnel')}
                  className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 font-medium"
                >
                  前往管理 <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { label: '存活', val: personnelTotals.alive, tone: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25', span: 'col-span-2 sm:col-span-1' },
                  { label: '輕傷', val: personnelTotals.minor, tone: 'text-amber-300 bg-amber-500/10 border-amber-500/25', span: '' },
                  { label: '重傷', val: personnelTotals.severe, tone: 'text-orange-400 bg-orange-500/10 border-orange-500/25', span: '' },
                  { label: '死亡', val: personnelTotals.deceased, tone: 'text-rose-400 bg-rose-500/10 border-rose-500/25', span: '' },
                  { label: '失蹤', val: personnelTotals.missing, tone: 'text-purple-300 bg-purple-500/10 border-purple-500/25', span: '' },
                ].map((item) => (
                  <div key={item.label} className={`rounded-xl border p-3 ${item.tone} ${item.span}`}>
                    <div className="text-xs opacity-90">{item.label}</div>
                    <div className="mt-1.5 text-xl font-bold tabular-nums">{item.val.toLocaleString()}</div>
                    <div className="text-[11px] opacity-75 mt-0.5 tabular-nums">
                      {formatPercent(item.val, personnelTrackedTotal)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {showManning && totalCurrent !== personnelTrackedTotal && (
              <div className="mt-4 flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  提醒：現員狀態合計（{personnelTrackedTotal} 人）與單位編現之現員數（{totalCurrent} 人）尚有{' '}
                  {Math.abs(totalCurrent - personnelTrackedTotal)} 人落差，建議檢核確認。
                </span>
              </div>
            )}
          </section>
        )}

        {/* 主戰裝備四大類別妥善率 */}
        {showEquipment && (
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-sky-400" />
                <h2 className="text-base font-semibold text-white">主戰裝備各類妥善率</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('equipment')}
                className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 font-medium"
              >
                前往管理 <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3.5">
              {eqByCategory.map((cat) => {
                const tone = getRateTone(cat.pct);
                return (
                  <div key={cat.key} className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3">
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span className="font-medium text-slate-200">{cat.label}</span>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="text-xs text-slate-400">
                          妥善 <strong className="text-slate-100">{cat.operational}</strong> ／ 現有{' '}
                          <strong className="text-slate-100">{cat.total}</strong>
                        </span>
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${tone.badge}`}>
                          {formatPercent(cat.operational, cat.total)}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${tone.bar}`}
                        style={{ width: `${cat.pct ?? 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* 各單位綜合明細表 */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">各單位戰力現況總表</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              依您帳號所授權之單位與模組權限顯示
            </p>
          </div>
        </div>

        {/* 手機版卡片清單（避免窄螢幕擠壓造成中文直排斷字） */}
        <div className="md:hidden divide-y divide-slate-800/80">
          {scopedTree.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              目前沒有可檢視的單位資料
            </div>
          ) : (
            scopedTree.map(({ unit, depth }) => {
              const m = bundle.manning.find((x) => x.unit_id === unit.id);
              const p = bundle.personnel.find((x) => x.unit_id === unit.id);
              const eqs = bundle.equipment.filter((x) => x.unit_id === unit.id);
              const eqTotal = eqs.reduce((s, r) => s + r.total_count, 0);
              const eqOp = eqs.reduce((s, r) => s + r.operational_count, 0);
              const rosterCnt = bundle.roster.filter((r) => r.unit_id === unit.id).length;
              const mTone = getRateTone(calcPercent(m?.current_count ?? 0, m?.authorized_count ?? 0));
              const eTone = getRateTone(calcPercent(eqOp, eqTotal));

              return (
                <div
                  key={unit.id}
                  className="p-4 space-y-3"
                  style={{ paddingLeft: `${16 + Math.min(depth, 3) * 12}px` }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-1.5">
                        {depth > 0 && <span className="text-slate-600 text-xs">└</span>}
                        <span className="font-semibold text-white text-sm whitespace-nowrap">
                          {unit.name}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 whitespace-nowrap shrink-0">
                          {getUnitLevelLabel(unit.level)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5">{unit.code}</div>
                    </div>

                    {showRoster && rosterCnt > 0 && (
                      <button
                        type="button"
                        onClick={() => onNavigate('roster')}
                        className="shrink-0 whitespace-nowrap text-[11px] px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25"
                      >
                        名冊 {rosterCnt} 員
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {showManning && (
                      <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2">
                        <div className="text-[11px] text-slate-400">現員／編制</div>
                        <div className="mt-1 flex items-center justify-between gap-1 tabular-nums">
                          <span className="text-white font-semibold">
                            {m?.current_count ?? 0}
                            <span className="text-slate-500 font-normal">
                              /{m?.authorized_count ?? 0}
                            </span>
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${mTone.badge}`}
                          >
                            {formatPercent(m?.current_count ?? 0, m?.authorized_count ?? 0)}
                          </span>
                        </div>
                      </div>
                    )}

                    {showEquipment && (
                      <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2">
                        <div className="text-[11px] text-slate-400">裝備妥善率</div>
                        <div className="mt-1 flex items-center justify-between gap-1 tabular-nums">
                          <span className="text-slate-200 font-medium">
                            {eqOp}/{eqTotal}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${eTone.badge}`}
                          >
                            {formatPercent(eqOp, eqTotal)}
                          </span>
                        </div>
                      </div>
                    )}

                    {showPersonnel && p && (
                      <div className="col-span-2 bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2 tabular-nums">
                        <span className="text-[11px] text-slate-400 whitespace-nowrap">
                          存/輕/重/亡/失
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs">
                          <span className="text-emerald-400 font-semibold">{p.alive_count}</span>
                          <span className="text-slate-600">/</span>
                          <span className="text-amber-300">{p.minor_injury_count}</span>
                          <span className="text-slate-600">/</span>
                          <span className="text-orange-400">{p.severe_injury_count}</span>
                          <span className="text-slate-600">/</span>
                          <span className="text-rose-400">{p.deceased_count}</span>
                          <span className="text-slate-600">/</span>
                          <span className="text-purple-300">{p.missing_count}</span>
                          <span className="text-slate-500 ml-1">({sumPersonnelStatus(p)})</span>
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 桌機／平板版表格 */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[780px] text-sm text-left">
            <thead className="bg-slate-950/80 text-xs text-slate-400 border-b border-slate-800 whitespace-nowrap">
              <tr>
                <th className="px-5 py-3 font-medium">單位</th>
                {showManning && (
                  <>
                    <th className="px-4 py-3 font-medium text-right">編制</th>
                    <th className="px-4 py-3 font-medium text-right">現員</th>
                    <th className="px-4 py-3 font-medium text-right">編現比</th>
                  </>
                )}
                {showPersonnel && (
                  <th className="px-4 py-3 font-medium text-right">現員狀態（存/輕/重/亡/失）</th>
                )}
                {showEquipment && (
                  <th className="px-5 py-3 font-medium text-right">裝備總妥善率</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {scopedTree.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    目前沒有可檢視的單位資料
                  </td>
                </tr>
              ) : (
                scopedTree.map(({ unit, depth }) => {
                  const m = bundle.manning.find((x) => x.unit_id === unit.id);
                  const p = bundle.personnel.find((x) => x.unit_id === unit.id);
                  const eqs = bundle.equipment.filter((x) => x.unit_id === unit.id);
                  const eqTotal = eqs.reduce((s, r) => s + r.total_count, 0);
                  const eqOp = eqs.reduce((s, r) => s + r.operational_count, 0);
                  const rosterCnt = bundle.roster.filter((r) => r.unit_id === unit.id).length;
                  const mTone = getRateTone(calcPercent(m?.current_count ?? 0, m?.authorized_count ?? 0));
                  const eTone = getRateTone(calcPercent(eqOp, eqTotal));

                  return (
                    <tr key={unit.id} className="hover:bg-slate-800/40 transition">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div
                          className="flex items-center gap-2"
                          style={{ paddingLeft: `${depth * 18}px` }}
                        >
                          {depth > 0 && <span className="text-slate-600 text-xs">└</span>}
                          <div>
                            <div className="font-medium text-white flex items-center gap-1.5">
                              <span>{unit.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 whitespace-nowrap shrink-0">
                                {getUnitLevelLabel(unit.level)}
                              </span>
                              {showRoster && rosterCnt > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onNavigate('roster')}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 whitespace-nowrap shrink-0"
                                >
                                  名冊 {rosterCnt} 員
                                </button>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 font-mono">{unit.code}</div>
                          </div>
                        </div>
                      </td>
                      {showManning && (
                        <>
                          <td className="px-4 py-3.5 text-right tabular-nums text-slate-300 whitespace-nowrap">
                            {m?.authorized_count ?? 0}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums text-white font-medium whitespace-nowrap">
                            {m?.current_count ?? 0}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums whitespace-nowrap">
                            <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-md border ${mTone.badge}`}>
                              {formatPercent(m?.current_count ?? 0, m?.authorized_count ?? 0)}
                            </span>
                          </td>
                        </>
                      )}
                      {showPersonnel && (
                        <td className="px-4 py-3.5 text-right tabular-nums text-xs whitespace-nowrap">
                          {p ? (
                            <span className="inline-flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1">
                              <span className="text-emerald-400 font-semibold">{p.alive_count}</span>
                              <span className="text-slate-600">/</span>
                              <span className="text-amber-300">{p.minor_injury_count}</span>
                              <span className="text-slate-600">/</span>
                              <span className="text-orange-400">{p.severe_injury_count}</span>
                              <span className="text-slate-600">/</span>
                              <span className="text-rose-400">{p.deceased_count}</span>
                              <span className="text-slate-600">/</span>
                              <span className="text-purple-300">{p.missing_count}</span>
                              <span className="text-slate-500 ml-1">({sumPersonnelStatus(p)})</span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      {showEquipment && (
                        <td className="px-5 py-3.5 text-right tabular-nums whitespace-nowrap">
                          <span className="text-xs text-slate-400 mr-2">
                            {eqOp}/{eqTotal}
                          </span>
                          <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-md border ${eTone.badge}`}>
                            {formatPercent(eqOp, eqTotal)}
                          </span>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
