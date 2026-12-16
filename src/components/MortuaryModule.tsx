import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  FileCheck2,
  Clock,
  AlertTriangle,
  Truck,
  Phone,
  Printer,
  Radio,
  MapPin,
  CheckCircle2,
  AlertCircle,
  X,
  Save,
  Snowflake,
  ClipboardCheck,
  HeartHandshake,
  Camera,
  ImagePlus,
  Lock,
  Navigation,
  Eye,
  CheckSquare,
  Square,
  RefreshCw,
  ExternalLink,
  Video,
  Flame,
  Copy,
  Check,
} from 'lucide-react';
import {
  batchSaveMortuaryCases,
  saveMortuaryCase,
  toggleColdChainSurveyed,
  updateHandoverPointStatus,
} from '../lib/dataService';
import { MilitaryGridInput } from './MilitaryGridInput';
import {
  buildGoogleMapsUrl,
  buildMortuaryCaseCotXml,
  canEditModule,
  compressImageToDataUrl,
  formatDateTime,
  getElapsedHours,
  getMortuaryStageMeta,
  getScopedUnits,
  getUnitFullPath,
} from '../lib/format';
import {
  MORTUARY_STAGES,
  type DashboardBundle,
  type MortuaryCase,
  type MortuaryColdChainAsset,
  type MortuaryHandoverPoint,
  type MortuaryStage,
  type UserProfile,
} from '../types';

interface LiveFreezerRecord {
  id: string;
  facility: string;
  region?: string;
  source_url?: string;
  updated_at: string;
  last_attempt_at?: string;
  status: 'ok' | 'error';
  total: number;
  occupied: number;
  available: number;
  occupancy_rate: number;
  cremator_count?: number;
  daily_cremation_capacity?: number;
  phone?: string;
  video_room_url?: string;
}

const VIDEO_URLS_STORAGE_KEY = 'mortuary_video_urls_v1';

function getFacilityVideoUrl(
  f: LiveFreezerRecord,
  customMap: Record<string, string>
): string {
  const custom = customMap[f.id]?.trim();
  if (custom) return custom;
  if (f.video_room_url?.trim()) return f.video_room_url.trim();
  const safeId = (f.id || 'facility').replace(/[^a-zA-Z0-9_-]/g, '');
  return `https://meet.jit.si/ProjectS1-Mortuary-${safeId}`;
}

function isEmbeddableVideoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('jit.si') || parsed.hostname.includes('jitsi');
  } catch {
    return false;
  }
}

function getFreezerLightMeta(rate: number) {
  if (rate > 85) {
    return {
      label: '吃緊 (>85%)',
      badge: 'bg-rose-500/15 text-rose-300 border-rose-500/45',
      dot: 'bg-rose-400',
      bar: 'bg-gradient-to-r from-rose-600 to-rose-400',
      text: 'text-rose-300',
    };
  }
  if (rate >= 70) {
    return {
      label: '警戒 (70-85%)',
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/45',
      dot: 'bg-amber-400',
      bar: 'bg-gradient-to-r from-amber-600 to-amber-400',
      text: 'text-amber-300',
    };
  }
  return {
    label: '正常 (<70%)',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45',
    dot: 'bg-emerald-400',
    bar: 'bg-gradient-to-r from-emerald-600 to-emerald-400',
    text: 'text-emerald-300',
  };
}

interface MortuaryModuleProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onChanged: () => Promise<void>;
}

type MortuarySubTab = 'cases' | 'facilities' | 'cold_chain' | 'contacts';

const ASSET_TYPE_LABELS: Record<MortuaryColdChainAsset['asset_type'], string> = {
  cold_storage_fleet: '冷庫＋低溫車隊',
  fixed_cold_storage: '固定大型冷庫',
  mobile_fleet: '機動冷凍車隊',
  mega_backup: '跨區超大型備援冷庫',
};

const HP_STATUS_META: Record<
  MortuaryHandoverPoint['status'],
  { label: string; cls: string }
> = {
  active: { label: '已開設運作中', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  planned: { label: '完成預勘備便', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  relocated: { label: '已轉移撤收', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' },
};

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function chk(flag: boolean): string {
  return flag ? '☑' : '☐';
}

/** 開啟與附件二《旅級軍民交接點遺體與遺物點交簽收表》完全對應之 A4 單頁標楷體列印視窗 */
function printAnnex2Sheet(c: MortuaryCase, unitFullPath: string) {
  const b = c.belongings_data;
  const coords =
    c.death_lat !== null && c.death_lng !== null
      ? `${c.death_lat.toFixed(5)}, ${c.death_lng.toFixed(5)}${c.death_mgrs ? ` (${c.death_mgrs})` : ''}`
      : c.death_mgrs || '—';

  const html = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<title>遺體與遺物點交簽收表 - ${escapeHtml(c.case_no)}</title>
<style>
  @page { size: A4 portrait; margin: 1.0cm 1.2cm; }
  * { box-sizing: border-box; }
  body {
    font-family: "DFKai-SB", "BiauKai", "標楷體", "Noto Serif TC", serif;
    color: #000;
    background: #fff;
    margin: 0;
    padding: 0;
    font-size: 10pt;
    line-height: 1.32;
  }
  .top-tag { text-align: right; font-size: 9.5pt; font-weight: bold; }
  h1 { text-align: center; font-size: 15pt; margin: 2px 0 3px; letter-spacing: 1px; }
  .desc { text-align: center; font-size: 8.8pt; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; border: 1.5px solid #000; table-layout: fixed; }
  th, td { border: 1px solid #000; padding: 4px 6px; vertical-align: middle; word-break: break-word; }
  .banner { background: #d9d9d9; font-weight: bold; font-size: 10.5pt; text-align: left; }
  .subhdr { background: #f3f4f6; font-weight: bold; text-align: center; font-size: 9.5pt; }
  .lbl { background: #fafafa; font-weight: bold; text-align: center; width: 18%; }
  .sig-cell { vertical-align: top; height: 118px; }
  .sig-line { margin-top: 28px; border-bottom: 1px dashed #666; }
  .foot { font-size: 8.5pt; margin-top: 5px; }
  .toolbar { text-align: right; margin: 8px 0; font-family: sans-serif; }
  .toolbar button { padding: 6px 14px; font-size: 13px; cursor: pointer; background: #0284c7; color: #fff; border: 0; border-radius: 6px; }
  @media print { .toolbar { display: none; } }
</style>
</head>
<body>
  <div class="toolbar">
    <button onclick="window.print()">列印／另存 PDF（A4 單頁）</button>
  </div>
  <div class="top-tag">附件二（防水單頁表單）</div>
  <h1>旅級軍民交接點「遺體與遺物點交簽收表」</h1>
  <div class="desc"><strong>【一式三聯】</strong>第一聯：旅人事科存查 ｜ 第二聯：隨車移交地方民政／後備 ｜ 第三聯：原建制營／連留存</div>

  <table>
    <tr><td colspan="6" class="banner">一、交接作業基本資訊</td></tr>
    <tr>
      <td colspan="3"><strong>點交單號：</strong>${escapeHtml(c.case_no)}</td>
      <td colspan="3"><strong>交接日期／時間：</strong>${escapeHtml(formatDateTime(c.handover_time || c.updated_at))}</td>
    </tr>
    <tr>
      <td colspan="3"><strong>交接點代號／座標：</strong>${escapeHtml(c.handover_point_label || '尚未指定')}</td>
      <td colspan="3"><strong>原建制單位：</strong>${escapeHtml(unitFullPath)}</td>
    </tr>

    <tr><td colspan="6" class="banner">二、遺體識別與戰場紀錄</td></tr>
    <tr>
      <td class="subhdr">欄位項目</td>
      <td colspan="3" class="subhdr">填報內容</td>
      <td colspan="2" class="subhdr">檢核確認</td>
    </tr>
    <tr>
      <td class="lbl">姓名／級職</td>
      <td colspan="3">姓名：<strong>${escapeHtml(c.person_name)}</strong>　　級職：${escapeHtml(c.rank)} ${escapeHtml(c.duty_title)}</td>
      <td colspan="2">${chk(c.roster_verified)} 已核對兵籍名冊<br/>${chk(Boolean(c.unidentified_code))} 身分待查（編號：${escapeHtml(c.unidentified_code || '無')}）</td>
    </tr>
    <tr>
      <td class="lbl">兵籍號／血型</td>
      <td colspan="3">兵籍代號：${escapeHtml(c.service_no || '—')}　　血型：${escapeHtml(c.blood_type || '未知')}</td>
      <td colspan="2">${chk(c.dogtag_left_on_body)} 兵籍名牌 1 片已留置遺體<br/>${chk(c.dogtag_attached_form)} 兵籍名牌 1 片已附於本表後送</td>
    </tr>
    <tr>
      <td class="lbl">陣亡時間／座標</td>
      <td colspan="3">時間：${escapeHtml(formatDateTime(c.death_time))}<br/>地點／座標：${escapeHtml(c.death_location)}（${escapeHtml(coords)}）</td>
      <td colspan="2">${chk(c.photo_recorded)} 已拍照存證（面容／名牌／座標）<br/>照片編號：${escapeHtml(c.photo_ref || '—')}${c.photo_data_url && c.photo_data_url.startsWith('data:image/') ? `<div style="margin-top:4px;"><img src="${escapeHtml(c.photo_data_url)}" alt="現場存證照片" style="max-height:66px;max-width:120px;border:1px solid #333;object-fit:cover;" /></div>` : ''}</td>
    </tr>
    <tr>
      <td class="lbl">遺體狀態／判定</td>
      <td colspan="3">${chk(c.body_condition === 'intact')} 完整　${chk(c.body_condition === 'partial')} 殘缺（${escapeHtml(c.body_condition_notes || '無')}）</td>
      <td colspan="2">${chk(c.medic_confirmed)} 軍醫／救護人員已確認死亡<br/>判定人：${escapeHtml(c.medic_name || '—')}</td>
    </tr>

    <tr><td colspan="6" class="banner">三、個人遺物清點與封存（須與遺體外部識別標籤編號一致）</td></tr>
    <tr>
      <td colspan="6"><strong>遺物防水封口袋編號：</strong>${escapeHtml(c.belongings_bag_no || '未填寫')}　　${chk(c.belongings_tag_matched)} 已核對與遺體外部防水標籤編號完全一致</td>
    </tr>
    <tr>
      <td colspan="6">
        ${chk(Boolean(b.cash_twd && Number(b.cash_twd) > 0))} 現金：新臺幣 ${escapeHtml(b.cash_twd || '0')} 元（其他：${escapeHtml(b.cash_other || '無')}）<br/>
        ${chk(b.has_military_id || b.has_national_id || b.has_health_card || b.bank_card_count > 0)} 證件：${chk(b.has_military_id)} 軍人身分證　${chk(b.has_national_id)} 國民身分證　${chk(b.has_health_card)} 健保卡　金融／信用卡（共 ${escapeHtml(b.bank_card_count || 0)} 張）<br/>
        ${chk(Boolean(b.phone_desc || b.watch_desc))} 電子設備：手機（${escapeHtml(b.phone_desc || '無')}）　手錶／穿戴（${escapeHtml(b.watch_desc || '無')}）<br/>
        ${chk(Boolean(b.personal_items))} 個人物品：${escapeHtml(b.personal_items || '無')}<br/>
        <strong>${chk(b.no_belongings)} 無隨身遺物</strong>（已確認完成全身搜檢無誤）
      </td>
    </tr>

    <tr><td colspan="6" class="banner">四、防疫處置與冷鏈載具檢核（目標 24 小時內離場，嚴禁與糧水衛材混裝）</td></tr>
    <tr>
      <td colspan="6"><strong>防疫與包裝：</strong>${chk(c.body_bag_sealed)} 已完成屍袋裝袋密封　${chk(c.external_tag_secured)} 外部防水標籤牢固繫妥　${chk(c.external_disinfected)} 外部已完成消毒作業</td>
    </tr>
    <tr>
      <td colspan="6"><strong>承運冷鏈載具：</strong>車牌號碼 ${escapeHtml(c.carrier_plate || '__________')}　／　駕駛姓名：${escapeHtml(c.carrier_driver || '________')}　／　聯絡電話：${escapeHtml(c.carrier_phone || '____________')}</td>
    </tr>
    <tr>
      <td colspan="6">
        <strong>車廂溫控確認：</strong>上車時車廂溫度 ${c.cabin_temp_c !== null ? `${escapeHtml(c.cabin_temp_c)} °C` : '____ °C'}　${chk(c.generator_ok)} 獨立發電機／冷凍機組運作正常　${chk(c.no_food_med_mixing)} 確認未與糧水衛材混裝<br/>
        <strong>預計後送目的地（僅限甲類／乙-1類）：</strong>${escapeHtml(c.destination_facility_name || '尚未指定')}
      </td>
    </tr>

    <tr><td colspan="6" class="banner">五、三方點交簽收欄（移交、承運、接收三方現場核對無誤後簽章）</td></tr>
    <tr>
      <td colspan="2" class="subhdr">移交單位（旅級交接點）</td>
      <td colspan="2" class="subhdr">承運單位（物動冷凍車／護衛）</td>
      <td colspan="2" class="subhdr">接收單位（縣市民政／後備）</td>
    </tr>
    <tr>
      <td colspan="2" class="sig-cell">
        <strong>單位／級職：</strong>${escapeHtml(c.handover_officer_unit || '—')}<br/>
        <strong>點交官：</strong>${escapeHtml(c.handover_officer_name || '')}
        <div class="sig-line"></div>
        <div style="margin-top:6px;"><strong>簽收時間：</strong>${escapeHtml(formatDateTime(c.handover_signed_at))}</div>
      </td>
      <td colspan="2" class="sig-cell">
        <strong>車屬單位：</strong>${escapeHtml(c.carrier_unit_name || '—')}<br/>
        <strong>駕駛／押車官：</strong>${escapeHtml(c.carrier_signer_name || '')}
        <div class="sig-line"></div>
        <div style="margin-top:6px;"><strong>簽收時間：</strong>${escapeHtml(formatDateTime(c.carrier_signed_at))}</div>
      </td>
      <td colspan="2" class="sig-cell">
        <strong>接收機關：</strong>${escapeHtml(c.receiver_org_name || '—')}<br/>
        <strong>接收人：</strong>${escapeHtml(c.receiver_signer_name || '')}
        <div class="sig-line"></div>
        <div style="margin-top:6px;"><strong>簽收時間：</strong>${escapeHtml(formatDateTime(c.receiver_signed_at))}</div>
      </td>
    </tr>
  </table>
  <div class="foot">※ 戰時注意事項：本表採防水紙本列印或護貝使用；若遇火線危急無法帶離遺體，嚴禁就地土葬，僅回報精確座標並註記於備查清冊。${c.notes ? ` ｜ 備註：${escapeHtml(c.notes)}` : ''}</div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

/** 大量遺體整車批次點交清冊（A4 橫式標楷體・一式三聯，供整車一次三方簽收） */
function printBatchManifestSheet(cases: MortuaryCase[], units: DashboardBundle['units']) {
  if (cases.length === 0) return;
  const first = cases[0];
  const rowsHtml = cases
    .map(
      (c, idx) => `<tr>
      <td style="text-align:center;">${idx + 1}</td>
      <td style="font-family:monospace;">${escapeHtml(c.case_no)}</td>
      <td><strong>${escapeHtml(c.rank)} ${escapeHtml(c.person_name)}</strong></td>
      <td>${escapeHtml(getUnitFullPath(units, c.unit_id))}</td>
      <td style="text-align:center;">${escapeHtml(c.service_no || '—')}</td>
      <td style="font-family:monospace;">${escapeHtml(c.belongings_bag_no || '待補')}</td>
      <td style="text-align:center;">${chk(c.medic_confirmed)}</td>
      <td style="text-align:center;">${chk(c.body_bag_sealed && c.external_disinfected)}</td>
      <td style="text-align:center;">☐</td>
    </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8" />
<title>整車遺體與遺物批次點交清冊（共 ${cases.length} 具）</title>
<style>
  @page { size: A4 landscape; margin: 1.0cm 1.2cm; }
  * { box-sizing: border-box; }
  body { font-family: "DFKai-SB", "BiauKai", "標楷體", serif; color: #000; background: #fff; margin: 0; font-size: 9.8pt; line-height: 1.32; }
  .toolbar { text-align: right; margin: 8px 0; font-family: sans-serif; }
  .toolbar button { padding: 6px 14px; font-size: 13px; cursor: pointer; background: #0284c7; color: #fff; border: 0; border-radius: 6px; }
  @media print { .toolbar { display: none; } }
  h1 { text-align: center; font-size: 15pt; margin: 2px 0 4px; letter-spacing: 1px; }
  .desc { text-align: center; font-size: 9pt; margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; border: 1.5px solid #000; }
  th, td { border: 1px solid #000; padding: 4px 6px; vertical-align: middle; }
  th { background: #eef2f7; font-weight: bold; text-align: center; }
  .sig-cell { vertical-align: top; height: 92px; }
</style></head><body>
  <div class="toolbar"><button onclick="window.print()">列印／另存 PDF（A4 橫式整車清冊）</button></div>
  <h1>旅級軍民交接點「整車遺體與遺物批次點交清冊」</h1>
  <div class="desc"><strong>【一式三聯】</strong>第一聯：旅人事科存查 ｜ 第二聯：隨車移交地方民政／後備 ｜ 第三聯：冷鏈承運商留存　（本車合計：<strong>${cases.length} 具</strong>）</div>
  <table style="margin-bottom:6px;">
    <tr>
      <td><strong>軍民交接點：</strong>${escapeHtml(first.handover_point_label || '尚未指定')}</td>
      <td><strong>後送目的地（甲類／乙-1類）：</strong>${escapeHtml(first.destination_facility_name || '尚未指定')}</td>
      <td><strong>承運車牌／駕駛：</strong>${escapeHtml(first.carrier_plate || '______')} ／ ${escapeHtml(first.carrier_driver || '______')}</td>
      <td><strong>車廂溫度：</strong>${first.cabin_temp_c !== null ? `${escapeHtml(first.cabin_temp_c)} °C` : '____ °C'}　${chk(first.generator_ok)} 獨立發電　${chk(first.no_food_med_mixing)} 未混裝</td>
    </tr>
  </table>
  <table>
    <thead>
      <tr>
        <th style="width:4%">序</th>
        <th style="width:14%">點交單號</th>
        <th style="width:12%">級職姓名</th>
        <th style="width:22%">原建制單位</th>
        <th style="width:10%">兵籍代號</th>
        <th style="width:14%">遺物防水袋編號</th>
        <th style="width:7%">軍醫判定</th>
        <th style="width:8%">裝袋消毒</th>
        <th style="width:9%">現場核對</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <table style="margin-top:6px;">
    <tr>
      <th style="width:33.3%">移交單位（旅級交接點點交官）</th>
      <th style="width:33.3%">承運單位（民間物動冷凍車駕駛）</th>
      <th style="width:33.4%">接收單位（縣市民政／殯儀館）</th>
    </tr>
    <tr>
      <td class="sig-cell">點交官：${escapeHtml(first.handover_officer_name || '')}<br/><br/>簽章：__________________<br/>時間：${escapeHtml(formatDateTime(first.handover_signed_at))}</td>
      <td class="sig-cell">駕駛：${escapeHtml(first.carrier_signer_name || first.carrier_driver || '')}<br/><br/>簽章：__________________<br/>時間：${escapeHtml(formatDateTime(first.carrier_signed_at))}</td>
      <td class="sig-cell">接收人：${escapeHtml(first.receiver_signer_name || '')}<br/><br/>簽章：__________________<br/>時間：${escapeHtml(formatDateTime(first.receiver_signed_at))}</td>
    </tr>
  </table>
</body></html>`;

  const win = window.open('', '_blank', 'width=1160,height=800');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function MortuaryModule({
  profile,
  bundle,
  selectedUnitId,
  onChanged,
}: MortuaryModuleProps) {
  const [subTab, setSubTab] = useState<MortuarySubTab>('cases');
  const [axisFilter, setAxisFilter] = useState<string>('ALL');
  const [editingCase, setEditingCase] = useState<MortuaryCase | null>(null);
  const [carrierSignCase, setCarrierSignCase] = useState<MortuaryCase | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ title: string; url: string; ref: string } | null>(null);
  // 大量遺體多選與批次派車／司機整車批次簽收
  const [selectedCaseIds, setSelectedCaseIds] = useState<Set<string>>(new Set());
  const [batchDispatchOpen, setBatchDispatchOpen] = useState(false);
  const [batchHpId, setBatchHpId] = useState('');
  const [batchFacId, setBatchFacId] = useState('');
  const [batchStage, setBatchStage] = useState<MortuaryStage>('handover_point');
  const [batchPlate, setBatchPlate] = useState('');
  const [batchDriver, setBatchDriver] = useState('');
  const [batchPhone, setBatchPhone] = useState('');
  const [batchTemp, setBatchTemp] = useState('-18');
  const [batchGeneratorOk, setBatchGeneratorOk] = useState(false);
  const [batchNoMixing, setBatchNoMixing] = useState(false);
  const [carrierBatchOpen, setCarrierBatchOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // 殯儀館冷凍櫃即時量能監控（讀取 public/data/freezer_status.json）
  const [freezerList, setFreezerList] = useState<LiveFreezerRecord[]>([]);
  const [freezerUpdatedAt, setFreezerUpdatedAt] = useState<string>('');
  const [freezerLoading, setFreezerLoading] = useState(false);
  const [freezerFetchError, setFreezerFetchError] = useState(false);

  // 園區一鍵視訊通話彈窗與自訂視訊連結
  const [videoCallFacility, setVideoCallFacility] = useState<LiveFreezerRecord | null>(null);
  const [customVideoUrls, setCustomVideoUrls] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(VIDEO_URLS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });
  const [editingVideoUrl, setEditingVideoUrl] = useState('');
  const [copiedVideoLink, setCopiedVideoLink] = useState(false);

  function openFacilityVideoCall(f: LiveFreezerRecord) {
    setVideoCallFacility(f);
    setEditingVideoUrl(getFacilityVideoUrl(f, customVideoUrls));
    setCopiedVideoLink(false);
  }

  function handleSaveCustomVideoUrl() {
    if (!videoCallFacility) return;
    const trimmed = editingVideoUrl.trim();
    const next = { ...customVideoUrls };
    if (trimmed) {
      next[videoCallFacility.id] = trimmed;
    } else {
      delete next[videoCallFacility.id];
    }
    setCustomVideoUrls(next);
    try {
      localStorage.setItem(VIDEO_URLS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    setFeedback({
      type: 'ok',
      text: `已更新「${videoCallFacility.facility}」專屬視訊通話連結`,
    });
  }

  async function handleCopyVideoUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedVideoLink(true);
      setTimeout(() => setCopiedVideoLink(false), 2500);
    } catch {
      setFeedback({ type: 'err', text: '無法自動複製連結，請手動複製網址列。' });
    }
  }

  const loadFreezerStatus = useCallback(async () => {
    setFreezerLoading(true);
    try {
      const url = `${import.meta.env.BASE_URL}data/freezer_status.json?t=${Date.now()}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        updated_at?: string;
        facilities?: LiveFreezerRecord[];
      };
      const items = Array.isArray(json.facilities) ? json.facilities : [];
      setFreezerList(items);
      setFreezerUpdatedAt(json.updated_at || items[0]?.updated_at || '');
      setFreezerFetchError(false);
    } catch {
      setFreezerFetchError(true);
    } finally {
      setFreezerLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFreezerStatus();
  }, [loadFreezerStatus]);

  useEffect(() => {
    setSelectedCaseIds(new Set());
  }, [selectedUnitId]);

  const scopedUnits = useMemo(
    () => getScopedUnits(bundle.units, selectedUnitId),
    [bundle.units, selectedUnitId]
  );
  const scopedIds = useMemo(() => new Set(scopedUnits.map((u) => u.id)), [scopedUnits]);
  const scopedCases = useMemo(
    () => bundle.mortuaryCases.filter((c) => scopedIds.has(c.unit_id)),
    [bundle.mortuaryCases, scopedIds]
  );

  const canEdit = canEditModule(profile, 'mortuary');

  // KPI 計算
  const kpis = useMemo(() => {
    const activeTransit = scopedCases.filter((c) =>
      ['frontline', 'handover_point', 'in_transit'].includes(c.stage)
    );
    const over24h = activeTransit.filter((c) => getElapsedHours(c.death_time) >= 24).length;
    const exceptionPts = scopedCases.filter((c) =>
      ['unrecovered', 'temp_burial'].includes(c.stage)
    ).length;
    const completed = scopedCases.filter((c) =>
      ['civil_received', 'closed'].includes(c.stage)
    ).length;
    const counselingCount = scopedCases.filter((c) => c.counseling_needed).length;
    return {
      total: scopedCases.length,
      pending: activeTransit.length,
      over24h,
      exceptionPts,
      completed,
      counselingCount,
    };
  }, [scopedCases]);

  const axes = useMemo(() => {
    const set = new Set<string>();
    bundle.mortuaryHandoverPoints.forEach((h) => h.axis && set.add(h.axis));
    bundle.mortuaryColdChain.forEach((a) => a.axis && set.add(a.axis));
    return Array.from(set);
  }, [bundle.mortuaryHandoverPoints, bundle.mortuaryColdChain]);

  const filteredHandoverPoints = useMemo(
    () =>
      axisFilter === 'ALL'
        ? bundle.mortuaryHandoverPoints
        : bundle.mortuaryHandoverPoints.filter((h) => h.axis === axisFilter),
    [bundle.mortuaryHandoverPoints, axisFilter]
  );

  const filteredColdChain = useMemo(
    () =>
      axisFilter === 'ALL'
        ? bundle.mortuaryColdChain
        : bundle.mortuaryColdChain.filter((a) => a.axis === axisFilter),
    [bundle.mortuaryColdChain, axisFilter]
  );

  function handleDownloadCot(c: MortuaryCase) {
    const unitPath = getUnitFullPath(bundle.units, c.unit_id);
    const xml = buildMortuaryCaseCotXml(c, unitPath);
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ATAK-MORTUARY-${c.case_no}-${c.person_name}.cot`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleSaveCase(e: FormEvent) {
    e.preventDefault();
    if (!editingCase) return;

    // 強制防呆：緊急臨時埋葬必須填寫旅長核定人
    if (editingCase.stage === 'temp_burial' && !editingCase.burial_approved_by.trim()) {
      const msg =
        '依軍墓勤務 SOP，執行孤立緊急臨時埋葬須經旅長（或以上主官）核定，請填寫核定主官職稱與姓名。';
      setModalError(msg);
      setFeedback({ type: 'err', text: msg });
      return;
    }

    setBusy(true);
    setModalError(null);
    setFeedback(null);
    try {
      const unitName = getUnitFullPath(bundle.units, editingCase.unit_id);
      await saveMortuaryCase(profile, unitName, editingCase);
      await onChanged();
      setFeedback({
        type: 'ok',
        text: `已儲存點交單「${editingCase.case_no}」（${editingCase.person_name}）`,
      });
      setEditingCase(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '儲存軍墓案件失敗';
      setModalError(msg);
      setFeedback({ type: 'err', text: msg });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSurvey(asset: MortuaryColdChainAsset) {
    setBusy(true);
    setFeedback(null);
    try {
      await toggleColdChainSurveyed(profile, asset, !asset.surveyed);
      await onChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '更新現勘狀態失敗',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCycleHpStatus(hp: MortuaryHandoverPoint) {
    const order: MortuaryHandoverPoint['status'][] = ['planned', 'active', 'relocated'];
    const next = order[(order.indexOf(hp.status) + 1) % order.length];
    setBusy(true);
    setFeedback(null);
    try {
      await updateHandoverPointStatus(profile, hp, next);
      await onChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '更新交接點狀態失敗',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCasePhotoUpload(file: File | null | undefined) {
    if (!file || !editingCase) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const nextRef =
        editingCase.photo_ref.trim() || file.name || `FIELD-${Date.now().toString().slice(-6)}.jpg`;
      setEditingCase({
        ...editingCase,
        photo_recorded: true,
        photo_ref: nextRef,
        photo_data_url: dataUrl,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '照片處理失敗',
      });
    }
  }

  function toggleSelectCase(id: string) {
    setSelectedCaseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleBatchDispatchSubmit(e: FormEvent) {
    e.preventDefault();
    const targets = scopedCases.filter((c) => selectedCaseIds.has(c.id));
    if (targets.length === 0) return;

    if (batchStage === 'temp_burial') {
      const msg =
        '依軍墓勤務 SOP，孤立緊急臨時埋葬須逐案填報旅長以上主官核定資訊，不可透過批次派車設定。';
      setModalError(msg);
      setFeedback({ type: 'err', text: msg });
      return;
    }

    const fac = freezerList.find((f) => f.id === batchFacId || f.facility === batchFacId);
    const hp = bundle.mortuaryHandoverPoints.find((h) => h.id === batchHpId);
    const parsedTemp = batchTemp.trim() === '' ? null : Number(batchTemp);

    setBusy(true);
    setModalError(null);
    setFeedback(null);
    try {
      const updatedList: MortuaryCase[] = targets.map((c) => ({
        ...c,
        stage: batchStage,
        ...(hp ? { handover_point_id: hp.id, handover_point_label: `${hp.code} ${hp.name}` } : {}),
        ...(fac ? { destination_facility_id: null, destination_facility_name: fac.facility } : {}),
        ...(batchPlate.trim() ? { carrier_plate: batchPlate.trim() } : {}),
        ...(batchDriver.trim() ? { carrier_driver: batchDriver.trim() } : {}),
        ...(batchPhone.trim() ? { carrier_phone: batchPhone.trim() } : {}),
        ...(parsedTemp !== null && Number.isFinite(parsedTemp) ? { cabin_temp_c: parsedTemp } : {}),
      }));
      const cnt = await batchSaveMortuaryCases(profile, bundle.units, updatedList);
      await onChanged();
      setBatchDispatchOpen(false);
      setSelectedCaseIds(new Set());
      setFeedback({
        type: 'ok',
        text: `已完成 ${cnt} 筆軍墓案件批次派車與分流設定${fac ? `（目的地：${fac.facility}）` : ''}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '批次派工失敗';
      setModalError(msg);
      setFeedback({ type: 'err', text: msg });
    } finally {
      setBusy(false);
    }
  }

  async function handleCarrierBatchSignSubmit(e: FormEvent) {
    e.preventDefault();
    const targets = scopedCases.filter(
      (c) =>
        selectedCaseIds.has(c.id) &&
        ['handover_point', 'in_transit', 'civil_received'].includes(c.stage)
    );
    if (targets.length === 0) return;
    if (!batchGeneratorOk || !batchNoMixing) {
      const msg = '請先完成勾選「獨立發電機／冷凍機組運作正常」與「未與糧水衛材混裝」檢核項目。';
      setModalError(msg);
      return;
    }
    const parsedTemp = batchTemp.trim() === '' ? -18 : Number(batchTemp);
    const now = new Date().toISOString();
    setBusy(true);
    setModalError(null);
    setFeedback(null);
    try {
      const updatedList: MortuaryCase[] = targets.map((c) => ({
        ...c,
        carrier_plate: batchPlate.trim() || c.carrier_plate,
        carrier_driver: batchDriver.trim() || profile.display_name || c.carrier_driver,
        carrier_signer_name: batchDriver.trim() || profile.display_name || c.carrier_signer_name,
        carrier_phone: batchPhone.trim() || c.carrier_phone,
        cabin_temp_c: Number.isFinite(parsedTemp) ? parsedTemp : -18,
        generator_ok: batchGeneratorOk,
        no_food_med_mixing: batchNoMixing,
        carrier_signed_at: now,
        stage: c.stage === 'handover_point' ? 'in_transit' : c.stage,
      }));
      const cnt = await batchSaveMortuaryCases(profile, bundle.units, updatedList);
      await onChanged();
      setCarrierBatchOpen(false);
      setSelectedCaseIds(new Set());
      setFeedback({
        type: 'ok',
        text: `已完成整車 ${cnt} 筆遺體批次簽收並啟運後送（車牌：${batchPlate || '未填'}）`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '整車簽收失敗';
      setModalError(msg);
      setFeedback({ type: 'err', text: msg });
    } finally {
      setBusy(false);
    }
  }

  async function handleCarrierSignSubmit(e: FormEvent) {
    e.preventDefault();
    if (!carrierSignCase) return;
    setBusy(true);
    setFeedback(null);
    try {
      const unitPath = getUnitFullPath(bundle.units, carrierSignCase.unit_id);
      const now = new Date().toISOString();
      const updated: MortuaryCase = {
        ...carrierSignCase,
        carrier_signed_at: carrierSignCase.carrier_signed_at || now,
        stage:
          carrierSignCase.stage === 'handover_point' || carrierSignCase.stage === 'frontline'
            ? 'in_transit'
            : carrierSignCase.stage,
      };
      await saveMortuaryCase(profile, unitPath, updated);
      await onChanged();
      setFeedback({
        type: 'ok',
        text: `已完成單號 ${updated.case_no} 冷鏈承運簽收，狀態已同步為「冷鏈後送運送中」`,
      });
      setCarrierSignCase(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '簽收儲存失敗',
      });
    } finally {
      setBusy(false);
    }
  }

  // =========================================================================
  // 民間冷鏈承運商專屬精簡視圖（軍民資訊隔離模式）
  // 僅顯示交接點座標／導航、點交單號、目的地、封袋核對與承運簽收欄
  // =========================================================================
  if (profile.is_civil_carrier) {
    // 軍民資訊隔離：前線階段（frontline）之陣地與座標嚴禁暴露給民間承運商，僅顯示已進交接點之後送任務
    const carrierCases = scopedCases.filter((c) =>
      ['handover_point', 'in_transit', 'civil_received'].includes(c.stage)
    );
    return (
      <div className="space-y-4 sm:space-y-5 max-w-3xl mx-auto">
        <div className="rounded-2xl border border-sky-500/40 bg-gradient-to-br from-sky-950/50 via-slate-900 to-slate-900 p-4 sm:p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <Truck className="w-5 h-5 text-sky-400 shrink-0" />
              冷鏈承運任務與點交簽收
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/35 font-semibold">
              <Lock className="w-3 h-3" />
              軍民資訊隔離視圖
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            本帳號僅授權檢視<strong>交接點位置、點交單號、溫控條件與承運簽收欄</strong>；部隊建制、作戰部署與兵籍個資已依資安規範自動隱藏。
          </p>
        </div>

        {feedback && (
          <div
            className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-xs sm:text-sm ${
              feedback.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {carrierCases.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
            目前無指派中之冷鏈後送任務，請待綜合協調組通知後重新整理。
          </div>
        ) : (
          <div className="space-y-3">
            {canEdit && carrierCases.length > 1 && (
              <div className="bg-slate-900 border border-sky-500/35 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-300">
                  <button
                    type="button"
                    onClick={() => {
                      const allSel = carrierCases.every((c) => selectedCaseIds.has(c.id));
                      setSelectedCaseIds(allSel ? new Set() : new Set(carrierCases.map((c) => c.id)));
                    }}
                    className="inline-flex items-center gap-1.5 text-sky-300 font-semibold"
                  >
                    {carrierCases.every((c) => selectedCaseIds.has(c.id)) ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                    全選本頁待運 ({carrierCases.length} 筆)
                  </button>
                  {selectedCaseIds.size > 0 && (
                    <span className="text-emerald-300">已選 {selectedCaseIds.size} 筆</span>
                  )}
                </div>
                {selectedCaseIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBatchDriver(profile.display_name || '');
                      setBatchTemp('-18');
                      setBatchGeneratorOk(false);
                      setBatchNoMixing(false);
                      setModalError(null);
                      setCarrierBatchOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    整車批次簽收並啟運 ({selectedCaseIds.size} 筆)
                  </button>
                )}
              </div>
            )}

            {carrierCases.map((c) => {
              const stageMeta = getMortuaryStageMeta(c.stage);
              const hp = bundle.mortuaryHandoverPoints.find((h) => h.id === c.handover_point_id);
              // 嚴格軍民隔離：僅以「軍民交接點」座標提供導航，絕不回退至前線陣亡座標
              const navUrl = hp
                ? buildGoogleMapsUrl(hp.latitude, hp.longitude, c.handover_point_label || hp.name)
                : null;
              const signed = Boolean(c.carrier_signed_at);

              return (
                <div
                  key={c.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => toggleSelectCase(c.id)}
                          className="text-slate-400 hover:text-sky-300"
                          title="勾選整車批次簽收"
                        >
                          {selectedCaseIds.has(c.id) ? (
                            <CheckSquare className="w-4 h-4 text-sky-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      )}
                      <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-800 text-sky-300 border border-slate-700 font-semibold">
                        點交單號：{c.case_no}
                      </span>
                      {signed && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                          ✓ 司機已簽收
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${stageMeta.badgeClass}`}
                    >
                      {stageMeta.shortLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-1">
                      <div className="text-[11px] text-slate-400">軍民交接點位置</div>
                      <div className="font-semibold text-white">
                        {c.handover_point_label || '待旅指揮所指定交接點'}
                      </div>
                      {hp?.mgrs && (
                        <div className="text-[11px] font-mono text-slate-400">
                          交接點座標：{hp.mgrs}
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-1">
                      <div className="text-[11px] text-slate-400">後送目的地（甲類／乙-1類）</div>
                      <div className="font-semibold text-emerald-300">
                        {c.destination_facility_name || '待綜合協調組指派'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        外部／遺物封袋編號核對：
                        <span className="font-mono text-white ml-1">
                          {c.belongings_bag_no || '現場核對'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 bg-slate-950/50 border border-slate-800/80 rounded-xl px-3 py-2">
                    <span>車牌：<strong className="font-mono text-white">{c.carrier_plate || '未填'}</strong></span>
                    <span>·</span>
                    <span>車廂溫度：<strong className="text-sky-300">{c.cabin_temp_c !== null ? `${c.cabin_temp_c}°C` : '未測'}</strong></span>
                    <span>·</span>
                    <span className={c.generator_ok ? 'text-emerald-400' : 'text-slate-500'}>
                      {chk(c.generator_ok)} 獨立發電
                    </span>
                    <span className={c.no_food_med_mixing ? 'text-emerald-400' : 'text-slate-500'}>
                      {chk(c.no_food_med_mixing)} 未混裝
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setFeedback(null);
                          setCarrierSignCase({
                            ...c,
                            carrier_driver: c.carrier_driver || profile.display_name || '',
                            carrier_signer_name: c.carrier_signer_name || profile.display_name || '',
                            carrier_unit_name: c.carrier_unit_name || profile.title || '民間物動冷鏈車隊',
                            cabin_temp_c: c.cabin_temp_c ?? -18,
                            generator_ok: c.generator_ok,
                            no_food_med_mixing: c.no_food_med_mixing,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition"
                      >
                        <ClipboardCheck className="w-4 h-4" />
                        {signed ? '更新溫控／簽收資訊' : '到場確認與承運簽收'}
                      </button>
                    )}

                    {navUrl && (
                      <a
                        href={navUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-xs font-semibold transition"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Google Maps 導航至交接點
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 司機專屬精簡簽收彈窗 */}
        {carrierSignCase && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm">
            <form
              onSubmit={handleCarrierSignSubmit}
              className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white">冷鏈承運到場簽收</h2>
                  <div className="text-xs text-slate-400 font-mono mt-0.5">
                    點交單號：{carrierSignCase.case_no}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCarrierSignCase(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 mb-1">承運冷凍車牌 *</label>
                    <input
                      type="text"
                      required
                      value={carrierSignCase.carrier_plate}
                      onChange={(e) =>
                        setCarrierSignCase({ ...carrierSignCase, carrier_plate: e.target.value })
                      }
                      placeholder="例：KLC-8821"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">上車車廂溫度 (°C) *</label>
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={carrierSignCase.cabin_temp_c ?? ''}
                      onChange={(e) =>
                        setCarrierSignCase({
                          ...carrierSignCase,
                          cabin_temp_c: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      placeholder="-18"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">駕駛／簽收人姓名 *</label>
                    <input
                      type="text"
                      required
                      value={carrierSignCase.carrier_signer_name}
                      onChange={(e) =>
                        setCarrierSignCase({
                          ...carrierSignCase,
                          carrier_driver: e.target.value,
                          carrier_signer_name: e.target.value,
                        })
                      }
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">駕駛聯絡電話</label>
                    <input
                      type="text"
                      value={carrierSignCase.carrier_phone}
                      onChange={(e) =>
                        setCarrierSignCase({ ...carrierSignCase, carrier_phone: e.target.value })
                      }
                      placeholder="0912-345-678"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2 bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                  <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={carrierSignCase.generator_ok}
                      onChange={(e) =>
                        setCarrierSignCase({ ...carrierSignCase, generator_ok: e.target.checked })
                      }
                      className="accent-sky-500"
                    />
                    <span>獨立發電機／冷凍機組運作正常</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={carrierSignCase.no_food_med_mixing}
                      onChange={(e) =>
                        setCarrierSignCase({
                          ...carrierSignCase,
                          no_food_med_mixing: e.target.checked,
                        })
                      }
                      className="accent-sky-500"
                    />
                    <span>確認車廂未與糧水衛材混裝，外部編號已核對無誤</span>
                  </label>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setCarrierSignCase(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {busy ? '簽收同步中...' : '確認簽收並啟運後送'}
                </button>
              </div>
            </form>
          </div>
        )}
        {/* 司機整車批次簽收彈窗 */}
        {carrierBatchOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm">
            <form
              onSubmit={handleCarrierBatchSignSubmit}
              className="w-full max-w-lg bg-slate-900 border border-sky-500/50 rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-white">
                    整車批次承運簽收（共 {selectedCaseIds.size} 筆）
                  </h2>
                  <div className="text-xs text-slate-400 mt-0.5">
                    核對全部封袋編號與車廂溫控後，一鍵同步全車狀態為「冷鏈後送運送中」
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCarrierBatchOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 mb-1">承運冷凍車牌 *</label>
                    <input
                      type="text"
                      required
                      value={batchPlate}
                      onChange={(e) => setBatchPlate(e.target.value)}
                      placeholder="例：KLC-8821"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">車廂溫度 (°C) *</label>
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={batchTemp}
                      onChange={(e) => setBatchTemp(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">駕駛／簽收人姓名 *</label>
                    <input
                      type="text"
                      required
                      value={batchDriver}
                      onChange={(e) => setBatchDriver(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">聯絡電話</label>
                    <input
                      type="text"
                      value={batchPhone}
                      onChange={(e) => setBatchPhone(e.target.value)}
                      placeholder="0912-345-678"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-white"
                    />
                  </div>
                </div>
                {modalError && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl border bg-rose-500/10 border-rose-500/40 text-rose-200 text-xs">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2 text-slate-200">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={batchGeneratorOk}
                      onChange={(e) => setBatchGeneratorOk(e.target.checked)}
                      className="rounded border-slate-600 bg-slate-900 text-sky-500"
                    />
                    <span>確認本車獨立發電機／冷凍機組運作正常</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={batchNoMixing}
                      onChange={(e) => setBatchNoMixing(e.target.checked)}
                      className="rounded border-slate-600 bg-slate-900 text-sky-500"
                    />
                    <span>確認未與糧水衛材混裝，並已核對車上 {selectedCaseIds.size} 具外部與遺物封袋編號無誤</span>
                  </label>
                </div>
              </div>
              <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setCarrierBatchOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {busy ? '批次簽收中...' : `確認整車簽收（${selectedCaseIds.size} 筆）`}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* 標題區 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 sm:gap-3">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold text-white flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 sm:w-6 sm:h-6 text-sky-400 shrink-0" />
            旅級軍墓勤務與冷鏈交接管制
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5 sm:mt-1">
            落實「前線最小化處置 20% → 24h 物動冷鏈離場 → 地方民政接管 80%」，與人員名冊死亡標記自動連動
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl border text-xs sm:text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 核心作戰 KPI 卡片：強化逾 24h 紅警視覺層次、心輔獨立小徽章 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex flex-col justify-between">
          <div className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">待離場／後送中</span>
          </div>
          <div className="mt-1 sm:mt-1.5 flex items-baseline gap-1 tabular-nums">
            <span className="text-xl sm:text-2xl font-bold text-amber-300">{kpis.pending}</span>
            <span className="text-[11px] sm:text-xs font-normal text-slate-500">
              / {kpis.total} 案
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 truncate">
            目標 24h 內完成冷鏈離場
          </div>
        </div>

        <div
          className={`rounded-xl sm:rounded-2xl border p-3 sm:p-4 flex flex-col justify-between transition ${
            kpis.over24h > 0
              ? 'bg-rose-500/15 border-rose-500/60 ring-1 ring-rose-500/40 shadow-md shadow-rose-950/50'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <div
              className={`text-[11px] sm:text-xs flex items-center gap-1.5 min-w-0 ${
                kpis.over24h > 0 ? 'text-rose-200 font-semibold' : 'text-slate-400'
              }`}
            >
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  kpis.over24h > 0 ? 'text-rose-400 animate-pulse' : 'text-slate-500'
                }`}
              />
              <span className="truncate">逾 24h 防疫紅警</span>
            </div>
            {kpis.over24h > 0 && (
              <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-500/50 text-[10px] font-bold text-rose-200 animate-pulse">
                緊急
              </span>
            )}
          </div>
          <div
            className={`mt-1 sm:mt-1.5 text-xl sm:text-2xl font-bold tabular-nums ${
              kpis.over24h > 0 ? 'text-rose-300' : 'text-emerald-400'
            }`}
          >
            {kpis.over24h}
          </div>
          <div
            className={`text-[10px] sm:text-[11px] mt-0.5 truncate ${
              kpis.over24h > 0 ? 'text-rose-200/80' : 'text-slate-500'
            }`}
          >
            {kpis.over24h > 0 ? '須立即調派冷凍車離場' : '高溫防疫底線管控'}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex flex-col justify-between">
          <div className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span className="truncate">未帶離／臨時埋葬</span>
          </div>
          <div className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-bold text-purple-300 tabular-nums">
            {kpis.exceptionPts}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 truncate">
            列管座標供戰後起掘搜尋
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <div className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1.5 min-w-0">
              <HeartHandshake className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">已接管結案</span>
            </div>
            <span
              className={`shrink-0 inline-flex items-center px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold border tabular-nums whitespace-nowrap ${
                kpis.counselingCount > 0
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
              title="政戰協勤官兵心輔列管件數"
            >
              心輔 {kpis.counselingCount}
            </span>
          </div>
          <div className="mt-1 sm:mt-1.5 text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums">
            {kpis.completed}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 truncate">
            民政接管與協勤減壓關懷
          </div>
        </div>
      </div>

      {/* 四大子分頁切換列（手機精簡標籤＋右側漸層捲動提示，避免右側分頁被察覺不到） */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="relative max-w-full sm:max-w-none">
          <div className="flex overflow-x-auto no-scrollbar max-w-full items-center gap-1 p-1 pr-7 sm:pr-1 rounded-xl bg-slate-900 border border-slate-800">
            {(
              [
                {
                  id: 'cases',
                  label: `三段式點交案件 (${scopedCases.length})`,
                  shortLabel: `點交案件 (${scopedCases.length})`,
                  icon: ClipboardCheck,
                },
                {
                  id: 'facilities',
                  label: `冷凍櫃即時監控 (${freezerList.length})`,
                  shortLabel: `冷凍櫃 (${freezerList.length})`,
                  icon: Snowflake,
                },
                {
                  id: 'cold_chain',
                  label: '冷鏈車隊與交接點',
                  shortLabel: '冷鏈／交接點',
                  icon: Truck,
                },
                {
                  id: 'contacts',
                  label: '軍民對口與分工',
                  shortLabel: '軍民對口',
                  icon: Phone,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap shrink-0 ${
                    active ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>
          {/* 手機版右側漸層捲動提示 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 bottom-0 w-9 rounded-r-xl bg-gradient-to-l from-slate-900 via-slate-900/80 to-transparent sm:hidden"
          />
        </div>

        {subTab === 'cold_chain' && axes.length > 0 && (
          <select
            value={axisFilter}
            onChange={(e) => setAxisFilter(e.target.value)}
            style={{ colorScheme: 'dark' }}
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
          >
            <option value="ALL" className="bg-slate-900 text-white">
              全部後送軸線
            </option>
            {axes.map((ax) => (
              <option key={ax} value={ax} className="bg-slate-900 text-white">
                {ax}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* ================================================================= */}
      {/* 分頁 1：三段式點交案件清單 */}
      {/* ================================================================= */}
      {subTab === 'cases' && (
        <div className="space-y-3 sm:space-y-4">
          {/* 大量遺體批次派車與整車點交清冊工具列 */}
          {scopedCases.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const allSel = scopedCases.every((c) => selectedCaseIds.has(c.id));
                    setSelectedCaseIds(allSel ? new Set() : new Set(scopedCases.map((c) => c.id)));
                  }}
                  className="inline-flex items-center gap-1.5 text-sky-300 hover:text-sky-200 font-semibold"
                >
                  {scopedCases.length > 0 && scopedCases.every((c) => selectedCaseIds.has(c.id)) ? (
                    <CheckSquare className="w-4 h-4" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                  全選案件（{scopedCases.length}）
                </button>
                <span className="text-slate-400">
                  已勾選 <strong className="text-white">{selectedCaseIds.size}</strong> 筆（支援大量遺體整車批次派工與清冊列印）
                </span>
              </div>

              {selectedCaseIds.size > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setBatchDispatchOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      批次派車與分流 ({selectedCaseIds.size})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      printBatchManifestSheet(
                        scopedCases.filter((c) => selectedCaseIds.has(c.id)),
                        bundle.units
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    列印整車批次點交清冊 (A4)
                  </button>
                </div>
              )}
            </div>
          )}

          {scopedCases.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 sm:p-10 text-center space-y-2">
              <div className="text-sm font-medium text-slate-300">目前此單位範圍內無軍墓勤務案件</div>
              <div className="text-xs text-slate-500">
                於「單位人員名冊」中將任一官兵標記為「死亡」時，系統將自動產生點交單號並立案進入三段式交接管制。
              </div>
            </div>
          ) : (
            scopedCases.map((c) => {
              const stageMeta = getMortuaryStageMeta(c.stage);
              const unitPath = getUnitFullPath(bundle.units, c.unit_id);
              const elapsed = getElapsedHours(c.death_time);
              const isOpenTransit = ['frontline', 'handover_point', 'in_transit'].includes(c.stage);
              const isOverdue = isOpenTransit && elapsed >= 24;
              const isUnassignedCarrier = isOpenTransit && !c.carrier_plate;
              const mapsUrl = buildGoogleMapsUrl(
                c.stage === 'temp_burial' && c.burial_lat !== null ? c.burial_lat : c.death_lat,
                c.stage === 'temp_burial' && c.burial_lng !== null ? c.burial_lng : c.death_lng,
                c.death_location
              );
              const rowEditable = canEditModule(profile, 'mortuary', c.unit_id, bundle.units);

              const slaClass = !isOpenTransit
                ? 'bg-slate-800 text-slate-300 border-slate-700'
                : elapsed >= 24
                  ? 'bg-rose-500/25 text-rose-200 border-rose-500/60 font-bold animate-pulse'
                  : elapsed >= 18
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';

              const signCount = [
                c.handover_signed_at,
                c.carrier_signed_at,
                c.receiver_signed_at,
              ].filter(Boolean).length;

              return (
                <div
                  key={c.id}
                  className={`rounded-2xl border p-3.5 sm:p-5 space-y-2.5 sm:space-y-3.5 transition ${
                    isOverdue
                      ? 'bg-gradient-to-b from-rose-950/30 via-slate-900 to-slate-900 border-rose-500/60 ring-1 ring-rose-500/25'
                      : isUnassignedCarrier
                        ? 'bg-slate-900 border-amber-500/35'
                        : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  {/* 逾時或待派車警示頂條（手機快速辨識瓶頸） */}
                  {(isOverdue || isUnassignedCarrier) && (
                    <div className="flex flex-wrap items-center gap-1.5 -mt-0.5 pb-2 border-b border-slate-800/80 text-[11px]">
                      {isOverdue && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/50 text-rose-200 font-semibold">
                          <AlertTriangle className="w-3 h-3 text-rose-400" />
                          逾 24h 防疫紅警（已超時 {(elapsed - 24).toFixed(1)}h）
                        </span>
                      )}
                      {isUnassignedCarrier && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 font-semibold">
                          <Truck className="w-3 h-3 text-amber-400" />
                          待參四指派冷凍車
                        </span>
                      )}
                    </div>
                  )}

                  {/* 卡片頂列 */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3">
                    <div className="space-y-0.5 sm:space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => toggleSelectCase(c.id)}
                          className="text-slate-400 hover:text-sky-300"
                          title="勾選加入批次派車／整車清冊"
                        >
                          {selectedCaseIds.has(c.id) ? (
                            <CheckSquare className="w-4 h-4 text-sky-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <span className="font-mono text-[11px] sm:text-xs px-1.5 sm:px-2 py-0.5 rounded-md bg-slate-800 text-sky-300 border border-slate-700 whitespace-nowrap">
                          {c.case_no}
                        </span>
                        <span className="text-sm sm:text-base font-bold text-white">
                          {c.rank} {c.person_name}
                        </span>
                        <span className="text-[11px] sm:text-xs text-slate-400">
                          {c.duty_title}
                          {c.service_no ? ` · #${c.service_no}` : ''}
                        </span>
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-400 truncate">{unitPath}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                      <span
                        className={`text-[11px] sm:text-xs font-semibold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg border whitespace-nowrap ${stageMeta.badgeClass}`}
                      >
                        {stageMeta.label}
                      </span>
                      {isOpenTransit && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg border tabular-nums whitespace-nowrap ${slaClass}`}
                        >
                          <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                          {elapsed.toFixed(1)}h / 24h
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 三段式進度檢核摘要（手機緊湊排版，方便單屏瀏覽多筆案件） */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-2.5 text-xs">
                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 sm:p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-amber-300 text-[11px] sm:text-xs">
                          第一段：前線初處（20%）
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {formatDateTime(c.death_time)}
                        </span>
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-300 truncate">
                        地點：{c.death_location || '—'}
                        {c.death_mgrs ? `（${c.death_mgrs}）` : ''}
                      </div>
                      <div className="flex flex-wrap gap-x-2 gap-y-0.5 pt-0.5 text-[11px]">
                        <span className={c.dogtag_left_on_body && c.dogtag_attached_form ? 'text-emerald-400' : 'text-slate-500'}>
                          {chk(c.dogtag_left_on_body && c.dogtag_attached_form)} 名牌雙片
                        </span>
                        <span className={c.medic_confirmed ? 'text-emerald-400' : 'text-slate-500'}>
                          {chk(c.medic_confirmed)} 軍醫判定
                        </span>
                        <span className={c.belongings_bag_no ? 'text-emerald-400' : 'text-slate-500'}>
                          {chk(Boolean(c.belongings_bag_no))} 遺物封袋
                        </span>
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-2.5 sm:p-3 space-y-1 ${
                        isUnassignedCarrier
                          ? 'bg-amber-500/[0.05] border-amber-500/35'
                          : 'bg-slate-950/70 border-slate-800/80'
                      }`}
                    >
                      <div className="font-semibold text-sky-300 text-[11px] sm:text-xs">
                        第二段：旅交接點與冷鏈
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-300 truncate">
                        交接點：{c.handover_point_label || '尚未指定'}
                      </div>
                      <div className="text-[11px] sm:text-xs truncate">
                        <span className="text-slate-400">冷凍車：</span>
                        {c.carrier_plate ? (
                          <span className="text-slate-200">
                            {c.carrier_plate}（{c.carrier_driver || '—'}）
                            {c.cabin_temp_c !== null ? ` · ${c.cabin_temp_c}°C` : ''}
                          </span>
                        ) : (
                          <span className="text-amber-300 font-semibold">待參四指派</span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-x-2 gap-y-0.5 pt-0.5 text-[11px]">
                        <span className={c.body_bag_sealed && c.external_disinfected ? 'text-emerald-400' : 'text-slate-500'}>
                          {chk(c.body_bag_sealed && c.external_disinfected)} 裝袋消毒
                        </span>
                        <span className={c.generator_ok ? 'text-emerald-400' : 'text-slate-500'}>
                          {chk(c.generator_ok)} 獨立發電
                        </span>
                        <span className={c.no_food_med_mixing ? 'text-emerald-400' : 'text-slate-500'}>
                          {chk(c.no_food_med_mixing)} 未混裝
                        </span>
                      </div>
                    </div>

                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 sm:p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-emerald-300 text-[11px] sm:text-xs">
                          第三／四段：民政與結案
                        </span>
                        <span className="text-[10px] sm:text-[11px] text-slate-400 tabular-nums">
                          簽收 <strong className="text-white">{signCount}/3</strong>
                        </span>
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-300 truncate">
                        目的地：{c.destination_facility_name || '尚未分流指定'}
                      </div>
                      <div className="flex flex-wrap gap-x-2 gap-y-0.5 pt-0.5 text-[11px]">
                        <span className={c.belongings_returned ? 'text-emerald-400' : 'text-slate-500'}>
                          {chk(c.belongings_returned)} 遺物發還
                        </span>
                        <span className={c.pension_settled ? 'text-emerald-400' : 'text-slate-500'}>
                          {chk(c.pension_settled)} 撫卹核定
                        </span>
                        {c.counseling_needed && (
                          <span className="px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-medium">
                            心輔列管
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {c.notes && (
                    <div className="text-[11px] sm:text-xs text-amber-200/85 bg-amber-500/5 border border-amber-500/20 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 leading-snug">
                      處置備註：{c.notes}
                    </div>
                  )}

                  {c.photo_data_url && (
                    <div className="flex items-center gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPhoto({
                            title: `${c.case_no} · ${c.rank} ${c.person_name}`,
                            url: c.photo_data_url!,
                            ref: c.photo_ref || '現場存證照片',
                          })
                        }
                        className="shrink-0 group relative rounded-lg overflow-hidden border border-slate-700"
                        title="點擊放大檢視照片"
                      >
                        <img
                          src={c.photo_data_url}
                          alt="前線存證照片"
                          className="w-20 h-14 object-cover group-hover:opacity-85 transition"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 group-hover:opacity-100 transition">
                          <Eye className="w-4 h-4 text-white" />
                        </span>
                      </button>
                      <div className="min-w-0 text-xs">
                        <div className="text-emerald-300 font-semibold flex items-center gap-1">
                          <Camera className="w-3.5 h-3.5" />
                          已上傳前線存證照片
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                          編號：{c.photo_ref || '—'}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 底部操作列 */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5">
                    {rowEditable && (
                      <button
                        type="button"
                        onClick={() => {
                          setFeedback(null);
                          setEditingCase({
                            ...c,
                            belongings_data: { ...c.belongings_data },
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition whitespace-nowrap"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span className="sm:hidden">填報點交表</span>
                        <span className="hidden sm:inline">填報／更新三段式點交表</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => printAnnex2Sheet(c, unitPath)}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5 text-sky-400" />
                      <span className="sm:hidden">列印 A4</span>
                      <span className="hidden sm:inline">列印 A4 簽收表（三聯）</span>
                    </button>

                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-emerald-600/80 text-emerald-300 hover:text-white text-xs transition whitespace-nowrap"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span className="sm:hidden">地圖</span>
                        <span className="hidden sm:inline">Google 地圖</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDownloadCot(c)}
                      className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-amber-600/80 text-amber-300 hover:text-white text-xs transition whitespace-nowrap"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span className="sm:hidden">ATAK</span>
                      <span className="hidden sm:inline">匯出 ATAK (.cot)</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 分頁 2：殯儀館冷凍櫃即時量能監控（取代舊版模擬葬務場地防呆） */}
      {/* ================================================================= */}
      {subTab === 'facilities' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-300">
              <span className="font-semibold text-white">燈號告警閾值：</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                正常 (&lt;70%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                警戒 (70%–85%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                吃緊 (&gt;85%)
              </span>
              {freezerUpdatedAt && (
                <span className="text-slate-400 tabular-nums">
                  · 排程更新：{formatDateTime(freezerUpdatedAt)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={freezerLoading}
                onClick={() => void loadFreezerStatus()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${freezerLoading ? 'animate-spin' : ''}`} />
                重新讀取
              </button>
              <a
                href={`${import.meta.env.BASE_URL}freezer_dashboard.html`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 font-semibold transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                獨立戰情頁
              </a>
            </div>
          </div>

          {(freezerFetchError || freezerList.some((f) => f.status === 'error')) && (
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-500/45 text-xs sm:text-sm text-rose-200 font-medium">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                來源連線異常：部分或全部館別暫時無法取得即時資料，目前顯示最後一筆有效紀錄。
              </span>
            </div>
          )}

          {freezerList.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              {freezerLoading ? '正在載入冷凍櫃即時量能數據...' : '目前尚無監控館別資料。'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {freezerList.map((f) => {
                const rate = Number(f.occupancy_rate) || 0;
                const pct = Math.max(0, Math.min(100, rate));
                const light = getFreezerLightMeta(rate);
                const isErr = f.status === 'error';

                return (
                  <div
                    key={f.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-4 bg-slate-900 ${
                      isErr ? 'border-rose-500/55' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-base font-bold text-white flex items-center gap-2">
                          <Snowflake className="w-4 h-4 text-sky-400 shrink-0" />
                          {f.facility}
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          {f.region || '公立殯儀館'} · 去識別化即時統計（不含個資）
                        </div>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${light.badge}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${light.dot}`} />
                        {light.label}
                      </span>
                    </div>

                    {isErr && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>來源連線異常，顯示最後有效紀錄（{formatDateTime(f.updated_at)}）</span>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                        <div className="text-[11px] text-slate-400">總櫃數</div>
                        <div className="text-xl font-bold text-white tabular-nums mt-0.5">
                          {f.total}
                        </div>
                      </div>
                      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                        <div className="text-[11px] text-slate-400">已使用</div>
                        <div className={`text-xl font-bold tabular-nums mt-0.5 ${light.text}`}>
                          {f.occupied}
                        </div>
                      </div>
                      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                        <div className="text-[11px] text-slate-400">剩餘空櫃</div>
                        <div className="text-xl font-bold text-emerald-400 tabular-nums mt-0.5">
                          {f.available}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">冷凍櫃使用率</span>
                        <span className={`font-bold tabular-nums ${light.text}`}>
                          {rate.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${light.bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* 火化爐與預估日火化量能基準 */}
                    {(f.cremator_count || f.daily_cremation_capacity) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs">
                        <div className="flex items-center gap-1.5 text-amber-200 font-semibold">
                          <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>火化能量基準</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                          <span className="text-slate-200">
                            火化爐 <strong className="text-amber-300">{f.cremator_count ?? 0}</strong> 座
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-200">
                            預估日量能 <strong className="text-amber-300">約 {f.daily_cremation_capacity ?? 0} 具／日</strong>
                          </span>
                        </div>
                      </div>
                    )}

                    {/* 一鍵視訊通話與園區總機聯繫列 */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openFacilityVideoCall(f)}
                        className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition shadow-md shadow-emerald-950/40"
                      >
                        <Video className="w-4 h-4 shrink-0" />
                        一鍵視訊通話（園區／聯絡小組）
                      </button>
                      {f.phone && (
                        <a
                          href={`tel:${f.phone.replace(/[^0-9+]/g, '')}`}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-xs font-mono font-medium transition"
                          title="撥打園區總機電話"
                        >
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          {f.phone}
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs text-slate-400">
                      <span className="tabular-nums">
                        最後更新：{formatDateTime(f.updated_at)}
                      </span>
                      {f.source_url && (
                        <a
                          href={f.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium"
                        >
                          官方來源
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 分頁 3：冷鏈供應商車隊與旅級軍民交接點 */}
      {/* ================================================================= */}
      {subTab === 'cold_chain' && (
        <div className="space-y-6">
          {/* 旅級軍民交接點 */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-sky-400" />
              旅級軍民交接點清冊（視線隔離・單向進出）
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {filteredHandoverPoints.map((hp) => {
                const stMeta = HP_STATUS_META[hp.status];
                const mapUrl = buildGoogleMapsUrl(hp.latitude, hp.longitude, hp.location_desc);
                return (
                  <div
                    key={hp.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-sky-300">{hp.code}</div>
                        <div className="text-sm font-bold text-white mt-0.5">{hp.name}</div>
                      </div>
                      <button
                        type="button"
                        disabled={!canEdit || busy}
                        onClick={() => void handleCycleHpStatus(hp)}
                        title={canEdit ? '點擊切換開設狀態' : undefined}
                        className={`shrink-0 px-2 py-0.5 rounded-md border font-semibold whitespace-nowrap ${stMeta.cls}`}
                      >
                        {stMeta.label}
                      </button>
                    </div>

                    <div className="text-slate-300">{hp.location_desc}</div>
                    {hp.latitude !== null && hp.longitude !== null && (
                      <div className="font-mono text-[11px] text-sky-400/90">
                        {hp.latitude.toFixed(5)}, {hp.longitude.toFixed(5)}
                        {hp.mgrs ? ` · ${hp.mgrs}` : ''}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                        {chk(hp.sight_isolated)} 與救護站視線隔離
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                        {chk(hp.one_way_lane)} 單向進出車道
                      </span>
                    </div>

                    {hp.notes && <div className="text-slate-400 leading-snug">{hp.notes}</div>}

                    {mapUrl && (
                      <div className="pt-1">
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-medium"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          開啟 Google 地圖座標
                        </a>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 冷鏈供應商與冷凍車隊 */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Snowflake className="w-4 h-4 text-sky-400" />
              物動冷鏈供應商與機動冷凍車隊盤點
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredColdChain.map((asset) => (
                <div
                  key={asset.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">{asset.vendor_name}</div>
                      <div className="text-slate-400 mt-0.5">
                        {asset.axis} · {asset.district} · {ASSET_TYPE_LABELS[asset.asset_type]}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canEdit || busy}
                      onClick={() => void handleToggleSurvey(asset)}
                      className={`shrink-0 px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap transition ${
                        asset.surveyed
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {asset.surveyed ? '✓ 已完成現勘' : '○ 待實地現勘'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 text-center tabular-nums">
                    <div>
                      <div className="text-[11px] text-slate-400">溫層規格</div>
                      <div className="font-semibold text-sky-300 mt-0.5">{asset.temp_range}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">冷凍車隊</div>
                      <div className="font-semibold text-white mt-0.5">{asset.truck_count} 輛</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">冷庫儲位</div>
                      <div className="font-semibold text-white mt-0.5">
                        {asset.pallet_capacity.toLocaleString()} 板
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1 text-slate-400">
                    <div>
                      獨立發電機：
                      <span className={asset.has_independent_generator ? 'text-emerald-400 font-medium' : 'text-rose-400'}>
                        {asset.has_independent_generator ? '具備獨立發電／備援' : '須另配發電機'}
                      </span>
                    </div>
                    <div>地址：{asset.address || '—'}</div>
                    {asset.phone && (
                      <div>
                        電話：
                        <a href={`tel:${asset.phone.replace(/[^0-9+]/g, '')}`} className="text-sky-400 hover:underline">
                          {asset.phone}
                        </a>
                      </div>
                    )}
                    {asset.survey_notes && (
                      <div className="text-slate-300">現勘註記：{asset.survey_notes}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* 分頁 4：軍民單一對口與旅級業管分工 */}
      {/* ================================================================= */}
      {subTab === 'contacts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bundle.mortuaryContacts.map((ct) => (
              <div
                key={ct.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                      {ct.city}
                    </span>
                    <h3 className="text-sm font-bold text-white mt-1.5">{ct.org_name}</h3>
                  </div>
                  {ct.phone && (
                    <a
                      href={`tel:${ct.phone.replace(/[^0-9+]/g, '')}`}
                      className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 font-medium whitespace-nowrap transition"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {ct.phone}
                    </a>
                  )}
                </div>
                <div className="text-slate-300 leading-relaxed">{ct.role_desc}</div>
                <div className="text-slate-400">地址：{ct.address}</div>
                {ct.notes && <div className="text-amber-200/80">備註：{ct.notes}</div>}
              </div>
            ))}
          </div>

          <section className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-white">旅級軍墓勤務跨業管分工速查</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                { role: '人事科（參一・主導）', desc: '傷亡名冊核對、交接點遺物清點與三方簽收、A4 三聯單存查、戰後起掘核對與撫卹結案。' },
                { role: '後勤科（參四・物動冷鏈）', desc: '盤點責任區民間冷凍車與備援冷庫、預屯屍袋標籤消毒粉、調度獨立發電冷凍車（嚴禁與糧水衛材混裝）。' },
                { role: '作戰科（參三・安全管制）', desc: '審核交接點選址（避開主攻軸線）、派遣夜間後送護衛兵力、管制旅長「緊急臨時埋葬」核定與座標圖資。' },
                { role: '軍醫／衛生連（判定防疫）', desc: '執行死亡判定、指導屍袋外部消毒、確保遺體暫存區與野戰救護站傷患動線完全實體區隔。' },
                { role: '政戰部門（士氣心輔）', desc: '督導交接點「視線隔離」落實度、對協助搬運與點交官兵實施心理減壓與追蹤輔導、管控傷亡資訊防範認知戰。' },
                { role: '各作戰營／連（前線 20%）', desc: '僅執行陣亡確認、名牌留帶雙片、拍照與數位座標回報、裝袋與遺物封存，完成即回歸作戰。' },
              ].map((item) => (
                <div key={item.role} className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3.5 space-y-1">
                  <div className="font-semibold text-sky-300">{item.role}</div>
                  <div className="text-slate-300 leading-relaxed">{item.desc}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗：三段式遺體與遺物點交數位檢核表（對應附件二全部欄位） */}
      {/* ================================================================= */}
      {editingCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCase}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl"
          >
            <div className="sticky top-0 z-10 bg-slate-900 px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">
                  軍墓三段式點交表 — {editingCase.case_no}
                </h2>
                <div className="text-xs text-slate-400 mt-0.5">
                  {editingCase.rank} {editingCase.person_name} ·{' '}
                  {getUnitFullPath(bundle.units, editingCase.unit_id)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setEditingCase(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 text-xs">
              {modalError && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border bg-rose-500/10 border-rose-500/40 text-rose-200 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              {/* 流程階段選擇 */}
              <div>
                <label className="block font-semibold text-slate-200 mb-1.5">
                  目前處置階段 *
                </label>
                <select
                  value={editingCase.stage}
                  onChange={(e) =>
                    setEditingCase({ ...editingCase, stage: e.target.value as MortuaryStage })
                  }
                  style={{ colorScheme: 'dark' }}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                >
                  {MORTUARY_STAGES.map((st) => (
                    <option key={st.key} value={st.key} className="bg-slate-900 text-white">
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* 區塊一：前線初處 20% */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="font-bold text-amber-300">一、前線初處與遺體識別檢核（20%）</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { key: 'roster_verified', label: '已核對兵籍名冊' },
                    { key: 'dogtag_left_on_body', label: '兵籍名牌 1 片已留置遺體' },
                    { key: 'dogtag_attached_form', label: '兵籍名牌 1 片已附表後送' },
                    { key: 'photo_recorded', label: '已拍照存證（面容／名牌／座標）' },
                    { key: 'medic_confirmed', label: '軍醫／救護人員已確認死亡' },
                  ].map((chkItem) => (
                    <label key={chkItem.key} className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingCase[chkItem.key as keyof MortuaryCase])}
                        onChange={(e) =>
                          setEditingCase({
                            ...editingCase,
                            [chkItem.key]: e.target.checked,
                          })
                        }
                        className="accent-sky-500"
                      />
                      <span>{chkItem.label}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-slate-400 mb-1">遺體狀態</label>
                    <select
                      value={editingCase.body_condition}
                      onChange={(e) =>
                        setEditingCase({
                          ...editingCase,
                          body_condition: e.target.value === 'partial' ? 'partial' : 'intact',
                        })
                      }
                      style={{ colorScheme: 'dark' }}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    >
                      <option value="intact" className="bg-slate-900 text-white">完整</option>
                      <option value="partial" className="bg-slate-900 text-white">殘缺</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">判定醫官／救護人</label>
                    <input
                      type="text"
                      value={editingCase.medic_name}
                      onChange={(e) => setEditingCase({ ...editingCase, medic_name: e.target.value })}
                      placeholder="例：衛生連 陳醫官"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">存證照片編號</label>
                    <input
                      type="text"
                      value={editingCase.photo_ref}
                      onChange={(e) => setEditingCase({ ...editingCase, photo_ref: e.target.value })}
                      placeholder="例：IMG-001.jpg"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 font-mono text-white"
                    />
                  </div>
                </div>

                {/* 即時拍照／上傳遺體現場存證照片 */}
                <div className="pt-2 border-t border-slate-800/80 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer transition">
                      <Camera className="w-3.5 h-3.5" />
                      <span>手機即時拍照</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => {
                          void handleCasePhotoUpload(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium cursor-pointer transition">
                      <ImagePlus className="w-3.5 h-3.5 text-sky-400" />
                      <span>從相簿／電腦上傳照片</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          void handleCasePhotoUpload(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    <span className="text-[11px] text-slate-400">
                      上傳後自動勾選「已拍照存證」，並同步顯示於案件卡片與 A4 列印表單
                    </span>
                  </div>

                  {editingCase.photo_data_url && (
                    <div className="flex items-start gap-3 bg-slate-900/90 border border-slate-800 rounded-xl p-2.5">
                      <img
                        src={editingCase.photo_data_url}
                        alt="遺體存證預覽"
                        className="w-32 h-24 object-cover rounded-lg border border-slate-700 bg-slate-950"
                      />
                      <div className="space-y-1 text-[11px]">
                        <div className="text-emerald-300 font-semibold">照片已附掛於本點交表</div>
                        <div className="text-slate-400 font-mono">{editingCase.photo_ref || '未命名'}</div>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingCase({
                              ...editingCase,
                              photo_recorded: false,
                              photo_ref: '',
                              photo_data_url: null,
                            })
                          }
                          className="text-rose-300 hover:text-rose-200 underline"
                        >
                          移除照片
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 例外：緊急臨時埋葬核定欄（僅於 temp_burial 時顯示） */}
              {editingCase.stage === 'temp_burial' && (
                <div className="bg-purple-950/30 border border-purple-500/40 rounded-xl p-4 space-y-3">
                  <div className="font-bold text-purple-300">
                    例外管制：孤立逾 48 小時緊急臨時埋葬（須旅長以上主官核定）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-300 mb-1">核定主官職稱與姓名 *</label>
                      <input
                        type="text"
                        required
                        value={editingCase.burial_approved_by}
                        onChange={(e) =>
                          setEditingCase({
                            ...editingCase,
                            burial_approved_by: e.target.value,
                            burial_approved_at: editingCase.burial_approved_at || new Date().toISOString(),
                          })
                        }
                        placeholder="例：模擬聯兵旅 旅長 ○○○ 上校"
                        className="w-full rounded-lg bg-slate-900 border border-purple-500/50 px-2.5 py-1.5 text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <MilitaryGridInput
                        label="孤立臨時埋葬墓位方格座標（支援 6/8/10 碼，建議用 1:25,000 8 碼或 10 碼精準定位）"
                        mgrs={editingCase.burial_mgrs}
                        lat={editingCase.burial_lat}
                        lng={editingCase.burial_lng}
                        onChangeMgrs={(val) =>
                          setEditingCase({ ...editingCase, burial_mgrs: val })
                        }
                        onResolvedLatLng={(la, ln, full) =>
                          setEditingCase({
                            ...editingCase,
                            burial_lat: la,
                            burial_lng: ln,
                            burial_mgrs: full,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">墓位地標／略圖說明（供戰後起掘）</label>
                    <input
                      type="text"
                      value={editingCase.burial_map_notes}
                      onChange={(e) =>
                        setEditingCase({ ...editingCase, burial_map_notes: e.target.value })
                      }
                      placeholder="例：北側防風林大榕樹東北方 15 公尺，立木樁標記"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    />
                  </div>
                </div>
              )}

              {/* 區塊二：個人遺物清點與封存 */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="font-bold text-sky-300">二、個人遺物清點與防水封存</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                  <div>
                    <label className="block text-slate-400 mb-1">遺物防水封口袋編號</label>
                    <input
                      type="text"
                      value={editingCase.belongings_bag_no}
                      onChange={(e) =>
                        setEditingCase({ ...editingCase, belongings_bag_no: e.target.value })
                      }
                      placeholder="例：BAG-1151208-001"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 font-mono text-white"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-slate-200 cursor-pointer pt-4">
                    <input
                      type="checkbox"
                      checked={editingCase.belongings_tag_matched}
                      onChange={(e) =>
                        setEditingCase({ ...editingCase, belongings_tag_matched: e.target.checked })
                      }
                      className="accent-sky-500"
                    />
                    <span>與遺體外部防水標籤編號一致</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { key: 'has_military_id', label: '軍人身分證' },
                    { key: 'has_national_id', label: '國民身分證' },
                    { key: 'has_health_card', label: '健保卡' },
                    { key: 'no_belongings', label: '無隨身遺物' },
                  ].map((item) => (
                    <label key={item.key} className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(
                          editingCase.belongings_data[item.key as keyof typeof editingCase.belongings_data]
                        )}
                        onChange={(e) =>
                          setEditingCase({
                            ...editingCase,
                            belongings_data: {
                              ...editingCase.belongings_data,
                              [item.key]: e.target.checked,
                            },
                          })
                        }
                        className="accent-sky-500"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-slate-400 mb-1">現金（新臺幣元）</label>
                    <input
                      type="text"
                      value={editingCase.belongings_data.cash_twd}
                      onChange={(e) =>
                        setEditingCase({
                          ...editingCase,
                          belongings_data: { ...editingCase.belongings_data, cash_twd: e.target.value },
                        })
                      }
                      placeholder="1250"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">手機廠牌／顏色</label>
                    <input
                      type="text"
                      value={editingCase.belongings_data.phone_desc}
                      onChange={(e) =>
                        setEditingCase({
                          ...editingCase,
                          belongings_data: { ...editingCase.belongings_data, phone_desc: e.target.value },
                        })
                      }
                      placeholder="黑色智慧手機"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">其他個人物品</label>
                    <input
                      type="text"
                      value={editingCase.belongings_data.personal_items}
                      onChange={(e) =>
                        setEditingCase({
                          ...editingCase,
                          belongings_data: {
                            ...editingCase.belongings_data,
                            personal_items: e.target.value,
                          },
                        })
                      }
                      placeholder="皮夾、戒指、鑰匙..."
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    />
                  </div>
                </div>
              </div>

              {/* 區塊三：旅交接點、冷鏈載具與目的地防呆 */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="font-bold text-emerald-300">三、旅交接點防疫與冷鏈載具檢核</div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-400 mb-1">旅級軍民交接點</label>
                    <select
                      value={editingCase.handover_point_id ?? ''}
                      onChange={(e) => {
                        const hp = bundle.mortuaryHandoverPoints.find((p) => p.id === e.target.value);
                        setEditingCase({
                          ...editingCase,
                          handover_point_id: hp?.id ?? null,
                          handover_point_label: hp ? `${hp.code} ${hp.name}` : '',
                        });
                      }}
                      style={{ colorScheme: 'dark' }}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    >
                      <option value="" className="bg-slate-900 text-white">尚未指定交接點</option>
                      {bundle.mortuaryHandoverPoints.map((hp) => (
                        <option key={hp.id} value={hp.id} className="bg-slate-900 text-white">
                          [{hp.code}] {hp.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1">
                      後送目的地（即時冰櫃量能連動）
                    </label>
                    <select
                      value={editingCase.destination_facility_name ?? ''}
                      onChange={(e) => {
                        const chosen = freezerList.find((f) => f.facility === e.target.value);
                        setEditingCase({
                          ...editingCase,
                          destination_facility_id: null,
                          destination_facility_name: chosen?.facility ?? e.target.value,
                        });
                      }}
                      style={{ colorScheme: 'dark' }}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    >
                      <option value="" className="bg-slate-900 text-white">尚未指派目的地</option>
                      {freezerList.map((f) => (
                        <option
                          key={f.id}
                          value={f.facility}
                          className="bg-slate-900 text-white"
                        >
                          {f.facility}（空櫃 {f.available}/{f.total}，{f.occupancy_rate.toFixed(1)}%）
                        </option>
                      ))}
                      {editingCase.destination_facility_name &&
                        !freezerList.some((f) => f.facility === editingCase.destination_facility_name) && (
                          <option
                            value={editingCase.destination_facility_name}
                            className="bg-slate-900 text-white"
                          >
                            {editingCase.destination_facility_name}（既有紀錄）
                          </option>
                        )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { key: 'body_bag_sealed', label: '屍袋已密封' },
                    { key: 'external_tag_secured', label: '外部防水標籤繫妥' },
                    { key: 'external_disinfected', label: '外部已完成消毒' },
                    { key: 'generator_ok', label: '獨立發電機運作正常' },
                    { key: 'no_food_med_mixing', label: '確認未與糧水衛材混裝' },
                  ].map((item) => (
                    <label key={item.key} className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingCase[item.key as keyof MortuaryCase])}
                        onChange={(e) =>
                          setEditingCase({ ...editingCase, [item.key]: e.target.checked })
                        }
                        className="accent-emerald-500"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-slate-400 mb-1">冷凍車車牌</label>
                    <input
                      type="text"
                      value={editingCase.carrier_plate}
                      onChange={(e) => setEditingCase({ ...editingCase, carrier_plate: e.target.value })}
                      placeholder="KLC-8821"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">駕駛姓名</label>
                    <input
                      type="text"
                      value={editingCase.carrier_driver}
                      onChange={(e) => setEditingCase({ ...editingCase, carrier_driver: e.target.value })}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">駕駛電話</label>
                    <input
                      type="text"
                      value={editingCase.carrier_phone}
                      onChange={(e) => setEditingCase({ ...editingCase, carrier_phone: e.target.value })}
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">上車車溫 (°C)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={editingCase.cabin_temp_c ?? ''}
                      onChange={(e) =>
                        setEditingCase({
                          ...editingCase,
                          cabin_temp_c: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      placeholder="-18"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 font-mono text-white"
                    />
                  </div>
                </div>
              </div>

              {/* 區塊四：三方點交簽收與結案心輔 */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="font-bold text-white">四、三方點交簽收與戰後心輔結案</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1.5 bg-slate-900/70 p-2.5 rounded-lg border border-slate-800">
                    <div className="font-semibold text-sky-300">① 移交方（旅點交官）</div>
                    <input
                      type="text"
                      value={editingCase.handover_officer_name}
                      onChange={(e) =>
                        setEditingCase({ ...editingCase, handover_officer_name: e.target.value })
                      }
                      placeholder="點交官級職姓名"
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCase({
                          ...editingCase,
                          handover_signed_at: new Date().toISOString(),
                        })
                      }
                      className="w-full py-1 rounded bg-slate-800 hover:bg-sky-600 text-slate-200 hover:text-white"
                    >
                      {editingCase.handover_signed_at
                        ? `已簽 ${formatDateTime(editingCase.handover_signed_at)}`
                        : '點擊記錄移交時間'}
                    </button>
                  </div>

                  <div className="space-y-1.5 bg-slate-900/70 p-2.5 rounded-lg border border-slate-800">
                    <div className="font-semibold text-amber-300">② 承運方（駕駛／押車）</div>
                    <input
                      type="text"
                      value={editingCase.carrier_signer_name}
                      onChange={(e) =>
                        setEditingCase({ ...editingCase, carrier_signer_name: e.target.value })
                      }
                      placeholder="駕駛或押車官姓名"
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCase({
                          ...editingCase,
                          carrier_signed_at: new Date().toISOString(),
                        })
                      }
                      className="w-full py-1 rounded bg-slate-800 hover:bg-sky-600 text-slate-200 hover:text-white"
                    >
                      {editingCase.carrier_signed_at
                        ? `已簽 ${formatDateTime(editingCase.carrier_signed_at)}`
                        : '點擊記錄上車簽收'}
                    </button>
                  </div>

                  <div className="space-y-1.5 bg-slate-900/70 p-2.5 rounded-lg border border-slate-800">
                    <div className="font-semibold text-emerald-300">③ 接收方（民政／後備）</div>
                    <input
                      type="text"
                      value={editingCase.receiver_signer_name}
                      onChange={(e) =>
                        setEditingCase({ ...editingCase, receiver_signer_name: e.target.value })
                      }
                      placeholder="接收機關與簽收人"
                      className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCase({
                          ...editingCase,
                          receiver_signed_at: new Date().toISOString(),
                        })
                      }
                      className="w-full py-1 rounded bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white"
                    >
                      {editingCase.receiver_signed_at
                        ? `已簽 ${formatDateTime(editingCase.receiver_signed_at)}`
                        : '點擊記錄民政接管'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  {[
                    { key: 'belongings_returned', label: '遺物已發還家屬' },
                    { key: 'pension_settled', label: '陣亡撫卹已核定' },
                    { key: 'counseling_needed', label: '列管協勤搬運官兵政戰心輔' },
                  ].map((item) => (
                    <label key={item.key} className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingCase[item.key as keyof MortuaryCase])}
                        onChange={(e) =>
                          setEditingCase({ ...editingCase, [item.key]: e.target.checked })
                        }
                        className="accent-sky-500"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">處置備註／政戰心輔追蹤說明</label>
                  <textarea
                    rows={2}
                    value={editingCase.notes}
                    onChange={(e) => setEditingCase({ ...editingCase, notes: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 bg-slate-900 px-5 py-3.5 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingCase(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {busy ? '儲存中...' : '儲存點交檢核資料'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 大量遺體批次派車與冰櫃量能防呆彈窗 */}
      {batchDispatchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleBatchDispatchSubmit}
            className="w-full max-w-xl bg-slate-900 border border-sky-500/50 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Truck className="w-4 h-4 text-sky-400" />
                  大量遺體整車批次派工與分流（共 {selectedCaseIds.size} 筆）
                </h2>
                <div className="text-xs text-slate-400 mt-0.5">
                  一次指派同一軍民交接點、冷鏈車與後送目的地，並自動檢查場地剩餘冰櫃量能
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalError(null);
                  setBatchDispatchOpen(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              {modalError && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border bg-rose-500/10 border-rose-500/40 text-rose-200 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}
              <div>
                <label className="block text-slate-300 mb-1">批次推進階段</label>
                <select
                  value={batchStage}
                  onChange={(e) => setBatchStage(e.target.value as MortuaryStage)}
                  style={{ colorScheme: 'dark' }}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                >
                  {MORTUARY_STAGES.map((st) => (
                    <option key={st.key} value={st.key}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">軍民交接點</label>
                <select
                  value={batchHpId}
                  onChange={(e) => setBatchHpId(e.target.value)}
                  style={{ colorScheme: 'dark' }}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                >
                  <option value="">（維持各案原交接點）</option>
                  {bundle.mortuaryHandoverPoints.map((hp) => (
                    <option key={hp.id} value={hp.id}>
                      [{hp.code}] {hp.name}（{hp.axis}）
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">後送目的地（即時冷凍櫃量能檢核）</label>
                <select
                  value={batchFacId}
                  onChange={(e) => setBatchFacId(e.target.value)}
                  style={{ colorScheme: 'dark' }}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                >
                  <option value="">（維持各案原目的地）</option>
                  {freezerList.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.facility}（剩餘空櫃 {f.available}/{f.total}，使用率 {f.occupancy_rate.toFixed(1)}%）
                    </option>
                  ))}
                </select>
                {(() => {
                  const chosen = freezerList.find((f) => f.id === batchFacId);
                  if (!chosen) return null;
                  if (chosen.status === 'error') {
                    return (
                      <div className="mt-1.5 text-rose-300 bg-rose-500/10 border border-rose-500/40 rounded-lg px-2.5 py-1.5">
                        ⚠️ 來源連線異常：目前以最後有效紀錄（剩餘 {chosen.available} 櫃）估算，派送前請先電話複核！
                      </div>
                    );
                  }
                  if (selectedCaseIds.size > chosen.available) {
                    return (
                      <div className="mt-1.5 text-amber-200 bg-amber-500/15 border border-amber-500/40 rounded-lg px-2.5 py-1.5">
                        ⚠️ 冰櫃量能預警：本次派送 {selectedCaseIds.size} 具，超過「{chosen.facility}」剩餘空櫃（{chosen.available} 櫃），建議分批分流至其他備援館或 40 呎移動冷凍貨櫃！
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-slate-300 mb-1">承運冷凍車牌（選填）</label>
                  <input
                    type="text"
                    value={batchPlate}
                    onChange={(e) => setBatchPlate(e.target.value)}
                    placeholder="KLC-8821"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">車廂溫度 °C</label>
                  <input
                    type="number"
                    step="0.5"
                    value={batchTemp}
                    onChange={(e) => setBatchTemp(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">駕駛姓名（選填）</label>
                  <input
                    type="text"
                    value={batchDriver}
                    onChange={(e) => setBatchDriver(e.target.value)}
                    placeholder="王大明"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">駕駛電話（選填）</label>
                  <input
                    type="text"
                    value={batchPhone}
                    onChange={(e) => setBatchPhone(e.target.value)}
                    placeholder="0912-345-678"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-white"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setBatchDispatchOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {busy ? '批次更新中...' : `確認批次套用（${selectedCaseIds.size} 筆）`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 園區一鍵視訊通話與即時量能同步彈窗 */}
      {videoCallFacility && (() => {
        const activeVideoUrl = getFacilityVideoUrl(videoCallFacility, customVideoUrls);
        const canEmbed = isEmbeddableVideoUrl(activeVideoUrl);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-sm"
            onClick={() => setVideoCallFacility(null)}
          >
            <div
              className="w-full max-w-5xl max-h-[92vh] flex flex-col bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* 視訊彈窗標頭：同步顯示園區名稱、空櫃與火化量能 */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-900">
                <div>
                  <div className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                    <Video className="w-4 h-4 text-emerald-400 shrink-0" />
                    {videoCallFacility.facility} — 即時視訊通聯
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold tabular-nums">
                      剩餘空櫃：{videoCallFacility.available} / {videoCallFacility.total} 櫃（{Number(videoCallFacility.occupancy_rate || 0).toFixed(1)}%）
                    </span>
                    {videoCallFacility.cremator_count ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-300 font-semibold tabular-nums">
                        火化爐 {videoCallFacility.cremator_count} 座 · 日約 {videoCallFacility.daily_cremation_capacity ?? 0} 具
                      </span>
                    ) : null}
                    {videoCallFacility.phone && (
                      <a
                        href={`tel:${videoCallFacility.phone.replace(/[^0-9+]/g, '')}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-sky-300 font-mono"
                      >
                        <Phone className="w-3 h-3" />
                        {videoCallFacility.phone}
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyVideoUrl(activeVideoUrl)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-200 text-xs font-semibold transition"
                  >
                    {copiedVideoLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        已複製連結
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        複製現場小組加入連結
                      </>
                    )}
                  </button>
                  <a
                    href={activeVideoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    新分頁開啟
                  </a>
                  <button
                    type="button"
                    onClick={() => setVideoCallFacility(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                    aria-label="關閉視訊通話"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* 嵌入式視訊通話視窗 */}
              <div className="flex-1 bg-slate-950 min-h-[380px] sm:min-h-[460px] flex flex-col">
                {canEmbed ? (
                  <iframe
                    src={activeVideoUrl}
                    title={`${videoCallFacility.facility} 視訊通話`}
                    allow="camera; microphone; fullscreen; display-capture; autoplay"
                    className="w-full flex-1 min-h-[380px] sm:min-h-[460px] border-0"
                  />
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
                    <Video className="w-12 h-12 text-emerald-400" />
                    <div className="text-base font-bold text-white">
                      此自訂視訊平台不支援內嵌框架，請點擊下方按鈕直接開啟通話
                    </div>
                    <p className="text-xs text-slate-400 max-w-md">
                      （如 Google Meet、Microsoft Teams 或 LINE 會議室連結）
                    </p>
                    <a
                      href={activeVideoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition"
                    >
                      <ExternalLink className="w-4 h-4" />
                      立即前往視訊會議室
                    </a>
                  </div>
                )}
              </div>

              {/* 演習聯絡小組說明與自訂視訊網址設定列 */}
              <div className="px-4 sm:px-5 py-3 border-t border-slate-800 bg-slate-900/95 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <span className="text-slate-400 shrink-0 font-medium">
                    專屬視訊網址（支援 Jitsi / Google Meet / Teams）：
                  </span>
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="url"
                      value={editingVideoUrl}
                      onChange={(e) => setEditingVideoUrl(e.target.value)}
                      placeholder="https://meet.jit.si/ProjectS1-Mortuary-..."
                      className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCustomVideoUrl}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      儲存連結
                    </button>
                  </div>
                </div>
                <div className="text-[11px] text-slate-400">
                  演習提示：請點選上方「複製現場小組加入連結」傳送給進駐園區之軍墓勤務聯絡小組手機（或民政窗口），雙方開啟即刻同框通聯；畫面請避開真實喪家與亡者以守禮儀個資。
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 存證照片放大檢視燈箱 */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="max-w-3xl w-full bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-white">{previewPhoto.title}</div>
                <div className="text-xs text-slate-400 font-mono">{previewPhoto.ref}</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center">
              <img
                src={previewPhoto.url}
                alt={previewPhoto.title}
                className="max-h-[75vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
