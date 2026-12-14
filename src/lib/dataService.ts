import { isSupabaseConfigured, supabase } from './supabase';
import { createInitialDemoStore, type DemoStore } from './demoData';
import {
  canManageUnits,
  canManageUsers,
  canViewModule,
  formatPercent,
  getAccessibleUnitIds,
  getEquipmentLabel,
  getPersonnelStateMeta,
} from './format';
import {
  EQUIPMENT_CATEGORIES,
  type AuditLog,
  type BrigadeS1Plan,
  type DailyCombatReport,
  type DashboardBundle,
  type EquipmentCategory,
  type EquipmentStatus,
  type LossCategory,
  type MortuaryCase,
  type MortuaryColdChainAsset,
  type MortuaryContact,
  type MortuaryFacility,
  type MortuaryHandoverPoint,
  type PersonnelState,
  type PersonnelStatus,
  type PersonnelStatusEvent,
  type PowRecord,
  type RearAffairsCase,
  type ReplacementRequest,
  type ReturneeCase,
  type RosterMember,
  type StragglerCase,
  type Unit,
  type UnitLevel,
  type UnitManning,
  type UserProfile,
} from '../types';

const DEMO_STORE_KEY = 'unit_readiness_demo_store_v6';

export function loadDemoStore(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoStore;
      if (
        parsed &&
        Array.isArray(parsed.units) &&
        Array.isArray(parsed.users) &&
        Array.isArray(parsed.roster) &&
        Array.isArray(parsed.mortuaryCases)
      ) {
        if (!Array.isArray(parsed.dailyCombatReports)) parsed.dailyCombatReports = [];
        if (!Array.isArray(parsed.replacementRequests)) parsed.replacementRequests = [];
        if (!Array.isArray(parsed.stragglerCases)) parsed.stragglerCases = [];
        if (!Array.isArray(parsed.powRecords)) parsed.powRecords = [];
        if (!Array.isArray(parsed.returneeCases)) parsed.returneeCases = [];
        if (!Array.isArray(parsed.brigadeS1Plans)) parsed.brigadeS1Plans = [];
        if (!Array.isArray(parsed.rearAffairsCases)) parsed.rearAffairsCases = [];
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
  try {
    localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
  } catch (err) {
    console.warn('無法寫入本機暫存（可能已超過瀏覽器容量上限）：', err);
  }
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

/** 離線展示模式：依名冊即時同步更新指定單位之現員狀態與編現現員數 */
function recalcDemoUnitFromRoster(store: DemoStore, unitId: string, actorId: string): void {
  const members = store.roster.filter((r) => r.unit_id === unitId);
  if (members.length === 0) return;

  const ts = new Date().toISOString();
  const nextStatus: PersonnelStatus = {
    unit_id: unitId,
    alive_count: members.filter((m) => m.status === 'alive').length,
    minor_injury_count: members.filter((m) => m.status === 'minor_injury').length,
    severe_injury_count: members.filter((m) => m.status === 'severe_injury').length,
    deceased_count: members.filter((m) => m.status === 'deceased').length,
    missing_count: members.filter((m) => m.status === 'missing').length,
    captured_count: members.filter((m) => m.status === 'captured').length,
    notes: `由單位名冊即時同步（共 ${members.length} 員）`,
    updated_by: actorId,
    updated_at: ts,
  };

  const pIdx = store.personnel.findIndex((p) => p.unit_id === unitId);
  if (pIdx >= 0) store.personnel[pIdx] = nextStatus;
  else store.personnel.push(nextStatus);

  const mIdx = store.manning.findIndex((m) => m.unit_id === unitId);
  if (mIdx >= 0) {
    store.manning[mIdx] = {
      ...store.manning[mIdx],
      current_count: members.length,
      updated_by: actorId,
      updated_at: ts,
    };
  }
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
  store.auditLogs = store.auditLogs.slice(0, 150);
  saveDemoStore(store);
}

// ============================================================================
// 讀取儀表板主資料（含多層級單位與人員名冊）
// ============================================================================

/** 分頁讀取全量名冊，避免 Supabase PostgREST 單次預設 1,000 筆上限截斷 */
async function fetchAllRosterRows(): Promise<{ data: RosterMember[]; error: string | null }> {
  if (!supabase) return { data: [], error: null };
  const pageSize = 1000;
  const allRows: RosterMember[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('personnel_roster')
      .select('*')
      .order('unit_id', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      return { data: allRows, error: error.message };
    }
    const batch = (data ?? []) as RosterMember[];
    allRows.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return { data: allRows, error: null };
}

export async function fetchDashboardBundle(profile: UserProfile): Promise<DashboardBundle> {
  if (isSupabaseConfigured && supabase) {
    const canRoster = canViewModule(profile, 'roster');
    const canMortuary = canViewModule(profile, 'mortuary');
    const [
      unitsRes,
      manningRes,
      personnelRes,
      equipmentRes,
      rosterRes,
      eventsRes,
      mCasesRes,
      mFacRes,
      mColdRes,
      mHpRes,
      mContactsRes,
      dailyReportsRes,
      replacementRes,
      stragglerRes,
      powRes,
      returneeRes,
      s1PlanRes,
      rearAffairsRes,
    ] = await Promise.all([
      supabase
        .from('units')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('code', { ascending: true }),
      canViewModule(profile, 'manning')
        ? supabase.from('unit_manning').select('*')
        : Promise.resolve({ data: [] as UnitManning[], error: null }),
      canViewModule(profile, 'personnel')
        ? supabase.from('personnel_status').select('*')
        : Promise.resolve({ data: [] as PersonnelStatus[], error: null }),
      canViewModule(profile, 'equipment')
        ? supabase.from('equipment_status').select('*')
        : Promise.resolve({ data: [] as EquipmentStatus[], error: null }),
      canRoster
        ? fetchAllRosterRows()
        : Promise.resolve({ data: [] as RosterMember[], error: null }),
      canRoster
        ? supabase
            .from('personnel_status_events')
            .select('*')
            .order('event_time', { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [] as PersonnelStatusEvent[], error: null }),
      canMortuary
        ? supabase
            .from('mortuary_cases')
            .select('*')
            .order('death_time', { ascending: false })
        : Promise.resolve({ data: [] as MortuaryCase[], error: null }),
      canMortuary
        ? supabase
            .from('mortuary_facilities')
            .select('*')
            .order('sort_order', { ascending: true })
        : Promise.resolve({ data: [] as MortuaryFacility[], error: null }),
      canMortuary
        ? supabase
            .from('mortuary_cold_chain')
            .select('*')
            .order('axis', { ascending: true })
        : Promise.resolve({ data: [] as MortuaryColdChainAsset[], error: null }),
      canMortuary
        ? supabase
            .from('mortuary_handover_points')
            .select('*')
            .order('code', { ascending: true })
        : Promise.resolve({ data: [] as MortuaryHandoverPoint[], error: null }),
      canMortuary
        ? supabase.from('mortuary_contacts').select('*')
        : Promise.resolve({ data: [] as MortuaryContact[], error: null }),
      canViewModule(profile, 's1_ops')
        ? supabase
            .from('daily_combat_reports')
            .select('*')
            .order('period_end', { ascending: false })
            .limit(60)
        : Promise.resolve({ data: [] as DailyCombatReport[], error: null }),
      canViewModule(profile, 's1_ops')
        ? supabase
            .from('replacement_requests')
            .select('*')
            .order('request_time', { ascending: false })
            .limit(60)
        : Promise.resolve({ data: [] as ReplacementRequest[], error: null }),
      canViewModule(profile, 's1_ops')
        ? supabase
            .from('straggler_cases')
            .select('*')
            .order('found_time', { ascending: false })
            .limit(120)
        : Promise.resolve({ data: [] as StragglerCase[], error: null }),
      canViewModule(profile, 's1_ops')
        ? supabase
            .from('pow_records')
            .select('*')
            .order('captured_at', { ascending: false })
            .limit(120)
        : Promise.resolve({ data: [] as PowRecord[], error: null }),
      canViewModule(profile, 's1_ops')
        ? supabase
            .from('returnee_cases')
            .select('*')
            .order('returned_at', { ascending: false })
            .limit(120)
        : Promise.resolve({ data: [] as ReturneeCase[], error: null }),
      canViewModule(profile, 's1_ops')
        ? supabase
            .from('brigade_s1_plans')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(60)
        : Promise.resolve({ data: [] as BrigadeS1Plan[], error: null }),
      canViewModule(profile, 's1_ops')
        ? supabase
            .from('rear_affairs_cases')
            .select('*')
            .order('incident_date', { ascending: false })
            .limit(120)
        : Promise.resolve({ data: [] as RearAffairsCase[], error: null }),
    ]);

    if (unitsRes.error) throw new Error(`讀取單位清單失敗：${unitsRes.error.message}`);
    if (manningRes.error) throw new Error(`讀取單位編現失敗：${manningRes.error.message}`);
    if (personnelRes.error) throw new Error(`讀取現員狀態失敗：${personnelRes.error.message}`);
    if (equipmentRes.error) throw new Error(`讀取裝備現況失敗：${equipmentRes.error.message}`);
    // 兼容尚未執行 v2/v4 migration 的既有資料庫
    const rosterData = rosterRes.error ? [] : rosterRes.data;
    const eventsData = eventsRes.error ? [] : ((eventsRes.data ?? []) as PersonnelStatusEvent[]);

    return {
      units: (unitsRes.data ?? []) as Unit[],
      manning: (manningRes.data ?? []) as UnitManning[],
      personnel: (personnelRes.data ?? []) as PersonnelStatus[],
      equipment: (equipmentRes.data ?? []) as EquipmentStatus[],
      roster: rosterData,
      statusEvents: eventsData,
      mortuaryCases: mCasesRes.error ? [] : ((mCasesRes.data ?? []) as MortuaryCase[]),
      mortuaryFacilities: mFacRes.error ? [] : ((mFacRes.data ?? []) as MortuaryFacility[]),
      mortuaryColdChain: mColdRes.error ? [] : ((mColdRes.data ?? []) as MortuaryColdChainAsset[]),
      mortuaryHandoverPoints: mHpRes.error ? [] : ((mHpRes.data ?? []) as MortuaryHandoverPoint[]),
      mortuaryContacts: mContactsRes.error ? [] : ((mContactsRes.data ?? []) as MortuaryContact[]),
      dailyCombatReports: dailyReportsRes.error
        ? []
        : ((dailyReportsRes.data ?? []) as DailyCombatReport[]),
      replacementRequests: replacementRes.error
        ? []
        : ((replacementRes.data ?? []) as ReplacementRequest[]),
      stragglerCases: stragglerRes.error ? [] : ((stragglerRes.data ?? []) as StragglerCase[]),
      powRecords: powRes.error ? [] : ((powRes.data ?? []) as PowRecord[]),
      returneeCases: returneeRes.error ? [] : ((returneeRes.data ?? []) as ReturneeCase[]),
      brigadeS1Plans: s1PlanRes.error ? [] : ((s1PlanRes.data ?? []) as BrigadeS1Plan[]),
      rearAffairsCases: rearAffairsRes.error ? [] : ((rearAffairsRes.data ?? []) as RearAffairsCase[]),
    };
  }

  // Demo 模式：套用與 Supabase 相同的階層式權限繼承過濾
  const store = loadDemoStore();
  const accessibleIds = getAccessibleUnitIds(profile, store.units);
  const canMortuary = canViewModule(profile, 'mortuary');

  const visibleUnits =
    canManageUnits(profile) || canManageUsers(profile)
      ? [...store.units]
      : store.units.filter((u) => accessibleIds.has(u.id));

  visibleUnits.sort((a, b) => a.sort_order - b.sort_order || a.code.localeCompare(b.code));

  return {
    units: visibleUnits,
    manning: canViewModule(profile, 'manning')
      ? store.manning.filter((m) => accessibleIds.has(m.unit_id))
      : [],
    personnel: canViewModule(profile, 'personnel')
      ? store.personnel.filter((p) => accessibleIds.has(p.unit_id))
      : [],
    equipment: canViewModule(profile, 'equipment')
      ? store.equipment.filter((e) => accessibleIds.has(e.unit_id))
      : [],
    roster: canViewModule(profile, 'roster')
      ? store.roster.filter((r) => accessibleIds.has(r.unit_id))
      : [],
    statusEvents: canViewModule(profile, 'roster')
      ? store.statusEvents.filter((ev) => accessibleIds.has(ev.unit_id))
      : [],
    mortuaryCases: canMortuary
      ? store.mortuaryCases.filter((c) => accessibleIds.has(c.unit_id))
      : [],
    mortuaryFacilities: canMortuary ? [...store.mortuaryFacilities] : [],
    mortuaryColdChain: canMortuary ? [...store.mortuaryColdChain] : [],
    mortuaryHandoverPoints: canMortuary ? [...store.mortuaryHandoverPoints] : [],
    mortuaryContacts: canMortuary ? [...store.mortuaryContacts] : [],
    dailyCombatReports: canViewModule(profile, 's1_ops')
      ? (store.dailyCombatReports ?? []).filter((r) => accessibleIds.has(r.unit_id))
      : [],
    replacementRequests: canViewModule(profile, 's1_ops')
      ? (store.replacementRequests ?? []).filter((r) => accessibleIds.has(r.unit_id))
      : [],
    stragglerCases: canViewModule(profile, 's1_ops') ? [...(store.stragglerCases ?? [])] : [],
    powRecords: canViewModule(profile, 's1_ops') ? [...(store.powRecords ?? [])] : [],
    returneeCases: canViewModule(profile, 's1_ops') ? [...(store.returneeCases ?? [])] : [],
    brigadeS1Plans: canViewModule(profile, 's1_ops') ? [...(store.brigadeS1Plans ?? [])] : [],
    rearAffairsCases: canViewModule(profile, 's1_ops') ? [...(store.rearAffairsCases ?? [])] : [],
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
// 模組 2：更新現員狀態（手動模式）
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
    captured_count?: number;
    notes: string;
  }
): Promise<void> {
  const clean = {
    alive_count: Math.max(0, Math.floor(payload.alive_count)),
    minor_injury_count: Math.max(0, Math.floor(payload.minor_injury_count)),
    severe_injury_count: Math.max(0, Math.floor(payload.severe_injury_count)),
    deceased_count: Math.max(0, Math.floor(payload.deceased_count)),
    missing_count: Math.max(0, Math.floor(payload.missing_count)),
    captured_count: Math.max(0, Math.floor(payload.captured_count ?? 0)),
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
    summary: `存活 ${clean.alive_count} / 輕傷 ${clean.minor_injury_count} / 重傷 ${clean.severe_injury_count} / 死亡 ${clean.deceased_count} / 失蹤 ${clean.missing_count} / 被俘 ${clean.captured_count}`,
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
// 模組 4：單位個人名冊 CRUD 與「標記狀態自動同步數據」
// ============================================================================

export interface RosterProfileInput {
  unit_id: string;
  rank: string;
  duty_title: string;
  full_name: string;
  mos_specialty: string;
  blood_type: string;
  birth_date: string;
  service_no: string;
  emergency_contact: string;
}

export async function createRosterMember(
  actor: UserProfile,
  unit: Unit,
  payload: RosterProfileInput
): Promise<RosterMember> {
  const fullName = payload.full_name.trim();
  if (!fullName) throw new Error('請填寫人員姓名');

  const ts = new Date().toISOString();
  const base = {
    unit_id: payload.unit_id,
    rank: payload.rank.trim(),
    duty_title: payload.duty_title.trim(),
    full_name: fullName,
    mos_specialty: payload.mos_specialty.trim(),
    blood_type: payload.blood_type.trim() || '未知',
    birth_date: payload.birth_date.trim(),
    service_no: payload.service_no.trim(),
    emergency_contact: payload.emergency_contact.trim(),
    status: 'alive' as PersonnelState,
    status_changed_at: ts,
    location_name: '',
    latitude: null as number | null,
    longitude: null as number | null,
    mgrs: '',
    status_notes: '',
    updated_by: actor.id,
  };

  let created: RosterMember;
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('personnel_roster')
      .insert(base)
      .select()
      .single();
    if (error) throw new Error(`新增名冊人員失敗：${error.message}`);
    created = data as RosterMember;
  } else {
    const store = loadDemoStore();
    created = {
      ...base,
      id: genId(),
      created_at: ts,
      updated_at: ts,
    };
    store.roster.push(created);
    recalcDemoUnitFromRoster(store, unit.id, actor.id);
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'roster',
    action: '新增名冊人員',
    unit_id: unit.id,
    unit_name: unit.name,
    summary: `新增 ${created.rank} ${created.full_name}（${created.duty_title || '未填職務'}／專長：${created.mos_specialty || '—'}／血型：${created.blood_type}）`,
  });

  return created;
}

export async function updateRosterMemberProfile(
  actor: UserProfile,
  unit: Unit,
  memberId: string,
  previousUnitId: string,
  payload: RosterProfileInput
): Promise<void> {
  const fullName = payload.full_name.trim();
  if (!fullName) throw new Error('請填寫人員姓名');

  const clean = {
    unit_id: payload.unit_id,
    rank: payload.rank.trim(),
    duty_title: payload.duty_title.trim(),
    full_name: fullName,
    mos_specialty: payload.mos_specialty.trim(),
    blood_type: payload.blood_type.trim() || '未知',
    birth_date: payload.birth_date.trim(),
    service_no: payload.service_no.trim(),
    emergency_contact: payload.emergency_contact.trim(),
    updated_by: actor.id,
  };

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('personnel_roster')
      .update(clean)
      .eq('id', memberId);
    if (error) throw new Error(`更新人員基本資料失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const idx = store.roster.findIndex((r) => r.id === memberId);
    if (idx < 0) throw new Error('找不到該人員資料');
    store.roster[idx] = {
      ...store.roster[idx],
      ...clean,
      updated_at: new Date().toISOString(),
    };
    if (previousUnitId !== clean.unit_id) {
      recalcDemoUnitFromRoster(store, previousUnitId, actor.id);
    }
    recalcDemoUnitFromRoster(store, clean.unit_id, actor.id);
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'roster',
    action: '更新名冊個資',
    unit_id: unit.id,
    unit_name: unit.name,
    summary: `更新 ${clean.rank} ${clean.full_name}（職務：${clean.duty_title || '—'}／血型：${clean.blood_type}）`,
  });
}

export async function deleteRosterMember(
  actor: UserProfile,
  unit: Unit,
  member: RosterMember
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('personnel_roster')
      .delete()
      .eq('id', member.id);
    if (error) throw new Error(`刪除名冊人員失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    store.roster = store.roster.filter((r) => r.id !== member.id);
    store.statusEvents = store.statusEvents.filter((e) => e.roster_id !== member.id);
    recalcDemoUnitFromRoster(store, member.unit_id, actor.id);
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'roster',
    action: '移除名冊人員',
    unit_id: unit.id,
    unit_name: unit.name,
    summary: `移除 ${member.rank} ${member.full_name}`,
  });
}

export interface MarkStatusPayload {
  status: PersonnelState;
  event_time: string; // ISO string
  location_name: string;
  latitude: number | null;
  longitude: number | null;
  mgrs: string;
  notes: string;
  loss_category?: LossCategory;
  is_key_personnel?: boolean;
  photo_ref?: string;
  photo_data_url?: string | null;
}

/**
 * 標記個人狀態（例如：王寶強 → 死亡，紀錄時間、經緯度座標／地點、附記），
 * 寫入名冊與狀態異動歷程，並自動同步回單位「現員狀態」與「單位編現」。
 */
export async function markRosterMemberStatus(
  actor: UserProfile,
  unit: Unit,
  member: RosterMember,
  payload: MarkStatusPayload
): Promise<void> {
  const eventTime = payload.event_time || new Date().toISOString();
  const locName = payload.location_name.trim();
  const mgrs = payload.mgrs.trim();
  const notes = payload.notes.trim();
  const lat = payload.latitude !== null && Number.isFinite(payload.latitude) ? payload.latitude : null;
  const lng = payload.longitude !== null && Number.isFinite(payload.longitude) ? payload.longitude : null;
  const actorName = actor.display_name || actor.email;

  if (isSupabaseConfigured && supabase) {
    const { error: updErr } = await supabase
      .from('personnel_roster')
      .update({
        status: payload.status,
        status_changed_at: eventTime,
        location_name: locName,
        latitude: lat,
        longitude: lng,
        mgrs,
        status_notes: notes,
        loss_category: payload.loss_category ?? 'combat',
        is_key_personnel: Boolean(payload.is_key_personnel),
        updated_by: actor.id,
      })
      .eq('id', member.id);
    if (updErr) throw new Error(`標記人員狀態失敗：${updErr.message}`);

    const { error: evtErr } = await supabase.from('personnel_status_events').insert({
      roster_id: member.id,
      unit_id: member.unit_id,
      person_name: member.full_name,
      previous_status: member.status,
      new_status: payload.status,
      event_time: eventTime,
      location_name: locName,
      latitude: lat,
      longitude: lng,
      mgrs,
      notes,
      loss_category: payload.loss_category ?? 'combat',
      is_key_personnel: Boolean(payload.is_key_personnel),
      recorded_by: actor.id,
      recorded_by_name: actorName,
    });
    if (evtErr) {
      console.warn('寫入狀態歷程表失敗：', evtErr.message);
    }

    // 若標記為死亡：同步寫入存證照片、最新遺體座標，若為醫務帳號則自動寫入「軍醫已確認死亡」與判定帳號
    if (payload.status === 'deceased') {
      const mortuaryPatch: Record<string, unknown> = { updated_by: actor.id };
      if (locName) mortuaryPatch.death_location = locName;
      if (lat !== null) mortuaryPatch.death_lat = lat;
      if (lng !== null) mortuaryPatch.death_lng = lng;
      if (mgrs) mortuaryPatch.death_mgrs = mgrs;
      if (payload.photo_data_url || payload.photo_ref?.trim()) {
        const photoRef =
          payload.photo_ref?.trim() ||
          (payload.photo_data_url ? `FIELD-${Date.now().toString().slice(-6)}.jpg` : '');
        mortuaryPatch.photo_recorded = true;
        mortuaryPatch.photo_ref = photoRef;
        if (payload.photo_data_url) {
          mortuaryPatch.photo_data_url = payload.photo_data_url;
        }
      }
      if (actor.is_medic) {
        mortuaryPatch.medic_confirmed = true;
        mortuaryPatch.medic_name = `${actor.title ? `${actor.title} ` : ''}${actorName} (${actor.email})`;
      }
      if (Object.keys(mortuaryPatch).length > 1) {
        const { error: mUpdErr } = await supabase
          .from('mortuary_cases')
          .update(mortuaryPatch)
          .eq('roster_id', member.id);
        if (mUpdErr) {
          console.warn('同步寫入軍墓案件照片／位置／醫官判定失敗：', mUpdErr.message);
        }
      }
    }
  } else {
    const store = loadDemoStore();
    const idx = store.roster.findIndex((r) => r.id === member.id);
    if (idx < 0) throw new Error('找不到指定名冊人員');

    const prevStatus = store.roster[idx].status;
    store.roster[idx] = {
      ...store.roster[idx],
      status: payload.status,
      status_changed_at: eventTime,
      location_name: locName,
      latitude: lat,
      longitude: lng,
      mgrs,
      status_notes: notes,
      loss_category: payload.loss_category ?? 'combat',
      is_key_personnel: Boolean(payload.is_key_personnel),
      updated_by: actor.id,
      updated_at: new Date().toISOString(),
    };

    store.statusEvents.unshift({
      id: genId(),
      roster_id: member.id,
      unit_id: member.unit_id,
      person_name: member.full_name,
      previous_status: prevStatus,
      new_status: payload.status,
      event_time: eventTime,
      location_name: locName,
      latitude: lat,
      longitude: lng,
      mgrs,
      notes,
      loss_category: payload.loss_category ?? 'combat',
      is_key_personnel: Boolean(payload.is_key_personnel),
      recorded_by: actor.id,
      recorded_by_name: actorName,
      created_at: new Date().toISOString(),
    });
    store.statusEvents = store.statusEvents.slice(0, 200);

    recalcDemoUnitFromRoster(store, member.unit_id, actor.id);

    // 標記死亡時自動於 Demo 模式建立或同步更新軍墓勤務立案（與線上資料庫 Trigger 一致）
    if (payload.status === 'deceased') {
      const existingIdx = store.mortuaryCases.findIndex((c) => c.roster_id === member.id);
      if (existingIdx >= 0) {
        const prevCase = store.mortuaryCases[existingIdx];
        const hasNewPhoto = Boolean(payload.photo_data_url || payload.photo_ref?.trim());
        store.mortuaryCases[existingIdx] = {
          ...prevCase,
          ...(locName ? { death_location: locName } : {}),
          ...(lat !== null ? { death_lat: lat } : {}),
          ...(lng !== null ? { death_lng: lng } : {}),
          ...(mgrs ? { death_mgrs: mgrs } : {}),
          ...(hasNewPhoto
            ? {
                photo_recorded: true,
                photo_ref:
                  payload.photo_ref?.trim() ||
                  prevCase.photo_ref ||
                  `FIELD-${Date.now().toString().slice(-6)}.jpg`,
                ...(payload.photo_data_url ? { photo_data_url: payload.photo_data_url } : {}),
              }
            : {}),
          ...(actor.is_medic
            ? {
                medic_confirmed: true,
                medic_name: `${actor.title ? `${actor.title} ` : ''}${actorName} (${actor.email})`,
              }
            : {}),
          updated_by: actor.id,
          updated_at: new Date().toISOString(),
        };
      } else {
        const d = new Date(eventTime);
        const rocDate = `${d.getFullYear() - 1911}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        const seq =
          store.mortuaryCases.filter((c) => c.case_no.startsWith(`${rocDate}-BDE-`)).length + 1;
        const caseNo = `${rocDate}-BDE-${String(seq).padStart(3, '0')}`;
        store.mortuaryCases.unshift({
          id: genId(),
          case_no: caseNo,
          roster_id: member.id,
          unit_id: member.unit_id,
          person_name: member.full_name,
          rank: member.rank,
          duty_title: member.duty_title,
          service_no: member.service_no,
          blood_type: member.blood_type || '未知',
          death_time: eventTime,
          death_location: locName,
          death_lat: lat,
          death_lng: lng,
          death_mgrs: mgrs,
          stage: 'frontline',
          roster_verified: true,
          unidentified_code: '',
          dogtag_left_on_body: false,
          dogtag_attached_form: false,
          photo_recorded: Boolean(payload.photo_data_url || payload.photo_ref?.trim()),
          photo_ref:
            payload.photo_ref?.trim() ||
            (payload.photo_data_url ? `FIELD-${Date.now().toString().slice(-6)}.jpg` : ''),
          photo_data_url: payload.photo_data_url ?? null,
          body_condition: 'intact',
          body_condition_notes: '',
          medic_confirmed: Boolean(actor.is_medic),
          medic_name: actor.is_medic
            ? `${actor.title ? `${actor.title} ` : ''}${actorName} (${actor.email})`
            : '',
          belongings_bag_no: '',
          belongings_tag_matched: false,
          belongings_data: {
            cash_twd: '',
            cash_other: '',
            has_military_id: false,
            has_national_id: false,
            has_health_card: false,
            bank_card_count: 0,
            phone_desc: '',
            watch_desc: '',
            personal_items: '',
            no_belongings: false,
          },
          burial_approved_by: '',
          burial_approved_at: null,
          burial_lat: null,
          burial_lng: null,
          burial_mgrs: '',
          burial_map_notes: '',
          handover_point_id: null,
          handover_point_label: '',
          handover_time: null,
          body_bag_sealed: false,
          external_tag_secured: false,
          external_disinfected: false,
          carrier_plate: '',
          carrier_driver: '',
          carrier_phone: '',
          cabin_temp_c: null,
          generator_ok: false,
          no_food_med_mixing: false,
          destination_facility_id: null,
          destination_facility_name: '',
          handover_officer_unit: '',
          handover_officer_name: '',
          handover_signed_at: null,
          carrier_unit_name: '',
          carrier_signer_name: '',
          carrier_signed_at: null,
          receiver_org_name: '',
          receiver_signer_name: '',
          receiver_signed_at: null,
          exhumation_completed: false,
          belongings_returned: false,
          pension_settled: false,
          counseling_needed: false,
          counseling_notes: '',
          notes,
          updated_by: actor.id,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
    }

    saveDemoStore(store);
  }

  const prevLabel = getPersonnelStateMeta(member.status).label;
  const nextLabel = getPersonnelStateMeta(payload.status).label;
  const coordStr =
    lat !== null && lng !== null ? ` (${lat.toFixed(5)}, ${lng.toFixed(5)})` : '';

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actorName,
    module: 'roster',
    action: '標記人員狀態',
    unit_id: unit.id,
    unit_name: unit.name,
    summary: `${member.rank} ${member.full_name}：${prevLabel} → ${nextLabel}${locName || coordStr ? `｜地點：${locName}${coordStr}` : ''}${notes ? `｜附記：${notes}` : ''}`,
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
        can_view_roster: target.can_view_roster,
        can_edit_roster: target.can_edit_roster,
        can_view_mortuary: Boolean(target.can_view_mortuary),
        can_edit_mortuary: Boolean(target.can_edit_mortuary),
        can_view_s1_ops: Boolean(target.can_view_s1_ops),
        can_edit_s1_ops: Boolean(target.can_edit_s1_ops),
        is_civil_carrier: Boolean(target.is_civil_carrier),
        is_medic: Boolean(target.is_medic),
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
  payload: {
    code: string;
    name: string;
    level: UnitLevel;
    parent_id: string | null;
    description: string;
    sort_order: number;
  }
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
        level: payload.level,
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
      level: payload.level,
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
      captured_count: 0,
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

export async function updateUnit(actor: UserProfile, unit: Unit): Promise<void> {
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
        level: unit.level ?? 'company',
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
    store.roster = store.roster.filter((r) => r.unit_id !== unit.id);
    store.statusEvents = store.statusEvents.filter((ev) => ev.unit_id !== unit.id);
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
    summary: `刪除單位 [${unit.code}] ${unit.name} 及其所屬編現、名冊與裝備資料`,
  });
}

// ============================================================================
// 模組 5：軍墓勤務管制（三段式交接、冷鏈車隊現勘、葬務場地防呆量能）
// ============================================================================

export async function saveMortuaryCase(
  actor: UserProfile,
  unitName: string,
  payload: MortuaryCase
): Promise<void> {
  const { id, created_at: _c, updated_at: _u, ...fields } = payload;
  const clean = {
    ...fields,
    updated_by: actor.id,
  };

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('mortuary_cases')
      .update(clean)
      .eq('id', id);
    if (error) throw new Error(`儲存軍墓點交案件失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const idx = store.mortuaryCases.findIndex((c) => c.id === id);
    if (idx < 0) throw new Error('找不到該軍墓點交案件');
    store.mortuaryCases[idx] = {
      ...payload,
      updated_by: actor.id,
      updated_at: new Date().toISOString(),
    };
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'mortuary',
    action: '更新軍墓點交案件',
    unit_id: payload.unit_id,
    unit_name: unitName,
    summary: `單號 ${payload.case_no}（${payload.rank} ${payload.person_name}）階段：${payload.stage}${payload.destination_facility_name ? `｜目的地：${payload.destination_facility_name}` : ''}`,
  });
}

export async function updateMortuaryFacilityOccupancy(
  actor: UserProfile,
  facility: MortuaryFacility,
  occupied: number
): Promise<void> {
  const cleanOccupied = Math.max(0, Math.min(facility.freezer_capacity, Math.floor(occupied)));
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('mortuary_facilities')
      .update({ freezer_occupied: cleanOccupied })
      .eq('id', facility.id);
    if (error) throw new Error(`更新冰櫃佔用數失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const idx = store.mortuaryFacilities.findIndex((f) => f.id === facility.id);
    if (idx >= 0) {
      store.mortuaryFacilities[idx] = {
        ...store.mortuaryFacilities[idx],
        freezer_occupied: cleanOccupied,
      };
      saveDemoStore(store);
    }
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'mortuary',
    action: '更新葬務場地冰櫃量能',
    unit_id: null,
    unit_name: facility.name,
    summary: `冰櫃佔用：${cleanOccupied} / ${facility.freezer_capacity} 櫃`,
  });
}

export async function toggleColdChainSurveyed(
  actor: UserProfile,
  asset: MortuaryColdChainAsset,
  surveyed: boolean
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('mortuary_cold_chain')
      .update({ surveyed })
      .eq('id', asset.id);
    if (error) throw new Error(`更新冷鏈現勘狀態失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const idx = store.mortuaryColdChain.findIndex((a) => a.id === asset.id);
    if (idx >= 0) {
      store.mortuaryColdChain[idx] = { ...store.mortuaryColdChain[idx], surveyed };
      saveDemoStore(store);
    }
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'mortuary',
    action: '更新冷鏈現勘檢核',
    unit_id: null,
    unit_name: asset.vendor_name,
    summary: `${asset.vendor_name}：${surveyed ? '已完成實地現勘' : '改為待現勘'}`,
  });
}

export async function updateHandoverPointStatus(
  actor: UserProfile,
  hp: MortuaryHandoverPoint,
  status: MortuaryHandoverPoint['status']
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('mortuary_handover_points')
      .update({ status })
      .eq('id', hp.id);
    if (error) throw new Error(`更新交接點狀態失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const idx = store.mortuaryHandoverPoints.findIndex((p) => p.id === hp.id);
    if (idx >= 0) {
      store.mortuaryHandoverPoints[idx] = { ...store.mortuaryHandoverPoints[idx], status };
      saveDemoStore(store);
    }
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'mortuary',
    action: '更新軍民交接點狀態',
    unit_id: null,
    unit_name: hp.name,
    summary: `[${hp.code}] 狀態變更為 ${status}`,
  });
}

// ============================================================================
// 模組 6：人事官作業（戰鬥人員日報表、兵員補充申請附件八／九）
// ============================================================================

export async function saveDailyCombatReport(
  actor: UserProfile,
  report: DailyCombatReport
): Promise<void> {
  const now = new Date().toISOString();
  const payload: DailyCombatReport = {
    ...report,
    id: report.id || genId(),
    updated_at: now,
    created_at: report.created_at || now,
  };

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('daily_combat_reports')
      .upsert(payload, { onConflict: 'id' });
    if (error) throw new Error(`儲存戰鬥人員日報表失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const list = store.dailyCombatReports ?? [];
    const idx = list.findIndex((r) => r.id === payload.id);
    if (idx >= 0) list[idx] = payload;
    else list.unshift(payload);
    store.dailyCombatReports = list;
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '儲存戰鬥人員日報表',
    unit_id: payload.unit_id,
    unit_name: payload.unit_name,
    summary: `編號 ${payload.report_no}（狀態：${payload.status}，共 ${payload.rows.length} 個單位）`,
  });
}

export async function deleteDailyCombatReport(
  actor: UserProfile,
  report: DailyCombatReport
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('daily_combat_reports')
      .delete()
      .eq('id', report.id);
    if (error) throw new Error(`刪除戰鬥人員日報表失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    store.dailyCombatReports = (store.dailyCombatReports ?? []).filter((r) => r.id !== report.id);
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '刪除戰鬥人員日報表',
    unit_id: report.unit_id,
    unit_name: report.unit_name,
    summary: `刪除編號 ${report.report_no}`,
  });
}

export async function saveReplacementRequest(
  actor: UserProfile,
  req: ReplacementRequest
): Promise<void> {
  const now = new Date().toISOString();
  const payload: ReplacementRequest = {
    ...req,
    id: req.id || genId(),
    updated_at: now,
    created_at: req.created_at || now,
  };

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('replacement_requests')
      .upsert(payload, { onConflict: 'id' });
    if (error) throw new Error(`儲存兵員補充申請失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const list = store.replacementRequests ?? [];
    const idx = list.findIndex((r) => r.id === payload.id);
    if (idx >= 0) list[idx] = payload;
    else list.unshift(payload);
    store.replacementRequests = list;
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '儲存兵員補充申請',
    unit_id: payload.unit_id,
    unit_name: payload.unit_name,
    summary: `單號 ${payload.request_no}（類型：${payload.request_type}，狀態：${payload.status}）`,
  });
}

export async function deleteReplacementRequest(
  actor: UserProfile,
  req: ReplacementRequest
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('replacement_requests')
      .delete()
      .eq('id', req.id);
    if (error) throw new Error(`刪除兵員補充申請失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    store.replacementRequests = (store.replacementRequests ?? []).filter((r) => r.id !== req.id);
    saveDemoStore(store);
  }

  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '刪除兵員補充申請',
    unit_id: req.unit_id,
    unit_name: req.unit_name,
    summary: `刪除單號 ${req.request_no}`,
  });
}

// ============================================================================
// 模組 7：大量傷亡批次處理 & 醫務人員死亡複核認證
// ============================================================================

export async function batchMarkRosterStatus(
  actor: UserProfile,
  units: Unit[],
  entries: { member: RosterMember; status: PersonnelState }[],
  shared: {
    event_time: string;
    location_name: string;
    latitude: number | null;
    longitude: number | null;
    mgrs: string;
    notes: string;
    loss_category?: LossCategory;
    is_key_personnel?: boolean;
  }
): Promise<number> {
  const unitMap = new Map(units.map((u) => [u.id, u]));
  let count = 0;
  for (const { member, status } of entries) {
    const unit = unitMap.get(member.unit_id);
    if (!unit) continue;
    await markRosterMemberStatus(actor, unit, member, {
      status,
      event_time: shared.event_time,
      location_name: shared.location_name,
      latitude: shared.latitude,
      longitude: shared.longitude,
      mgrs: shared.mgrs,
      notes: shared.notes,
      loss_category:
        status === 'alive'
          ? member.loss_category ?? 'combat'
          : shared.loss_category ?? member.loss_category ?? 'combat',
      is_key_personnel:
        status === 'alive'
          ? false
          : shared.is_key_personnel !== undefined
            ? shared.is_key_personnel
            : Boolean(member.is_key_personnel),
    });
    count++;
  }
  return count;
}

/** 醫務人員對已立案之死亡案件補行「軍醫複核確認死亡」並紀錄帳號 */
export async function medicCertifyDeathCase(
  actor: UserProfile,
  unitName: string,
  mortuaryCase: MortuaryCase
): Promise<void> {
  const actorName = actor.display_name || actor.email;
  const certLabel = `${actor.title ? `${actor.title} ` : ''}${actorName} (${actor.email})`;
  const updated: MortuaryCase = {
    ...mortuaryCase,
    medic_confirmed: true,
    medic_name: certLabel,
  };
  await saveMortuaryCase(actor, unitName, updated);
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actorName,
    module: 'mortuary',
    action: '醫官死亡判定複核',
    unit_id: mortuaryCase.unit_id,
    unit_name: unitName,
    summary: `單號 ${mortuaryCase.case_no}（${mortuaryCase.rank} ${mortuaryCase.person_name}）由 ${certLabel} 確認死亡`,
  });
}

/** 大量遺體批次派車／分流／冷鏈司機整車批次簽收 */
export async function batchSaveMortuaryCases(
  actor: UserProfile,
  units: Unit[],
  cases: MortuaryCase[]
): Promise<number> {
  const unitMap = new Map(units.map((u) => [u.id, u]));
  for (const c of cases) {
    const u = unitMap.get(c.unit_id);
    await saveMortuaryCase(actor, u?.name ?? c.unit_id, c);
  }
  return cases.length;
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
      .limit(120);
    if (error) throw new Error(`讀取異動紀錄失敗：${error.message}`);
    return (data ?? []) as AuditLog[];
  }
  const store = loadDemoStore();
  return [...store.auditLogs];
}

// ============================================================================
// 模組 8：戰時人事勤務擴充（散兵收容、戰俘 4h 後送、被難歸來、旅人事判斷與計畫）
// ============================================================================

export async function saveStragglerCase(actor: UserProfile, item: StragglerCase): Promise<void> {
  const now = new Date().toISOString();
  const payload: StragglerCase = {
    ...item,
    id: item.id || genId(),
    recorded_by_name: item.recorded_by_name || actor.display_name || actor.email,
    updated_at: now,
    created_at: item.created_at || now,
  };
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('straggler_cases').upsert(payload, { onConflict: 'id' });
    if (error) throw new Error(`儲存散兵收容案件失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const list = store.stragglerCases ?? [];
    const idx = list.findIndex((x) => x.id === payload.id);
    if (idx >= 0) list[idx] = payload;
    else list.unshift(payload);
    store.stragglerCases = list;
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '散兵收容管制',
    unit_id: payload.unit_id,
    unit_name: payload.unit_name || '散兵收容點',
    summary: `單號 ${payload.case_no}｜${payload.rank} ${payload.person_name}（階段：${payload.stage}）`,
  });
}

export async function deleteStragglerCase(actor: UserProfile, item: StragglerCase): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('straggler_cases').delete().eq('id', item.id);
    if (error) throw new Error(`刪除散兵收容案件失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    store.stragglerCases = (store.stragglerCases ?? []).filter((x) => x.id !== item.id);
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '刪除散兵紀錄',
    unit_id: item.unit_id,
    unit_name: item.unit_name || '散兵收容點',
    summary: `刪除散兵單號 ${item.case_no}（${item.person_name}）`,
  });
}

export async function savePowRecord(actor: UserProfile, item: PowRecord): Promise<void> {
  const now = new Date().toISOString();
  const payload: PowRecord = {
    ...item,
    id: item.id || genId(),
    recorded_by_name: item.recorded_by_name || actor.display_name || actor.email,
    updated_at: now,
    created_at: item.created_at || now,
  };
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('pow_records').upsert(payload, { onConflict: 'id' });
    if (error) throw new Error(`儲存戰俘後送紀錄失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const list = store.powRecords ?? [];
    const idx = list.findIndex((x) => x.id === payload.id);
    if (idx >= 0) list[idx] = payload;
    else list.unshift(payload);
    store.powRecords = list;
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '戰俘 4h 後送管制',
    unit_id: payload.capturing_unit_id,
    unit_name: payload.capturing_unit_name || '俘獲單位',
    summary: `編號 ${payload.pow_no}｜${payload.pow_grade}級戰俘（階段：${payload.stage}）`,
  });
}

export async function deletePowRecord(actor: UserProfile, item: PowRecord): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('pow_records').delete().eq('id', item.id);
    if (error) throw new Error(`刪除戰俘紀錄失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    store.powRecords = (store.powRecords ?? []).filter((x) => x.id !== item.id);
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '刪除戰俘紀錄',
    unit_id: item.capturing_unit_id,
    unit_name: item.capturing_unit_name || '俘獲單位',
    summary: `刪除戰俘編號 ${item.pow_no}`,
  });
}

export async function saveReturneeCase(actor: UserProfile, item: ReturneeCase): Promise<void> {
  const now = new Date().toISOString();
  const payload: ReturneeCase = {
    ...item,
    id: item.id || genId(),
    recorded_by_name: item.recorded_by_name || actor.display_name || actor.email,
    updated_at: now,
    created_at: item.created_at || now,
  };
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('returnee_cases').upsert(payload, { onConflict: 'id' });
    if (error) throw new Error(`儲存被難歸來案件失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const list = store.returneeCases ?? [];
    const idx = list.findIndex((x) => x.id === payload.id);
    if (idx >= 0) list[idx] = payload;
    else list.unshift(payload);
    store.returneeCases = list;
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '被難歸來處置',
    unit_id: payload.unit_id,
    unit_name: payload.unit_name || '原屬單位',
    summary: `單號 ${payload.case_no}｜${payload.rank} ${payload.person_name}（階段：${payload.stage}）`,
  });
}

export async function deleteReturneeCase(actor: UserProfile, item: ReturneeCase): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('returnee_cases').delete().eq('id', item.id);
    if (error) throw new Error(`刪除被難歸來案件失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    store.returneeCases = (store.returneeCases ?? []).filter((x) => x.id !== item.id);
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '刪除被難歸來紀錄',
    unit_id: item.unit_id,
    unit_name: item.unit_name || '原屬單位',
    summary: `刪除被難歸來單號 ${item.case_no}（${item.person_name}）`,
  });
}

export async function saveBrigadeS1Plan(actor: UserProfile, doc: BrigadeS1Plan): Promise<void> {
  const now = new Date().toISOString();
  const payload: BrigadeS1Plan = {
    ...doc,
    id: doc.id || genId(),
    prepared_by_name: doc.prepared_by_name || actor.display_name || actor.email,
    updated_at: now,
    created_at: doc.created_at || now,
  };
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('brigade_s1_plans').upsert(payload, { onConflict: 'id' });
    if (error) throw new Error(`儲存聯兵旅人事文書失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const list = store.brigadeS1Plans ?? [];
    const idx = list.findIndex((x) => x.id === payload.id);
    if (idx >= 0) list[idx] = payload;
    else list.unshift(payload);
    store.brigadeS1Plans = list;
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: payload.doc_kind === 'estimate' ? '儲存聯兵旅人事判斷' : '儲存聯兵旅人事計畫',
    unit_id: payload.unit_id,
    unit_name: payload.unit_name || '模擬聯兵旅',
    summary: `編號 ${payload.doc_no}｜${payload.title}（狀態：${payload.status}）`,
  });
}

export async function deleteBrigadeS1Plan(actor: UserProfile, doc: BrigadeS1Plan): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('brigade_s1_plans').delete().eq('id', doc.id);
    if (error) throw new Error(`刪除聯兵旅人事文書失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    store.brigadeS1Plans = (store.brigadeS1Plans ?? []).filter((x) => x.id !== doc.id);
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '刪除旅人事判斷／計畫',
    unit_id: doc.unit_id,
    unit_name: doc.unit_name || '模擬聯兵旅',
    summary: `刪除編號 ${doc.doc_no}（${doc.title}）`,
  });
}

export async function saveRearAffairsCase(
  actor: UserProfile,
  item: RearAffairsCase
): Promise<void> {
  const now = new Date().toISOString();
  const payload: RearAffairsCase = {
    ...item,
    id: item.id || genId(),
    recorded_by_name: item.recorded_by_name || actor.display_name || actor.email,
    updated_at: now,
    created_at: item.created_at || now,
  };
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('rear_affairs_cases')
      .upsert(payload, { onConflict: 'id' });
    if (error) throw new Error(`儲存留守業務管制案件失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    const list = store.rearAffairsCases ?? [];
    const idx = list.findIndex((x) => x.id === payload.id);
    if (idx >= 0) list[idx] = payload;
    else list.unshift(payload);
    store.rearAffairsCases = list;
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '留守業務家屬通知與撫卹管制',
    unit_id: payload.unit_id,
    unit_name: payload.unit_name || '留守業務執行單位',
    summary: `單號 ${payload.case_no}｜${payload.rank} ${payload.person_name}（家屬通知：${payload.family_notified ? '已完成' : '未通知'}／撫卹：${payload.pension_status}）`,
  });
}

export async function deleteRearAffairsCase(
  actor: UserProfile,
  item: RearAffairsCase
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('rear_affairs_cases').delete().eq('id', item.id);
    if (error) throw new Error(`刪除留守業務管制案件失敗：${error.message}`);
  } else {
    const store = loadDemoStore();
    store.rearAffairsCases = (store.rearAffairsCases ?? []).filter((x) => x.id !== item.id);
    saveDemoStore(store);
  }
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 's1_ops',
    action: '刪除留守業務管制紀錄',
    unit_id: item.unit_id,
    unit_name: item.unit_name || '留守業務執行單位',
    summary: `刪除留守單號 ${item.case_no}（${item.person_name}）`,
  });
}

/** 批次匯入年籍冊至人員名冊資料庫（依兵籍代碼或同單位姓名自動比對更新，保留既有血型、緊急聯絡人與狀態） */
export async function importNianjiRosterBatch(
  actor: UserProfile,
  units: Unit[],
  existingRoster: RosterMember[],
  entries: {
    unit_id: string;
    full_name: string;
    service_no: string;
    rank: string;
    duty_title: string;
    mos_specialty: string;
    birth_date: string;
    extra_data: Record<string, string>;
  }[]
): Promise<{ inserted: number; updated: number }> {
  const ts = new Date().toISOString();
  let inserted = 0;
  let updated = 0;
  const touchedUnitIds = new Set<string>();

  if (isSupabaseConfigured && supabase) {
    for (const item of entries) {
      const match =
        (item.service_no
          ? existingRoster.find(
              (r) =>
                r.unit_id === item.unit_id &&
                r.service_no.trim().toUpperCase() === item.service_no.trim().toUpperCase()
            )
          : undefined) ||
        existingRoster.find(
          (r) => r.unit_id === item.unit_id && r.full_name.trim() === item.full_name.trim()
        );

      if (match) {
        const { error } = await supabase
          .from('personnel_roster')
          .update({
            rank: item.rank || match.rank,
            duty_title: item.duty_title || match.duty_title,
            mos_specialty: item.mos_specialty || match.mos_specialty,
            birth_date: item.birth_date || match.birth_date,
            service_no: item.service_no || match.service_no,
            extra_data: { ...(match.extra_data ?? {}), ...item.extra_data },
            updated_by: actor.id,
          })
          .eq('id', match.id);
        if (error) throw new Error(`更新名冊人員「${item.full_name}」失敗：${error.message}`);
        updated++;
      } else {
        const { error } = await supabase.from('personnel_roster').insert({
          unit_id: item.unit_id,
          rank: item.rank,
          duty_title: item.duty_title,
          full_name: item.full_name,
          mos_specialty: item.mos_specialty,
          blood_type: '未知',
          birth_date: item.birth_date,
          service_no: item.service_no,
          emergency_contact: '',
          extra_data: item.extra_data,
          status: 'alive',
          status_changed_at: ts,
          location_name: '',
          latitude: null,
          longitude: null,
          mgrs: '',
          status_notes: '',
          updated_by: actor.id,
        });
        if (error) throw new Error(`新增名冊人員「${item.full_name}」失敗：${error.message}`);
        inserted++;
      }
      touchedUnitIds.add(item.unit_id);
    }
  } else {
    const store = loadDemoStore();
    for (const item of entries) {
      const idx = store.roster.findIndex(
        (r) =>
          r.unit_id === item.unit_id &&
          ((item.service_no &&
            r.service_no.trim().toUpperCase() === item.service_no.trim().toUpperCase()) ||
            r.full_name.trim() === item.full_name.trim())
      );
      if (idx >= 0) {
        const prev = store.roster[idx];
        store.roster[idx] = {
          ...prev,
          rank: item.rank || prev.rank,
          duty_title: item.duty_title || prev.duty_title,
          mos_specialty: item.mos_specialty || prev.mos_specialty,
          birth_date: item.birth_date || prev.birth_date,
          service_no: item.service_no || prev.service_no,
          extra_data: { ...(prev.extra_data ?? {}), ...item.extra_data },
          updated_by: actor.id,
          updated_at: ts,
        };
        updated++;
      } else {
        store.roster.push({
          id: genId(),
          unit_id: item.unit_id,
          rank: item.rank,
          duty_title: item.duty_title,
          full_name: item.full_name,
          mos_specialty: item.mos_specialty,
          blood_type: '未知',
          birth_date: item.birth_date,
          service_no: item.service_no,
          emergency_contact: '',
          extra_data: item.extra_data,
          status: 'alive',
          status_changed_at: ts,
          location_name: '',
          latitude: null,
          longitude: null,
          mgrs: '',
          status_notes: '',
          updated_by: actor.id,
          created_at: ts,
          updated_at: ts,
        });
        inserted++;
      }
      touchedUnitIds.add(item.unit_id);
    }
    for (const uid of touchedUnitIds) {
      recalcDemoUnitFromRoster(store, uid, actor.id);
    }
    saveDemoStore(store);
  }

  const firstUnit = units.find((u) => touchedUnitIds.has(u.id));
  await appendAuditLog({
    actor_id: actor.id,
    actor_name: actor.display_name || actor.email,
    module: 'roster',
    action: '匯入年籍冊',
    unit_id: firstUnit?.id ?? null,
    unit_name: firstUnit?.name ?? '多單位年籍冊',
    summary: `年籍冊批次匯入完成：新增 ${inserted} 員、更新 ${updated} 員（涵蓋 ${touchedUnitIds.size} 個單位）`,
  });

  return { inserted, updated };
}
