export type UserRole = 'admin' | 'member';

export type UnitLevel = 'brigade' | 'battalion' | 'company' | 'platoon';

export type PersonnelState =
  | 'alive'
  | 'minor_injury'
  | 'severe_injury'
  | 'deceased'
  | 'missing'
  | 'captured';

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
  {
    key: 'captured',
    label: '被俘',
    shortLabel: '俘',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    textClass: 'text-indigo-300',
    dotClass: 'bg-indigo-400',
  },
];

export type LossCategory = 'combat' | 'non_combat' | 'admin';

export const LOSS_CATEGORIES: {
  key: LossCategory;
  label: string;
  desc: string;
}[] = [
  { key: 'combat', label: '作戰損耗', desc: '因敵軍武器直接或間接攻擊所致傷亡、失蹤、被俘' },
  { key: 'non_combat', label: '非作戰損耗', desc: '車禍、構工、搬運、爆破等非直接戰鬥之意外損耗' },
  { key: 'admin', label: '行政損耗', desc: '傷病後送、調職、離職、逃亡、輪調或移送法辦等' },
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

export type ModuleKey = 'manning' | 'personnel' | 'equipment' | 'roster' | 'mortuary' | 's1_ops';

export type NavTab =
  | 'overview'
  | 'medic_triage'
  | 's1_ops'
  | 'roster'
  | 'mortuary'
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
  can_view_mortuary?: boolean;
  can_edit_mortuary?: boolean;
  can_view_s1_ops?: boolean;
  can_edit_s1_ops?: boolean;
  is_civil_carrier?: boolean;
  is_medic?: boolean;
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
  captured_count?: number;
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
  loss_category?: LossCategory;
  is_key_personnel?: boolean;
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
  loss_category?: LossCategory;
  is_key_personnel?: boolean;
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

export type MortuaryStage =
  | 'frontline'
  | 'handover_point'
  | 'in_transit'
  | 'civil_received'
  | 'unrecovered'
  | 'temp_burial'
  | 'closed';

export const MORTUARY_STAGES: {
  key: MortuaryStage;
  label: string;
  shortLabel: string;
  badgeClass: string;
  desc: string;
}[] = [
  {
    key: 'frontline',
    label: '第一段：前線初處',
    shortLabel: '前線初處',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    desc: '排／連／營執行名牌確認、拍照定位、裝袋與遺物封存（20%）',
  },
  {
    key: 'handover_point',
    label: '第二段：旅交接點待離場',
    shortLabel: '交接點待運',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    desc: '旅支援區交接點核對名冊、防疫消毒並待冷鏈車前推（目標24h內）',
  },
  {
    key: 'in_transit',
    label: '冷鏈後送運送中',
    shortLabel: '冷鏈後送中',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    desc: '徵用民間獨立發電冷凍車承運後送至指定甲類／乙-1類園區',
  },
  {
    key: 'civil_received',
    label: '第三段：縣市民政已接管',
    shortLabel: '民政已接管',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    desc: '三方點交簽收完畢，已由地方殯儀館／備援冷庫冰存接管',
  },
  {
    key: 'unrecovered',
    label: '例外：火線未帶離（列管座標）',
    shortLabel: '未帶離列管',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    desc: '火線危急無法帶離，嚴禁就地土葬，已列管精確座標待搜尋',
  },
  {
    key: 'temp_burial',
    label: '例外：孤立緊急臨時埋葬',
    shortLabel: '緊急臨時埋葬',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    desc: '孤立逾48h且經旅長核定執行臨時埋葬，已登錄精確墓位座標',
  },
  {
    key: 'closed',
    label: '第四段：戰後起掘與撫卹結案',
    shortLabel: '撫卹結案',
    badgeClass: 'bg-slate-700/60 text-slate-300 border-slate-600',
    desc: '完成三方名冊覆核、遺物發還家屬、撫卹核定與協勤心輔',
  },
];

export type FacilityTier = 'A' | 'B1' | 'B2' | 'NONE';

export const FACILITY_TIERS: {
  key: FacilityTier;
  label: string;
  shortLabel: string;
  badgeClass: string;
  allowDropoff: boolean;
}[] = [
  {
    key: 'A',
    label: '甲類（公立・具備火化場與冰櫃）',
    shortLabel: '甲類・火化＋冰存',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    allowDropoff: true,
  },
  {
    key: 'B1',
    label: '乙-1 類（無火化場・具備遺體冰存機能）',
    shortLabel: '乙-1類・具冰存',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    allowDropoff: true,
  },
  {
    key: 'B2',
    label: '乙-2 類（僅納骨塔／公墓・嚴禁冷凍車誤送）',
    shortLabel: '乙-2類・僅納骨禁送',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    allowDropoff: false,
  },
  {
    key: 'NONE',
    label: '無公立殯儀館（須採三軸分流後送）',
    shortLabel: '無公立館・須分流',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    allowDropoff: false,
  },
];

export interface MortuaryBelongings {
  cash_twd: string;
  cash_other: string;
  has_military_id: boolean;
  has_national_id: boolean;
  has_health_card: boolean;
  bank_card_count: number;
  phone_desc: string;
  watch_desc: string;
  personal_items: string;
  no_belongings: boolean;
}

export interface MortuaryCase {
  id: string;
  case_no: string;
  roster_id: string | null;
  unit_id: string;
  person_name: string;
  rank: string;
  duty_title: string;
  service_no: string;
  blood_type: string;
  death_time: string;
  death_location: string;
  death_lat: number | null;
  death_lng: number | null;
  death_mgrs: string;
  stage: MortuaryStage;
  // 第一段：前線初處
  roster_verified: boolean;
  unidentified_code: string;
  dogtag_left_on_body: boolean;
  dogtag_attached_form: boolean;
  photo_recorded: boolean;
  photo_ref: string;
  photo_data_url?: string | null;
  body_condition: 'intact' | 'partial';
  body_condition_notes: string;
  medic_confirmed: boolean;
  medic_name: string;
  belongings_bag_no: string;
  belongings_tag_matched: boolean;
  belongings_data: MortuaryBelongings;
  // 例外：孤立緊急臨時埋葬
  burial_approved_by: string;
  burial_approved_at: string | null;
  burial_lat: number | null;
  burial_lng: number | null;
  burial_mgrs: string;
  burial_map_notes: string;
  // 第二段：旅交接點與冷鏈載具
  handover_point_id: string | null;
  handover_point_label: string;
  handover_time: string | null;
  body_bag_sealed: boolean;
  external_tag_secured: boolean;
  external_disinfected: boolean;
  carrier_plate: string;
  carrier_driver: string;
  carrier_phone: string;
  cabin_temp_c: number | null;
  generator_ok: boolean;
  no_food_med_mixing: boolean;
  destination_facility_id: string | null;
  destination_facility_name: string;
  // 第三段：三方點交簽收
  handover_officer_unit: string;
  handover_officer_name: string;
  handover_signed_at: string | null;
  carrier_unit_name: string;
  carrier_signer_name: string;
  carrier_signed_at: string | null;
  receiver_org_name: string;
  receiver_signer_name: string;
  receiver_signed_at: string | null;
  // 第四段：戰後結案與心輔
  exhumation_completed: boolean;
  belongings_returned: boolean;
  pension_settled: boolean;
  counseling_needed: boolean;
  counseling_notes: string;
  notes: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface MortuaryFacility {
  id: string;
  code: string;
  name: string;
  axis: string;
  district: string;
  tier: FacilityTier;
  has_crematorium: boolean;
  has_cold_storage: boolean;
  freezer_capacity: number;
  freezer_occupied: number;
  cremator_count: number;
  address: string;
  phone: string;
  allow_cold_chain_dropoff: boolean;
  notes: string;
  sort_order: number;
}

export interface MortuaryColdChainAsset {
  id: string;
  axis: string;
  district: string;
  vendor_name: string;
  asset_type: 'cold_storage_fleet' | 'fixed_cold_storage' | 'mobile_fleet' | 'mega_backup';
  temp_range: string;
  has_independent_generator: boolean;
  truck_count: number;
  pallet_capacity: number;
  address: string;
  phone: string;
  surveyed: boolean;
  survey_notes: string;
  notes: string;
}

export interface MortuaryHandoverPoint {
  id: string;
  code: string;
  name: string;
  axis: string;
  location_desc: string;
  latitude: number | null;
  longitude: number | null;
  mgrs: string;
  sight_isolated: boolean;
  one_way_lane: boolean;
  status: 'planned' | 'active' | 'relocated';
  notes: string;
}

export interface MortuaryContact {
  id: string;
  org_name: string;
  role_desc: string;
  city: string;
  address: string;
  phone: string;
  notes: string;
}

// ============================================================================
// 人事官作業模組（戰鬥人員日報表、附件八兵員判斷申請表、附件九人員申請回覆表）
// 依據：陸軍人事教範（民國113年12月25日頒行）第六章、附件二、附件七、附件八、附件九
// ============================================================================

export type S1DocStatus = 'draft' | 'submitted' | 'reviewed';

export interface DailyCombatUnitRow {
  unit_id: string;
  unit_code: string;
  unit_name: string;
  authorized_officers: number;
  authorized_ncos: number;
  authorized_enlisted: number;
  current_officers: number;
  current_ncos: number;
  current_enlisted: number;
  // 本期增加兵力
  gain_replacement: number;
  gain_returned: number;
  // 作戰損耗（陣亡／重傷／輕傷／失蹤／被俘／被拘留）
  combat_kia: number;
  combat_wia_severe: number;
  combat_wia_minor: number;
  combat_mia: number;
  combat_pow: number;
  combat_detained: number;
  // 非作戰損耗與行政損耗
  non_combat_loss: number;
  admin_loss: number;
}

export interface DailyCombatKeyCasualty {
  roster_id?: string;
  unit_name: string;
  rank: string;
  duty_title: string;
  person_name: string;
  status: PersonnelState;
  loss_category: LossCategory;
  notes: string;
}

export interface DailyCombatReport {
  id: string;
  report_no: string;
  unit_id: string;
  unit_name: string;
  classification: string;
  recipient: string;
  sender: string;
  doc_number: string;
  station_location: string;
  period_start: string; // 前一日 18:00 ISO
  period_end: string;   // 當日 18:00 ISO
  rows: DailyCombatUnitRow[];
  key_casualties: DailyCombatKeyCasualty[];
  summary_notes: string;
  status: S1DocStatus;
  prepared_by_name: string;
  reviewed_by_name: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export const ANNEX8_BRANCHES = [
  '步兵',
  '裝甲',
  '砲兵',
  '工兵',
  '通資電',
  '運輸',
  '政戰',
  '憲兵',
  '測量',
  '化學',
  '軍法',
  '行政',
  '財務',
  '經理',
  '軍醫',
  '兵工',
] as const;

export const ANNEX8_RANKS = [
  '上校',
  '中校',
  '少校',
  '上尉',
  '中尉',
  '少尉',
  '士官長',
  '上士',
  '中士',
  '下士',
  '士兵',
] as const;

export type ReplacementRequestType = 'estimate' | 'replenishment' | 'emergency';
export type ReplacementMode = 'individual' | 'unit';

export interface ReplacementLineItem {
  id: string;
  duty_title: string;
  mos_code: string;
  req_officers: number;
  req_ncos: number;
  req_enlisted: number;
  reason: string;
  desired_time: string;
  desired_location: string;
  notes: string;
  // 核轉單位處理情形（回覆欄）
  alloc_officers: number;
  alloc_ncos: number;
  alloc_enlisted: number;
  pending_officers: number;
  pending_ncos: number;
  pending_enlisted: number;
  reply_notes: string;
}

export interface ReplacementRequest {
  id: string;
  request_no: string;
  unit_id: string;
  unit_name: string;
  request_type: ReplacementRequestType;
  replacement_mode: ReplacementMode;
  classification: string;
  // 申請端表頭
  recipient: string;
  sender: string;
  doc_number: string;
  station_location: string;
  request_time: string;
  copy_to: string;
  // 核轉／回覆端表頭
  review_recipient: string;
  reviewer_unit: string;
  review_doc_number: string;
  review_station: string;
  review_time: string | null;
  review_opinion: string;
  // 附件八：兵科 × 階級矩陣（key = `${rank}__${branch}` -> number）
  annex8_matrix: Record<string, number>;
  annex8_notes: string;
  // 附件九：職稱／專長明細與核覆
  annex9_items: ReplacementLineItem[];
  status: S1DocStatus;
  prepared_by_name: string;
  reviewed_by_name: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// 模組 7：戰時人事勤務擴充（陸軍人事教範 第七、八、十四章與附件四、六）
// ============================================================================

/** 戰場散兵類別（教範 07007） */
export type StragglerCategory =
  | 'lost_direction'
  | 'wounded_straggler'
  | 'mental_distress'
  | 'awol_desertion';

export type StragglerStage =
  | 'collected'
  | 'verified'
  | 'in_transit'
  | 'returned'
  | 'referred_medical'
  | 'referred_prosecutor';

export interface StragglerCase {
  id: string;
  case_no: string;
  roster_id: string | null;
  unit_id: string | null;
  unit_name: string;
  rank: string;
  person_name: string;
  service_no: string;
  category: StragglerCategory;
  stage: StragglerStage;
  collection_point: string;
  found_time: string;
  found_location: string;
  mgrs: string;
  temp_pass_no: string;
  handling_action: string;
  returned_at: string | null;
  escort_officer: string;
  notes: string;
  recorded_by_name: string;
  created_at: string;
  updated_at: string;
}

/** 戰俘等級（教範 08009） */
export type PowGrade = 'A' | 'B' | 'C' | 'D' | 'E';
export type PowStage = 'company' | 'battalion' | 'brigade_holding' | 'evacuated_to_camp';
export type PowEvacMethod = 'vehicle' | 'foot' | 'rail' | 'ship' | 'air';

export interface PowRecord {
  id: string;
  pow_no: string;
  capturing_unit_id: string | null;
  capturing_unit_name: string;
  captured_at: string;
  capture_location: string;
  mgrs: string;
  pow_grade: PowGrade;
  is_female: boolean;
  is_aircrew: boolean;
  enemy_unit: string;
  enemy_rank_name: string;
  health_status: 'intact' | 'minor' | 'severe';
  disarmed: boolean;
  searched: boolean;
  isolated: boolean;
  briefly_interrogated: boolean;
  confiscated_items: string;
  stage: PowStage;
  evac_method: PowEvacMethod;
  escort_unit: string;
  holding_facility: string;
  evacuated_at: string | null;
  mp_signer_name: string;
  notes: string;
  recorded_by_name: string;
  created_at: string;
  updated_at: string;
}

/** 被難（被俘）歸來人員（教範 08011–08012） */
export type ReturneeType = 'self_returned' | 'escaped_pow' | 'rescued' | 'released';
export type ReturneeStage = 'received' | 'debriefing' | 'reintegrated';

export interface ReturneeCase {
  id: string;
  case_no: string;
  roster_id: string | null;
  unit_id: string | null;
  unit_name: string;
  rank: string;
  person_name: string;
  service_no: string;
  return_type: ReturneeType;
  returned_at: string;
  return_location: string;
  stage: ReturneeStage;
  medical_checked: boolean;
  intel_debriefed: boolean;
  security_cleared: boolean;
  psych_counseled: boolean;
  reassigned_unit: string;
  approved_by_name: string;
  approved_at: string | null;
  notes: string;
  recorded_by_name: string;
  created_at: string;
  updated_at: string;
}

/** 聯兵旅人事判斷（附件四）與人事計畫（附件六） */
export type BrigadeS1DocKind = 'estimate' | 'plan';

export interface BrigadeS1PlanPayload {
  // 附件四：人事判斷
  strength_summary?: string;
  replacement_situation?: string;
  discipline_situation?: string;
  special_personnel_situation?: string;
  mortuary_situation?: string;
  special_factors?: string;
  coa_a_name?: string;
  coa_a_loss?: string;
  coa_a_repl?: string;
  coa_b_name?: string;
  coa_b_loss?: string;
  coa_b_repl?: string;
  coa_c_name?: string;
  coa_c_loss?: string;
  coa_c_repl?: string;
  recommended_coa?: string;
  // 附件六：人事計畫
  assumptions?: string;
  purpose_and_means?: string;
  facilities_deployment?: string;
  priority_unit?: string;
  exec_strength?: string;
  exec_replacement?: string;
  exec_discipline?: string;
  exec_special_personnel?: string;
  exec_mortuary?: string;
  exec_personnel_services?: string;
  ccir?: string;
  risk_control?: string;
}

export interface BrigadeS1Plan {
  id: string;
  doc_no: string;
  doc_kind: BrigadeS1DocKind;
  unit_id: string | null;
  unit_name: string;
  title: string;
  classification: string;
  location: string;
  doc_time: string;
  mission_text: string;
  payload: BrigadeS1PlanPayload;
  status: S1DocStatus;
  prepared_by_name: string;
  reviewed_by_name: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

/** 留守業務：家屬通知紀錄與軍保／團保／撫卹核發時程提醒（教範 第十一章第六節） */
export type RearIncidentType = 'deceased' | 'severe_injury' | 'missing' | 'captured';
export type BenefitStage = 'pending' | 'submitted' | 'approved' | 'paid';
export type FamilyNotifyChannel = 'phone' | 'in_person' | 'reserve_office' | 'written';

export interface FamilyNotificationLog {
  id: string;
  notified_at: string;
  channel: FamilyNotifyChannel;
  contact_person: string;
  officer_name: string;
  outcome: 'reached' | 'no_answer' | 'visited';
  summary: string;
}

export interface RearAffairsCase {
  id: string;
  case_no: string;
  roster_id: string | null;
  unit_id: string | null;
  unit_name: string;
  rank: string;
  person_name: string;
  service_no: string;
  incident_type: RearIncidentType;
  incident_date: string;
  family_contact_name: string;
  family_contact_relation: string;
  family_contact_phone: string;
  family_notified: boolean;
  first_notified_at: string | null;
  notification_logs: FamilyNotificationLog[];
  reserve_office_name: string;
  mil_insurance_status: BenefitStage;
  mil_insurance_due: string | null; // YYYY-MM-DD
  mil_insurance_paid_at: string | null;
  group_insurance_status: BenefitStage;
  group_insurance_due: string | null;
  group_insurance_paid_at: string | null;
  pension_status: BenefitStage;
  pension_due: string | null;
  pension_paid_at: string | null;
  salary_allotment_done: boolean;
  belongings_returned: boolean;
  shrine_or_cemetery_note: string;
  notes: string;
  recorded_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface DashboardBundle {
  units: Unit[];
  manning: UnitManning[];
  personnel: PersonnelStatus[];
  equipment: EquipmentStatus[];
  roster: RosterMember[];
  statusEvents: PersonnelStatusEvent[];
  mortuaryCases: MortuaryCase[];
  mortuaryFacilities: MortuaryFacility[];
  mortuaryColdChain: MortuaryColdChainAsset[];
  mortuaryHandoverPoints: MortuaryHandoverPoint[];
  mortuaryContacts: MortuaryContact[];
  dailyCombatReports: DailyCombatReport[];
  replacementRequests: ReplacementRequest[];
  stragglerCases: StragglerCase[];
  powRecords: PowRecord[];
  returneeCases: ReturneeCase[];
  brigadeS1Plans: BrigadeS1Plan[];
  rearAffairsCases: RearAffairsCase[];
}

export interface DemoAccountPreset {
  profile: UserProfile;
  password: string;
  badge: string;
  summary: string;
}
