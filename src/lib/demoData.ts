import type {
  AuditLog,
  DemoAccountPreset,
  EquipmentStatus,
  PersonnelStatus,
  Unit,
  UnitManning,
  UserProfile,
} from '../types';

export interface DemoStore {
  units: Unit[];
  manning: UnitManning[];
  personnel: PersonnelStatus[];
  equipment: EquipmentStatus[];
  users: UserProfile[];
  auditLogs: AuditLog[];
}

const nowIso = new Date().toISOString();

const UNIT_IDS = {
  hq: '11111111-1111-4111-8111-111111111101',
  tk1: '11111111-1111-4111-8111-111111111102',
  ifv1: '11111111-1111-4111-8111-111111111103',
  art1: '11111111-1111-4111-8111-111111111104',
};

export const DEMO_ACCOUNT_PRESETS: DemoAccountPreset[] = [
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000001',
      email: 'admin@unit-ops.local',
      display_name: '陳志豪',
      title: '系統管理員／作戰管制官',
      role: 'admin',
      is_active: true,
      all_units: true,
      allowed_unit_ids: [],
      can_view_manning: true,
      can_edit_manning: true,
      can_view_personnel: true,
      can_edit_personnel: true,
      can_view_equipment: true,
      can_edit_equipment: true,
      can_manage_units: true,
      can_manage_users: true,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '最高權限',
    summary: '可檢視與編輯全單位三大模組，並管理後台使用者權限與單位架構',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000002',
      email: 's1@unit-ops.local',
      display_name: '林佳穎',
      title: '戰車第一連 人事承辦（參一）',
      role: 'member',
      is_active: true,
      all_units: false,
      allowed_unit_ids: [UNIT_IDS.tk1],
      can_view_manning: true,
      can_edit_manning: true,
      can_view_personnel: true,
      can_edit_personnel: true,
      can_view_equipment: false,
      can_edit_equipment: false,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '分模組編輯',
    summary: '僅限「戰車第一連」，可編輯「單位編現」與「現員狀態」，無裝備與後台權限',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000003',
      email: 's4@unit-ops.local',
      display_name: '張家銘',
      title: '旅部後勤官（參四）',
      role: 'member',
      is_active: true,
      all_units: true,
      allowed_unit_ids: [],
      can_view_manning: false,
      can_edit_manning: false,
      can_view_personnel: false,
      can_edit_personnel: false,
      can_view_equipment: true,
      can_edit_equipment: true,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '裝備專責',
    summary: '可管理全部單位的「主戰裝備現況」，但無法存取人事編現與現員狀態',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000004',
      email: 'commander@unit-ops.local',
      display_name: '王國維',
      title: '旅指揮官（唯讀督導）',
      role: 'member',
      is_active: true,
      all_units: true,
      allowed_unit_ids: [],
      can_view_manning: true,
      can_edit_manning: false,
      can_view_personnel: true,
      can_edit_personnel: false,
      can_view_equipment: true,
      can_edit_equipment: false,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '全區唯讀',
    summary: '可查閱全單位編現、現員狀態與裝備現況，所有資料鎖定為唯讀',
  },
];

export function createInitialDemoStore(): DemoStore {
  const ts = new Date().toISOString();
  const units: Unit[] = [
    {
      id: UNIT_IDS.hq,
      code: 'HQ',
      name: '旅部連',
      parent_id: null,
      description: '指揮、通資與幕僚支援單位',
      sort_order: 1,
      created_at: ts,
      updated_at: ts,
    },
    {
      id: UNIT_IDS.tk1,
      code: 'TK1',
      name: '戰車第一連',
      parent_id: UNIT_IDS.hq,
      description: '主力裝甲突擊單位',
      sort_order: 2,
      created_at: ts,
      updated_at: ts,
    },
    {
      id: UNIT_IDS.ifv1,
      code: 'IFV1',
      name: '機步第一營',
      parent_id: UNIT_IDS.hq,
      description: '機械化步兵機動打擊單位',
      sort_order: 3,
      created_at: ts,
      updated_at: ts,
    },
    {
      id: UNIT_IDS.art1,
      code: 'ART1',
      name: '砲兵第一連',
      parent_id: UNIT_IDS.hq,
      description: '遠程火力支援與壓制單位',
      sort_order: 4,
      created_at: ts,
      updated_at: ts,
    },
  ];

  const manning: UnitManning[] = [
    { unit_id: UNIT_IDS.hq, authorized_count: 120, current_count: 112, notes: '正常值勤', updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id, updated_at: ts },
    { unit_id: UNIT_IDS.tk1, authorized_count: 105, current_count: 94, notes: '2員受訓、9員待補', updated_by: DEMO_ACCOUNT_PRESETS[1].profile.id, updated_at: ts },
    { unit_id: UNIT_IDS.ifv1, authorized_count: 360, current_count: 318, notes: '第二連近期補充新兵12員', updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id, updated_at: ts },
    { unit_id: UNIT_IDS.art1, authorized_count: 140, current_count: 126, notes: '砲班編制齊全', updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id, updated_at: ts },
  ];

  const personnel: PersonnelStatus[] = [
    { unit_id: UNIT_IDS.hq, alive_count: 110, minor_injury_count: 2, severe_injury_count: 0, deceased_count: 0, missing_count: 0, notes: '2員輕微扭傷休養中', updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id, updated_at: ts },
    { unit_id: UNIT_IDS.tk1, alive_count: 88, minor_injury_count: 4, severe_injury_count: 1, deceased_count: 0, missing_count: 1, notes: '1員後送觀察、1員失聯協尋中', updated_by: DEMO_ACCOUNT_PRESETS[1].profile.id, updated_at: ts },
    { unit_id: UNIT_IDS.ifv1, alive_count: 305, minor_injury_count: 9, severe_injury_count: 3, deceased_count: 1, missing_count: 0, notes: '醫療班持續回報傷患狀況', updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id, updated_at: ts },
    { unit_id: UNIT_IDS.art1, alive_count: 122, minor_injury_count: 3, severe_injury_count: 1, deceased_count: 0, missing_count: 0, notes: '人員狀態穩定', updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id, updated_at: ts },
  ];

  const equipment: EquipmentStatus[] = [
    // HQ
    { id: 'eq-hq-1', unit_id: UNIT_IDS.hq, category: 'tank', total_count: 0, operational_count: 0, notes: '無編配', updated_by: null, updated_at: ts },
    { id: 'eq-hq-2', unit_id: UNIT_IDS.hq, category: 'armored_vehicle', total_count: 4, operational_count: 4, notes: '指揮甲車全數妥善', updated_by: null, updated_at: ts },
    { id: 'eq-hq-3', unit_id: UNIT_IDS.hq, category: 'artillery', total_count: 0, operational_count: 0, notes: '無編配', updated_by: null, updated_at: ts },
    { id: 'eq-hq-4', unit_id: UNIT_IDS.hq, category: 'wheeled_vehicle', total_count: 18, operational_count: 17, notes: '1輛二級保養中', updated_by: null, updated_at: ts },
    // TK1
    { id: 'eq-tk1-1', unit_id: UNIT_IDS.tk1, category: 'tank', total_count: 14, operational_count: 12, notes: '2輛履帶與射控檢修中', updated_by: null, updated_at: ts },
    { id: 'eq-tk1-2', unit_id: UNIT_IDS.tk1, category: 'armored_vehicle', total_count: 4, operational_count: 4, notes: '救濟與指揮裝甲車正常', updated_by: null, updated_at: ts },
    { id: 'eq-tk1-3', unit_id: UNIT_IDS.tk1, category: 'artillery', total_count: 0, operational_count: 0, notes: '無編配', updated_by: null, updated_at: ts },
    { id: 'eq-tk1-4', unit_id: UNIT_IDS.tk1, category: 'wheeled_vehicle', total_count: 10, operational_count: 9, notes: '1輛待料', updated_by: null, updated_at: ts },
    // IFV1
    { id: 'eq-ifv1-1', unit_id: UNIT_IDS.ifv1, category: 'tank', total_count: 0, operational_count: 0, notes: '無編配', updated_by: null, updated_at: ts },
    { id: 'eq-ifv1-2', unit_id: UNIT_IDS.ifv1, category: 'armored_vehicle', total_count: 36, operational_count: 31, notes: '5輛實施定期保修', updated_by: null, updated_at: ts },
    { id: 'eq-ifv1-3', unit_id: UNIT_IDS.ifv1, category: 'artillery', total_count: 6, operational_count: 5, notes: '迫砲甲車1輛校準中', updated_by: null, updated_at: ts },
    { id: 'eq-ifv1-4', unit_id: UNIT_IDS.ifv1, category: 'wheeled_vehicle', total_count: 28, operational_count: 25, notes: '3輛輪胎與煞車系統檢修', updated_by: null, updated_at: ts },
    // ART1
    { id: 'eq-art1-1', unit_id: UNIT_IDS.art1, category: 'tank', total_count: 0, operational_count: 0, notes: '無編配', updated_by: null, updated_at: ts },
    { id: 'eq-art1-2', unit_id: UNIT_IDS.art1, category: 'armored_vehicle', total_count: 6, operational_count: 5, notes: '彈藥補給車1輛維修中', updated_by: null, updated_at: ts },
    { id: 'eq-art1-3', unit_id: UNIT_IDS.art1, category: 'artillery', total_count: 12, operational_count: 11, notes: '自走砲1門油壓檢修', updated_by: null, updated_at: ts },
    { id: 'eq-art1-4', unit_id: UNIT_IDS.art1, category: 'wheeled_vehicle', total_count: 16, operational_count: 14, notes: '2輛例行保養', updated_by: null, updated_at: ts },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'log-1',
      actor_id: DEMO_ACCOUNT_PRESETS[0].profile.id,
      actor_name: '陳志豪',
      module: 'equipment',
      action: '更新裝備妥善',
      unit_id: UNIT_IDS.tk1,
      unit_name: '戰車第一連',
      summary: '戰車：現有 14 輛、妥善 12 輛（妥善率 85.7%）',
      created_at: ts,
    },
    {
      id: 'log-2',
      actor_id: DEMO_ACCOUNT_PRESETS[1].profile.id,
      actor_name: '林佳穎',
      module: 'personnel',
      action: '更新現員狀態',
      unit_id: UNIT_IDS.tk1,
      unit_name: '戰車第一連',
      summary: '存活 88 / 輕傷 4 / 重傷 1 / 死亡 0 / 失蹤 1',
      created_at: ts,
    },
  ];

  return {
    units,
    manning,
    personnel,
    equipment,
    users: DEMO_ACCOUNT_PRESETS.map((p) => ({ ...p.profile })),
    auditLogs,
  };
}
