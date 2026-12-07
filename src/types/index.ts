export type UserRole = 'admin' | 'member';

export type UnitLevel = 'brigade' | 'battalion' | 'company' | 'platoon';

export type PersonnelState =
  | 'alive'
  | 'minor_injury'
  | 'severe_injury'
  | 'deceased'
  | 'missing';

export const PERSONNEL_STATES: {
  key: PersonnelState;
  label: string;
  shortLabel: string;
  badgeClass: string;
  textClass: string;
  dotClass: string;
}[] = [
  {
    key: 'alive',
    label: '存活',
    shortLabel: '存',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    textClass: 'text-emerald-400',
    dotClass: 'bg-emerald-400',
  },
  {
    key: 'minor_injury',
    label: '輕傷',
    shortLabel: '輕',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    textClass: 'text-amber-300',
    dotClass: 'bg-amber-400',
  },
  {
    key: 'severe_injury',
    label: '重傷',
    shortLabel: '重',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    textClass: 'text-orange-400',
    dotClass: 'bg-orange-400',
  },
  {
    key: 'deceased',
    label: '死亡',
    shortLabel: '亡',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    textClass: 'text-rose-400',
    dotClass: 'bg-rose-500',
  },
  {
    key: 'missing',
    label: '失蹤',
    shortLabel: '失',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    textClass: 'text-purple-300',
    dotClass: 'bg-purple-400',
  },
];

export const BLOOD_TYPES = [
  'A+',
  'A-',
  'B+',
  'B-',
  'O+',
  'O-',
  'AB+',
  'AB-',
  '未知',
] as const;

export const COMMON_RANKS = [
  '上校',
  '中校',
  '少校',
  '上尉',
  '中尉',
  '少尉',
  '一等士官長',
  '二等士官長',
  '三等士官長',
  '上士',
  '中士',
  '下士',
  '上等兵',
  '一等兵',
  '二等兵',
] as const;

export type EquipmentCategory =
  | 'tank'
  | 'armored_vehicle'
  | 'artillery'
  | 'wheeled_vehicle'
  | 'uav';

export const EQUIPMENT_CATEGORIES: {
  key: EquipmentCategory;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'tank', label: '戰車', shortLabel: '戰車' },
  { key: 'armored_vehicle', label: '甲車', shortLabel: '甲車' },
  { key: 'artillery', label: '砲車', shortLabel: '砲車' },
  { key: 'wheeled_vehicle', label: '輪車', shortLabel: '輪車' },
  { key: 'uav', label: '無人機', shortLabel: '無人機' },
];

export type ModuleKey = 'manning' | 'personnel' | 'equipment' | 'roster';

export type NavTab =
  | 'overview'
  | 'roster'
  | 'manning'
  | 'personnel'
  | 'equipment'
  | 'admin_users'
  | 'admin_units'
  | 'audit_logs';

export interface Unit {
  id: string;
  code: string;
  name: string;
  level?: UnitLevel;
  parent_id: string | null;
  description: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  title: string;
  role: UserRole;
  is_active: boolean;
  all_units: boolean;
  allowed_unit_ids: string[];
  can_view_manning: boolean;
  can_edit_manning: boolean;
  can_view_personnel: boolean;
  can_edit_personnel: boolean;
  can_view_equipment: boolean;
  can_edit_equipment: boolean;
  can_view_roster: boolean;
  can_edit_roster: boolean;
  can_manage_units: boolean;
  can_manage_users: boolean;
  created_at: string;
  updated_at: string;
}

export interface UnitManning {
  unit_id: string;
  authorized_count: number;
  current_count: number;
  notes: string;
  updated_by: string | null;
  updated_at: string;
}

export interface PersonnelStatus {
  unit_id: string;
  alive_count: number;
  minor_injury_count: number;
  severe_injury_count: number;
  deceased_count: number;
  missing_count: number;
  notes: string;
  updated_by: string | null;
  updated_at: string;
}

export interface EquipmentStatus {
  id: string;
  unit_id: string;
  category: EquipmentCategory;
  total_count: number;
  operational_count: number;
  notes: string;
  updated_by: string | null;
  updated_at: string;
}

/** 單位個人名冊（含基本個資、即時狀態與地圖座標定位） */
export interface RosterMember {
  id: string;
  unit_id: string;
  rank: string;
  duty_title: string;
  full_name: string;
  mos_specialty: string;
  blood_type: string;
  birth_date: string; // YYYY-MM-DD 或空字串
  service_no: string;
  emergency_contact: string;
  status: PersonnelState;
  status_changed_at: string;
  location_name: string;
  latitude: number | null;
  longitude: number | null;
  mgrs: string;
  status_notes: string;
  extra_data?: Record<string, string>;
  updated_by: string | null;
  updated_at: string;
  created_at: string;
}

/** 個人狀態異動歷程（紀錄每次狀態、時間、座標地點與附記） */
export interface PersonnelStatusEvent {
  id: string;
  roster_id: string;
  unit_id: string;
  person_name: string;
  previous_status: PersonnelState;
  new_status: PersonnelState;
  event_time: string;
  location_name: string;
  latitude: number | null;
  longitude: number | null;
  mgrs: string;
  notes: string;
  recorded_by: string | null;
  recorded_by_name: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_name: string;
  module: string;
  action: string;
  unit_id: string | null;
  unit_name: string;
  summary: string;
  created_at: string;
}

export interface DashboardBundle {
  units: Unit[];
  manning: UnitManning[];
  personnel: PersonnelStatus[];
  equipment: EquipmentStatus[];
  roster: RosterMember[];
  statusEvents: PersonnelStatusEvent[];
}

export interface DemoAccountPreset {
  profile: UserProfile;
  password: string;
  badge: string;
  summary: string;
}
