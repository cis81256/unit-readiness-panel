import { isSupabaseConfigured, supabase } from './supabase';
import { createInitialDemoStore, type DemoStore } from './demoData';
import { canAccessUnit, canManageUnits, canManageUsers, canViewModule, formatPercent, getEquipmentLabel } from './format';
import {
  EQUIPMENT_CATEGORIES,
  type AuditLog,
  type DashboardBundle,
  type EquipmentCategory,
  type EquipmentStatus,
  type PersonnelStatus,
  type Unit,
  type UnitManning,
  type UserProfile,
} from '../types';

const DEMO_STORE_KEY = 'unit_readiness_demo_store_v1';

export function loadDemoStore(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoStore;
      if (parsed && Array.isArray(parsed.units) && Array.isArray(parsed.users)) {
        return parsed;
      }
    }
  } catch {
    // 忽略本機損毀資料並重新初始化
  }
  const initial = createInitialDemoStore();
  saveDemoStore(initial);
  return initial;
}

export function saveDemoStore(store: DemoStore): void {
  localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
}

export function resetDemoStore(): DemoStore {
  const initial = createInitialDemoStore();
  saveDemoStore(initial);
  return initial;
}

function genId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

async function appendAuditLog(entry: Omit<AuditLog, 'id' | 'created_at'>): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.from('audit_logs').insert({
      actor_id: entry.actor_id,
      actor_name: entry.actor_name,
      module: entry.module,
      action: entry.action,
      unit_id: entry.unit_id,
      unit_name: entry.unit_name,
      summary: entry.summary,
    });
    return;
  }

  const store = loadDemoStore();
  store.auditLogs.unshift({
    ...entry,
    id: genId(),
    created_at: new Date().toISOString(),
  });
  store.auditLogs = store.auditLogs.slice(0, 100);
  saveDemoStore(store);
}

// ============================================================================
// 讀取儀表板主資料
// ============================================================================

export async function fetchDashboardBundle(profile: UserProfile): Promise<DashboardBundle> {
  if (isSupabaseConfigured && supabase) {
    const [unitsRes, manningRes, personnelRes, equipmentRes] = await Promise.all([
      supabase.from('units').select('*').order('sort_order', { ascending: true }).order('code', { ascending: true }),
      canViewModule(profile, 'manning')
        ? supabase.from('unit_manning').select('*')
        : Promise.resolve({ data: [] as UnitManning[], error: null }),
      canViewModule(profile, 'personnel')
        ? supabase.from('personnel_status').select('*')
        : Promise.resolve({ data: [] as PersonnelStatus[], error: null }),
      canViewModule(profile, 'equipment')
        ? supabase.from('equipment_status').select('*')
        : Promise.resolve({ data: [] as EquipmentStatus[], error: null }),
    ]);

    if (unitsRes.error) throw new Error(`讀取單位清單失敗：${unitsRes.error.message}`);
    if (manningRes.error) throw new Error(`讀取單位編現失敗：${manningRes.error.message}`);
    if (personnelRes.error) throw new Error(`讀取現員狀態失敗：${personnelRes.error.message}`);
    if (equipmentRes.error) throw new Error(`讀取裝備現況失敗：${equipmentRes.error.message}`);

    return {
      units: (unitsRes.data ?? []) as Unit[],
      manning: (manningRes.data ?? []) as UnitManning[],
      personnel: (personnelRes.data ?? []) as PersonnelStatus[],
      equipment: (equipmentRes.data ?? []) as EquipmentStatus[],
    };
  }

  // Demo 模式：嚴格套用與 RLS 相同的權限過濾
  const store = loadDemoStore();
  const visibleUnits =
    canManageUnits(profile) || canManageUsers(profile)
      ? [...store.units]
      : store.units.filter((u) => canAccessUnit(profile, u.id));

  visibleUnits.sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code));

  return {
    units: visibleUnits,
    manning: canViewModule(profile, 'manning')
      ? store.manning.filter((m) => canAccessUnit(profile, m.unit_id))
      : [],
    personnel: canViewModule(profile, 'personnel')
      ? store.personnel.filter((p) => canAccessUnit(profile, p.unit_id))
      : [],
    equipment: canViewModule(profile, 'equipment')
      ? store.equipment.filter((e) => canAccessUnit(profile, e.unit_id))
      : [],
  };
}

// ============================================================================
// 模組 1：更新單位編現
// ============================================================================

export async function updateUnitManning(
  actor: UserProfile,
  unit: Unit,
  payload: { authorized_count: number; current_count: number; notes: string }
): Promise<void> {
  const authorized = Math.max(0, Math.floor(payload.authorized_count));
  const current = Math.max(0, Math.floor(payload.current_count));
  const notes = payload.notes.trim();

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('unit_manning').upsert(
      {
        unit_id: unit.id,
        authorized_count: authorized,
        current_count: current,
        notes,
        updated_by: actor.id,
      },
      { onConflict: 'unit_id' }
    );
    if (error) throw new Error(`儲存單位編現失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const idx = store.manning.findIndex((m) => m.unit_id === unit.id);
    const updated: UnitManning = {
      unit_id: unit.id,
      authorized_count: authorized,
      current_count: current,
      notes,
      updated_by: actor.id,
      updated_at: new Date().toISOString(),
    };
    if (idx >= 0) store.manning[idx] = updated;
    else store.manning.push(updated);
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'manning',
    action: '更新單位編現',
    unit_id: unit.id,
    unit_name: unit.name,
    summary: `編制 ${authorized} / 現員 ${current}（編現比 ${formatPercent(current, authorized)}）`,
  });
}

// ============================================================================
// 模組 2：更新現員狀態
// ============================================================================

export async function updatePersonnelStatus(
  actor: UserProfile,
  unit: Unit,
  payload: {
    alive_count: number;
    minor_injury_count: number;
    severe_injury_count: number;
    deceased_count: number;
    missing_count: number;
    notes: string;
  }
): Promise<void> {
  const clean = {
    alive_count: Math.max(0, Math.floor(payload.alive_count)),
    minor_injury_count: Math.max(0, Math.floor(payload.minor_injury_count)),
    severe_injury_count: Math.max(0, Math.floor(payload.severe_injury_count)),
    deceased_count: Math.max(0, Math.floor(payload.deceased_count)),
    missing_count: Math.max(0, Math.floor(payload.missing_count)),
    notes: payload.notes.trim(),
  };

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('personnel_status').upsert(
      {
        unit_id: unit.id,
        ...clean,
        updated_by: actor.id,
      },
      { onConflict: 'unit_id' }
    );
    if (error) throw new Error(`儲存現員狀態失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const idx = store.personnel.findIndex((p) => p.unit_id === unit.id);
    const updated: PersonnelStatus = {
      unit_id: unit.id,
      ...clean,
      updated_by: actor.id,
      updated_at: new Date().toISOString(),
    };
    if (idx >= 0) store.personnel[idx] = updated;
    else store.personnel.push(updated);
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'personnel',
    action: '更新現員狀態',
    unit_id: unit.id,
    unit_name: unit.name,
    summary: `存活 ${clean.alive_count} / 輕傷 ${clean.minor_injury_count} / 重傷 ${clean.severe_injury_count} / 死亡 ${clean.deceased_count} / 失蹤 ${clean.missing_count}`,
  });
}

// ============================================================================
// 模組 3：更新主戰裝備現況
// ============================================================================

export async function updateEquipmentBatch(
  actor: UserProfile,
  unit: Unit,
  items: {
    category: EquipmentCategory;
    total_count: number;
    operational_count: number;
    notes: string;
  }[]
): Promise<void> {
  const sanitized = items.map((item) => {
    const total = Math.max(0, Math.floor(item.total_count));
    const operational = Math.max(0, Math.min(total, Math.floor(item.operational_count)));
    return {
      category: item.category,
      total_count: total,
      operational_count: operational,
      notes: item.notes.trim(),
    };
  });

  if (isSupabaseConfigured && supabase) {
    const rows = sanitized.map((s) => ({
      unit_id: unit.id,
      category: s.category,
      total_count: s.total_count,
      operational_count: s.operational_count,
      notes: s.notes,
      updated_by: actor.id,
    }));
    const { error } = await supabase
      .from('equipment_status')
      .upsert(rows, { onConflict: 'unit_id,category' });
    if (error) throw new Error(`儲存主戰裝備現況失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const ts = new Date().toISOString();
    for (const s of sanitized) {
      const idx = store.equipment.findIndex(
        (e) => e.unit_id === unit.id && e.category === s.category
      );
      if (idx >= 0) {
        store.equipment[idx] = {
          ...store.equipment[idx],
          total_count: s.total_count,
          operational_count: s.operational_count,
          notes: s.notes,
          updated_by: actor.id,
          updated_at: ts,
        };
      } else {
        store.equipment.push({
          id: genId(),
          unit_id: unit.id,
          category: s.category,
          total_count: s.total_count,
          operational_count: s.operational_count,
          notes: s.notes,
          updated_by: actor.id,
          updated_at: ts,
        });
      }
    }
    saveDemoStore(store);
  }

  const summary = sanitized
    .map(
      (s) =>
        `${getEquipmentLabel(s.category)} ${s.operational_count}/${s.total_count} (${formatPercent(s.operational_count, s.total_count)})`
    )
    .join('、');

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'equipment',
    action: '更新主戰裝備',
    unit_id: unit.id,
    unit_name: unit.name,
    summary,
  });
}

// ============================================================================
// 後台：使用者權限管理
// ============================================================================

export async function fetchAllUsers(): Promise<UserProfile[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw new Error(`讀取使用者清單失敗：${error.message}`);
    return (data ?? []) as UserProfile[];
  }
  const store = loadDemoStore();
  return [...store.users];
}

export async function updateUserPermissions(
  actor: UserProfile,
  target: UserProfile
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('user_profiles')
      .update({
        display_name: target.display_name.trim(),
        title: target.title.trim(),
        role: target.role,
        is_active: target.is_active,
        all_units: target.all_units,
        allowed_unit_ids: target.all_units ? [] : target.allowed_unit_ids,
        can_view_manning: target.can_view_manning,
        can_edit_manning: target.can_edit_manning,
        can_view_personnel: target.can_view_personnel,
        can_edit_personnel: target.can_edit_personnel,
        can_view_equipment: target.can_view_equipment,
        can_edit_equipment: target.can_edit_equipment,
        can_manage_units: target.can_manage_units,
        can_manage_users: target.can_manage_users,
      })
      .eq('id', target.id);
    if (error) throw new Error(`更新使用者權限失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const idx = store.users.findIndex((u) => u.id === target.id);
    if (idx < 0) throw new Error('找不到指定的使用者資料');
    store.users[idx] = {
      ...target,
      display_name: target.display_name.trim(),
      title: target.title.trim(),
      allowed_unit_ids: target.all_units ? [] : target.allowed_unit_ids,
      updated_at: new Date().toISOString(),
    };
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'users',
    action: '更新帳號權限',
    unit_id: null,
    unit_name: '全系統',
    summary: `對象：${target.display_name || target.email}（角色：${target.role === 'admin' ? '系統管理員' : '一般使用者'}、狀態：${target.is_active ? '啟用' : '停用'}）`,
  });
}

// ============================================================================
// 後台：單位架構管理
// ============================================================================

export async function createUnit(
  actor: UserProfile,
  payload: { code: string; name: string; parent_id: string | null; description: string; sort_order: number }
): Promise<Unit> {
  const cleanCode = payload.code.trim().toUpperCase();
  const cleanName = payload.name.trim();
  if (!cleanCode || !cleanName) {
    throw new Error('單位代號與單位名稱不可空白');
  }

  let createdUnit: Unit;

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('units')
      .insert({
        code: cleanCode,
        name: cleanName,
        parent_id: payload.parent_id || null,
        description: payload.description.trim(),
        sort_order: Number.isFinite(payload.sort_order) ? payload.sort_order : 0,
      })
      .select()
      .single();
    if (error) throw new Error(`建立單位失敗：${error.message}`);
    createdUnit = data as Unit;
  } else {
    const store = loadDemoStore();
    if (store.units.some((u) => u.code.toUpperCase() === cleanCode)) {
      throw new Error(`單位代號 ${cleanCode} 已存在`);
    }
    const ts = new Date().toISOString();
    createdUnit = {
      id: genId(),
      code: cleanCode,
      name: cleanName,
      parent_id: payload.parent_id || null,
      description: payload.description.trim(),
      sort_order: Number.isFinite(payload.sort_order) ? payload.sort_order : store.units.length + 1,
      created_at: ts,
      updated_at: ts,
    };
    store.units.push(createdUnit);
    store.manning.push({
      unit_id: createdUnit.id,
      authorized_count: 0,
      current_count: 0,
      notes: '',
      updated_by: actor.id,
      updated_at: ts,
    });
    store.personnel.push({
      unit_id: createdUnit.id,
      alive_count: 0,
      minor_injury_count: 0,
      severe_injury_count: 0,
      deceased_count: 0,
      missing_count: 0,
      notes: '',
      updated_by: actor.id,
      updated_at: ts,
    });
    for (const cat of EQUIPMENT_CATEGORIES) {
      store.equipment.push({
        id: genId(),
        unit_id: createdUnit.id,
        category: cat.key,
        total_count: 0,
        operational_count: 0,
        notes: '',
        updated_by: actor.id,
        updated_at: ts,
      });
    }
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'units',
    action: '新增單位',
    unit_id: createdUnit.id,
    unit_name: createdUnit.name,
    summary: `新增單位 [${createdUnit.code}] ${createdUnit.name}`,
  });

  return createdUnit;
}

export async function updateUnit(
  actor: UserProfile,
  unit: Unit
): Promise<void> {
  const cleanCode = unit.code.trim().toUpperCase();
  const cleanName = unit.name.trim();
  if (!cleanCode || !cleanName) {
    throw new Error('單位代號與單位名稱不可空白');
  }

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('units')
      .update({
        code: cleanCode,
        name: cleanName,
        parent_id: unit.parent_id || null,
        description: unit.description.trim(),
        sort_order: unit.sort_order,
      })
      .eq('id', unit.id);
    if (error) throw new Error(`更新單位失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    if (store.units.some((u) => u.id !== unit.id && u.code.toUpperCase() === cleanCode)) {
      throw new Error(`單位代號 ${cleanCode} 已被其他單位使用`);
    }
    const idx = store.units.findIndex((u) => u.id === unit.id);
    if (idx < 0) throw new Error('找不到指定單位');
    store.units[idx] = {
      ...unit,
      code: cleanCode,
      name: cleanName,
      description: unit.description.trim(),
      updated_at: new Date().toISOString(),
    };
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'units',
    action: '更新單位資訊',
    unit_id: unit.id,
    unit_name: cleanName,
    summary: `更新單位 [${cleanCode}] ${cleanName}`,
  });
}

export async function deleteUnit(actor: UserProfile, unit: Unit): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('units').delete().eq('id', unit.id);
    if (error) throw new Error(`刪除單位失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    store.units = store.units.filter((u) => u.id !== unit.id);
    store.manning = store.manning.filter((m) => m.unit_id !== unit.id);
    store.personnel = store.personnel.filter((p) => p.unit_id !== unit.id);
    store.equipment = store.equipment.filter((e) => e.unit_id !== unit.id);
    // 清理使用者權限中的單位參考
    store.users = store.users.map((u) => ({
      ...u,
      allowed_unit_ids: u.allowed_unit_ids.filter((id) => id !== unit.id),
    }));
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'units',
    action: '刪除單位',
    unit_id: null,
    unit_name: unit.name,
    summary: `刪除單位 [${unit.code}] ${unit.name} 及其所屬編現與裝備資料`,
  });
}

// ============================================================================
// 後台：讀取異動稽核紀錄
// ============================================================================

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(`讀取異動紀錄失敗：${error.message}`);
    return (data ?? []) as AuditLog[];
  }
  const store = loadDemoStore();
  return [...store.auditLogs];
}
