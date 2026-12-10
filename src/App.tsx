import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, ChevronsDownUp, ChevronsUpDown, ShieldOff } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './components/LoginPage';
import { PendingApproval } from './components/PendingApproval';
import { Layout } from './components/Layout';
import { OverviewDashboard } from './components/OverviewDashboard';
import { RosterModule } from './components/RosterModule';
import { MortuaryModule } from './components/MortuaryModule';
import { ManningModule } from './components/ManningModule';
import { PersonnelModule } from './components/PersonnelModule';
import { EquipmentModule } from './components/EquipmentModule';
import { AdminUsersPanel } from './components/AdminUsersPanel';
import { AdminUnitsPanel } from './components/AdminUnitsPanel';
import { AuditLogPanel } from './components/AuditLogPanel';
import { fetchDashboardBundle, resetDemoStore } from './lib/dataService';
import {
  buildUnitTreeList,
  calcPercent,
  canManageUnits,
  canManageUsers,
  canViewModule,
  getScopedUnits,
} from './lib/format';
import type { DashboardBundle, NavTab, UserProfile } from './types';

function getFirstAllowedTab(profile: UserProfile): NavTab | null {
  if (
    canViewModule(profile, 'manning') ||
    canViewModule(profile, 'personnel') ||
    canViewModule(profile, 'equipment') ||
    canViewModule(profile, 'roster') ||
    canViewModule(profile, 'mortuary')
  ) {
    return 'overview';
  }
  if (canManageUsers(profile)) return 'admin_users';
  if (canManageUnits(profile)) return 'admin_units';
  return null;
}

function isTabAllowed(profile: UserProfile, tab: NavTab): boolean {
  switch (tab) {
    case 'overview':
      return (
        canViewModule(profile, 'manning') ||
        canViewModule(profile, 'personnel') ||
        canViewModule(profile, 'equipment') ||
        canViewModule(profile, 'roster') ||
        canViewModule(profile, 'mortuary')
      );
    case 'roster':
      return canViewModule(profile, 'roster');
    case 'mortuary':
      return canViewModule(profile, 'mortuary');
    case 'manning':
      return canViewModule(profile, 'manning');
    case 'personnel':
      return canViewModule(profile, 'personnel');
    case 'equipment':
      return canViewModule(profile, 'equipment');
    case 'admin_users':
    case 'audit_logs':
      return canManageUsers(profile);
    case 'admin_units':
      return canManageUnits(profile);
  }
}

function AuthenticatedWorkspace() {
  const { profile, loading, isDemoMode, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('ALL');
  const [bundle, setBundle] = useState<DashboardBundle>({
    units: [],
    manning: [],
    personnel: [],
    equipment: [],
    roster: [],
    statusEvents: [],
    mortuaryCases: [],
    mortuaryFacilities: [],
    mortuaryColdChain: [],
    mortuaryHandoverPoints: [],
    mortuaryContacts: [],
  });
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  // 綜合戰力總覽快捷控制（桌機頂部工具列與總表同步）
  const [overviewAnomalyOnly, setOverviewAnomalyOnly] = useState(false);
  const [overviewTreeCollapsed, setOverviewTreeCollapsed] = useState(false);

  const overviewQuickMeta = useMemo(() => {
    const scoped = getScopedUnits(bundle.units, selectedUnitId);
    const tree = buildUnitTreeList(scoped);
    const parentIds = new Set(scoped.map((u) => u.parent_id).filter(Boolean));
    const hasCollapsible = tree.some((item) => item.depth >= 1 && parentIds.has(item.unit.id));

    const pByUnit = new Map(bundle.personnel.map((p) => [p.unit_id, p]));
    const eqAgg = new Map<string, { op: number; total: number }>();
    for (const e of bundle.equipment) {
      const cur = eqAgg.get(e.unit_id) ?? { op: 0, total: 0 };
      cur.op += e.operational_count;
      cur.total += e.total_count;
      eqAgg.set(e.unit_id, cur);
    }

    let anomalyCount = 0;
    for (const u of scoped) {
      const p = pByUnit.get(u.id);
      const hasCasualty = Boolean(
        p &&
          (p.minor_injury_count > 0 ||
            p.severe_injury_count > 0 ||
            p.deceased_count > 0 ||
            p.missing_count > 0)
      );
      const eq = eqAgg.get(u.id);
      const eqPct = eq ? calcPercent(eq.op, eq.total) : null;
      const hasLowEq = eqPct !== null && eqPct < 90;
      if (hasCasualty || hasLowEq) anomalyCount++;
    }
    return { anomalyCount, hasCollapsible };
  }, [bundle.units, bundle.personnel, bundle.equipment, selectedUnitId]);

  const loadData = useCallback(async () => {
    if (!profile || !profile.is_active) return;
    setFetching(true);
    setFetchError(null);
    try {
      const data = await fetchDashboardBundle(profile);
      setBundle(data);
      setSelectedUnitId((prev) => {
        if (data.units.length === 0) return 'ALL';
        if (data.units.length === 1) return data.units[0].id;
        if (prev === 'ALL') return 'ALL';
        return data.units.some((u) => u.id === prev) ? prev : 'ALL';
      });
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : '載入資料失敗');
    } finally {
      setFetching(false);
    }
  }, [profile]);

  useEffect(() => {
    if (!profile || !profile.is_active) return;
    if (!isTabAllowed(profile, activeTab)) {
      const fallback = getFirstAllowedTab(profile);
      if (fallback) setActiveTab(fallback);
    }
    void loadData();
  }, [profile, activeTab, loadData]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-sky-500 border-t-transparent animate-spin" />
          <div className="text-sm text-slate-400">正在驗證登入狀態與權限...</div>
        </div>
      </div>
    );
  }

  // 未登入：強制顯示登入頁
  if (!profile) {
    return <LoginPage />;
  }

  // 已登入但尚未被管理員啟用
  if (!profile.is_active) {
    return <PendingApproval />;
  }

  const firstAllowed = getFirstAllowedTab(profile);

  function handleResetDemo() {
    if (!window.confirm('確定要還原離線展示模式的預設範例資料嗎？')) return;
    resetDemoStore();
    void refreshProfile();
    void loadData();
  }

  const overviewHeaderActions =
    activeTab === 'overview' && isTabAllowed(profile, 'overview') ? (
      <>
        <button
          type="button"
          onClick={() => setOverviewAnomalyOnly((v) => !v)}
          title="僅顯示有傷亡／失蹤或裝備妥善率低於 90% 的單位"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition whitespace-nowrap ${
            overviewAnomalyOnly
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
          }`}
        >
          <AlertTriangle
            className={`w-3.5 h-3.5 ${
              overviewAnomalyOnly || overviewQuickMeta.anomalyCount > 0
                ? 'text-amber-400'
                : 'text-slate-500'
            }`}
          />
          <span>僅顯示異常</span>
          <span
            className={`px-1.5 py-0.2 rounded-md text-[11px] font-semibold tabular-nums ${
              overviewQuickMeta.anomalyCount > 0
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {overviewQuickMeta.anomalyCount}
          </span>
        </button>

        {overviewQuickMeta.hasCollapsible && (
          <button
            type="button"
            onClick={() => setOverviewTreeCollapsed((v) => !v)}
            title={overviewTreeCollapsed ? '展開所有連／排級下屬單位' : '收合下屬子單位至旅／營級'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 hover:text-white transition whitespace-nowrap"
          >
            {overviewTreeCollapsed ? (
              <>
                <ChevronsUpDown className="w-3.5 h-3.5 text-sky-400" />
                <span>展開全部階層</span>
              </>
            ) : (
              <>
                <ChevronsDownUp className="w-3.5 h-3.5 text-slate-400" />
                <span>收合子單位</span>
              </>
            )}
          </button>
        )}
      </>
    ) : undefined;

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      units={bundle.units}
      selectedUnitId={selectedUnitId}
      onSelectUnitId={setSelectedUnitId}
      onRefresh={() => void loadData()}
      onResetDemo={isDemoMode ? handleResetDemo : undefined}
      refreshing={fetching}
      headerActions={overviewHeaderActions}
    >
      {fetchError && (
        <div className="mb-5 flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{fetchError}</span>
        </div>
      )}

      {!firstAllowed ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center max-w-lg mx-auto mt-10">
          <ShieldOff className="w-10 h-10 text-slate-500 mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-white">尚未指派任何模組權限</h2>
          <p className="text-sm text-slate-400 mt-2">
            您的帳號已啟用，但管理員尚未勾選可存取的業務模組（單位編現、現員狀態或主戰裝備），請聯繫系統管理員設定。
          </p>
        </div>
      ) : (
        <>
          {activeTab === 'overview' && isTabAllowed(profile, 'overview') && (
            <OverviewDashboard
              profile={profile}
              bundle={bundle}
              selectedUnitId={selectedUnitId}
              onNavigate={setActiveTab}
              anomalyOnly={overviewAnomalyOnly}
              onToggleAnomalyOnly={() => setOverviewAnomalyOnly((v) => !v)}
              treeCollapsed={overviewTreeCollapsed}
              onToggleTreeCollapsed={() => setOverviewTreeCollapsed((v) => !v)}
            />
          )}

          {activeTab === 'roster' && isTabAllowed(profile, 'roster') && (
            <RosterModule
              profile={profile}
              bundle={bundle}
              selectedUnitId={selectedUnitId}
              onChanged={loadData}
              onJumpToMortuary={
                isTabAllowed(profile, 'mortuary')
                  ? () => setActiveTab('mortuary')
                  : undefined
              }
            />
          )}

          {activeTab === 'mortuary' && isTabAllowed(profile, 'mortuary') && (
            <MortuaryModule
              profile={profile}
              bundle={bundle}
              selectedUnitId={selectedUnitId}
              onChanged={loadData}
            />
          )}

          {activeTab === 'manning' && isTabAllowed(profile, 'manning') && (
            <ManningModule
              profile={profile}
              bundle={bundle}
              selectedUnitId={selectedUnitId}
              onChanged={loadData}
            />
          )}

          {activeTab === 'personnel' && isTabAllowed(profile, 'personnel') && (
            <PersonnelModule
              profile={profile}
              bundle={bundle}
              selectedUnitId={selectedUnitId}
              onChanged={loadData}
              onJumpToRoster={(unitId) => {
                setSelectedUnitId(unitId);
                setActiveTab('roster');
              }}
            />
          )}

          {activeTab === 'equipment' && isTabAllowed(profile, 'equipment') && (
            <EquipmentModule
              profile={profile}
              bundle={bundle}
              selectedUnitId={selectedUnitId}
              onChanged={loadData}
            />
          )}

          {activeTab === 'admin_users' && isTabAllowed(profile, 'admin_users') && (
            <AdminUsersPanel
              currentUser={profile}
              units={bundle.units}
              onSelfUpdated={async () => {
                await refreshProfile();
                await loadData();
              }}
            />
          )}

          {activeTab === 'admin_units' && isTabAllowed(profile, 'admin_units') && (
            <AdminUnitsPanel
              currentUser={profile}
              units={bundle.units}
              onChanged={loadData}
            />
          )}

          {activeTab === 'audit_logs' && isTabAllowed(profile, 'audit_logs') && (
            <AuditLogPanel />
          )}
        </>
      )}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedWorkspace />
    </AuthProvider>
  );
}
