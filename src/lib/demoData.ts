import {
  EQUIPMENT_CATEGORIES,
  type AuditLog,
  type DailyCombatReport,
  type DemoAccountPreset,
  type EquipmentStatus,
  type MortuaryCase,
  type MortuaryColdChainAsset,
  type MortuaryContact,
  type MortuaryFacility,
  type MortuaryHandoverPoint,
  type PersonnelStatus,
  type PersonnelStatusEvent,
  type ReplacementRequest,
  type RosterMember,
  type Unit,
  type UnitLevel,
  type UnitManning,
  type UserProfile,
} from '../types';

export interface DemoStore {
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
  users: UserProfile[];
  auditLogs: AuditLog[];
}

const nowIso = new Date().toISOString();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600 * 1000).toISOString();

// 固定範例單位 ID，供階層展示帳號與名冊關聯使用
export const DEMO_UNIT_IDS = {
  BDE: '20000000-0000-4000-8000-000000000001',
  BDE_HQ: '20000000-0000-4000-8000-000000000010',
  BDE_SIG: '20000000-0000-4000-8000-000000000011',
  BDE_MNT: '20000000-0000-4000-8000-000000000012',
  BDE_ENG: '20000000-0000-4000-8000-000000000013',
  BDE_UAV: '20000000-0000-4000-8000-000000000014',

  CAB1: '20000000-0000-4000-8000-000000000100',
  CAB1_SPT: '20000000-0000-4000-8000-000000000101',
  CAB1_WPNS: '20000000-0000-4000-8000-000000000102',
  CAB1_RECON: '20000000-0000-4000-8000-000000000103',
  CAB1_UAV: '20000000-0000-4000-8000-000000000104',
  CAB1_SNP: '20000000-0000-4000-8000-000000000105',
  CAB1_MTR: '20000000-0000-4000-8000-000000000106',
  CAB1_TK1: '20000000-0000-4000-8000-000000000107',
  CAB1_TK2: '20000000-0000-4000-8000-000000000108',
  CAB1_MECH: '20000000-0000-4000-8000-000000000109',

  CAB2: '20000000-0000-4000-8000-000000000200',
  CAB2_SPT: '20000000-0000-4000-8000-000000000201',
  CAB2_WPNS: '20000000-0000-4000-8000-000000000202',
  CAB2_RECON: '20000000-0000-4000-8000-000000000203',
  CAB2_UAV: '20000000-0000-4000-8000-000000000204',
  CAB2_SNP: '20000000-0000-4000-8000-000000000205',
  CAB2_MTR: '20000000-0000-4000-8000-000000000206',
  CAB2_TK1: '20000000-0000-4000-8000-000000000207',
  CAB2_TK2: '20000000-0000-4000-8000-000000000208',
  CAB2_MECH: '20000000-0000-4000-8000-000000000209',

  CAB3: '20000000-0000-4000-8000-000000000300',
  CAB3_SPT: '20000000-0000-4000-8000-000000000301',
  CAB3_WPNS: '20000000-0000-4000-8000-000000000302',
  CAB3_RECON: '20000000-0000-4000-8000-000000000303',
  CAB3_UAV: '20000000-0000-4000-8000-000000000304',
  CAB3_SNP: '20000000-0000-4000-8000-000000000305',
  CAB3_MTR: '20000000-0000-4000-8000-000000000306',
  CAB3_TK1: '20000000-0000-4000-8000-000000000307',
  CAB3_TK2: '20000000-0000-4000-8000-000000000308',
  CAB3_MECH: '20000000-0000-4000-8000-000000000309',

  ARTB: '20000000-0000-4000-8000-000000000400',
  ARTB_HQ: '20000000-0000-4000-8000-000000000401',
  ARTB_B1: '20000000-0000-4000-8000-000000000402',
  ARTB_B2: '20000000-0000-4000-8000-000000000403',
  ARTB_B3: '20000000-0000-4000-8000-000000000404',
};

export const DEMO_ACCOUNT_PRESETS: DemoAccountPreset[] = [
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000001',
      email: 'admin@sim-bde.local',
      display_name: '陳志豪',
      title: '旅部系統管理員／作戰管制官',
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
      can_view_roster: true,
      can_edit_roster: true,
      can_view_mortuary: true,
      can_edit_mortuary: true,
      can_view_s1_ops: true,
      can_edit_s1_ops: true,
      can_manage_units: true,
      can_manage_users: true,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '旅級最高權限',
    summary: '可管理全旅 41 個四層級單位、全旅名冊、狀態標記與後台權限',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000002',
      email: 'cab1-s1@sim-bde.local',
      display_name: '林佳穎',
      title: '聯兵一營 人事官（營參一）',
      role: 'member',
      is_active: true,
      all_units: false,
      allowed_unit_ids: [DEMO_UNIT_IDS.CAB1],
      can_view_manning: true,
      can_edit_manning: true,
      can_view_personnel: true,
      can_edit_personnel: true,
      can_view_equipment: true,
      can_edit_equipment: false,
      can_view_roster: true,
      can_edit_roster: true,
      can_view_s1_ops: true,
      can_edit_s1_ops: true,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '營級階層授權',
    summary: '授權「聯兵一營」，自動向下檢視與管理一營全體連／火力連四組排之名冊與狀態',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000003',
      email: 'tk1-s1@sim-bde.local',
      display_name: '周柏宇',
      title: '聯兵一營 戰車一連 連長',
      role: 'member',
      is_active: true,
      all_units: false,
      allowed_unit_ids: [DEMO_UNIT_IDS.CAB1_TK1],
      can_view_manning: true,
      can_edit_manning: true,
      can_view_personnel: true,
      can_edit_personnel: true,
      can_view_equipment: true,
      can_edit_equipment: true,
      can_view_roster: true,
      can_edit_roster: true,
      can_view_s1_ops: true,
      can_edit_s1_ops: true,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '連級授權',
    summary: '僅能查看與標記「聯兵一營 戰車一連」自身名冊、現員與裝備，與他連隔離',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000004',
      email: 's4@sim-bde.local',
      display_name: '張家銘',
      title: '旅部後勤官（參四裝備專責）',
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
      can_view_roster: false,
      can_edit_roster: false,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '裝備專責',
    summary: '可管理全旅主戰裝備妥善率，無個人名冊與個資存取權限',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000005',
      email: 'carrier@sim-bde.local',
      display_name: '王大明',
      title: '民間物動冷鏈車駕駛（承運商）',
      role: 'member',
      is_active: true,
      all_units: true,
      allowed_unit_ids: [],
      can_view_manning: false,
      can_edit_manning: false,
      can_view_personnel: false,
      can_edit_personnel: false,
      can_view_equipment: false,
      can_edit_equipment: false,
      can_view_roster: false,
      can_edit_roster: false,
      can_view_mortuary: true,
      can_edit_mortuary: true,
      can_view_s1_ops: false,
      can_edit_s1_ops: false,
      is_civil_carrier: true,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '冷鏈承運（隔離視圖）',
    summary: '軍民資訊隔離帳號：僅見交接點座標、點交單號與簽收欄，隱藏部隊編制與戰力機敏',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000006',
      email: 'medic@sim-bde.local',
      display_name: '陳怡君',
      title: '衛生連 軍醫官（野戰救護站）',
      role: 'member',
      is_active: true,
      all_units: true,
      allowed_unit_ids: [],
      can_view_manning: false,
      can_edit_manning: false,
      can_view_personnel: true,
      can_edit_personnel: true,
      can_view_equipment: false,
      can_edit_equipment: false,
      can_view_roster: true,
      can_edit_roster: false,
      can_view_mortuary: true,
      can_edit_mortuary: true,
      can_view_s1_ops: false,
      can_edit_s1_ops: false,
      is_civil_carrier: false,
      is_medic: true,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '醫務檢傷與死亡判定',
    summary: '全旅人員極速檢傷（存活／輕傷／重傷／死亡），死亡判定自動寫入軍墓表與判定帳號紀錄',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000007',
      email: 'brigade-s1@sim-bde.local',
      display_name: '黃冠宇',
      title: '模擬聯兵旅 旅人事官（旅參一）',
      role: 'member',
      is_active: true,
      all_units: true,
      allowed_unit_ids: [],
      can_view_manning: true,
      can_edit_manning: true,
      can_view_personnel: true,
      can_edit_personnel: true,
      can_view_equipment: true,
      can_edit_equipment: false,
      can_view_roster: true,
      can_edit_roster: true,
      can_view_mortuary: true,
      can_edit_mortuary: true,
      can_view_s1_ops: true,
      can_edit_s1_ops: true,
      is_civil_carrier: false,
      is_medic: false,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '旅級人事官',
    summary: '全旅人事彙整、戰鬥人員日報表、兵員補充申請（附件八／九）與軍墓批次派車管制',
  },
  {
    profile: {
      id: 'aaaa1111-1111-4111-8111-000000000008',
      email: 'commander@sim-bde.local',
      display_name: '劉建國',
      title: '模擬聯兵旅 旅長（唯讀督導）',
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
      can_view_roster: true,
      can_edit_roster: false,
      can_view_mortuary: true,
      can_edit_mortuary: false,
      can_view_s1_ops: true,
      can_edit_s1_ops: false,
      is_civil_carrier: false,
      is_medic: false,
      can_manage_units: false,
      can_manage_users: false,
      created_at: nowIso,
      updated_at: nowIso,
    },
    password: 'demo',
    badge: '長官唯讀督導',
    summary: '全旅各模組唯讀督導視圖，可即時檢視戰力、日報表、補兵申請與軍墓進度',
  },
];

interface UnitSeedDef {
  id: string;
  code: string;
  name: string;
  level: UnitLevel;
  parent_id: string | null;
  description: string;
  sort_order: number;
  authorized: number;
  current: number;
  alive: number;
  minor?: number;
  severe?: number;
  deceased?: number;
  missing?: number;
  // tank T/O, armored T/O, artillery T/O, wheeled T/O, uav T/O
  eq: [number, number, number, number, number, number, number, number, number, number];
}

// 依單位屬性提供擬真的職務、階級與編制專長範本，用於補齊與現員完全對應的名冊人員
const ROLE_TEMPLATES: Record<string, { rank: string; duty: string; mos: string }[]> = {
  BDE: [
    { rank: '少校', duty: '作戰參謀官', mos: '聯合作戰計畫' },
    { rank: '上尉', duty: '情報參謀官', mos: '戰場情資研析' },
    { rank: '上尉', duty: '後勤參謀官', mos: '野戰後勤補給' },
    { rank: '上士', duty: '指揮所作業士', mos: '指管通情作業' },
    { rank: '中士', duty: '參謀文書士', mos: '幕僚作業支援' },
  ],
  HQ: [
    { rank: '上尉', duty: '副連長', mos: '指揮所勤務' },
    { rank: '上士', duty: '警衛班長', mos: '指揮所警戒' },
    { rank: '中士', duty: '通資支援士', mos: '野戰通訊架設' },
    { rank: '下士', duty: '食勤班副班長', mos: '野戰炊事補給' },
    { rank: '上等兵', duty: '警衛兵', mos: '陣地警戒守備' },
    { rank: '一等兵', duty: '駕駛兵', mos: '行政輪車駕駛' },
  ],
  SIG: [
    { rank: '中尉', duty: '通信排長', mos: '戰術網路規畫' },
    { rank: '上士', duty: '節點作業班長', mos: '微波中繼通聯' },
    { rank: '中士', duty: '資安通資士', mos: '加密電台維運' },
    { rank: '下士', duty: '有線架設士', mos: '野戰光纖佈線' },
    { rank: '上等兵', duty: '無線電作業兵', mos: '戰術無線電操作' },
  ],
  MNT: [
    { rank: '中尉', duty: '保修排長', mos: '野戰三級保修' },
    { rank: '上士', duty: '履帶保修班長', mos: '裝甲車動力修護' },
    { rank: '中士', duty: '輪車修護士', mos: '重型輪車檢修' },
    { rank: '下士', duty: '火砲兵工士', mos: '火砲暨觀瞄校修' },
    { rank: '上等兵', duty: '救濟車作業兵', mos: '戰場拖救回收' },
  ],
  ENG: [
    { rank: '中尉', duty: '工兵排長', mos: '機動與反機動' },
    { rank: '上士', duty: '爆破開障班長', mos: '障礙排除爆破' },
    { rank: '中士', duty: '架橋作業士', mos: '野戰浮橋架設' },
    { rank: '下士', duty: '重機械操作士', mos: '工兵裝具操作' },
    { rank: '上等兵', duty: '工兵作業兵', mos: '野戰工事構築' },
  ],
  UAV: [
    { rank: '中尉', duty: '飛行分隊長', mos: '無人機任務指揮' },
    { rank: '上士', duty: '飛控督導士', mos: '定翼無人機飛控' },
    { rank: '中士', duty: '導控操作士', mos: '旋翼偵照飛控' },
    { rank: '下士', duty: '情資判讀士', mos: '空拍影像目標標定' },
    { rank: '上等兵', duty: '機體維護兵', mos: '無人機起降保修' },
  ],
  BN: [
    { rank: '中校', duty: '營長', mos: '合成營作戰指揮' },
    { rank: '少校', duty: '副營長', mos: '營級戰術協調' },
    { rank: '上尉', duty: '營作戰官', mos: '聯兵營火力協調' },
    { rank: '上士', duty: '營部作業士', mos: '營指揮所指管' },
    { rank: '中士', duty: '營部通信士', mos: '營級無線電通聯' },
  ],
  SPT: [
    { rank: '中尉', duty: '補給排長', mos: '彈藥油料補給' },
    { rank: '上士', duty: '保修班長', mos: '二級野戰保修' },
    { rank: '中士', duty: '衛勤救護士', mos: '戰傷救護後送' },
    { rank: '下士', duty: '彈藥管理士', mos: '彈藥前運配發' },
    { rank: '上等兵', duty: '運輸駕駛兵', mos: '補給卡車駕駛' },
  ],
  WPNS: [
    { rank: '上尉', duty: '火力連長', mos: '營級火力整合' },
    { rank: '中尉', duty: '副連長', mos: '情監偵任務協調' },
    { rank: '上士', duty: '射指督導士', mos: '目標獲得與傳遞' },
    { rank: '中士', duty: '連部通資士', mos: '前觀資料鏈維運' },
    { rank: '上等兵', duty: '連部勤務兵', mos: '彈藥與車載支援' },
  ],
  RECON: [
    { rank: '中尉', duty: '監偵組長', mos: '裝甲偵察戰術' },
    { rank: '上士', duty: '偵察副組長', mos: '地面戰場監視' },
    { rank: '中士', duty: '雷達觀測士', mos: '戰場監視雷達' },
    { rank: '下士', duty: '偵察通信士', mos: '前觀座標回報' },
    { rank: '上等兵', duty: '偵察兵', mos: '地形偵察警戒' },
  ],
  SNP: [
    { rank: '上士', duty: '狙擊組長', mos: '精準射擊指揮' },
    { rank: '中士', duty: '狙擊手', mos: '遠距精準射擊' },
    { rank: '下士', duty: '觀測手', mos: '彈道風偏測算' },
    { rank: '上等兵', duty: '警戒掩護兵', mos: '狙擊陣地掩護' },
  ],
  MTR: [
    { rank: '中尉', duty: '迫砲排長', mos: '120迫砲火力指揮' },
    { rank: '上士', duty: '射擊指揮士', mos: '迫砲射表計算' },
    { rank: '中士', duty: '砲班班長', mos: '120迫砲操作' },
    { rank: '下士', duty: '瞄準手', mos: '迫砲諸元裝定' },
    { rank: '上等兵', duty: '彈藥裝填兵', mos: '迫砲彈藥整備' },
  ],
  TK: [
    { rank: '中尉', duty: '戰車排長', mos: '戰車排戰術指揮' },
    { rank: '上士', duty: '戰車車長', mos: '主力戰車指揮射擊' },
    { rank: '中士', duty: '戰車射手', mos: '主砲暨射控系統' },
    { rank: '下士', duty: '戰車駕駛', mos: '履帶甲車駕駛' },
    { rank: '上等兵', duty: '裝填手', mos: '戰車彈藥裝填通信' },
  ],
  MECH: [
    { rank: '中尉', duty: '機步排長', mos: '裝甲步兵協同作戰' },
    { rank: '上士', duty: '甲車車長', mos: '步兵戰鬥車指揮' },
    { rank: '中士', duty: '步兵班長', mos: '城鎮與野戰攻防' },
    { rank: '下士', duty: '甲車射手', mos: '機砲與反裝甲操作' },
    { rank: '上等兵', duty: '機槍手', mos: '班用機槍壓制射擊' },
    { rank: '一等兵', duty: '步槍兵', mos: '下車戰鬥與突擊' },
  ],
  ART: [
    { rank: '中尉', duty: '砲兵排長', mos: '155自走砲陣地指揮' },
    { rank: '上士', duty: '砲班班長', mos: '155公厘自走砲操作' },
    { rank: '中士', duty: '射指計算士', mos: '野戰砲兵射擊指揮' },
    { rank: '下士', duty: '瞄準手', mos: '火砲方向高低裝定' },
    { rank: '上等兵', duty: '砲手', mos: '砲彈引信結合裝填' },
  ],
};

const SURNAMES = [
  '陳', '林', '黃', '張', '李', '王', '吳', '劉', '蔡', '楊',
  '許', '鄭', '謝', '洪', '郭', '邱', '曾', '廖', '賴', '徐',
  '周', '葉', '蘇', '莊', '呂', '江', '何', '蕭', '羅', '高',
];
const GIVEN_1 = [
  '志', '建', '家', '俊', '冠', '宇', '柏', '承', '彥', '宗',
  '文', '明', '偉', '哲', '翔', '育', '嘉', '政', '宏', '威',
  '欣', '佳', '雅', '怡', '婷', '佩', '詩', '品', '子', '睿',
];
const GIVEN_2 = [
  '豪', '宏', '宇', '廷', '翰', '瑋', '傑', '凱', '誠', '峰',
  '維', '恩', '安', '霖', '軒', '鈞', '堯', '銘', '陽', '翔',
  '穎', '蓉', '涵', '樺', '宸', '碩', '佑', '辰', '倫', '勳',
];
const DEMO_BLOODS = ['O+', 'A+', 'B+', 'AB+', 'O+', 'A+', 'B+', 'O-', 'A-', 'AB-'];

function getRoleTemplateKey(code: string): string {
  if (code === 'BDE') return 'BDE';
  if (code === 'BDE-HQ' || code === 'ARTB-HQ') return 'HQ';
  if (code === 'BDE-SIG') return 'SIG';
  if (code === 'BDE-MNT') return 'MNT';
  if (code === 'BDE-ENG') return 'ENG';
  if (code.endsWith('-UAV')) return 'UAV';
  if (code === 'CAB1' || code === 'CAB2' || code === 'CAB3' || code === 'ARTB') return 'BN';
  if (code.endsWith('-SPT')) return 'SPT';
  if (code.endsWith('-WPNS')) return 'WPNS';
  if (code.endsWith('-RECON')) return 'RECON';
  if (code.endsWith('-SNP')) return 'SNP';
  if (code.endsWith('-MTR')) return 'MTR';
  if (code.includes('-TK')) return 'TK';
  if (code.endsWith('-MECH')) return 'MECH';
  if (code.includes('ARTB-B')) return 'ART';
  return 'HQ';
}

export function createInitialDemoStore(): DemoStore {
  const ts = new Date().toISOString();

  // 同屬性單位法定編制完全一致，現員依各單位實際狀況有所不同
  const defs: UnitSeedDef[] = [
    // 旅部
    { id: DEMO_UNIT_IDS.BDE, code: 'BDE', name: '模擬聯兵旅', level: 'brigade', parent_id: null, description: '虛構演訓用模擬聯兵旅（旅部幕僚組）', sort_order: 1, authorized: 36, current: 34, alive: 34, eq: [0, 0, 2, 2, 0, 0, 8, 8, 0, 0] },
    // 旅直屬連（五個不同屬性之獨立連）
    { id: DEMO_UNIT_IDS.BDE_HQ, code: 'BDE-HQ', name: '旅部連', level: 'company', parent_id: DEMO_UNIT_IDS.BDE, description: '指揮所警衛與行政支援', sort_order: 10, authorized: 118, current: 109, alive: 107, minor: 2, eq: [0, 0, 4, 4, 0, 0, 20, 19, 0, 0] },
    { id: DEMO_UNIT_IDS.BDE_SIG, code: 'BDE-SIG', name: '通信連', level: 'company', parent_id: DEMO_UNIT_IDS.BDE, description: '通資電節點與戰術網路維運', sort_order: 11, authorized: 92, current: 85, alive: 84, minor: 1, eq: [0, 0, 4, 4, 0, 0, 18, 17, 0, 0] },
    { id: DEMO_UNIT_IDS.BDE_MNT, code: 'BDE-MNT', name: '修護連', level: 'company', parent_id: DEMO_UNIT_IDS.BDE, description: '野戰三級保修與救濟支援', sort_order: 12, authorized: 108, current: 96, alive: 94, minor: 2, eq: [0, 0, 4, 3, 0, 0, 24, 21, 0, 0] },
    { id: DEMO_UNIT_IDS.BDE_ENG, code: 'BDE-ENG', name: '工兵連', level: 'company', parent_id: DEMO_UNIT_IDS.BDE, description: '機動開障、反機動阻絕與野戰工事', sort_order: 13, authorized: 114, current: 103, alive: 100, minor: 3, eq: [0, 0, 6, 5, 0, 0, 16, 15, 2, 2] },
    { id: DEMO_UNIT_IDS.BDE_UAV, code: 'BDE-UAV', name: '無人機連', level: 'company', parent_id: DEMO_UNIT_IDS.BDE, description: '旅級戰術無人機情監偵與目標獲得', sort_order: 14, authorized: 76, current: 71, alive: 71, eq: [0, 0, 0, 0, 0, 0, 14, 13, 24, 22] },

    // 聯兵一營（營部26、支援連100、火力連部18、監偵組24、UAV組18、狙擊組16、迫砲排36、戰車連70、機步連134）
    { id: DEMO_UNIT_IDS.CAB1, code: 'CAB1', name: '聯兵一營', level: 'battalion', parent_id: DEMO_UNIT_IDS.BDE, description: '合成機動打擊一營（營部參謀組）', sort_order: 20, authorized: 26, current: 24, alive: 24, eq: [0, 0, 2, 2, 0, 0, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB1_SPT, code: 'CAB1-SPT', name: '支援連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB1, description: '營級補給、衛勤與保修支援', sort_order: 21, authorized: 100, current: 91, alive: 89, minor: 2, eq: [0, 0, 2, 2, 0, 0, 22, 20, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB1_WPNS, code: 'CAB1-WPNS', name: '火力連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB1, description: '營級情監偵與火力支援（連部）', sort_order: 22, authorized: 18, current: 17, alive: 17, eq: [0, 0, 0, 0, 0, 0, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB1_RECON, code: 'CAB1-RECON', name: '監偵組', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB1_WPNS, description: '地面偵察與戰場監視', sort_order: 23, authorized: 24, current: 22, alive: 21, minor: 1, eq: [0, 0, 0, 0, 0, 0, 4, 4, 4, 4] },
    { id: DEMO_UNIT_IDS.CAB1_UAV, code: 'CAB1-UAV', name: 'UAV組', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB1_WPNS, description: '近程旋翼／定翼無人機偵照', sort_order: 24, authorized: 18, current: 17, alive: 17, eq: [0, 0, 0, 0, 0, 0, 3, 3, 8, 8] },
    { id: DEMO_UNIT_IDS.CAB1_SNP, code: 'CAB1-SNP', name: '狙擊組', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB1_WPNS, description: '精準射擊與高價值目標觀測', sort_order: 25, authorized: 16, current: 15, alive: 14, missing: 1, eq: [0, 0, 0, 0, 0, 0, 2, 2, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB1_MTR, code: 'CAB1-MTR', name: '迫砲排', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB1_WPNS, description: '120公厘迫砲火力壓制', sort_order: 26, authorized: 36, current: 33, alive: 32, minor: 1, eq: [0, 0, 6, 5, 6, 6, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB1_TK1, code: 'CAB1-TK1', name: '戰車一連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB1, description: '主力戰車裝甲突擊單位', sort_order: 27, authorized: 70, current: 63, alive: 60, minor: 1, severe: 1, deceased: 1, eq: [14, 12, 2, 2, 0, 0, 8, 7, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB1_TK2, code: 'CAB1-TK2', name: '戰車二連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB1, description: '主力戰車裝甲突擊單位', sort_order: 28, authorized: 70, current: 65, alive: 64, minor: 1, eq: [14, 13, 2, 2, 0, 0, 8, 8, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB1_MECH, code: 'CAB1-MECH', name: '機步連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB1, description: '裝甲步兵機動協同作戰單位', sort_order: 29, authorized: 134, current: 121, alive: 117, minor: 3, severe: 1, eq: [0, 0, 14, 12, 0, 0, 10, 9, 0, 0] },

    // 聯兵二營（與一營編制完全相同，現員略有差異）
    { id: DEMO_UNIT_IDS.CAB2, code: 'CAB2', name: '聯兵二營', level: 'battalion', parent_id: DEMO_UNIT_IDS.BDE, description: '合成機動打擊二營（營部參謀組）', sort_order: 40, authorized: 26, current: 25, alive: 25, eq: [0, 0, 2, 2, 0, 0, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB2_SPT, code: 'CAB2-SPT', name: '支援連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB2, description: '營級補給、衛勤與保修支援', sort_order: 41, authorized: 100, current: 94, alive: 93, minor: 1, eq: [0, 0, 2, 2, 0, 0, 22, 21, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB2_WPNS, code: 'CAB2-WPNS', name: '火力連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB2, description: '營級情監偵與火力支援（連部）', sort_order: 42, authorized: 18, current: 16, alive: 16, eq: [0, 0, 0, 0, 0, 0, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB2_RECON, code: 'CAB2-RECON', name: '監偵組', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB2_WPNS, description: '地面偵察與戰場監視', sort_order: 43, authorized: 24, current: 21, alive: 21, eq: [0, 0, 0, 0, 0, 0, 4, 4, 4, 4] },
    { id: DEMO_UNIT_IDS.CAB2_UAV, code: 'CAB2-UAV', name: 'UAV組', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB2_WPNS, description: '近程旋翼／定翼無人機偵照', sort_order: 44, authorized: 18, current: 15, alive: 15, eq: [0, 0, 0, 0, 0, 0, 3, 3, 8, 7] },
    { id: DEMO_UNIT_IDS.CAB2_SNP, code: 'CAB2-SNP', name: '狙擊組', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB2_WPNS, description: '精準射擊與高價值目標觀測', sort_order: 45, authorized: 16, current: 14, alive: 14, eq: [0, 0, 0, 0, 0, 0, 2, 2, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB2_MTR, code: 'CAB2-MTR', name: '迫砲排', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB2_WPNS, description: '120公厘迫砲火力壓制', sort_order: 46, authorized: 36, current: 34, alive: 34, eq: [0, 0, 6, 6, 6, 5, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB2_TK1, code: 'CAB2-TK1', name: '戰車一連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB2, description: '主力戰車裝甲突擊單位', sort_order: 47, authorized: 70, current: 66, alive: 65, minor: 1, eq: [14, 13, 2, 2, 0, 0, 8, 8, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB2_TK2, code: 'CAB2-TK2', name: '戰車二連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB2, description: '主力戰車裝甲突擊單位', sort_order: 48, authorized: 70, current: 61, alive: 59, minor: 2, eq: [14, 11, 2, 2, 0, 0, 8, 7, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB2_MECH, code: 'CAB2-MECH', name: '機步連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB2, description: '裝甲步兵機動協同作戰單位', sort_order: 49, authorized: 134, current: 125, alive: 122, minor: 3, eq: [0, 0, 14, 13, 0, 0, 10, 9, 0, 0] },

    // 聯兵三營（與一、二營編制完全相同，現員略有差異）
    { id: DEMO_UNIT_IDS.CAB3, code: 'CAB3', name: '聯兵三營', level: 'battalion', parent_id: DEMO_UNIT_IDS.BDE, description: '合成機動打擊三營（營部參謀組）', sort_order: 60, authorized: 26, current: 23, alive: 23, eq: [0, 0, 2, 2, 0, 0, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB3_SPT, code: 'CAB3-SPT', name: '支援連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB3, description: '營級補給、衛勤與保修支援', sort_order: 61, authorized: 100, current: 88, alive: 86, minor: 2, eq: [0, 0, 2, 2, 0, 0, 22, 19, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB3_WPNS, code: 'CAB3-WPNS', name: '火力連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB3, description: '營級情監偵與火力支援（連部）', sort_order: 62, authorized: 18, current: 18, alive: 18, eq: [0, 0, 0, 0, 0, 0, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB3_RECON, code: 'CAB3-RECON', name: '監偵組', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB3_WPNS, description: '地面偵察與戰場監視', sort_order: 63, authorized: 24, current: 23, alive: 23, eq: [0, 0, 0, 0, 0, 0, 4, 4, 4, 3] },
    { id: DEMO_UNIT_IDS.CAB3_UAV, code: 'CAB3-UAV', name: 'UAV組', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB3_WPNS, description: '近程旋翼／定翼無人機偵照', sort_order: 64, authorized: 18, current: 16, alive: 16, eq: [0, 0, 0, 0, 0, 0, 3, 3, 8, 8] },
    { id: DEMO_UNIT_IDS.CAB3_SNP, code: 'CAB3-SNP', name: '狙擊組', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB3_WPNS, description: '精準射擊與高價值目標觀測', sort_order: 65, authorized: 16, current: 13, alive: 13, eq: [0, 0, 0, 0, 0, 0, 2, 2, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB3_MTR, code: 'CAB3-MTR', name: '迫砲排', level: 'platoon', parent_id: DEMO_UNIT_IDS.CAB3_WPNS, description: '120公厘迫砲火力壓制', sort_order: 66, authorized: 36, current: 31, alive: 30, minor: 1, eq: [0, 0, 6, 5, 6, 6, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB3_TK1, code: 'CAB3-TK1', name: '戰車一連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB3, description: '主力戰車裝甲突擊單位', sort_order: 67, authorized: 70, current: 64, alive: 63, minor: 1, eq: [14, 12, 2, 2, 0, 0, 8, 8, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB3_TK2, code: 'CAB3-TK2', name: '戰車二連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB3, description: '主力戰車裝甲突擊單位', sort_order: 68, authorized: 70, current: 62, alive: 62, eq: [14, 13, 2, 2, 0, 0, 8, 7, 0, 0] },
    { id: DEMO_UNIT_IDS.CAB3_MECH, code: 'CAB3-MECH', name: '機步連', level: 'company', parent_id: DEMO_UNIT_IDS.CAB3, description: '裝甲步兵機動協同作戰單位', sort_order: 69, authorized: 134, current: 118, alive: 116, minor: 2, eq: [0, 0, 14, 12, 0, 0, 10, 9, 0, 0] },

    // 砲兵營（砲兵一、二、三連編制皆86，現員各有差異）
    { id: DEMO_UNIT_IDS.ARTB, code: 'ARTB', name: '砲兵營', level: 'battalion', parent_id: DEMO_UNIT_IDS.BDE, description: '旅級遠程火力支援營（營部射指組）', sort_order: 80, authorized: 24, current: 22, alive: 22, eq: [0, 0, 0, 0, 0, 0, 4, 4, 0, 0] },
    { id: DEMO_UNIT_IDS.ARTB_HQ, code: 'ARTB-HQ', name: '營部連', level: 'company', parent_id: DEMO_UNIT_IDS.ARTB, description: '測量、射指與通資支援', sort_order: 81, authorized: 94, current: 86, alive: 85, minor: 1, eq: [0, 0, 4, 4, 0, 0, 16, 15, 4, 4] },
    { id: DEMO_UNIT_IDS.ARTB_B1, code: 'ARTB-B1', name: '砲兵一連', level: 'company', parent_id: DEMO_UNIT_IDS.ARTB, description: '155公厘自走砲火力連', sort_order: 82, authorized: 86, current: 79, alive: 78, minor: 1, eq: [0, 0, 2, 2, 6, 6, 12, 11, 0, 0] },
    { id: DEMO_UNIT_IDS.ARTB_B2, code: 'ARTB-B2', name: '砲兵二連', level: 'company', parent_id: DEMO_UNIT_IDS.ARTB, description: '155公厘自走砲火力連', sort_order: 83, authorized: 86, current: 81, alive: 80, minor: 1, eq: [0, 0, 2, 2, 6, 5, 12, 11, 0, 0] },
    { id: DEMO_UNIT_IDS.ARTB_B3, code: 'ARTB-B3', name: '砲兵三連', level: 'company', parent_id: DEMO_UNIT_IDS.ARTB, description: '155公厘自走砲火力連', sort_order: 84, authorized: 86, current: 77, alive: 76, minor: 1, eq: [0, 0, 2, 2, 6, 6, 12, 11, 0, 0] },
  ];

  const units: Unit[] = [];
  const manning: UnitManning[] = [];
  const personnel: PersonnelStatus[] = [];
  const equipment: EquipmentStatus[] = [];

  for (const d of defs) {
    units.push({
      id: d.id,
      code: d.code,
      name: d.name,
      level: d.level,
      parent_id: d.parent_id,
      description: d.description,
      sort_order: d.sort_order,
      created_at: ts,
      updated_at: ts,
    });
    manning.push({
      unit_id: d.id,
      authorized_count: d.authorized,
      current_count: d.current,
      notes: d.description,
      updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id,
      updated_at: ts,
    });
    personnel.push({
      unit_id: d.id,
      alive_count: d.alive,
      minor_injury_count: d.minor ?? 0,
      severe_injury_count: d.severe ?? 0,
      deceased_count: d.deceased ?? 0,
      missing_count: d.missing ?? 0,
      notes: '',
      updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id,
      updated_at: ts,
    });

    const eqPairs: [number, number][] = [
      [d.eq[0], d.eq[1]],
      [d.eq[2], d.eq[3]],
      [d.eq[4], d.eq[5]],
      [d.eq[6], d.eq[7]],
      [d.eq[8], d.eq[9]],
    ];
    EQUIPMENT_CATEGORIES.forEach((cat, idx) => {
      const unitWord = cat.key === 'uav' ? '架' : cat.key === 'artillery' ? '門' : '輛';
      equipment.push({
        id: `eq-${d.code}-${cat.key}`,
        unit_id: d.id,
        category: cat.key,
        total_count: eqPairs[idx][0],
        operational_count: eqPairs[idx][1],
        notes:
          eqPairs[idx][0] === 0
            ? '無編配'
            : eqPairs[idx][0] === eqPairs[idx][1]
              ? '全數妥善'
              : `${eqPairs[idx][0] - eqPairs[idx][1]}${unitWord}檢修保養中`,
        updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id,
        updated_at: ts,
      });
    });
  }

  // 範例個人名冊（涵蓋旅直屬、聯兵一營戰車一連、狙擊組、UAV組、砲兵一連，包含「王寶強」示範情境）
  const roster: RosterMember[] = [
    {
      id: 'rst-001',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      rank: '上尉',
      duty_title: '連長',
      full_name: '周柏宇',
      mos_specialty: '裝甲指揮',
      blood_type: 'O+',
      birth_date: '1993-04-12',
      service_no: 'SIM-1001',
      emergency_contact: '周父 0912-000-101',
      status: 'alive',
      status_changed_at: hoursAgo(4),
      location_name: '演訓場北側集結區',
      latitude: 24.8924,
      longitude: 121.0431,
      mgrs: '51RUQ 02345 53812',
      status_notes: '連指揮車就位完畢',
      updated_by: DEMO_ACCOUNT_PRESETS[2].profile.id,
      updated_at: hoursAgo(4),
      created_at: hoursAgo(48),
    },
    {
      id: 'rst-002',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      rank: '中尉',
      duty_title: '第一排排長',
      full_name: '陳建宏',
      mos_specialty: '戰車戰術',
      blood_type: 'A+',
      birth_date: '1996-08-25',
      service_no: 'SIM-1002',
      emergency_contact: '陳母 0912-000-102',
      status: 'alive',
      status_changed_at: hoursAgo(3),
      location_name: '北側主攻軸線前緣',
      latitude: 24.8951,
      longitude: 121.0474,
      mgrs: '51RUQ 02783 54108',
      status_notes: '完成陣地展開',
      updated_by: DEMO_ACCOUNT_PRESETS[2].profile.id,
      updated_at: hoursAgo(3),
      created_at: hoursAgo(48),
    },
    {
      id: 'rst-003',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      rank: '上士',
      duty_title: '戰車車長',
      full_name: '王寶強',
      mos_specialty: '戰車射擊',
      blood_type: 'B+',
      birth_date: '1994-11-03',
      service_no: 'SIM-1003',
      emergency_contact: '王妻 0912-000-103',
      status: 'deceased',
      status_changed_at: hoursAgo(1),
      location_name: '北側高地 215 號陣地',
      latitude: 24.89865,
      longitude: 121.05182,
      mgrs: '51RUQ 03231 54500',
      status_notes: '模擬演訓遭反裝甲火力擊中判定死亡，已標記座標並通報營部救濟／後送組',
      updated_by: DEMO_ACCOUNT_PRESETS[2].profile.id,
      updated_at: hoursAgo(1),
      created_at: hoursAgo(48),
    },
    {
      id: 'rst-004',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      rank: '中士',
      duty_title: '戰車駕駛',
      full_name: '張家豪',
      mos_specialty: '裝甲駕駛',
      blood_type: 'AB+',
      birth_date: '1998-02-19',
      service_no: 'SIM-1004',
      emergency_contact: '張母 0912-000-104',
      status: 'minor_injury',
      status_changed_at: hoursAgo(1),
      location_name: '北側高地 215 號陣地',
      latitude: 24.89841,
      longitude: 121.0516,
      mgrs: '51RUQ 03208 54474',
      status_notes: '右肩擦挫傷，已完成現場簡易包紮待轉送救護站',
      updated_by: DEMO_ACCOUNT_PRESETS[2].profile.id,
      updated_at: hoursAgo(1),
      created_at: hoursAgo(48),
    },
    {
      id: 'rst-005',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      rank: '下士',
      duty_title: '裝填手',
      full_name: '李宗翰',
      mos_specialty: '戰車武器操作',
      blood_type: 'O-',
      birth_date: '2000-06-14',
      service_no: 'SIM-1005',
      emergency_contact: '李父 0912-000-105',
      status: 'severe_injury',
      status_changed_at: hoursAgo(1),
      location_name: '北側高地 215 號陣地旁掩體',
      latitude: 24.8981,
      longitude: 121.0512,
      mgrs: '51RUQ 03168 54439',
      status_notes: '左腿破片重傷，已上止血帶並請求 CASEVAC 緊急後送',
      updated_by: DEMO_ACCOUNT_PRESETS[2].profile.id,
      updated_at: hoursAgo(1),
      created_at: hoursAgo(48),
    },
    {
      id: 'rst-006',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      rank: '上等兵',
      duty_title: '通信兵',
      full_name: '許祐誠',
      mos_specialty: '車載無線電通信',
      blood_type: 'A+',
      birth_date: '2002-09-07',
      service_no: 'SIM-1006',
      emergency_contact: '許母 0912-000-106',
      status: 'alive',
      status_changed_at: hoursAgo(5),
      location_name: '演訓場北側集結區',
      latitude: 24.8925,
      longitude: 121.0433,
      mgrs: '',
      status_notes: '無線電中繼正常',
      updated_by: DEMO_ACCOUNT_PRESETS[2].profile.id,
      updated_at: hoursAgo(5),
      created_at: hoursAgo(48),
    },
    // 聯兵一營 火力連 狙擊組
    {
      id: 'rst-007',
      unit_id: DEMO_UNIT_IDS.CAB1_SNP,
      rank: '上士',
      duty_title: '狙擊組長',
      full_name: '黃國峰',
      mos_specialty: '精準射擊與觀測',
      blood_type: 'A+',
      birth_date: '1995-03-08',
      service_no: 'SIM-2001',
      emergency_contact: '黃姐 0912-000-201',
      status: 'alive',
      status_changed_at: hoursAgo(2),
      location_name: '東側觀測稜線 304 高地',
      latitude: 24.9012,
      longitude: 121.0621,
      mgrs: '51RUQ 04271 54779',
      status_notes: '持續監視正面通路',
      updated_by: DEMO_ACCOUNT_PRESETS[1].profile.id,
      updated_at: hoursAgo(2),
      created_at: hoursAgo(48),
    },
    {
      id: 'rst-008',
      unit_id: DEMO_UNIT_IDS.CAB1_SNP,
      rank: '中士',
      duty_title: '觀測手',
      full_name: '劉冠廷',
      mos_specialty: '戰場觀測通信',
      blood_type: 'B+',
      birth_date: '1997-09-21',
      service_no: 'SIM-2002',
      emergency_contact: '劉母 0912-000-202',
      status: 'missing',
      status_changed_at: hoursAgo(2),
      location_name: '東側樹林轉移路線',
      latitude: 24.9045,
      longitude: 121.0658,
      mgrs: '51RUQ 04646 55143',
      status_notes: '轉移陣地時通聯中斷，已標定最後定位座標並派監偵組協尋',
      updated_by: DEMO_ACCOUNT_PRESETS[1].profile.id,
      updated_at: hoursAgo(2),
      created_at: hoursAgo(48),
    },
    {
      id: 'rst-009',
      unit_id: DEMO_UNIT_IDS.CAB1_UAV,
      rank: '中尉',
      duty_title: 'UAV組長',
      full_name: '林佳蓉',
      mos_specialty: '無人機任務規劃',
      blood_type: 'O+',
      birth_date: '1997-01-17',
      service_no: 'SIM-2101',
      emergency_contact: '林父 0912-000-211',
      status: 'alive',
      status_changed_at: hoursAgo(2),
      location_name: '營部後方起降點',
      latitude: 24.8891,
      longitude: 121.0398,
      mgrs: '',
      status_notes: '執行空中偵照中',
      updated_by: DEMO_ACCOUNT_PRESETS[1].profile.id,
      updated_at: hoursAgo(2),
      created_at: hoursAgo(48),
    },
    {
      id: 'rst-010',
      unit_id: DEMO_UNIT_IDS.CAB1_UAV,
      rank: '下士',
      duty_title: '無人機操作手',
      full_name: '楊哲維',
      mos_specialty: '旋翼無人機飛控',
      blood_type: 'AB-',
      birth_date: '2001-05-29',
      service_no: 'SIM-2102',
      emergency_contact: '楊母 0912-000-212',
      status: 'alive',
      status_changed_at: hoursAgo(2),
      location_name: '營部後方起降點',
      latitude: 24.8892,
      longitude: 121.0399,
      mgrs: '',
      status_notes: '二號機待命起飛',
      updated_by: DEMO_ACCOUNT_PRESETS[1].profile.id,
      updated_at: hoursAgo(2),
      created_at: hoursAgo(48),
    },
    // 旅部連與砲兵一連範例
    {
      id: 'rst-011',
      unit_id: DEMO_UNIT_IDS.BDE_HQ,
      rank: '少校',
      duty_title: '旅部連長',
      full_name: '鄭文凱',
      mos_specialty: '指揮所作業',
      blood_type: 'A-',
      birth_date: '1990-12-05',
      service_no: 'SIM-0101',
      emergency_contact: '鄭妻 0912-000-011',
      status: 'alive',
      status_changed_at: hoursAgo(6),
      location_name: '旅主指揮所',
      latitude: 24.8852,
      longitude: 121.0315,
      mgrs: '51RUQ 01170 53018',
      status_notes: '主指揮所開設完成',
      updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id,
      updated_at: hoursAgo(6),
      created_at: hoursAgo(48),
    },
    {
      id: 'rst-012',
      unit_id: DEMO_UNIT_IDS.ARTB_B1,
      rank: '上尉',
      duty_title: '砲兵一連長',
      full_name: '吳承恩',
      mos_specialty: '野戰砲兵射擊指揮',
      blood_type: 'B+',
      birth_date: '1992-07-30',
      service_no: 'SIM-4101',
      emergency_contact: '吳父 0912-000-411',
      status: 'alive',
      status_changed_at: hoursAgo(3),
      location_name: '南側砲兵陣地 A 區',
      latitude: 24.8763,
      longitude: 121.0289,
      mgrs: '51RUQ 00904 52033',
      status_notes: '全連 6 門火砲完成射向賦予',
      updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id,
      updated_at: hoursAgo(3),
      created_at: hoursAgo(48),
    },
  ];

  // 依各單位現員人數補齊完整名冊，確保全旅 41 個單位之名冊人數與現員數／五項狀態 100% 一致
  let seq = 100;
  for (let uIdx = 0; uIdx < defs.length; uIdx++) {
    const d = defs[uIdx];
    const existing = roster.filter((r) => r.unit_id === d.id);
    const needAlive = Math.max(0, d.alive - existing.filter((r) => r.status === 'alive').length);
    const needMinor = Math.max(
      0,
      (d.minor ?? 0) - existing.filter((r) => r.status === 'minor_injury').length
    );
    const needSevere = Math.max(
      0,
      (d.severe ?? 0) - existing.filter((r) => r.status === 'severe_injury').length
    );
    const needDeceased = Math.max(
      0,
      (d.deceased ?? 0) - existing.filter((r) => r.status === 'deceased').length
    );
    const needMissing = Math.max(
      0,
      (d.missing ?? 0) - existing.filter((r) => r.status === 'missing').length
    );

    const statusQueue: RosterMember['status'][] = [
      ...Array<RosterMember['status']>(needMinor).fill('minor_injury'),
      ...Array<RosterMember['status']>(needSevere).fill('severe_injury'),
      ...Array<RosterMember['status']>(needDeceased).fill('deceased'),
      ...Array<RosterMember['status']>(needMissing).fill('missing'),
      ...Array<RosterMember['status']>(needAlive).fill('alive'),
    ];

    const roles = ROLE_TEMPLATES[getRoleTemplateKey(d.code)] ?? ROLE_TEMPLATES.HQ;
    const baseLat = 24.875 + ((uIdx * 7) % 30) * 0.0012;
    const baseLng = 121.022 + ((uIdx * 11) % 35) * 0.0014;

    for (let k = 0; k < statusQueue.length; k++) {
      seq += 1;
      const st = statusQueue[k];
      const role = roles[k % roles.length];
      const surname = SURNAMES[(seq * 7 + uIdx * 3) % SURNAMES.length];
      const g1 = GIVEN_1[(seq * 5 + k * 2) % GIVEN_1.length];
      const g2 = GIVEN_2[(seq * 11 + uIdx + k) % GIVEN_2.length];
      const birthYear = 1990 + (seq % 15);
      const birthMonth = String(1 + (seq % 12)).padStart(2, '0');
      const birthDay = String(1 + ((seq * 3) % 28)).padStart(2, '0');
      const blood = DEMO_BLOODS[seq % DEMO_BLOODS.length];

      roster.push({
        id: `rst-auto-${d.code}-${k + 1}`,
        unit_id: d.id,
        rank: role.rank,
        duty_title: role.duty,
        full_name: `${surname}${g1}${g2}`,
        mos_specialty: role.mos,
        blood_type: blood,
        birth_date: `${birthYear}-${birthMonth}-${birthDay}`,
        service_no: `${d.code}-${String(existing.length + k + 1).padStart(3, '0')}`,
        emergency_contact: `${surname}家屬 09${String(10 + (seq % 89))}-${String(100 + (seq % 899))}-${String(100 + ((seq * 7) % 899))}`,
        status: st,
        status_changed_at: hoursAgo(2 + (seq % 10)),
        location_name: `${d.name}駐地／演訓陣地`,
        latitude: Number((baseLat + ((k % 5) - 2) * 0.00018).toFixed(6)),
        longitude: Number((baseLng + ((k % 7) - 3) * 0.00018).toFixed(6)),
        mgrs: '',
        status_notes:
          st === 'minor_injury'
            ? '演訓輕微擦挫傷，已完成包紮持續觀察'
            : st === 'severe_injury'
              ? '模擬演訓重傷，已請求醫療後送'
              : st === 'deceased'
                ? '模擬演訓判定陣亡'
                : st === 'missing'
                  ? '模擬演訓失聯協尋中'
                  : '在營正常執勤',
        updated_by: DEMO_ACCOUNT_PRESETS[0].profile.id,
        updated_at: hoursAgo(2 + (seq % 10)),
        created_at: hoursAgo(48),
      });
    }
  }

  // 將所有單位之「現員狀態」與「現員數」即時與名冊同步，確保初始數據 100% 一致
  const rosterUnitIds = new Set(roster.map((r) => r.unit_id));
  for (const uid of rosterUnitIds) {
    const members = roster.filter((r) => r.unit_id === uid);
    const pIdx = personnel.findIndex((p) => p.unit_id === uid);
    if (pIdx >= 0) {
      personnel[pIdx] = {
        ...personnel[pIdx],
        alive_count: members.filter((m) => m.status === 'alive').length,
        minor_injury_count: members.filter((m) => m.status === 'minor_injury').length,
        severe_injury_count: members.filter((m) => m.status === 'severe_injury').length,
        deceased_count: members.filter((m) => m.status === 'deceased').length,
        missing_count: members.filter((m) => m.status === 'missing').length,
        notes: `由單位名冊即時同步（共 ${members.length} 員）`,
      };
    }
    const mIdx = manning.findIndex((m) => m.unit_id === uid);
    if (mIdx >= 0) {
      manning[mIdx] = {
        ...manning[mIdx],
        current_count: members.length,
        notes: `名冊同步（實有 ${members.length} 員）`,
      };
    }
  }

  const statusEvents: PersonnelStatusEvent[] = [
    {
      id: 'evt-001',
      roster_id: 'rst-003',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      person_name: '王寶強',
      previous_status: 'alive',
      new_status: 'deceased',
      event_time: hoursAgo(1),
      location_name: '北側高地 215 號陣地',
      latitude: 24.89865,
      longitude: 121.05182,
      mgrs: '51RUQ 03231 54500',
      notes: '模擬演訓遭反裝甲火力擊中判定死亡，已標記座標並通報營部救濟／後送組',
      recorded_by: DEMO_ACCOUNT_PRESETS[2].profile.id,
      recorded_by_name: '周柏宇',
      created_at: hoursAgo(1),
    },
    {
      id: 'evt-002',
      roster_id: 'rst-005',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      person_name: '李宗翰',
      previous_status: 'alive',
      new_status: 'severe_injury',
      event_time: hoursAgo(1),
      location_name: '北側高地 215 號陣地旁掩體',
      latitude: 24.8981,
      longitude: 121.0512,
      mgrs: '51RUQ 03168 54439',
      notes: '左腿破片重傷，已上止血帶並請求 CASEVAC 緊急後送',
      recorded_by: DEMO_ACCOUNT_PRESETS[2].profile.id,
      recorded_by_name: '周柏宇',
      created_at: hoursAgo(1),
    },
    {
      id: 'evt-003',
      roster_id: 'rst-008',
      unit_id: DEMO_UNIT_IDS.CAB1_SNP,
      person_name: '劉冠廷',
      previous_status: 'alive',
      new_status: 'missing',
      event_time: hoursAgo(2),
      location_name: '東側樹林轉移路線',
      latitude: 24.9045,
      longitude: 121.0658,
      mgrs: '51RUQ 04646 55143',
      notes: '轉移陣地時通聯中斷，已標定最後定位座標並派監偵組協尋',
      recorded_by: DEMO_ACCOUNT_PRESETS[1].profile.id,
      recorded_by_name: '林佳穎',
      created_at: hoursAgo(2),
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'log-1',
      actor_id: DEMO_ACCOUNT_PRESETS[2].profile.id,
      actor_name: '周柏宇',
      module: 'roster',
      action: '標記人員狀態',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      unit_name: '戰車一連',
      summary: '王寶強：存活 → 死亡（地點：北側高地 215 號陣地 24.89865, 121.05182）',
      created_at: hoursAgo(1),
    },
    {
      id: 'log-2',
      actor_id: DEMO_ACCOUNT_PRESETS[1].profile.id,
      actor_name: '林佳穎',
      module: 'roster',
      action: '標記人員狀態',
      unit_id: DEMO_UNIT_IDS.CAB1_SNP,
      unit_name: '狙擊組',
      summary: '劉冠廷：存活 → 失蹤（地點：東側樹林轉移路線 24.90450, 121.06580）',
      created_at: hoursAgo(2),
    },
  ];

  const mortuaryFacilities: MortuaryFacility[] = [
    {
      id: 'fac-a1',
      code: 'FAC-A1',
      name: '北區市立殯葬園區（模擬甲類）',
      axis: '中軸都會區',
      district: '北演訓區',
      tier: 'A',
      has_crematorium: true,
      has_cold_storage: true,
      freezer_capacity: 204,
      freezer_occupied: 18,
      cremator_count: 12,
      address: '模擬市北區民生大道 916 號',
      phone: '(03) 300-1569',
      allow_cold_chain_dropoff: true,
      notes: '主力一站式冰存與火化核心節點（第一、二火化場）',
      sort_order: 1,
    },
    {
      id: 'fac-a2',
      code: 'FAC-A2',
      name: '南區市立殯葬園區（模擬甲類）',
      axis: '濱海西軸區',
      district: '南演訓區',
      tier: 'A',
      has_crematorium: true,
      has_cold_storage: true,
      freezer_capacity: 110,
      freezer_occupied: 12,
      cremator_count: 18,
      address: '模擬市南區忠義路 289 號',
      phone: '(03) 400-2944',
      allow_cold_chain_dropoff: true,
      notes: '西軸濱海與南區最大火化與接管中樞（含新建 12 座環保爐）',
      sort_order: 2,
    },
    {
      id: 'fac-a3',
      code: 'FAC-A3',
      name: '東區市立火化園區（模擬甲類）',
      axis: '東北丘陵軸',
      district: '東演訓區',
      tier: 'A',
      has_crematorium: true,
      has_cold_storage: true,
      freezer_capacity: 60,
      freezer_occupied: 8,
      cremator_count: 12,
      address: '模擬市東區山林路三段 260 號',
      phone: '(02) 8600-5555',
      allow_cold_chain_dropoff: true,
      notes: '東北軸最近火化樞紐，大批量冰存可銜接跨區備援館',
      sort_order: 3,
    },
    {
      id: 'fac-b1-1',
      code: 'FAC-B1-1',
      name: '南區民營紀念會館（模擬乙-1類）',
      axis: '濱海西軸區',
      district: '南演訓區',
      tier: 'B1',
      has_crematorium: false,
      has_cold_storage: true,
      freezer_capacity: 80,
      freezer_occupied: 6,
      cremator_count: 0,
      address: '模擬市南區忠義路 310 號',
      phone: '(03) 400-7072',
      allow_cold_chain_dropoff: true,
      notes: '無火化場，但具專屬遺體冷凍庫，列為南區公立館滿載第一順位擴充點',
      sort_order: 4,
    },
    {
      id: 'fac-b1-2',
      code: 'FAC-B1-2',
      name: '跨區備援市立殯儀館（模擬乙-1類）',
      axis: '東北丘陵軸',
      district: '跨區備援區',
      tier: 'B1',
      has_crematorium: false,
      has_cold_storage: true,
      freezer_capacity: 600,
      freezer_occupied: 42,
      cremator_count: 0,
      address: '模擬市跨區環河路 560 號',
      phone: '(02) 2200-1207',
      allow_cold_chain_dropoff: true,
      notes: '無火化場，但具備 40 呎移動式冷凍貨櫃（單櫃 36 屜）緊急加裝能量',
      sort_order: 5,
    },
    {
      id: 'fac-b2-1',
      code: 'FAC-B2-1',
      name: '西區示範公墓暨納骨塔（模擬乙-2類）',
      axis: '中軸都會區',
      district: '西演訓區',
      tier: 'B2',
      has_crematorium: false,
      has_cold_storage: false,
      freezer_capacity: 0,
      freezer_occupied: 0,
      cremator_count: 0,
      address: '模擬市西區崇德路 81 號',
      phone: '(03) 400-2000',
      allow_cold_chain_dropoff: false,
      notes: '嚴禁列為冷鏈車卸載點！僅具納骨塔機能，無火化場與遺體冰櫃',
      sort_order: 6,
    },
  ];

  const mortuaryColdChain: MortuaryColdChainAsset[] = [
    {
      id: 'cc-1',
      axis: '濱海西軸區',
      district: '西濱演訓區',
      vendor_name: '模擬低溫物流 A 廠（濱海）',
      asset_type: 'cold_storage_fleet',
      temp_range: '-18°C～-25°C',
      has_independent_generator: true,
      truck_count: 12,
      pallet_capacity: 3200,
      address: '模擬市西濱工業區一路 815 號',
      phone: '(03) 400-8800',
      surveyed: true,
      survey_notes: '已完成獨立柴油發電機實勘，24h 內可調度 8 輛冷凍車',
      notes: '濱海防線優先徵用目標，具多溫層倉儲與自有低溫車隊',
    },
    {
      id: 'cc-2',
      axis: '濱海西軸區',
      district: '航空演訓區',
      vendor_name: '模擬國際食品冷凍倉儲 B 廠',
      asset_type: 'fixed_cold_storage',
      temp_range: '-18°C～-25°C',
      has_independent_generator: true,
      truck_count: 2,
      pallet_capacity: 7000,
      address: '模擬市航空園區路一段 17 號',
      phone: '(03) 300-8868',
      surveyed: true,
      survey_notes: '具備自動切換備援發電機（滿載續航 48 小時）',
      notes: '大型固定冷庫，預劃獨立區隔儲區作戰時暫存',
    },
    {
      id: 'cc-3',
      axis: '中軸都會區',
      district: '南演訓區',
      vendor_name: '模擬鮮食低溫物流 C 中心',
      asset_type: 'cold_storage_fleet',
      temp_range: '-20°C／2～8°C',
      has_independent_generator: true,
      truck_count: 18,
      pallet_capacity: 4500,
      address: '模擬市工業園區自強路 111 號',
      phone: '(03) 200-3588',
      surveyed: true,
      survey_notes: '高密度獨立冷機車隊，鄰近南區甲類園區',
      notes: '主力支援中軸都會與南區分流後送',
    },
    {
      id: 'cc-4',
      axis: '中軸都會區',
      district: '北演訓區',
      vendor_name: '模擬市公營農產冷庫 D 站',
      asset_type: 'fixed_cold_storage',
      temp_range: '0°C～-18°C',
      has_independent_generator: true,
      truck_count: 0,
      pallet_capacity: 1800,
      address: '模擬市北區中正路 403 號',
      phone: '(03) 300-6084',
      surveyed: false,
      survey_notes: '待會同後備指揮部現勘實體區隔動線',
      notes: '公營體系動員協調門檻低，須嚴格與民生物資實體隔離',
    },
    {
      id: 'cc-5',
      axis: '東北丘陵軸',
      district: '東演訓區',
      vendor_name: '模擬智慧低溫物流 E 廠',
      asset_type: 'cold_storage_fleet',
      temp_range: '-22°C 三溫層',
      has_independent_generator: true,
      truck_count: 10,
      pallet_capacity: 2600,
      address: '模擬市東區自由街 15 號',
      phone: '(02) 2200-6321',
      surveyed: true,
      survey_notes: '距東北軸甲類火化場車程 15 分鐘內',
      notes: '東北丘陵軸核心冷鏈車隊支援點',
    },
    {
      id: 'cc-6',
      axis: '跨區超大型備援',
      district: '跨區備援區',
      vendor_name: '模擬超大型自動化冷庫 F 園區',
      asset_type: 'mega_backup',
      temp_range: '8°C 至 -40°C',
      has_independent_generator: true,
      truck_count: 6,
      pallet_capacity: 25000,
      address: '模擬市跨區長安路二段 109 號',
      phone: '(03) 200-0888',
      surveyed: false,
      survey_notes: '列為重大戰損情境跨區啟動備援',
      notes: '超大型自動化倉儲，具高規格電力備援與多碼頭',
    },
  ];

  const mortuaryHandoverPoints: MortuaryHandoverPoint[] = [
    {
      id: 'hp-1',
      code: 'HP-WEST-01',
      name: '旅級一號軍民交接點（西軸支援區外緣）',
      axis: '濱海西軸區',
      location_desc: '旅支援區北側獨立空地（距野戰救護站 800m 以上）',
      latitude: 24.8834,
      longitude: 121.0298,
      mgrs: '51RUQ 00980 52810',
      sight_isolated: true,
      one_way_lane: true,
      status: 'active',
      notes: '已架設偽裝網與實體遮蔽屏風，單向進出車道不與彈藥糧秣動線交織',
    },
    {
      id: 'hp-2',
      code: 'HP-MID-02',
      name: '旅級二號軍民交接點（中軸預備點）',
      axis: '中軸都會區',
      location_desc: '工業區外緣貨運聯絡道旁空廠房',
      latitude: 24.8912,
      longitude: 121.0415,
      mgrs: '51RUQ 02175 53680',
      sight_isolated: true,
      one_way_lane: true,
      status: 'planned',
      notes: '已完成預勘，具備大型冷凍車迴轉與臨時發電機接點',
    },
    {
      id: 'hp-3',
      code: 'HP-EAST-03',
      name: '旅級三號軍民交接點（東北軸預備點）',
      axis: '東北丘陵軸',
      location_desc: '交流道外圍備用轉運場',
      latitude: 24.9065,
      longitude: 121.0582,
      mgrs: '51RUQ 03870 55365',
      sight_isolated: true,
      one_way_lane: true,
      status: 'planned',
      notes: '銜接東北軸甲類園區與跨區備援館',
    },
  ];

  const mortuaryContacts: MortuaryContact[] = [
    {
      id: 'mc-1',
      org_name: '模擬市後備指揮部（物動對口）',
      role_desc: '統籌轄內冷凍物流車、大型冷庫物力徵用清冊與報到通聯',
      city: '模擬一市',
      address: '模擬市後備大道 100 號',
      phone: '(03) 300-9100',
      notes: '動員會報提案單收件窗口（開會前 14 日函送）',
    },
    {
      id: 'mc-2',
      org_name: '模擬市政府殯葬管理所',
      role_desc: '統籌公立冰櫃（314 櫃）、火化場調度與戰時收容接管',
      city: '模擬一市',
      address: '模擬市北區民生大道 916 號',
      phone: '(03) 300-1569',
      notes: '戰時 24 小時應變中心單一對口',
    },
    {
      id: 'mc-3',
      org_name: '模擬市葬儀商業同業公會',
      role_desc: '協調禮儀師與專業搬運人員納編戰時「軍墓支援組」',
      city: '模擬一市',
      address: '模擬市南區忠義路 266 號 2 樓',
      phone: '(03) 400-2388',
      notes: '已規劃開口契約與協勤心輔銜接',
    },
    {
      id: 'mc-4',
      org_name: '鄰近直轄市殯葬管理處（跨區）',
      role_desc: '統籌東北軸火化場與 40 呎移動式冷凍貨櫃緊急調度',
      city: '模擬二市',
      address: '模擬二市環河路五段 502 號',
      phone: '(02) 2200-1207',
      notes: '跨市雙會報備援窗口',
    },
  ];

  const mortuaryCases: MortuaryCase[] = [
    {
      id: 'mc-case-001',
      case_no: '1151208-BDE-001',
      roster_id: 'rst-003',
      unit_id: DEMO_UNIT_IDS.CAB1_TK1,
      person_name: '王寶強',
      rank: '上士',
      duty_title: '戰車車長',
      service_no: 'SIM-1003',
      blood_type: 'B+',
      death_time: hoursAgo(6),
      death_location: '北側高地 215 號陣地',
      death_lat: 24.89865,
      death_lng: 121.05182,
      death_mgrs: '51RUQ 03231 54500',
      stage: 'handover_point',
      roster_verified: true,
      unidentified_code: '',
      dogtag_left_on_body: true,
      dogtag_attached_form: true,
      photo_recorded: true,
      photo_ref: 'IMG-1151208-001.jpg',
      body_condition: 'intact',
      body_condition_notes: '',
      medic_confirmed: true,
      medic_name: '衛生連 陳醫官',
      belongings_bag_no: 'BAG-1151208-001',
      belongings_tag_matched: true,
      belongings_data: {
        cash_twd: '1250',
        cash_other: '',
        has_military_id: true,
        has_national_id: true,
        has_health_card: true,
        bank_card_count: 2,
        phone_desc: '黑色智慧手機（螢幕微裂）',
        watch_desc: '黑色運動手錶',
        personal_items: '黑色皮夾、鑰匙1串',
        no_belongings: false,
      },
      burial_approved_by: '',
      burial_approved_at: null,
      burial_lat: null,
      burial_lng: null,
      burial_mgrs: '',
      burial_map_notes: '',
      handover_point_id: 'hp-1',
      handover_point_label: 'HP-WEST-01 旅級一號軍民交接點',
      handover_time: hoursAgo(2),
      body_bag_sealed: true,
      external_tag_secured: true,
      external_disinfected: true,
      carrier_plate: '',
      carrier_driver: '',
      carrier_phone: '',
      cabin_temp_c: null,
      generator_ok: false,
      no_food_med_mixing: false,
      destination_facility_id: 'fac-a2',
      destination_facility_name: '南區市立殯葬園區（模擬甲類）',
      handover_officer_unit: '模擬聯兵旅 人事科',
      handover_officer_name: '林佳穎 少校',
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
      counseling_needed: true,
      counseling_notes: '戰車一連協助搬運之 2 名同袍已排入政戰減壓關懷名單',
      notes: '已完成前線 20% 初處與裝袋消毒，目前於旅一號交接點待徵用冷凍車前推冷鏈後送（目標 24h 內離場）',
      updated_by: DEMO_ACCOUNT_PRESETS[1].profile.id,
      created_at: hoursAgo(6),
      updated_at: hoursAgo(2),
    },
  ];

  return {
    units,
    manning,
    personnel,
    equipment,
    roster,
    statusEvents,
    mortuaryCases,
    mortuaryFacilities,
    mortuaryColdChain,
    mortuaryHandoverPoints,
    mortuaryContacts,
    dailyCombatReports: [],
    replacementRequests: [],
    users: DEMO_ACCOUNT_PRESETS.map((p) => ({ ...p.profile })),
    auditLogs,
  };
}
