import {
  FACILITY_TIERS,
  MORTUARY_STAGES,
  PERSONNEL_STATES,
  type EquipmentCategory,
  type FacilityTier,
  type ModuleKey,
  type MortuaryCase,
  type MortuaryStage,
  type PersonnelState,
  type PersonnelStatus,
  type RosterMember,
  type Unit,
  type UnitLevel,
  type UserProfile,
} from '../types';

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

/** 主戰裝備妥善率警戒門檻（低於 90% 進入琥珀警示，低於 75% 進入紅色警戒） */
export function getEquipmentRateTone(pct: number | null): {
  text: string;
  bar: string;
  badge: string;
  label: string;
  isWarning: boolean;
} {
  if (pct === null) {
    return {
      text: 'text-slate-400',
      bar: 'bg-slate-600',
      badge: 'bg-slate-800 text-slate-300 border-slate-700',
      label: '無編配',
      isWarning: false,
    };
  }
  if (pct >= 90) {
    return {
      text: 'text-emerald-400',
      bar: 'bg-emerald-500',
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      label: '良好',
      isWarning: false,
    };
  }
  if (pct >= 75) {
    return {
      text: 'text-amber-300',
      bar: 'bg-amber-400',
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      label: '低於90%',
      isWarning: true,
    };
  }
  return {
    text: 'text-rose-400',
    bar: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    label: '警戒',
    isWarning: true,
  };
}

/** 計算現員狀態六項總計（含被俘） */
export function sumPersonnelStatus(row?: PersonnelStatus | null): number {
  if (!row) return 0;
  return (
    row.alive_count +
    row.minor_injury_count +
    row.severe_injury_count +
    row.deceased_count +
    row.missing_count +
    (row.captured_count ?? 0)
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
    case 'uav':
      return '無人機';
  }
}

export function getPersonnelStateMeta(state: PersonnelState) {
  return (
    PERSONNEL_STATES.find((s) => s.key === state) ?? PERSONNEL_STATES[0]
  );
}

export function getUnitLevelLabel(level?: UnitLevel): string {
  switch (level) {
    case 'brigade':
      return '旅級';
    case 'battalion':
      return '營級';
    case 'company':
      return '連級';
    case 'platoon':
      return '排／組';
    default:
      return '單位';
  }
}

export function getMortuaryStageMeta(stage: MortuaryStage) {
  return MORTUARY_STAGES.find((s) => s.key === stage) ?? MORTUARY_STAGES[0];
}

export function getFacilityTierMeta(tier: FacilityTier) {
  return FACILITY_TIERS.find((t) => t.key === tier) ?? FACILITY_TIERS[0];
}

/** 計算距離陣亡／立案時間已歷時多少小時（用於 18h 預警 / 24h 防疫紅警） */
export function getElapsedHours(iso?: string | null): number {
  if (!iso) return 0;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, (Date.now() - ts) / 3600000);
}

/** 產生單一軍墓案件之 ATAK CoT XML（支援陣亡點位、未帶離搜尋點、臨時埋葬墓位） */
export function buildMortuaryCaseCotXml(c: MortuaryCase, unitFullPath: string): string {
  const now = new Date();
  const stale = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const useBurial = c.stage === 'temp_burial' && c.burial_lat !== null && c.burial_lng !== null;
  const lat = useBurial ? c.burial_lat! : (c.death_lat ?? 24.892);
  const lng = useBurial ? c.burial_lng! : (c.death_lng ?? 121.043);
  const stageMeta = getMortuaryStageMeta(c.stage);

  const callsign = useBurial
    ? `臨時墓位-${c.person_name}(${c.case_no})`
    : c.stage === 'unrecovered'
      ? `待搜尋-${c.person_name}(${c.case_no})`
      : `軍墓點交-${c.person_name}(${c.case_no})`;

  const remarks = [
    `點交單號：${c.case_no}`,
    `狀態：${stageMeta.label}`,
    `單位：${unitFullPath}`,
    `級職姓名：${c.rank} ${c.person_name}`,
    `兵籍號：${c.service_no || '—'}`,
    `陣亡時間：${formatDateTime(c.death_time)}`,
    c.death_location ? `陣亡地點：${c.death_location}` : '',
    c.belongings_bag_no ? `遺物封口袋：${c.belongings_bag_no}` : '',
    useBurial && c.burial_approved_by ? `旅長核定埋葬：${c.burial_approved_by}` : '',
    useBurial && c.burial_map_notes ? `墓位說明：${c.burial_map_notes}` : '',
    c.notes ? `備註：${c.notes}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<event version="2.0" uid="S1-MORTUARY-${escapeXml(c.id)}" type="b-m-p-w" how="h-e" time="${now.toISOString()}" start="${now.toISOString()}" stale="${stale.toISOString()}">
  <point lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}" hae="0.0" ce="10.0" le="10.0" />
  <detail>
    <contact callsign="${escapeXml(callsign)}" />
    <remarks>${escapeXml(remarks)}</remarks>
    <__s1_mortuary case_no="${escapeXml(c.case_no)}" stage="${escapeXml(c.stage)}" unit="${escapeXml(unitFullPath)}" />
  </detail>
</event>
`;
}

export function getModuleLabel(module: string): string {
  switch (module) {
    case 'manning':
      return '單位編現';
    case 'personnel':
      return '現員狀態';
    case 'equipment':
      return '主戰裝備現況';
    case 'roster':
      return '人員名冊';
    case 'mortuary':
      return '軍墓勤務管制';
    case 's1_ops':
      return '人事報表作業';
    case 'medic_triage':
      return '野戰檢傷分類';
    case 'units':
      return '單位架構管理';
    case 'users':
      return '使用者權限管理';
    default:
      return module;
  }
}

// ============================================================================
// 多層級單位樹狀結構與遞迴彙總輔助函式（旅 → 營 → 連 → 排／組）
// ============================================================================

export interface UnitTreeItem {
  unit: Unit;
  depth: number;
  fullPath: string;
}

/** 將扁平單位陣列依 parent_id 排成前序階層清單（含深度與完整隸屬路徑） */
export function buildUnitTreeList(units: Unit[]): UnitTreeItem[] {
  const byId = new Map<string, Unit>();
  const childrenMap = new Map<string, Unit[]>();
  const roots: Unit[] = [];

  for (const u of units) {
    byId.set(u.id, u);
  }
  for (const u of units) {
    if (u.parent_id && byId.has(u.parent_id)) {
      const list = childrenMap.get(u.parent_id) ?? [];
      list.push(u);
      childrenMap.set(u.parent_id, list);
    } else {
      roots.push(u);
    }
  }

  const sortFn = (a: Unit, b: Unit) =>
    a.sort_order - b.sort_order || a.code.localeCompare(b.code);

  roots.sort(sortFn);
  for (const list of childrenMap.values()) {
    list.sort(sortFn);
  }

  const result: UnitTreeItem[] = [];
  const visited = new Set<string>();

  function dfs(node: Unit, depth: number, prefix: string) {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    const path = prefix ? `${prefix} / ${node.name}` : node.name;
    result.push({ unit: node, depth, fullPath: path });
    const kids = childrenMap.get(node.id) ?? [];
    for (const child of kids) {
      dfs(child, depth + 1, path);
    }
  }

  for (const r of roots) {
    dfs(r, 0, '');
  }

  // 防呆：若有孤立循環節點仍補入
  for (const u of units) {
    if (!visited.has(u.id)) {
      result.push({ unit: u, depth: 0, fullPath: u.name });
    }
  }

  return result;
}

/** 取得某個單位及其所有下級子單位的 ID 集合（含自身） */
export function getSubtreeUnitIds(units: Unit[], rootUnitId: string): Set<string> {
  const childrenMap = new Map<string, string[]>();
  for (const u of units) {
    if (u.parent_id) {
      const list = childrenMap.get(u.parent_id) ?? [];
      list.push(u.id);
      childrenMap.set(u.parent_id, list);
    }
  }
  const result = new Set<string>();
  const queue: string[] = [rootUnitId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (result.has(cur)) continue;
    result.add(cur);
    const kids = childrenMap.get(cur) ?? [];
    for (const k of kids) {
      if (!result.has(k)) queue.push(k);
    }
  }
  return result;
}

/** 依目前選擇的單位（'ALL' 或指定單位 ID）取得統計範圍內的所有單位（自動包含下級子單位） */
export function getScopedUnits(units: Unit[], selectedUnitId: string): Unit[] {
  if (selectedUnitId === 'ALL') return units;
  const ids = getSubtreeUnitIds(units, selectedUnitId);
  return units.filter((u) => ids.has(u.id));
}

/** 取得單位的完整隸屬名稱（例如：聯兵一營 / 火力連 / 狙擊組） */
export function getUnitFullPath(units: Unit[], unitId: string): string {
  const byId = new Map(units.map((u) => [u.id, u]));
  const parts: string[] = [];
  let cur = byId.get(unitId);
  let guard = 0;
  while (cur && guard < 10) {
    parts.unshift(cur.name);
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    guard++;
  }
  return parts.join(' / ') || '未知單位';
}

// ============================================================================
// Google Maps 與 ATAK (CoT XML) 定位整合工具
// ============================================================================

export function buildGoogleMapsUrl(
  lat: number | null,
  lng: number | null,
  locationName?: string
): string | null {
  if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
  }
  const trimmed = locationName?.trim();
  if (trimmed) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
  }
  return null;
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 產生標準 ATAK Cursor-on-Target (CoT) XML 檔案內容，
 * 可直接匯入 CivTAK / ATAK 於地圖上顯示該員狀態、血型、時間與附記。
 */
export function buildAtakCotXml(member: RosterMember, unitFullPath: string): string {
  const now = new Date();
  const stale = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const lat = member.latitude ?? 24.892;
  const lng = member.longitude ?? 121.043;
  const stateMeta = getPersonnelStateMeta(member.status);

  // 依人員狀態對應 MIL-STD-2525 CoT Type
  let cotType = 'a-f-G-U-C'; // 我軍單位／正常人員
  if (member.status === 'minor_injury' || member.status === 'severe_injury') {
    cotType = 'b-r-f-h-c'; // CASEVAC / 傷患救護點
  } else if (
    member.status === 'deceased' ||
    member.status === 'missing' ||
    member.status === 'captured'
  ) {
    cotType = 'b-m-p-w'; // 緊急標記點（死亡／失蹤／被俘定位）
  }

  const callsign = `${member.full_name}(${stateMeta.label})`;
  const remarks = [
    `單位：${unitFullPath}`,
    `階級／職務：${member.rank} ${member.duty_title}`,
    `狀態：${stateMeta.label}`,
    `時間：${formatDateTime(member.status_changed_at)}`,
    `血型：${member.blood_type || '未知'}`,
    `專長：${member.mos_specialty || '—'}`,
    member.location_name ? `地點：${member.location_name}` : '',
    member.mgrs ? `MGRS：${member.mgrs}` : '',
    member.status_notes ? `附記：${member.status_notes}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<event version="2.0" uid="S1-ROSTER-${escapeXml(member.id)}" type="${cotType}" how="h-e" time="${now.toISOString()}" start="${now.toISOString()}" stale="${stale.toISOString()}">
  <point lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}" hae="0.0" ce="15.0" le="15.0" />
  <detail>
    <contact callsign="${escapeXml(callsign)}" />
    <remarks>${escapeXml(remarks)}</remarks>
    <__s1_roster status="${escapeXml(member.status)}" blood_type="${escapeXml(member.blood_type || '')}" unit="${escapeXml(unitFullPath)}" />
  </detail>
</event>
`;
}

// ============================================================================
// 前端權限判斷輔助函式（支援階層式向下繼承，與 Supabase RLS 保持一致）
// ============================================================================

export function isAdmin(profile: UserProfile | null): boolean {
  return Boolean(profile && profile.is_active && profile.role === 'admin');
}

export function canManageUsers(profile: UserProfile | null): boolean {
  return Boolean(
    profile && profile.is_active && (profile.role === 'admin' || profile.can_manage_users)
  );
}

export function canManageUnits(profile: UserProfile | null): boolean {
  return Boolean(
    profile && profile.is_active && (profile.role === 'admin' || profile.can_manage_units)
  );
}

/** 取得使用者（含階層繼承）可存取的所有單位 ID 集合 */
export function getAccessibleUnitIds(profile: UserProfile | null, allUnits: Unit[]): Set<string> {
  const set = new Set<string>();
  if (!profile || !profile.is_active) return set;
  if (profile.role === 'admin' || profile.all_units) {
    for (const u of allUnits) set.add(u.id);
    return set;
  }
  for (const allowedId of profile.allowed_unit_ids) {
    const sub = getSubtreeUnitIds(allUnits, allowedId);
    for (const id of sub) set.add(id);
  }
  return set;
}

export function canAccessUnit(
  profile: UserProfile | null,
  unitId: string,
  allUnits?: Unit[]
): boolean {
  if (!profile || !profile.is_active) return false;
  if (profile.role === 'admin' || profile.all_units) return true;
  if (profile.allowed_unit_ids.includes(unitId)) return true;
  if (allUnits && allUnits.length > 0) {
    return getAccessibleUnitIds(profile, allUnits).has(unitId);
  }
  return false;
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
    case 'roster':
      return (
        profile.can_view_roster ||
        profile.can_edit_roster ||
        profile.can_view_personnel ||
        profile.can_edit_personnel
      );
    case 'mortuary':
      return Boolean(
        profile.can_view_mortuary ||
          profile.can_edit_mortuary ||
          profile.can_view_roster ||
          profile.can_edit_roster
      );
    case 's1_ops':
      return Boolean(
        !profile.is_civil_carrier && (profile.can_view_s1_ops || profile.can_edit_s1_ops)
      );
  }
}

export function canEditModule(
  profile: UserProfile | null,
  module: ModuleKey,
  unitId?: string,
  allUnits?: Unit[]
): boolean {
  if (!profile || !profile.is_active) return false;
  if (unitId && !canAccessUnit(profile, unitId, allUnits)) return false;
  if (profile.role === 'admin') return true;
  switch (module) {
    case 'manning':
      return profile.can_edit_manning;
    case 'personnel':
      return profile.can_edit_personnel;
    case 'equipment':
      return profile.can_edit_equipment;
    case 'roster':
      return profile.can_edit_roster;
    case 'mortuary':
      return Boolean(profile.can_edit_mortuary || profile.can_edit_roster);
    case 's1_ops':
      return Boolean(!profile.is_civil_carrier && profile.can_edit_s1_ops);
  }
}

/** 將手機拍攝或上傳之圖片於前端壓縮為輕量 JPEG Data URL（兼顧本機與 Supabase 儲存） */
export async function compressImageToDataUrl(
  file: File,
  maxDim = 960,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片檔案失敗'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('圖片格式無法解析'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('無法建立影像壓縮畫布'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/** 依階級字串歸類為軍官／士官／士兵 */
export function classifyRankGroup(rank: string): 'officer' | 'nco' | 'enlisted' {
  const r = (rank || '').trim();
  if (/(將|上校|中校|少校|上尉|中尉|少尉)/.test(r)) return 'officer';
  if (/(士官長|上士|中士|下士)/.test(r)) return 'nco';
  return 'enlisted';
}

/** 依階級對應附件八縱軸階級名稱 */
export function mapToAnnex8Rank(rank: string): string {
  const r = (rank || '').trim();
  if (r.includes('上校')) return '上校';
  if (r.includes('中校')) return '中校';
  if (r.includes('少校')) return '少校';
  if (r.includes('上尉')) return '上尉';
  if (r.includes('中尉')) return '中尉';
  if (r.includes('少尉')) return '少尉';
  if (r.includes('士官長')) return '士官長';
  if (r.includes('上士')) return '上士';
  if (r.includes('中士')) return '中士';
  if (r.includes('下士')) return '下士';
  return '士兵';
}

/** 依單位代碼／名稱推估附件八所屬兵科 */
export function inferUnitBranch(unitCode: string, unitName: string): string {
  const s = `${unitCode} ${unitName}`.toUpperCase();
  if (s.includes('TK') || s.includes('戰車') || s.includes('裝甲')) return '裝甲';
  if (s.includes('ART') || s.includes('MTR') || s.includes('砲')) return '砲兵';
  if (s.includes('ENG') || s.includes('工兵')) return '工兵';
  if (s.includes('SIG') || s.includes('通信') || s.includes('通資')) return '通資電';
  if (s.includes('MNT') || s.includes('修護') || s.includes('保修')) return '兵工';
  if (s.includes('SPT') || s.includes('支援')) return '經理';
  if (s.includes('HQ') || s.includes('旅部') || s.includes('營部')) return '行政';
  return '步兵';
}
