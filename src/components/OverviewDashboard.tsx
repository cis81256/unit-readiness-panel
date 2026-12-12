import { useEffect, useMemo, useState } from 'react';
import {
  Users,
  HeartPulse,
  Shield,
  ArrowRight,
  AlertTriangle,
  Activity,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
} from 'lucide-react';
import { StatCard } from './StatCard';
import {
  buildUnitTreeList,
  calcPercent,
  canViewModule,
  formatPercent,
  getEquipmentRateTone,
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
  type PersonnelStatus,
  type UserProfile,
} from '../types';

interface OverviewDashboardProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onNavigate: (tab: NavTab) => void;
  onJumpToRoster?: (unitId: string) => void;
  anomalyOnly?: boolean;
  onToggleAnomalyOnly?: () => void;
  treeCollapsed?: boolean;
  onToggleTreeCollapsed?: () => void;
}

/** 異常高亮數值條：0 維持低對比灰階，輕／重／亡／失／俘 > 0 時以醒目警示色標示 */
function PersonnelStatusStrip({
  p,
  compact = false,
}: {
  p: PersonnelStatus;
  compact?: boolean;
}) {
  const numCls = (val: number, alertCls: string) =>
    val > 0
      ? `${compact ? 'px-1 py-0.5' : 'px-1.5 py-0.5'} rounded font-bold border ${alertCls}`
      : 'text-slate-600 font-normal';

  return (
    <span className="inline-flex items-center gap-1 tabular-nums text-[11px] sm:text-xs">
      <span className={p.alive_count > 0 ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
        {p.alive_count}
      </span>
      <span className="text-slate-700">/</span>
      <span
        className={numCls(
          p.minor_injury_count,
          'bg-amber-500/20 text-amber-300 border-amber-500/40'
        )}
        title="輕傷"
      >
        {p.minor_injury_count}
      </span>
      <span className="text-slate-700">/</span>
      <span
        className={numCls(
          p.severe_injury_count,
          'bg-orange-500/25 text-orange-300 border-orange-500/50'
        )}
        title="重傷"
      >
        {p.severe_injury_count}
      </span>
      <span className="text-slate-700">/</span>
      <span
        className={numCls(
          p.deceased_count,
          'bg-rose-500/25 text-rose-300 border-rose-500/50'
        )}
        title="死亡"
      >
        {p.deceased_count}
      </span>
      <span className="text-slate-700">/</span>
      <span
        className={numCls(
          p.missing_count,
          'bg-purple-500/25 text-purple-300 border-purple-500/50'
        )}
        title="失蹤"
      >
        {p.missing_count}
      </span>
      <span className="text-slate-700">/</span>
      <span
        className={numCls(
          p.captured_count ?? 0,
          'bg-indigo-500/25 text-indigo-300 border-indigo-500/50'
        )}
        title="被俘"
      >
        {p.captured_count ?? 0}
      </span>
      <span className="text-slate-500 ml-0.5">({sumPersonnelStatus(p)})</span>
    </span>
  );
}

export function OverviewDashboard({
  profile,
  bundle,
  selectedUnitId,
  onNavigate,
  onJumpToRoster,
  anomalyOnly: anomalyOnlyProp,
  onToggleAnomalyOnly,
  treeCollapsed: treeCollapsedProp,
  onToggleTreeCollapsed,
}: OverviewDashboardProps) {
  const showManning = canViewModule(profile, 'manning');
  const showPersonnel = canViewModule(profile, 'personnel');
  const showEquipment = canViewModule(profile, 'equipment');
  const showRoster = canViewModule(profile, 'roster');

  // 支援由外層（桌機頂部工具列）控制或獨立運作
  const [localAnomalyOnly, setLocalAnomalyOnly] = useState(false);
  const [localTreeCollapsed, setLocalTreeCollapsed] = useState(false);
  const anomalyOnly = anomalyOnlyProp ?? localAnomalyOnly;
  const treeCollapsed = treeCollapsedProp ?? localTreeCollapsed;
  const handleToggleAnomaly = onToggleAnomalyOnly ?? (() => setLocalAnomalyOnly((v) => !v));
  const handleToggleTreeCollapse =
    onToggleTreeCollapsed ?? (() => setLocalTreeCollapsed((v) => !v));

  const scopedUnits = useMemo(
    () => getScopedUnits(bundle.units, selectedUnitId),
    [bundle.units, selectedUnitId]
  );
  const scopedTree = useMemo(() => buildUnitTreeList(scopedUnits), [scopedUnits]);
  const scopedIds = useMemo(() => new Set(scopedUnits.map((u) => u.id)), [scopedUnits]);

  // 記錄各父節點是否有下屬子單位
  const childrenByParent = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const u of scopedUnits) {
      if (u.parent_id && scopedIds.has(u.parent_id)) {
        const list = map.get(u.parent_id) ?? [];
        list.push(u.id);
        map.set(u.parent_id, list);
      }
    }
    return map;
  }, [scopedUnits, scopedIds]);

  const collapsibleParentIds = useMemo(
    () =>
      scopedTree
        .filter((item) => item.depth >= 1 && (childrenByParent.get(item.unit.id)?.length ?? 0) > 0)
        .map((item) => item.unit.id),
    [scopedTree, childrenByParent]
  );

  // 個別節點收合狀態（與全域一鍵收合／展開同步）
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (treeCollapsed) {
      setCollapsedIds(new Set(collapsibleParentIds));
    } else {
      setCollapsedIds(new Set());
    }
  }, [treeCollapsed, collapsibleParentIds]);

  function toggleNodeCollapse(unitId: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) next.delete(unitId);
      else next.add(unitId);
      return next;
    });
  }

  // 1. 單位編現彙總
  const manningRows = useMemo(
    () => bundle.manning.filter((m) => scopedIds.has(m.unit_id)),
    [bundle.manning, scopedIds]
  );
  const totalAuthorized = manningRows.reduce((s, r) => s + r.authorized_count, 0);
  const totalCurrent = manningRows.reduce((s, r) => s + r.current_count, 0);
  const manningPct = calcPercent(totalCurrent, totalAuthorized);

  // 2. 現員狀態彙總
  const personnelRows = useMemo(
    () => bundle.personnel.filter((p) => scopedIds.has(p.unit_id)),
    [bundle.personnel, scopedIds]
  );
  const personnelTotals = personnelRows.reduce(
    (acc, r) => ({
      alive: acc.alive + r.alive_count,
      minor: acc.minor + r.minor_injury_count,
      severe: acc.severe + r.severe_injury_count,
      deceased: acc.deceased + r.deceased_count,
      missing: acc.missing + r.missing_count,
      captured: acc.captured + (r.captured_count ?? 0),
    }),
    { alive: 0, minor: 0, severe: 0, deceased: 0, missing: 0, captured: 0 }
  );
  const personnelTrackedTotal =
    personnelTotals.alive +
    personnelTotals.minor +
    personnelTotals.severe +
    personnelTotals.deceased +
    personnelTotals.missing +
    personnelTotals.captured;
  const alivePct = calcPercent(personnelTotals.alive, personnelTrackedTotal);
  const totalAbnormalPersonnel =
    personnelTotals.minor +
    personnelTotals.severe +
    personnelTotals.deceased +
    personnelTotals.missing +
    personnelTotals.captured;

  // 3. 主戰裝備彙總
  const equipmentRows = useMemo(
    () => bundle.equipment.filter((e) => scopedIds.has(e.unit_id)),
    [bundle.equipment, scopedIds]
  );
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
  const eqWarningCount = eqByCategory.filter((c) => c.pct !== null && c.pct < 90).length;

  // 預先建立每單位快速查詢索引，避免渲染時重複線性搜尋
  const unitMetrics = useMemo(() => {
    const manningMap = new Map(bundle.manning.map((m) => [m.unit_id, m]));
    const personnelMap = new Map(bundle.personnel.map((p) => [p.unit_id, p]));
    const eqMap = new Map<string, { op: number; total: number }>();
    for (const e of bundle.equipment) {
      const cur = eqMap.get(e.unit_id) ?? { op: 0, total: 0 };
      cur.op += e.operational_count;
      cur.total += e.total_count;
      eqMap.set(e.unit_id, cur);
    }
    const rosterCountMap = new Map<string, number>();
    for (const r of bundle.roster) {
      rosterCountMap.set(r.unit_id, (rosterCountMap.get(r.unit_id) ?? 0) + 1);
    }

    const result = new Map<
      string,
      {
        m: (typeof bundle.manning)[number] | undefined;
        p: (typeof bundle.personnel)[number] | undefined;
        eqOp: number;
        eqTotal: number;
        eqPct: number | null;
        rosterCnt: number;
        hasCasualtyAnomaly: boolean;
        hasEqAnomaly: boolean;
        isAnomaly: boolean;
      }
    >();

    for (const u of scopedUnits) {
      const m = manningMap.get(u.id);
      const p = personnelMap.get(u.id);
      const eq = eqMap.get(u.id) ?? { op: 0, total: 0 };
      const eqPct = calcPercent(eq.op, eq.total);
      const rosterCnt = rosterCountMap.get(u.id) ?? 0;
      const hasCasualtyAnomaly = Boolean(
        showPersonnel &&
          p &&
          (p.minor_injury_count > 0 ||
            p.severe_injury_count > 0 ||
            p.deceased_count > 0 ||
            p.missing_count > 0 ||
            (p.captured_count ?? 0) > 0)
      );
      const hasEqAnomaly = Boolean(showEquipment && eqPct !== null && eqPct < 90);
      result.set(u.id, {
        m,
        p,
        eqOp: eq.op,
        eqTotal: eq.total,
        eqPct,
        rosterCnt,
        hasCasualtyAnomaly,
        hasEqAnomaly,
        isAnomaly: hasCasualtyAnomaly || hasEqAnomaly,
      });
    }
    return result;
  }, [bundle.manning, bundle.personnel, bundle.equipment, bundle.roster, scopedUnits, showPersonnel, showEquipment]);

  const anomalyUnitCount = useMemo(() => {
    let n = 0;
    for (const v of unitMetrics.values()) {
      if (v.isAnomaly) n++;
    }
    return n;
  }, [unitMetrics]);

  // 計算實際顯示的樹狀列（支援異常篩選＋階層收合）
  const visibleTree = useMemo(() => {
    const unitById = new Map(scopedUnits.map((u) => [u.id, u]));

    // 若啟用「僅顯示異常」，額外保留異常單位之直系上級以維繫階層脈絡
    let allowedIds: Set<string> | null = null;
    if (anomalyOnly) {
      allowedIds = new Set<string>();
      for (const { unit } of scopedTree) {
        if (unitMetrics.get(unit.id)?.isAnomaly) {
          let cur: (typeof unit) | undefined = unit;
          let guard = 0;
          while (cur && guard < 10) {
            allowedIds.add(cur.id);
            cur = cur.parent_id ? unitById.get(cur.parent_id) : undefined;
            guard++;
          }
        }
      }
    }

    return scopedTree.filter(({ unit }) => {
      if (allowedIds && !allowedIds.has(unit.id)) return false;
      // 檢查任一祖先是否已收合（異常篩選模式時自動展開異常脈絡）
      if (!anomalyOnly && collapsedIds.size > 0) {
        let pid = unit.parent_id;
        let guard = 0;
        while (pid && guard < 10) {
          if (collapsedIds.has(pid)) return false;
          pid = unitById.get(pid)?.parent_id ?? null;
          guard++;
        }
      }
      return true;
    });
  }, [scopedTree, scopedUnits, unitMetrics, anomalyOnly, collapsedIds]);

  const selectedUnitObj = bundle.units.find((u) => u.id === selectedUnitId);
  const selectedUnitLabel =
    selectedUnitId === 'ALL'
      ? `全部授權單位（共 ${scopedUnits.length} 個階層節點）`
      : selectedUnitObj
        ? `${getUnitFullPath(bundle.units, selectedUnitObj.id)}（含下級共 ${scopedUnits.length} 個單位）`
        : '未選取單位';

  const visibleKpiCount = [showManning, showPersonnel, showEquipment].filter(Boolean).length;
  const thirdCardSpan = visibleKpiCount === 3 ? 'col-span-2 md:col-span-1' : '';
  const singleCardSpan = visibleKpiCount === 1 ? 'col-span-2 md:col-span-3' : '';

  const eqKpiAccent =
    totalEqPct === null ? 'slate' : totalEqPct >= 90 ? 'sky' : totalEqPct >= 75 ? 'amber' : 'rose';

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* 標題區 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold text-white tracking-tight">
            綜合戰力總覽
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5 truncate">
            統計範圍：<span className="text-slate-200 font-medium">{selectedUnitLabel}</span>
          </p>
        </div>
      </div>

      {/* 關鍵指標 KPI 卡片：手機採上方 2 張緊湊卡＋下方 1 張寬卡，減少首屏垂直滑動 */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
        {showManning && (
          <StatCard
            title="總體編現比（現員／編制）"
            shortTitle="總體編現比"
            value={formatPercent(totalCurrent, totalAuthorized)}
            subtitle={`現員 ${totalCurrent.toLocaleString()} 人 ／ 編制 ${totalAuthorized.toLocaleString()} 人`}
            shortSubtitle={`${totalCurrent.toLocaleString()} / ${totalAuthorized.toLocaleString()} 人`}
            icon={<Users className="w-4 h-4 sm:w-5 sm:h-5" />}
            accent={
              manningPct === null
                ? 'slate'
                : manningPct >= 85
                  ? 'emerald'
                  : manningPct >= 70
                    ? 'amber'
                    : 'rose'
            }
            progressPct={manningPct}
            className={singleCardSpan}
          />
        )}

        {showPersonnel && (
          <StatCard
            title="現員存活率（存活／狀態總計）"
            shortTitle="現員存活率"
            value={formatPercent(personnelTotals.alive, personnelTrackedTotal)}
            subtitle={`存活 ${personnelTotals.alive} ｜ 傷 ${personnelTotals.minor + personnelTotals.severe} ｜ 亡 ${personnelTotals.deceased} ｜ 失 ${personnelTotals.missing} ｜ 俘 ${personnelTotals.captured}`}
            shortSubtitle={`傷 ${personnelTotals.minor + personnelTotals.severe}・亡 ${personnelTotals.deceased}・失 ${personnelTotals.missing}・俘 ${personnelTotals.captured}`}
            icon={<HeartPulse className="w-4 h-4 sm:w-5 sm:h-5" />}
            accent={
              alivePct === null
                ? 'slate'
                : alivePct >= 90
                  ? 'emerald'
                  : alivePct >= 75
                    ? 'amber'
                    : 'rose'
            }
            progressPct={alivePct}
            className={singleCardSpan}
          />
        )}

        {showEquipment && (
          <StatCard
            title="主戰裝備總妥善率（妥善／現有）"
            shortTitle="主戰裝備總妥善率"
            value={formatPercent(totalEqOperational, totalEqCount)}
            subtitle={`妥善 ${totalEqOperational.toLocaleString()} 輛（門／架）／ 現有 ${totalEqCount.toLocaleString()} 輛（門／架）`}
            shortSubtitle={`妥善 ${totalEqOperational.toLocaleString()} ／ 現有 ${totalEqCount.toLocaleString()} 輛（門／架）`}
            icon={<Shield className="w-4 h-4 sm:w-5 sm:h-5" />}
            accent={eqKpiAccent}
            progressPct={totalEqPct}
            className={singleCardSpan || thirdCardSpan}
          />
        )}
      </div>

      {/* 現員狀態分布 & 主戰裝備各類妥善率（桌面左右底部等高對齊） */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5 items-stretch">
        {/* 現員狀態六項明細（含被俘） */}
        {showPersonnel && (
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-3 h-full">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                    現員狀態分布
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('personnel')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 text-xs text-sky-300 hover:text-sky-200 font-medium transition whitespace-nowrap shrink-0"
                >
                  前往管理 <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 頂部「存活」橫向摘要條：避免單一大卡拉高整塊高度 */}
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 sm:px-3.5 sm:py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" />
                  <div>
                    <div className="text-xs font-medium text-emerald-200">存活（正常戰力）</div>
                    <div className="text-[11px] text-emerald-300/70 tabular-nums">
                      總列管 {personnelTrackedTotal.toLocaleString()} 人
                    </div>
                  </div>
                </div>
                <div className="flex items-baseline gap-2 tabular-nums shrink-0">
                  <span className="text-xl sm:text-2xl font-bold text-emerald-300">
                    {personnelTotals.alive.toLocaleString()}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-200 border border-emerald-500/30">
                    {formatPercent(personnelTotals.alive, personnelTrackedTotal)}
                  </span>
                </div>
              </div>

              {/* 五項異常狀態緊湊卡片列（手機 2 欄＋末項滿寬、平板／桌機 5 欄並排） */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5">
                {[
                  {
                    label: '輕傷',
                    val: personnelTotals.minor,
                    activeTone: 'text-amber-300 bg-amber-500/10 border-amber-500/35',
                    dot: 'bg-amber-400',
                  },
                  {
                    label: '重傷',
                    val: personnelTotals.severe,
                    activeTone: 'text-orange-300 bg-orange-500/12 border-orange-500/40',
                    dot: 'bg-orange-400',
                  },
                  {
                    label: '死亡',
                    val: personnelTotals.deceased,
                    activeTone: 'text-rose-300 bg-rose-500/12 border-rose-500/45',
                    dot: 'bg-rose-500',
                  },
                  {
                    label: '失蹤',
                    val: personnelTotals.missing,
                    activeTone: 'text-purple-300 bg-purple-500/12 border-purple-500/40',
                    dot: 'bg-purple-400',
                  },
                  {
                    label: '被俘',
                    val: personnelTotals.captured,
                    activeTone: 'text-indigo-300 bg-indigo-500/12 border-indigo-500/40',
                    dot: 'bg-indigo-400',
                  },
                ].map((item, idx) => {
                  const isZero = item.val === 0;
                  return (
                    <div
                      key={item.label}
                      className={`rounded-xl border p-2.5 sm:p-3 transition ${
                        idx === 4 ? 'col-span-2 sm:col-span-1' : ''
                      } ${
                        isZero
                          ? 'bg-slate-950/60 border-slate-800/80 text-slate-400'
                          : item.activeTone
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] sm:text-xs opacity-90">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${isZero ? 'bg-slate-600' : item.dot}`}
                        />
                        <span>{item.label}</span>
                      </div>
                      <div
                        className={`mt-1 text-lg sm:text-xl font-bold tabular-nums leading-tight ${
                          isZero ? 'text-slate-500' : ''
                        }`}
                      >
                        {item.val.toLocaleString()}
                      </div>
                      <div className="text-[11px] opacity-75 mt-0.5 tabular-nums">
                        {formatPercent(item.val, personnelTrackedTotal)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 底部比例視覺化摘要條與落差提醒（使左右兩欄於寬螢幕底部視覺對齊） */}
            <div className="space-y-2.5">
              <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl px-3 py-2.5 space-y-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="text-slate-400">傷亡／失蹤／被俘合計</span>
                  <span
                    className={`tabular-nums font-semibold ${
                      totalAbnormalPersonnel > 0 ? 'text-amber-300' : 'text-emerald-400'
                    }`}
                  >
                    {totalAbnormalPersonnel.toLocaleString()} 員（
                    {formatPercent(totalAbnormalPersonnel, personnelTrackedTotal)}）
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden flex">
                  {personnelTrackedTotal > 0 && (
                    <>
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${(personnelTotals.alive / personnelTrackedTotal) * 100}%` }}
                        title={`存活 ${personnelTotals.alive}`}
                      />
                      <div
                        className="h-full bg-amber-400 transition-all"
                        style={{ width: `${(personnelTotals.minor / personnelTrackedTotal) * 100}%` }}
                        title={`輕傷 ${personnelTotals.minor}`}
                      />
                      <div
                        className="h-full bg-orange-500 transition-all"
                        style={{ width: `${(personnelTotals.severe / personnelTrackedTotal) * 100}%` }}
                        title={`重傷 ${personnelTotals.severe}`}
                      />
                      <div
                        className="h-full bg-rose-500 transition-all"
                        style={{ width: `${(personnelTotals.deceased / personnelTrackedTotal) * 100}%` }}
                        title={`死亡 ${personnelTotals.deceased}`}
                      />
                      <div
                        className="h-full bg-purple-400 transition-all"
                        style={{ width: `${(personnelTotals.missing / personnelTrackedTotal) * 100}%` }}
                        title={`失蹤 ${personnelTotals.missing}`}
                      />
                      <div
                        className="h-full bg-indigo-400 transition-all"
                        style={{ width: `${(personnelTotals.captured / personnelTrackedTotal) * 100}%` }}
                        title={`被俘 ${personnelTotals.captured}`}
                      />
                    </>
                  )}
                </div>
              </div>

              {showManning && totalCurrent !== personnelTrackedTotal && (
                <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    提醒：現員狀態合計（{personnelTrackedTotal} 人）與單位編現（{totalCurrent}{' '}
                    人）尚有 {Math.abs(totalCurrent - personnelTrackedTotal)} 人落差。
                  </span>
                </div>
              )}
            </div>
          </section>
        )}

        {/* 主戰裝備各類妥善率（低於 90% 進入明確警示色提示） */}
        {showEquipment && (
          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-3 h-full">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Shield className="w-4 h-4 text-sky-400 shrink-0" />
                  <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                    主戰裝備各類妥善率
                  </h2>
                  {eqWarningCount > 0 && (
                    <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-[11px] font-medium text-amber-300 whitespace-nowrap">
                      {eqWarningCount} 類 &lt; 90%
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('equipment')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 text-xs text-sky-300 hover:text-sky-200 font-medium transition whitespace-nowrap shrink-0"
                >
                  前往管理 <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2 sm:space-y-2.5">
                {eqByCategory.map((cat) => {
                  const tone = getEquipmentRateTone(cat.pct);
                  return (
                    <div
                      key={cat.key}
                      className={`rounded-xl border px-3 py-2 sm:py-2.5 transition ${
                        tone.isWarning
                          ? 'bg-amber-500/[0.04] border-amber-500/30'
                          : 'bg-slate-950/60 border-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm mb-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-slate-200 whitespace-nowrap">
                            {cat.label}
                          </span>
                          {tone.isWarning && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/35 whitespace-nowrap">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              {tone.label}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 sm:gap-2.5 tabular-nums shrink-0">
                          <span className="text-[11px] sm:text-xs text-slate-400">
                            <span className="sm:hidden">
                              <strong className="text-slate-100">{cat.operational}</strong>/
                              {cat.total}
                            </span>
                            <span className="hidden sm:inline">
                              妥善 <strong className="text-slate-100">{cat.operational}</strong> ／
                              現有 <strong className="text-slate-100">{cat.total}</strong>
                            </span>
                          </span>
                          <span
                            className={`text-[11px] sm:text-xs font-semibold px-1.5 sm:px-2 py-0.5 rounded-md border min-w-[52px] text-center ${tone.badge}`}
                          >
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
            </div>
          </section>
        )}
      </div>

      {/* 各單位綜合明細表 */}
      <section className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-3.5 sm:px-5 py-3 sm:py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-semibold text-white">各單位戰力現況總表</h2>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 tabular-nums">
                {visibleTree.length} / {scopedTree.length} 單位
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              傷亡／失蹤／被俘大於 0 與裝備妥善率低於 90% 自動以警示色標註
            </p>
          </div>

          {/* 手機與桌機共用快捷控制列（與桌機頂部工具列同步） */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleToggleAnomaly}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition whitespace-nowrap ${
                anomalyOnly
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              <AlertTriangle
                className={`w-3.5 h-3.5 ${
                  anomalyOnly || anomalyUnitCount > 0 ? 'text-amber-400' : 'text-slate-500'
                }`}
              />
              <span>僅顯示異常</span>
              <span
                className={`px-1.5 rounded text-[11px] font-semibold tabular-nums ${
                  anomalyUnitCount > 0
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {anomalyUnitCount}
              </span>
            </button>

            {collapsibleParentIds.length > 0 && !anomalyOnly && (
              <button
                type="button"
                onClick={handleToggleTreeCollapse}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white transition whitespace-nowrap"
              >
                {treeCollapsed ? (
                  <>
                    <ChevronsUpDown className="w-3.5 h-3.5 text-sky-400" />
                    <span>全部展開</span>
                  </>
                ) : (
                  <>
                    <ChevronsDownUp className="w-3.5 h-3.5 text-slate-400" />
                    <span>收合子單位</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* 手機版精簡卡片清單（壓縮垂直高度、階層左側條紋、異常數值高亮） */}
        <div className="md:hidden divide-y divide-slate-800/80">
          {visibleTree.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-slate-500">
              {anomalyOnly ? '目前範圍內無傷亡／失蹤／被俘或裝備妥善率低於 90% 之異常單位' : '目前沒有可檢視的單位資料'}
            </div>
          ) : (
            visibleTree.map(({ unit, depth }) => {
              const info = unitMetrics.get(unit.id);
              const m = info?.m;
              const p = info?.p;
              const eqOp = info?.eqOp ?? 0;
              const eqTotal = info?.eqTotal ?? 0;
              const eqPct = info?.eqPct ?? null;
              const rosterCnt = info?.rosterCnt ?? 0;
              const hasKids = (childrenByParent.get(unit.id)?.length ?? 0) > 0;
              const isCollapsed = collapsedIds.has(unit.id);

              const mTone = getRateTone(calcPercent(m?.current_count ?? 0, m?.authorized_count ?? 0));
              const eTone = getEquipmentRateTone(eqPct);

              const depthBorder =
                info?.hasCasualtyAnomaly
                  ? 'border-l-rose-500'
                  : info?.hasEqAnomaly
                    ? 'border-l-amber-400'
                    : depth === 0
                      ? 'border-l-sky-500'
                      : depth === 1
                        ? 'border-l-emerald-500/60'
                        : 'border-l-slate-700';

              const depthBg =
                depth === 0
                  ? 'bg-sky-950/20'
                  : depth === 1
                    ? 'bg-slate-800/25'
                    : info?.hasCasualtyAnomaly
                      ? 'bg-rose-950/15'
                      : '';

              return (
                <div
                  key={unit.id}
                  className={`py-2.5 pr-3 space-y-1.5 border-l-2 ${depthBorder} ${depthBg}`}
                  style={{ paddingLeft: `${10 + Math.min(depth, 3) * 12}px` }}
                >
                  {/* 單位標題列 */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {hasKids && !anomalyOnly ? (
                        <button
                          type="button"
                          onClick={() => toggleNodeCollapse(unit.id)}
                          aria-label={isCollapsed ? '展開下屬單位' : '收合下屬單位'}
                          className="p-0.5 -ml-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      ) : depth > 0 ? (
                        <span className="text-slate-600 text-[11px] shrink-0">└</span>
                      ) : null}

                      <span className="font-semibold text-white text-sm truncate">{unit.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 whitespace-nowrap shrink-0">
                        {getUnitLevelLabel(unit.level)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] text-slate-500 font-mono">
                        {unit.code}
                      </span>
                      {showRoster && rosterCnt > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToRoster ? onJumpToRoster(unit.id) : onNavigate('roster')
                          }
                          className="whitespace-nowrap text-[10px] px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 tabular-nums"
                        >
                          名冊 {rosterCnt}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 精簡兩列數據區 */}
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {showManning && (
                      <div className="bg-slate-950/70 border border-slate-800/80 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-1 tabular-nums">
                        <span className="text-[11px] text-slate-400">
                          現員 <strong className="text-white">{m?.current_count ?? 0}</strong>/
                          {m?.authorized_count ?? 0}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${mTone.badge}`}
                        >
                          {formatPercent(m?.current_count ?? 0, m?.authorized_count ?? 0)}
                        </span>
                      </div>
                    )}

                    {showEquipment && (
                      <div
                        className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-1 tabular-nums ${
                          eTone.isWarning
                            ? 'bg-amber-500/[0.06] border-amber-500/30'
                            : 'bg-slate-950/70 border-slate-800/80'
                        }`}
                      >
                        <span className="text-[11px] text-slate-400">
                          裝備 <strong className="text-slate-200">{eqOp}</strong>/{eqTotal}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${eTone.badge}`}
                        >
                          {formatPercent(eqOp, eqTotal)}
                        </span>
                      </div>
                    )}

                    {showPersonnel && p && (
                      <div
                        className={`col-span-2 rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 ${
                          info?.hasCasualtyAnomaly
                            ? 'bg-rose-500/[0.06] border-rose-500/30'
                            : 'bg-slate-950/70 border-slate-800/80'
                        }`}
                      >
                        <span className="text-[10px] text-slate-400 whitespace-nowrap">
                          存/輕/重/亡/失/俘
                        </span>
                        <PersonnelStatusStrip p={p} compact />
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 桌機／平板版表格（強化階層縮排、底色層次與異常數值高亮） */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[780px] text-sm text-left">
            <thead className="bg-slate-950/85 text-xs text-slate-400 border-b border-slate-800 whitespace-nowrap">
              <tr>
                <th className="px-5 py-3 font-medium">單位階層</th>
                {showManning && (
                  <>
                    <th className="px-4 py-3 font-medium text-right">編制</th>
                    <th className="px-4 py-3 font-medium text-right">現員</th>
                    <th className="px-4 py-3 font-medium text-right">編現比</th>
                  </>
                )}
                {showPersonnel && (
                  <th className="px-4 py-3 font-medium text-right">現員狀態（存/輕/重/亡/失/俘）</th>
                )}
                {showEquipment && (
                  <th className="px-5 py-3 font-medium text-right">裝備總妥善率</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/75">
              {visibleTree.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    {anomalyOnly
                      ? '目前範圍內無傷亡／失蹤／被俘或裝備妥善率低於 90% 之異常單位'
                      : '目前沒有可檢視的單位資料'}
                  </td>
                </tr>
              ) : (
                visibleTree.map(({ unit, depth }) => {
                  const info = unitMetrics.get(unit.id);
                  const m = info?.m;
                  const p = info?.p;
                  const eqOp = info?.eqOp ?? 0;
                  const eqTotal = info?.eqTotal ?? 0;
                  const eqPct = info?.eqPct ?? null;
                  const rosterCnt = info?.rosterCnt ?? 0;
                  const hasKids = (childrenByParent.get(unit.id)?.length ?? 0) > 0;
                  const isCollapsed = collapsedIds.has(unit.id);

                  const mTone = getRateTone(
                    calcPercent(m?.current_count ?? 0, m?.authorized_count ?? 0)
                  );
                  const eTone = getEquipmentRateTone(eqPct);

                  const rowBg = info?.hasCasualtyAnomaly
                    ? 'bg-rose-950/20 hover:bg-rose-950/35'
                    : unit.level === 'brigade'
                      ? 'bg-sky-950/25 hover:bg-sky-950/40'
                      : unit.level === 'battalion'
                        ? 'bg-slate-800/35 hover:bg-slate-800/55'
                        : unit.level === 'platoon'
                          ? 'bg-slate-950/35 hover:bg-slate-800/40'
                          : 'hover:bg-slate-800/40';

                  const leftBorder = info?.hasCasualtyAnomaly
                    ? 'border-l-2 border-l-rose-500'
                    : info?.hasEqAnomaly
                      ? 'border-l-2 border-l-amber-400/80'
                      : unit.level === 'brigade'
                        ? 'border-l-2 border-l-sky-500'
                        : unit.level === 'battalion'
                          ? 'border-l-2 border-l-emerald-500/60'
                          : 'border-l-2 border-l-transparent';

                  const levelBadgeCls =
                    unit.level === 'brigade'
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                      : unit.level === 'battalion'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                        : unit.level === 'company'
                          ? 'bg-slate-800 text-slate-300'
                          : 'bg-slate-900 text-slate-400 border border-slate-800';

                  return (
                    <tr key={unit.id} className={`${rowBg} ${leftBorder} transition`}>
                      <td className="px-5 py-2.5 whitespace-nowrap">
                        <div
                          className="flex items-center gap-1.5"
                          style={{ paddingLeft: `${depth * 22}px` }}
                        >
                          {hasKids && !anomalyOnly ? (
                            <button
                              type="button"
                              onClick={() => toggleNodeCollapse(unit.id)}
                              aria-label={isCollapsed ? '展開下屬單位' : '收合下屬單位'}
                              className="p-0.5 -ml-1 rounded text-slate-400 hover:text-white hover:bg-slate-700/70 transition shrink-0"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                          ) : depth > 0 ? (
                            <span className="text-slate-600 text-xs select-none shrink-0">└</span>
                          ) : (
                            <span className="w-4 shrink-0" />
                          )}

                          <div>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={
                                  unit.level === 'brigade' || unit.level === 'battalion'
                                    ? 'font-semibold text-white'
                                    : unit.level === 'platoon'
                                      ? 'font-normal text-slate-200'
                                      : 'font-medium text-slate-100'
                                }
                              >
                                {unit.name}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap shrink-0 ${levelBadgeCls}`}
                              >
                                {getUnitLevelLabel(unit.level)}
                              </span>
                              {showRoster && rosterCnt > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onJumpToRoster ? onJumpToRoster(unit.id) : onNavigate('roster')
                                  }
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 whitespace-nowrap shrink-0"
                                >
                                  名冊 {rosterCnt} 員
                                </button>
                              )}
                              {hasKids && isCollapsed && !anomalyOnly && (
                                <span className="text-[10px] text-slate-500 whitespace-nowrap">
                                  （+{childrenByParent.get(unit.id)?.length} 下屬）
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">{unit.code}</div>
                          </div>
                        </div>
                      </td>
                      {showManning && (
                        <>
                          <td className="px-4 py-2.5 text-right tabular-nums text-slate-300 whitespace-nowrap">
                            {m?.authorized_count ?? 0}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-white font-medium whitespace-nowrap">
                            {m?.current_count ?? 0}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums whitespace-nowrap">
                            <span
                              className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-md border ${mTone.badge}`}
                            >
                              {formatPercent(m?.current_count ?? 0, m?.authorized_count ?? 0)}
                            </span>
                          </td>
                        </>
                      )}
                      {showPersonnel && (
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          {p ? (
                            <span
                              className={`inline-flex items-center rounded-lg border px-2 py-1 ${
                                info?.hasCasualtyAnomaly
                                  ? 'bg-rose-950/35 border-rose-500/35'
                                  : 'bg-slate-950 border-slate-800'
                              }`}
                            >
                              <PersonnelStatusStrip p={p} />
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                      )}
                      {showEquipment && (
                        <td className="px-5 py-2.5 text-right tabular-nums whitespace-nowrap">
                          <span className="text-xs text-slate-400 mr-2">
                            {eqOp}/{eqTotal}
                          </span>
                          <span
                            className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-md border ${eTone.badge}`}
                          >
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
