/**
 * 國軍標準「年籍冊（28 欄）」Excel (.xlsx / .csv) 匯入、匯出與詞綴格式檢核引擎
 * 對應格式：年籍冊(格式).xlsx
 */

import * as XLSX from 'xlsx';
import type { RosterMember, Unit } from '../types';

/** 年籍冊標準 28 欄順序 */
export const NIANJI_HEADERS = [
  '排序',
  '單位代碼',
  '序號',
  '單位名稱',
  '處組',
  '職類',
  '編階',
  '編制專長',
  '職稱',
  '編制軍種',
  '編制官科',
  '兵籍代碼',
  '姓名',
  '軍種',
  '現員階級',
  '俸級',
  '現員官科',
  '現員主專',
  '畢業學校',
  '畢業科系',
  '軍事學資',
  '民間學資',
  '任官日期',
  '本階日期',
  '本職日期',
  '生日',
  '四角號碼',
  '機密等級',
] as const;

export type NianjiHeader = (typeof NIANJI_HEADERS)[number];

/** 必須具備 [代碼]名稱 詞綴之 15 個欄位 */
export const AFFIX_REQUIRED_COLUMNS: NianjiHeader[] = [
  '處組',
  '職類',
  '編階',
  '編制專長',
  '職稱',
  '編制軍種',
  '編制官科',
  '軍種',
  '現員階級',
  '現員官科',
  '現員主專',
  '畢業學校',
  '畢業科系',
  '軍事學資',
  '民間學資',
];

/** 民國年日期欄位（例：108年7月1日、85年12月20日） */
export const ROC_DATE_COLUMNS: NianjiHeader[] = [
  '任官日期',
  '本階日期',
  '本職日期',
  '生日',
];

/** 常用階級對應國軍年籍冊詞綴表（供系統原生名冊匯出時自動補齊詞綴參考） */
export const RANK_AFFIX_MAP: Record<string, string> = {
  上校: '[31]上校',
  中校: '[32]中校',
  少校: '[33]少校',
  上尉: '[41]上尉',
  中尉: '[42]中尉',
  少尉: '[43]少尉',
  一等士官長: '[51]一等士官長',
  二等士官長: '[52]二等士官長',
  三等士官長: '[53]三等士官長',
  士官長: '[53]三等士官長',
  上士: '[61]上士',
  中士: '[62]中士',
  下士: '[63]下士',
  上等兵: '[71]上等兵',
  上兵: '[71]上等兵',
  一等兵: '[72]一等兵',
  一兵: '[72]一等兵',
  二等兵: '[73]二等兵',
  二兵: '[73]二等兵',
};

const AFFIX_REGEX = /^\[[A-Za-z0-9]{1,8}\].+$/;
const ROC_DATE_REGEX = /^\d{2,3}年\d{1,2}月\d{1,2}日$/;

/** 判斷字串是否符合 [代碼]名稱 詞綴格式 */
export function hasValidAffix(val: string | undefined | null): boolean {
  if (!val) return false;
  return AFFIX_REGEX.test(val.trim());
}

/** 去除前綴 [代碼] 詞綴，回傳純中文顯示名稱（例：[41]上尉 → 上尉） */
export function stripAffixCode(val: string | undefined | null): string {
  if (!val) return '';
  return val.trim().replace(/^\[[A-Za-z0-9]{1,8}\]\s*/, '');
}

/** 民國年日期（例：85年12月20日）→ 西元 YYYY-MM-DD */
export function rocDateToIso(val: string | undefined | null): string {
  if (!val) return '';
  const s = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{2,3})年(\d{1,2})月(\d{1,2})日$/);
  if (!m) return '';
  const year = Number(m[1]) + 1911;
  const month = String(Number(m[2])).padStart(2, '0');
  const day = String(Number(m[3])).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 西元 YYYY-MM-DD → 民國年日期（例：1996-12-20 → 85年12月20日） */
export function isoToRocDate(val: string | undefined | null): string {
  if (!val) return '';
  const s = val.trim();
  if (ROC_DATE_REGEX.test(s)) return s;
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return s;
  const rocY = Number(m[1]) - 1911;
  if (rocY <= 0) return s;
  return `${rocY}年${Number(m[2])}月${Number(m[3])}日`;
}

export interface ParsedNianjiRow {
  rowIndex: number;
  raw: Record<string, string>;
  full_name: string;
  service_no: string;
  rank: string;
  duty_title: string;
  mos_specialty: string;
  birth_date: string;
  unit_name_raw: string;
  matched_unit_id: string | null;
  extra_data: Record<string, string>;
  /** 詞綴／日期格式檢核異常清單（空陣列表示完全符合年籍冊格式） */
  affixIssues: string[];
  /** 是否為編制缺員列（姓名空白） */
  isVacancy: boolean;
}

export interface NianjiParseResult {
  sheetName: string;
  missingHeaders: string[];
  rows: ParsedNianjiRow[];
  validAffixCount: number;
  issueRowCount: number;
  vacancyCount: number;
}

/** 檢核單筆年籍冊資料的 15 欄詞綴、民國年日期與四角號碼格式 */
export function validateNianjiRawRecord(raw: Record<string, string>): string[] {
  const issues: string[] = [];

  for (const col of AFFIX_REQUIRED_COLUMNS) {
    const val = (raw[col] ?? '').trim();
    if (val && !hasValidAffix(val)) {
      issues.push(`「${col}」缺 [代碼] 詞綴（現值：${val}）`);
    }
  }

  for (const col of ROC_DATE_COLUMNS) {
    const val = (raw[col] ?? '').trim();
    if (val && !ROC_DATE_REGEX.test(val) && !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      issues.push(`「${col}」非民國年格式（現值：${val}）`);
    }
  }

  const fourCorner = (raw['四角號碼'] ?? '').trim();
  if (fourCorner && !/^\d{4,6}$/.test(fourCorner)) {
    issues.push(`「四角號碼」格式異常（${fourCorner}）`);
  }

  return issues;
}

/** 檢核現有系統資料庫內人員名冊之年籍冊詞綴完整度 */
export function auditRosterMemberAffixes(member: RosterMember): {
  compliant: boolean;
  hasNianjiData: boolean;
  issues: string[];
} {
  const ex = member.extra_data ?? {};
  const hasNianjiData = Boolean(
    ex['現員階級'] || ex['職稱'] || ex['現員主專'] || ex['單位代碼'] || ex['處組']
  );

  if (!hasNianjiData) {
    const issues: string[] = [];
    if (member.rank && !hasValidAffix(member.rank)) {
      issues.push(`現員階級未含詞綴（建議：${RANK_AFFIX_MAP[member.rank] ?? `[代碼]${member.rank}`}）`);
    }
    if (member.duty_title && !hasValidAffix(member.duty_title)) {
      issues.push(`職稱未含詞綴（${member.duty_title}）`);
    }
    if (member.mos_specialty && !hasValidAffix(member.mos_specialty)) {
      issues.push(`現員主專未含詞綴（${member.mos_specialty}）`);
    }
    return { compliant: issues.length === 0, hasNianjiData: false, issues };
  }

  const issues = validateNianjiRawRecord(ex);
  return { compliant: issues.length === 0, hasNianjiData: true, issues };
}

/** 解析上傳的年籍冊 Excel (.xlsx / .xls) 或 CSV 檔案 */
export async function parseNianjiFile(
  file: File,
  units: Unit[],
  fallbackUnitId: string
): Promise<NianjiParseResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName = wb.SheetNames[0] || 'Sheet1';
  const ws = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  if (matrix.length === 0) {
    throw new Error('檔案內容為空，請確認上傳的年籍冊檔案。');
  }

  const headerRow = (matrix[0] ?? []).map((cell) => String(cell ?? '').trim());
  const missingHeaders = NIANJI_HEADERS.filter((h) => !headerRow.includes(h));

  const rows: ParsedNianjiRow[] = [];
  let validAffixCount = 0;
  let issueRowCount = 0;
  let vacancyCount = 0;

  for (let r = 1; r < matrix.length; r++) {
    const arr = matrix[r] ?? [];
    const raw: Record<string, string> = {};
    let hasAnyValue = false;
    for (let c = 0; c < headerRow.length; c++) {
      const key = headerRow[c];
      if (!key) continue;
      const val = String(arr[c] ?? '').trim();
      if (val) hasAnyValue = true;
      raw[key] = val;
    }
    if (!hasAnyValue) continue;

    const fullName = raw['姓名'] ?? '';
    const isVacancy = !fullName;
    if (isVacancy) {
      vacancyCount++;
      continue;
    }

    const unitNameRaw = raw['單位名稱'] ?? '';
    const unitCodeRaw = (raw['單位代碼'] ?? '').toUpperCase();

    // 嘗試比對系統單位（先比對代碼，再比對名稱包含關係，最後回退至目前檢視單位）
    const matchedUnit =
      units.find((u) => unitCodeRaw && u.code.toUpperCase() === unitCodeRaw) ||
      units.find((u) => unitNameRaw && (u.name === unitNameRaw || unitNameRaw.endsWith(u.name))) ||
      units.find((u) => u.id === fallbackUnitId) ||
      null;

    const rankRaw = raw['現員階級'] || raw['編階'] || '';
    const dutyRaw = raw['職稱'] || '';
    const mosRaw = raw['現員主專'] || raw['編制專長'] || '';
    const birthRaw = raw['生日'] || '';

    const extraData: Record<string, string> = {};
    for (const h of NIANJI_HEADERS) {
      if (raw[h]) extraData[h] = raw[h];
    }

    const affixIssues = validateNianjiRawRecord(raw);
    if (affixIssues.length === 0) validAffixCount++;
    else issueRowCount++;

    rows.push({
      rowIndex: r + 1,
      raw,
      full_name: fullName,
      service_no: raw['兵籍代碼'] || raw['序號'] || '',
      rank: stripAffixCode(rankRaw),
      duty_title: stripAffixCode(dutyRaw),
      mos_specialty: stripAffixCode(mosRaw),
      birth_date: rocDateToIso(birthRaw),
      unit_name_raw: unitNameRaw,
      matched_unit_id: matchedUnit?.id ?? null,
      extra_data: extraData,
      affixIssues,
      isVacancy: false,
    });
  }

  return {
    sheetName,
    missingHeaders,
    rows,
    validAffixCount,
    issueRowCount,
    vacancyCount,
  };
}

/** 依標準 28 欄年籍冊格式匯出 Excel (.xlsx) */
export function exportNianjiWorkbook(
  members: RosterMember[],
  unitMap: Map<string, Unit>,
  filenamePrefix = '單位年籍冊'
): void {
  const dataRows = members.map((m, idx) => {
    const ex = m.extra_data ?? {};
    const unit = unitMap.get(m.unit_id);
    const rankWithAffix =
      ex['現員階級'] || RANK_AFFIX_MAP[m.rank] || (m.rank ? m.rank : '');
    const row: Record<string, string | number> = {
      排序: ex['排序'] || idx + 1,
      單位代碼: ex['單位代碼'] || unit?.code || '',
      序號: ex['序號'] || m.service_no || '',
      單位名稱: ex['單位名稱'] || unit?.name || '',
      處組: ex['處組'] || '',
      職類: ex['職類'] || '[110]軍職',
      編階: ex['編階'] || rankWithAffix,
      編制專長: ex['編制專長'] || m.mos_specialty || '',
      職稱: ex['職稱'] || m.duty_title || '',
      編制軍種: ex['編制軍種'] || '[1]陸軍',
      編制官科: ex['編制官科'] || '',
      兵籍代碼: ex['兵籍代碼'] || m.service_no || '',
      姓名: m.full_name,
      軍種: ex['軍種'] || '[1]陸軍',
      現員階級: rankWithAffix,
      俸級: ex['俸級'] || '',
      現員官科: ex['現員官科'] || '',
      現員主專: ex['現員主專'] || m.mos_specialty || '',
      畢業學校: ex['畢業學校'] || '',
      畢業科系: ex['畢業科系'] || '',
      軍事學資: ex['軍事學資'] || '',
      民間學資: ex['民間學資'] || '',
      任官日期: ex['任官日期'] || '',
      本階日期: ex['本階日期'] || '',
      本職日期: ex['本職日期'] || '',
      生日: ex['生日'] || isoToRocDate(m.birth_date),
      四角號碼: ex['四角號碼'] || '',
      機密等級: ex['機密等級'] || '',
    };
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(dataRows, { header: [...NIANJI_HEADERS] });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '年籍冊');
  const dateTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${filenamePrefix}_${dateTag}.xlsx`);
}
