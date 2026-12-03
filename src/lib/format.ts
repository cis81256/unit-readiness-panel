import type { EquipmentCategory, ModuleKey, PersonnelStatus, UserProfile } from '../types';

/** 計算比率 (0 ~ 100+)，分母為 0 時回傳 null */
export function calcPercent(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

/** 格式化百分比字串 */
export function formatPercent(numerator: number, denominator: number): string {
  const pct = calcPercent(numerator, denominator);
  if (pct === null) return '—';
  return `${pct.toFixed(1)}%`;
}

/** 依比率取得狀態顏色樣式 */
export function getRateTone(pct: number | null): {
  text: string;
  bar: string;
  badge: string;
  label: string;
} {
  if (pct === null) {
    return {
      text: 'text-slate-400',
      bar: 'bg-slate-600',
      badge: 'bg-slate-800 text-slate-300 border-slate-700',
      label: '無編配',
    };
  }
  if (pct >= 85) {
    return {
      text: 'text-emerald-400',
      bar: 'bg-emerald-500',
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      label: '良好',
    };
  }
  if (pct >= 70) {
    return {
      text: 'text-amber-400',
      bar: 'bg-amber-500',
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      label: '注意',
    };
  }
  return {
    text: 'text-rose-400',
    bar: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    label: '警戒',
  };
}

/** 計算現員狀態五項總計 */
export function sumPersonnelStatus(row?: PersonnelStatus | null): number {
  if (!row) return 0;
  return (
    row.alive_count +
    row.minor_injury_count +
    row.severe_injury_count +
    row.deceased_count +
    row.missing_count
  );
}

/** 格式化時間為台灣時間顯示 */
export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function getEquipmentLabel(category: EquipmentCategory): string {
  switch (category) {
    case 'tank':
      return '戰車';
    case 'armored_vehicle':
      return '甲車';
    case 'artillery':
      return '砲車';
    case 'wheeled_vehicle':
      return '輪車';
  }
}

export function getModuleLabel(module: string): string {
  switch (module) {
    case 'manning':
      return '單位編現';
    case 'personnel':
      return '現員狀態';
    case 'equipment':
      return '主戰裝備現況';
    case 'units':
      return '單位架構管理';
    case 'users':
      return '使用者權限管理';
    default:
      return module;
  }
}

// ============================================================================
// 前端權限判斷輔助函式（與 Supabase RLS 規則保持一致）
// ============================================================================

export function isAdmin(profile: UserProfile | null): boolean {
  return Boolean(profile && profile.is_active && profile.role === 'admin');
}

export function canManageUsers(profile: UserProfile | null): boolean {
  return Boolean(profile && profile.is_active && (profile.role === 'admin' || profile.can_manage_users));
}

export function canManageUnits(profile: UserProfile | null): boolean {
  return Boolean(profile && profile.is_active && (profile.role === 'admin' || profile.can_manage_units));
}

export function canAccessUnit(profile: UserProfile | null, unitId: string): boolean {
  if (!profile || !profile.is_active) return false;
  if (profile.role === 'admin' || profile.all_units) return true;
  return profile.allowed_unit_ids.includes(unitId);
}

export function canViewModule(profile: UserProfile | null, module: ModuleKey): boolean {
  if (!profile || !profile.is_active) return false;
  if (profile.role === 'admin') return true;
  switch (module) {
    case 'manning':
      return profile.can_view_manning || profile.can_edit_manning;
    case 'personnel':
      return profile.can_view_personnel || profile.can_edit_personnel;
    case 'equipment':
      return profile.can_view_equipment || profile.can_edit_equipment;
  }
}

export function canEditModule(profile: UserProfile | null, module: ModuleKey, unitId?: string): boolean {
  if (!profile || !profile.is_active) return false;
  if (unitId && !canAccessUnit(profile, unitId)) return false;
  if (profile.role === 'admin') return true;
  switch (module) {
    case 'manning':
      return profile.can_edit_manning;
    case 'personnel':
      return profile.can_edit_personnel;
    case 'equipment':
      return profile.can_edit_equipment;
  }
}
