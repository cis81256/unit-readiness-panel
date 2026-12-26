import { useMemo, useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Stethoscope,
  FileSpreadsheet,
  UserSquare2,
  FileCheck2,
  Users,
  HeartPulse,
  Shield,
  UserCog,
  Building2,
  ClipboardList,
  LogOut,
  Menu,
  X,
  RefreshCw,
  RotateCcw,
  Filter,
  Tag,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DualWatermarkLayer, WatermarkInspectorPanel } from './DualWatermarkLayer';
import { buildUnitTreeList, canEditModule, canManageUnits, canManageUsers, canViewModule } from '../lib/format';
import {
  APP_RELEASE_DATE,
  APP_VERSION,
  CHANGELOG_ENTRIES,
  VERSIONING_POLICY,
} from '../lib/version';
import type { NavTab, Unit } from '../types';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  units: Unit[];
  selectedUnitId: string; // 'ALL' 或特定 unit.id
  onSelectUnitId: (unitId: string) => void;
  onRefresh: () => void;
  onResetDemo?: () => void;
  refreshing: boolean;
  headerActions?: ReactNode;
  children: ReactNode;
}

export function Layout({
  activeTab,
  onSelectTab,
  units,
  selectedUnitId,
  onSelectUnitId,
  onRefresh,
  onResetDemo,
  refreshing,
  headerActions,
  children,
}: LayoutProps) {
  const { profile, signOut, isDemoMode } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [forensicsOpen, setForensicsOpen] = useState(false);
  const [sessionId] = useState(() => Math.random().toString(16).slice(2, 10).toUpperCase());

  const isCivilCarrier = Boolean(profile?.is_civil_carrier);
  const isMedic = Boolean(profile?.is_medic);
  const showManning = !isCivilCarrier && canViewModule(profile, 'manning');
  const showPersonnel = !isCivilCarrier && canViewModule(profile, 'personnel');
  const showEquipment = !isCivilCarrier && canViewModule(profile, 'equipment');
  const showRoster = !isCivilCarrier && canViewModule(profile, 'roster');
  const showMortuary = canViewModule(profile, 'mortuary');
  const showS1Ops = !isCivilCarrier && canViewModule(profile, 's1_ops');
  const showMedicTriage =
    !isCivilCarrier && (isMedic || profile?.role === 'admin' || canEditModule(profile, 'personnel'));
  const showUsersAdmin = !isCivilCarrier && canManageUsers(profile);
  const showUnitsAdmin = !isCivilCarrier && canManageUnits(profile);

  const unitTree = useMemo(() => buildUnitTreeList(units), [units]);

  function formatUnitOptionLabel(item: { unit: Unit; depth: number }) {
    const indent = '\u00A0\u00A0'.repeat(Math.min(item.depth, 3));
    const branch = item.depth > 0 ? '└ ' : '';
    const code = item.unit.code.toUpperCase();
    let suffix = '';
    if (item.depth >= 2) {
      if (code.startsWith('CAB1-')) suffix = '（一營）';
      else if (code.startsWith('CAB2-')) suffix = '（二營）';
      else if (code.startsWith('CAB3-')) suffix = '（三營）';
      else if (code.startsWith('ARTB-')) suffix = '（砲營）';
    }
    return `${indent}${branch}${item.unit.name}${suffix}`;
  }

  const primaryNav: { id: NavTab; label: string; icon: ReactNode; visible: boolean }[] = [
    {
      id: 'overview',
      label: '綜合戰力總覽',
      icon: <LayoutDashboard className="w-4 h-4" />,
      visible:
        !isCivilCarrier &&
        !isMedic &&
        (showManning || showPersonnel || showEquipment || showRoster || showMortuary || showS1Ops),
    },
    {
      id: 'personnel',
      label: '現員狀態管理',
      icon: <HeartPulse className="w-4 h-4" />,
      visible: showPersonnel,
    },
    {
      id: 'roster',
      label: '單位人員名冊',
      icon: <UserSquare2 className="w-4 h-4" />,
      visible: showRoster,
    },
    {
      id: 's1_ops',
      label: '人事報表作業',
      icon: <FileSpreadsheet className="w-4 h-4" />,
      visible: showS1Ops,
    },
    {
      id: 'mortuary',
      label: isCivilCarrier ? '冷鏈承運與點交簽收' : '軍墓勤務管制',
      icon: <FileCheck2 className="w-4 h-4" />,
      visible: showMortuary,
    },
    {
      id: 'equipment',
      label: '主戰裝備現況',
      icon: <Shield className="w-4 h-4" />,
      visible: showEquipment,
    },
    {
      id: 'medic_triage',
      label: '野戰檢傷分類',
      icon: <Stethoscope className="w-4 h-4" />,
      visible: showMedicTriage,
    },
    {
      id: 'manning',
      label: '單位編現管理',
      icon: <Users className="w-4 h-4" />,
      visible: showManning,
    },
  ];

  const adminNav: { id: NavTab; label: string; icon: ReactNode; visible: boolean }[] = [
    {
      id: 'admin_users',
      label: '使用者權限管理',
      icon: <UserCog className="w-4 h-4" />,
      visible: showUsersAdmin,
    },
    {
      id: 'admin_units',
      label: '單位架構管理',
      icon: <Building2 className="w-4 h-4" />,
      visible: showUnitsAdmin,
    },
    {
      id: 'audit_logs',
      label: '系統異動紀錄',
      icon: <ClipboardList className="w-4 h-4" />,
      visible: showUsersAdmin,
    },
  ];

  const hasAdminNav = adminNav.some((item) => item.visible);

  function handleNavClick(tab: NavTab) {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* 系統標頭 */}
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <div className="text-sm font-bold text-white leading-tight">勤務支援管理系統</div>
              <button
                type="button"
                onClick={() => setChangelogOpen(true)}
                title="檢視系統版本與更新紀錄"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-[10px] font-mono font-semibold text-sky-300 transition"
              >
                {APP_VERSION}
              </button>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {isDemoMode ? '離線展示模式' : 'Supabase 雲端同步'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="關閉選單"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 導覽選單 */}
      <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto">
        <div>
          <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            作戰與編現模組
          </div>
          <div className="space-y-1">
            {primaryNav
              .filter((item) => item.visible)
              .map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      active
                        ? 'bg-sky-600 text-white shadow-md shadow-sky-900/30'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </div>
        </div>

        {hasAdminNav && (
          <div>
            <div className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              系統管理後台
            </div>
            <div className="space-y-1">
              {adminNav
                .filter((item) => item.visible)
                .map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                        active
                          ? 'bg-sky-600 text-white shadow-md shadow-sky-900/30'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </nav>

      {/* 使用者資訊與登出 */}
      <div className="p-4 border-t border-slate-800 space-y-3">
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-semibold text-white truncate">
              {profile?.display_name || profile?.email}
            </div>
            <span
              className={`shrink-0 text-[11px] px-2 py-0.5 rounded-md border ${
                profile?.role === 'admin'
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {profile?.role === 'admin'
                ? '管理員'
                : isCivilCarrier
                  ? '民間承運'
                  : isMedic
                    ? '醫務檢傷'
                    : '一般權限'}
            </span>
          </div>
          {profile?.title && (
            <div className="text-xs text-slate-400 mt-1 truncate">{profile.title}</div>
          )}
          <div className="text-[11px] text-slate-500 mt-0.5 truncate">{profile?.email}</div>
        </div>

        {profile?.role === 'admin' && (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setForensicsOpen(true);
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-semibold transition"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            保防浮水印鑑識工具
          </button>
        )}

        <button
          type="button"
          onClick={() => void signOut()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-600/90 text-slate-200 hover:text-white text-xs font-medium transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          登出系統
        </button>
      </div>
    </div>
  );

  const showUnitSelector =
    !isCivilCarrier &&
    (activeTab === 'overview' ||
      activeTab === 'medic_triage' ||
      activeTab === 's1_ops' ||
      activeTab === 'roster' ||
      activeTab === 'mortuary' ||
      activeTab === 'manning' ||
      activeTab === 'personnel' ||
      activeTab === 'equipment');

  const watermarkZoneLabel = isCivilCarrier
    ? '冷鏈隔離視圖'
    : isMedic
      ? '野戰檢傷機敏'
      : '勤務支援機敏';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex relative">
      {/* 全站雙層防截圖外流浮水印（可視防刪淡浮水印 + 不可視 AI-WM 保防微點陣） */}
      {profile && (
        <DualWatermarkLayer
          zoneLabel={watermarkZoneLabel}
          account={profile.email}
          displayName={profile.display_name || profile.email}
          unitLabel={profile.title || (isCivilCarrier ? '合約冷鏈承運商' : '勤務支援管理系統')}
          sessionId={sessionId}
        />
      )}

      {/* 桌機版固定側邊欄 */}
      <aside className="hidden lg:block w-64 shrink-0 bg-slate-900 border-r border-slate-800 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* 行動版抽屜側邊欄 */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 border-r border-slate-800 h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* 右側主內容區 */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* 頂部工具列：強化固定置頂毛玻璃與寬螢幕快速輔助控制 */}
        <header className="sticky top-0 z-40 bg-slate-950/85 backdrop-blur-md border-b border-slate-800/90 shadow-sm shadow-black/25 px-3 sm:px-6 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden shrink-0 p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white active:scale-95 transition"
                aria-label="開啟選單"
              >
                <Menu className="w-5 h-5" />
              </button>

              {showUnitSelector && (
                <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-900/95 border border-slate-800 hover:border-slate-700 rounded-xl px-2.5 sm:px-3 py-1.5 flex-1 md:flex-initial min-w-0 md:min-w-[240px] md:max-w-sm transition">
                  <Filter className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" />
                  <label htmlFor="unit-filter" className="text-xs text-slate-400 hidden sm:inline shrink-0">
                    檢視單位：
                  </label>
                  <select
                    id="unit-filter"
                    value={selectedUnitId}
                    onChange={(e) => onSelectUnitId(e.target.value)}
                    style={{ colorScheme: 'dark' }}
                    title={
                      selectedUnitId === 'ALL'
                        ? '全部授權單位（總覽）'
                        : unitTree.find((i) => i.unit.id === selectedUnitId)?.fullPath ?? '選取單位'
                    }
                    className="w-full min-w-0 truncate bg-transparent text-xs sm:text-sm font-medium text-white focus:outline-none pr-1.5 cursor-pointer"
                  >
                    {units.length > 1 && (
                      <option value="ALL" className="bg-slate-900 text-white">
                        全部授權單位（總覽）
                      </option>
                    )}
                    {unitTree.map((item) => (
                      <option
                        key={item.unit.id}
                        value={item.unit.id}
                        className="bg-slate-900 text-white"
                      >
                        {formatUnitOptionLabel(item)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 桌面版（md+）頂部快捷篩選／展開收合插槽 */}
              {headerActions && (
                <div className="hidden md:flex items-center gap-2 shrink-0">
                  {headerActions}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {isDemoMode && onResetDemo && (
                <button
                  type="button"
                  onClick={onResetDemo}
                  className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-amber-300 transition"
                  title="還原展示模式的預設範例資料"
                >
                  <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden xl:inline">重置範例資料</span>
                </button>
              )}

              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="重新整理"
                title="重新整理最新資料"
                className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">重新整理</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-6 max-w-[1680px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* 系統版本與更新紀錄彈窗 */}
      {changelogOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setChangelogOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900/95">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    系統版本與更新紀錄
                    <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/35 text-xs font-mono text-sky-300">
                      {APP_VERSION}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    最近發佈日期：{APP_RELEASE_DATE}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChangelogOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                aria-label="關閉更新紀錄"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 text-xs text-slate-300 leading-relaxed">
                {VERSIONING_POLICY}
              </div>

              <div className="space-y-3">
                {CHANGELOG_ENTRIES.map((entry, idx) => {
                  const badgeStyle =
                    entry.category === 'major'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                      : entry.category === 'minor'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-sky-500/15 text-sky-300 border-sky-500/35';
                  const categoryLabel =
                    entry.category === 'major'
                      ? '主版升級'
                      : entry.category === 'minor'
                        ? '功能擴充'
                        : '修訂優化';

                  return (
                    <div
                      key={entry.version}
                      className={`rounded-xl border p-4 ${
                        idx === 0
                          ? 'bg-sky-950/25 border-sky-500/35'
                          : 'bg-slate-950/50 border-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white">
                            {entry.version}
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-md border font-medium ${badgeStyle}`}
                          >
                            {categoryLabel}
                          </span>
                          {idx === 0 && (
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-200 font-medium">
                              目前版本
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-mono text-slate-400">{entry.date}</span>
                      </div>
                      <div className="mt-1.5 text-sm font-semibold text-slate-100">
                        {entry.title}
                      </div>
                      <ul className="mt-2 space-y-1 text-xs text-slate-300 list-disc list-inside leading-relaxed">
                        {entry.highlights.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 保防浮水印鑑識還原彈窗（管理員專用） */}
      {forensicsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setForensicsOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-slate-900 border border-amber-500/40 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">保防浮水印鑑識還原工具</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    還原外流截圖中之不可視 AI-WM 簽章碼與零寬字元隱寫追蹤標記
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setForensicsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="關閉鑑識工具"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <WatermarkInspectorPanel />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
