export type UserRole = 'admin' | 'member';

export type EquipmentCategory =
  | 'tank'
  | 'armored_vehicle'
  | 'artillery'
  | 'wheeled_vehicle';

export const EQUIPMENT_CATEGORIES: {
  key: EquipmentCategory;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'tank', label: '戰車', shortLabel: '戰車' },
  { key: 'armored_vehicle', label: '甲車', shortLabel: '甲車' },
  { key: 'artillery', label: '砲車', shortLabel: '砲車' },
  { key: 'wheeled_vehicle', label: '輪車', shortLabel: '輪車' },
];

export type ModuleKey = 'manning' | 'personnel' | 'equipment';

export type NavTab =
  | 'overview'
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
}

export interface DemoAccountPreset {
  profile: UserProfile;
  password: string;
  badge: string;
  summary: string;
}
