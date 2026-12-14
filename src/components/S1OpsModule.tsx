import { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  UserPlus,
  Printer,
  Calculator,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Save,
  Trash2,
  Plus,
  X,
  ClipboardCheck,
  Sparkles,
  FileText,
  Users,
  ShieldAlert,
  UserCheck,
  BookOpen,
  HeartHandshake,
} from 'lucide-react';
import { S1WartimeOpsTabs, type S1WartimeTabKey } from './S1WartimeOpsTabs';
import { RearAffairsTab } from './RearAffairsTab';
import {
  deleteDailyCombatReport,
  deleteReplacementRequest,
  saveDailyCombatReport,
  saveReplacementRequest,
} from '../lib/dataService';
import {
  canEditModule,
  classifyRankGroup,
  formatDateTime,
  getPersonnelStateMeta,
  getScopedUnits,
  getUnitFullPath,
  inferUnitBranch,
  mapToAnnex8Rank,
} from '../lib/format';
import {
  printAnnex8Sheet,
  printAnnex9Sheet,
  printDailyCombatReport,
} from '../lib/s1PrintTemplates';
import {
  ANNEX8_BRANCHES,
  ANNEX8_RANKS,
  type DailyCombatKeyCasualty,
  type DailyCombatReport,
  type DailyCombatUnitRow,
  type DashboardBundle,
  type ReplacementLineItem,
  type ReplacementMode,
  type ReplacementRequest,
  type ReplacementRequestType,
  type S1DocStatus,
  type UserProfile,
} from '../types';

interface S1OpsModuleProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onChanged: () => Promise<void>;
}

type S1SubTab = 'daily_report' | 'replacement' | S1WartimeTabKey | 'rear_affairs';

const STATUS_BADGE: Record<S1DocStatus, { label: string; cls: string }> = {
  draft: { label: '調製中', cls: 'bg-slate-800 text-slate-300 border-slate-700' },
  submitted: { label: '已呈報', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  reviewed: { label: '旅人事官已核定', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
};

const REQ_TYPE_LABEL: Record<ReplacementRequestType, { label: string; cls: string }> = {
  estimate: { label: '判斷申請', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  replenishment: { label: '補充申請', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  emergency: { label: '緊急申請', cls: 'bg-rose-500/20 text-rose-200 border-rose-500/50 font-bold' },
};

function defaultCutoffLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T18:00`;
}

function makeRocNo(prefix: string, seq: number): string {
  const d = new Date();
  const roc = `${d.getFullYear() - 1911}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `${roc}-${prefix}-${String(seq).padStart(3, '0')}`;
}

export function S1OpsModule({
  profile,
  bundle,
  selectedUnitId,
  onChanged,
}: S1OpsModuleProps) {
  const [subTab, setSubTab] = useState<S1SubTab>('daily_report');
  const [cutoffInput, setCutoffInput] = useState<string>(defaultCutoffLocal);
  const [editingReport, setEditingReport] = useState<DailyCombatReport | null>(null);
  const [editingReq, setEditingReq] = useState<ReplacementRequest | null>(null);
  const [reqEditTab, setReqEditTab] = useState<'annex9' | 'annex8'>('annex9');
  // 附件二損耗試算器參數
  const [calcUnitType, setCalcUnitType] = useState<'strike' | 'defense' | 'direct'>('strike');
  const [calcDays, setCalcDays] = useState<number>(3);
  const [calcBranch, setCalcBranch] = useState<string>('裝甲');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const scopedUnits = useMemo(
    () => getScopedUnits(bundle.units, selectedUnitId),
    [bundle.units, selectedUnitId]
  );
  const scopedIds = useMemo(() => new Set(scopedUnits.map((u) => u.id)), [scopedUnits]);

  const canEdit = canEditModule(profile, 's1_ops');
  const isBrigadeReviewer = profile.role === 'admin' || profile.all_units;

  const anchorUnit = useMemo(() => {
    if (selectedUnitId !== 'ALL') {
      return bundle.units.find((u) => u.id === selectedUnitId) ?? scopedUnits[0] ?? bundle.units[0];
    }
    return scopedUnits[0] ?? bundle.units[0];
  }, [bundle.units, scopedUnits, selectedUnitId]);

  const scopedReports = useMemo(
    () =>
      selectedUnitId === 'ALL' && profile.all_units
        ? bundle.dailyCombatReports
        : bundle.dailyCombatReports.filter((r) => scopedIds.has(r.unit_id)),
    [bundle.dailyCombatReports, scopedIds, selectedUnitId, profile.all_units]
  );

  const scopedRequests = useMemo(
    () =>
      selectedUnitId === 'ALL' && profile.all_units
        ? bundle.replacementRequests
        : bundle.replacementRequests.filter((r) => scopedIds.has(r.unit_id)),
    [bundle.replacementRequests, scopedIds, selectedUnitId, profile.all_units]
  );

  /** 依《陸軍人事教範》一鍵結算「前日 1800 ～ 當日 1800」戰鬥人員日報表 */
  function handleAutoBuildDailyReport() {
    if (!anchorUnit) return;
    setFeedback(null);

    const endDt = new Date(cutoffInput);
    const validEnd = Number.isNaN(endDt.getTime()) ? new Date() : endDt;
    const startDt = new Date(validEnd.getTime() - 24 * 3600 * 1000);

    // 挑選底層有編現／名冊的單位（若選單一單位則直接列出該單位及其子單位）
    const manningMap = new Map(bundle.manning.map((m) => [m.unit_id, m]));
    const personnelMap = new Map(bundle.personnel.map((p) => [p.unit_id, p]));

    const rows: DailyCombatUnitRow[] = [];
    const keyCasualties: DailyCombatKeyCasualty[] = [];

    for (const u of scopedUnits) {
      const members = bundle.roster.filter((m) => m.unit_id === u.id);
      const mRec = manningMap.get(u.id);
      const pRec = personnelMap.get(u.id);
      if (members.length === 0 && !mRec && !pRec) continue;

      let curO = 0;
      let curN = 0;
      let curE = 0;
      // 現有兵力僅計入尚在隊可掌握戰力（排除已陣亡、失蹤、被俘人員，避免虛增現員）
      const effectiveMembers = members.filter(
        (mem) => !['deceased', 'missing', 'captured'].includes(mem.status)
      );
      for (const mem of effectiveMembers) {
        const g = classifyRankGroup(mem.rank);
        if (g === 'officer') curO++;
        else if (g === 'nco') curN++;
        else curE++;
      }

      // 若該單位無名冊細項，依編現現員數扣除亡／失／俘後按 官1:士2:兵2 估算
      const fallbackNonEffective = pRec
        ? pRec.deceased_count + pRec.missing_count + (pRec.captured_count ?? 0)
        : 0;
      const rawCurrent =
        members.length > 0
          ? effectiveMembers.length
          : Math.max(0, (mRec?.current_count ?? 0) - fallbackNonEffective);
      if (members.length === 0 && rawCurrent > 0) {
        curO = Math.round(rawCurrent * 0.2);
        curN = Math.round(rawCurrent * 0.4);
        curE = Math.max(0, rawCurrent - curO - curN);
      }

      const rawAuth = mRec?.authorized_count ?? rawCurrent;
      const authO = rawAuth > 0 ? Math.min(rawAuth, Math.round(rawAuth * 0.2)) : 0;
      const authN = rawAuth > 0 ? Math.min(rawAuth - authO, Math.round(rawAuth * 0.4)) : 0;
      const authE = Math.max(0, rawAuth - authO - authN);

      // 統計 24h 區間內狀態異動事件（依 roster_id 去重僅採最新一筆，避免輕傷→重傷→死亡重複計數）
      const latestEventByRoster = new Map<string, (typeof bundle.statusEvents)[number]>();
      for (const ev of bundle.statusEvents) {
        if (ev.unit_id !== u.id) continue;
        const t = new Date(ev.event_time).getTime();
        if (t < startDt.getTime() || t > validEnd.getTime()) continue;
        const prev = latestEventByRoster.get(ev.roster_id);
        if (!prev || new Date(prev.event_time).getTime() < t) {
          latestEventByRoster.set(ev.roster_id, ev);
        }
      }
      const periodEvents = Array.from(latestEventByRoster.values()).filter(
        (ev) => ev.new_status !== 'alive'
      );

      let combatKia = 0;
      let combatWs = 0;
      let combatWm = 0;
      let combatMia = 0;
      let combatPow = 0;
      let nonCombat = 0;
      let adminLoss = 0;

      if (periodEvents.length > 0) {
        for (const ev of periodEvents) {
          const cat = ev.loss_category ?? 'combat';
          if (cat === 'non_combat') {
            nonCombat++;
          } else if (cat === 'admin') {
            adminLoss++;
          } else {
            if (ev.new_status === 'deceased') combatKia++;
            else if (ev.new_status === 'severe_injury') combatWs++;
            else if (ev.new_status === 'minor_injury') combatWm++;
            else if (ev.new_status === 'missing') combatMia++;
            else if (ev.new_status === 'captured') combatPow++;
          }
        }
      } else if (members.length > 0) {
        for (const mem of members) {
          if (mem.status === 'alive') continue;
          const cat = mem.loss_category ?? 'combat';
          if (cat === 'non_combat') {
            nonCombat++;
          } else if (cat === 'admin') {
            adminLoss++;
          } else {
            if (mem.status === 'deceased') combatKia++;
            else if (mem.status === 'severe_injury') combatWs++;
            else if (mem.status === 'minor_injury') combatWm++;
            else if (mem.status === 'missing') combatMia++;
            else if (mem.status === 'captured') combatPow++;
          }
        }
      } else if (pRec) {
        combatKia = pRec.deceased_count;
        combatWs = pRec.severe_injury_count;
        combatWm = pRec.minor_injury_count;
        combatMia = pRec.missing_count;
        combatPow = pRec.captured_count ?? 0;
      }

      // 彙整重要人員傷亡
      for (const mem of members) {
        if (mem.status !== 'alive' && mem.is_key_personnel) {
          keyCasualties.push({
            roster_id: mem.id,
            unit_name: u.name,
            rank: mem.rank,
            duty_title: mem.duty_title,
            person_name: mem.full_name,
            status: mem.status,
            loss_category: mem.loss_category ?? 'combat',
            notes: mem.status_notes || mem.location_name || '',
          });
        }
      }

      rows.push({
        unit_id: u.id,
        unit_code: u.code,
        unit_name: u.name,
        authorized_officers: authO,
        authorized_ncos: authN,
        authorized_enlisted: authE,
        current_officers: curO,
        current_ncos: curN,
        current_enlisted: curE,
        gain_replacement: 0,
        gain_returned: 0,
        combat_kia: combatKia,
        combat_wia_severe: combatWs,
        combat_wia_minor: combatWm,
        combat_mia: combatMia,
        combat_pow: combatPow,
        combat_detained: 0,
        non_combat_loss: nonCombat,
        admin_loss: adminLoss,
      });
    }

    const reportNo = makeRocNo('DCR', bundle.dailyCombatReports.length + 1);
    const fullPath = getUnitFullPath(bundle.units, anchorUnit.id);
    setEditingReport({
      id: '',
      report_no: reportNo,
      unit_id: anchorUnit.id,
      unit_name: fullPath,
      classification: '密（演訓去機敏化）',
      recipient: '作戰區聯合作戰指揮中心（副知司令部綜合協調中心）',
      sender: fullPath,
      doc_number: `人戰字第${reportNo}號`,
      station_location: '模擬聯兵旅指揮所',
      period_start: startDt.toISOString(),
      period_end: validEnd.toISOString(),
      rows,
      key_casualties: keyCasualties,
      summary_notes: '',
      status: 'draft',
      prepared_by_name: profile.display_name || profile.email,
      reviewed_by_name: '',
      reviewed_at: null,
      created_at: '',
      updated_at: '',
    });
  }

  /** 依目前名冊實際傷亡／缺員一鍵建立《兵員補充申請》（自動填入附件八矩陣與附件九明細） */
  function handleCreateReplacementFromLosses(
    presetType: ReplacementRequestType = 'replenishment',
    targetUnitId?: string
  ) {
    const targetUnit =
      (targetUnitId ? bundle.units.find((u) => u.id === targetUnitId) : anchorUnit) ??
      bundle.units[0];
    if (!targetUnit) return;
    setFeedback(null);

    const unitsForReq = getScopedUnits(bundle.units, targetUnit.id);
    const unitIdsForReq = new Set(unitsForReq.map((u) => u.id));
    const unitMap = new Map(bundle.units.map((u) => [u.id, u]));

    let casualtyMembers = bundle.roster.filter(
      (m) =>
        unitIdsForReq.has(m.unit_id) &&
        ['deceased', 'severe_injury', 'missing', 'captured'].includes(m.status)
    );
    if (casualtyMembers.length === 0 && presetType === 'emergency') {
      casualtyMembers = bundle.roster.filter(
        (m) => unitIdsForReq.has(m.unit_id) && m.status !== 'alive'
      );
    }

    const matrix: Record<string, number> = {};
    const groupMap = new Map<
      string,
      { duty: string; mos: string; o: number; n: number; e: number; reason: string }
    >();

    for (const mem of casualtyMembers) {
      const u = unitMap.get(mem.unit_id);
      const branch = inferUnitBranch(u?.code ?? '', u?.name ?? '');
      const a8Rank = mapToAnnex8Rank(mem.rank);
      const key = `${a8Rank}__${branch}`;
      matrix[key] = (matrix[key] ?? 0) + 1;

      const gKey = `${mem.duty_title || '戰鬥員'}__${mem.mos_specialty || '一般專長'}`;
      const cur = groupMap.get(gKey) ?? {
        duty: mem.duty_title || '戰鬥員',
        mos: mem.mos_specialty || '一般專長',
        o: 0,
        n: 0,
        e: 0,
        reason: mem.loss_category === 'non_combat' ? '非作戰損耗' : mem.loss_category === 'admin' ? '行政損耗' : '作戰損耗補充',
      };
      const rg = classifyRankGroup(mem.rank);
      if (rg === 'officer') cur.o++;
      else if (rg === 'nco') cur.n++;
      else cur.e++;
      groupMap.set(gKey, cur);
    }

    const items: ReplacementLineItem[] = Array.from(groupMap.values()).map((g, idx) => ({
      id: `item-${Date.now()}-${idx}`,
      duty_title: g.duty,
      mos_code: g.mos,
      req_officers: g.o,
      req_ncos: g.n,
      req_enlisted: g.e,
      reason: presetType === 'emergency' ? '作戰損耗逾30%緊急補充' : g.reason,
      desired_time: '儘速（24h內）',
      desired_location: '旅支援區兵員集結點',
      notes: '',
      alloc_officers: 0,
      alloc_ncos: 0,
      alloc_enlisted: 0,
      pending_officers: g.o,
      pending_ncos: g.n,
      pending_enlisted: g.e,
      reply_notes: '',
    }));

    if (items.length === 0) {
      items.push({
        id: `item-${Date.now()}-0`,
        duty_title: '步槍兵／車組成員',
        mos_code: '11B10',
        req_officers: 0,
        req_ncos: 1,
        req_enlisted: 4,
        reason: presetType === 'estimate' ? '戰前人員損耗預判' : '編實缺員補充',
        desired_time: '明日 0800 時',
        desired_location: '旅支援區兵員集結點',
        notes: '',
        alloc_officers: 0,
        alloc_ncos: 0,
        alloc_enlisted: 0,
        pending_officers: 0,
        pending_ncos: 1,
        pending_enlisted: 4,
        reply_notes: '',
      });
    }

    const reqNo = makeRocNo('REP', bundle.replacementRequests.length + 1);
    const fullPath = getUnitFullPath(bundle.units, targetUnit.id);
    setReqEditTab(presetType === 'estimate' ? 'annex8' : 'annex9');
    setSubTab('replacement');
    setEditingReq({
      id: '',
      request_no: reqNo,
      unit_id: targetUnit.id,
      unit_name: fullPath,
      request_type: presetType,
      replacement_mode: presetType === 'emergency' ? 'unit' : 'individual',
      classification: '密（演訓去機敏化）',
      recipient: '作戰區人事中心（地區兵員補充機構）',
      sender: fullPath,
      doc_number: `人補字第${reqNo}號`,
      station_location: '模擬聯兵旅指揮所',
      request_time: new Date().toISOString(),
      copy_to: '旅指揮所參三、參四',
      review_recipient: fullPath,
      reviewer_unit: '模擬聯兵旅 旅部人事科',
      review_doc_number: '',
      review_station: '模擬聯兵旅指揮所',
      review_time: null,
      review_opinion: '',
      annex8_matrix: matrix,
      annex8_notes: '科別依填報單位實際需求自行調整（依陸軍人事教範附件二／附件八調製）',
      annex9_items: items,
      status: 'draft',
      prepared_by_name: profile.display_name || profile.email,
      reviewed_by_name: '',
      reviewed_at: null,
      created_at: '',
      updated_at: '',
    });
  }

  /** 附件二《戰時人員損耗計算參考資料》試算器：依教範公式自動填入附件八矩陣 */
  function applyAnnex2Estimate() {
    if (!editingReq) return;
    const unitsForReq = getScopedUnits(bundle.units, editingReq.unit_id);
    const ids = new Set(unitsForReq.map((u) => u.id));
    const totalStrength =
      bundle.manning
        .filter((m) => ids.has(m.unit_id))
        .reduce((s, m) => s + m.authorized_count, 0) || 120;

    // 教範附件二：國土防衛階段每日損耗率（第1日 + 後續日）
    const rates = {
      strike: { d1: 0.066, next: 0.041, label: '打擊部隊（第1日6.6%／後續日4.1%）' },
      defense: { d1: 0.041, next: 0.035, label: '守備部隊（第1日4.1%／後續日3.5%）' },
      direct: { d1: 0.035, next: 0.022, label: '直屬部隊（第1日3.5%／後續日2.2%）' },
    }[calcUnitType];

    const days = Math.max(1, Math.min(30, calcDays));
    const totalRate = rates.d1 + Math.max(0, days - 1) * rates.next;
    const estimatedTotal = Math.max(1, Math.round(totalStrength * totalRate));

    // 教範附件二官兵傷亡比例：官 1 : 士 2 : 兵 2
    const offTotal = Math.round(estimatedTotal * 0.2);
    const ncoTotal = Math.round(estimatedTotal * 0.4);
    const enlTotal = Math.max(0, estimatedTotal - offTotal - ncoTotal);

    // 官階比例分配（士官：士官長17% 上士25% 中士28% 下士30%；軍官：上尉27% 中尉30% 少尉15% 少校15% 其餘歸少尉）
    const nextMatrix: Record<string, number> = { ...editingReq.annex8_matrix };
    const setCell = (rank: string, val: number) => {
      nextMatrix[`${rank}__${calcBranch}`] = val;
    };

    const maj = Math.round(offTotal * 0.15);
    const cpt = Math.round(offTotal * 0.27);
    const lt1 = Math.round(offTotal * 0.30);
    const lt2 = Math.max(0, offTotal - maj - cpt - lt1);
    setCell('少校', maj);
    setCell('上尉', cpt);
    setCell('中尉', lt1);
    setCell('少尉', lt2);

    const sgm = Math.round(ncoTotal * 0.17);
    const sfc = Math.round(ncoTotal * 0.25);
    const ssg = Math.round(ncoTotal * 0.28);
    const sgt = Math.max(0, ncoTotal - sgm - sfc - ssg);
    setCell('士官長', sgm);
    setCell('上士', sfc);
    setCell('中士', ssg);
    setCell('下士', sgt);
    setCell('士兵', enlTotal);

    setEditingReq({
      ...editingReq,
      request_type: 'estimate',
      annex8_matrix: nextMatrix,
      annex8_notes: `依《陸軍人事教範》附件二試算：全戰備兵力 ${totalStrength} 員 × ${rates.label} × ${days} 日 ＝ 預判損耗 ${estimatedTotal} 員（官${offTotal}／士${ncoTotal}／兵${enlTotal}，歸入「${calcBranch}」兵科，可依實際需求微調）。`,
    });
    setFeedback({
      type: 'ok',
      text: `已依教範附件二公式試算 ${days} 日損耗共 ${estimatedTotal} 員（官 ${offTotal}／士 ${ncoTotal}／兵 ${enlTotal}）並填入「${calcBranch}」兵科！`,
    });
  }

  async function handleSaveReport(nextStatus?: S1DocStatus) {
    if (!editingReport) return;
    setBusy(true);
    setFeedback(null);
    try {
      const finalStatus = nextStatus ?? editingReport.status;
      const toSave: DailyCombatReport = {
        ...editingReport,
        status: finalStatus,
        reviewed_by_name:
          finalStatus === 'reviewed'
            ? editingReport.reviewed_by_name || profile.display_name || profile.email
            : editingReport.reviewed_by_name,
        reviewed_at:
          finalStatus === 'reviewed'
            ? editingReport.reviewed_at || new Date().toISOString()
            : editingReport.reviewed_at,
      };
      await saveDailyCombatReport(profile, toSave);
      await onChanged();
      setEditingReport(null);
      setFeedback({ type: 'ok', text: `已儲存戰鬥人員日報表（${toSave.report_no}）` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '儲存失敗' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveRequest(nextStatus?: S1DocStatus) {
    if (!editingReq) return;
    setBusy(true);
    setFeedback(null);
    try {
      const finalStatus = nextStatus ?? editingReq.status;
      const toSave: ReplacementRequest = {
        ...editingReq,
        status: finalStatus,
        reviewed_by_name:
          finalStatus === 'reviewed'
            ? editingReq.reviewed_by_name || profile.display_name || profile.email
            : editingReq.reviewed_by_name,
        reviewed_at:
          finalStatus === 'reviewed'
            ? editingReq.reviewed_at || new Date().toISOString()
            : editingReq.reviewed_at,
        review_time:
          finalStatus === 'reviewed'
            ? editingReq.review_time || new Date().toISOString()
            : editingReq.review_time,
      };
      await saveReplacementRequest(profile, toSave);
      await onChanged();
      setEditingReq(null);
      setFeedback({ type: 'ok', text: `已儲存兵員補充申請單（${toSave.request_no}）` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '儲存失敗' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* 標題區 */}
      <div className="space-y-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
            <FileSpreadsheet className="w-6 h-6 text-sky-400 shrink-0" />
            人事官作業中心（戰時人事勤務全模組）
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            依據《陸軍人事教範》第六、七、八、十四章與附件二／四／六／七／八／九：整合日報表、補兵申請、散兵收容、戰俘 4h 後送、被難歸來與旅人事判斷計畫
          </p>
        </div>

        {/* 六大子分頁切換 */}
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-900 border border-slate-800 p-1.5">
          <button
            type="button"
            onClick={() => setSubTab('daily_report')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === 'daily_report'
                ? 'bg-sky-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            戰鬥人員日報表 ({scopedReports.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('replacement')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === 'replacement'
                ? 'bg-sky-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            兵員補充申請 ({scopedRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('straggler')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === 'straggler'
                ? 'bg-sky-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            散兵收容歸建 ({bundle.stragglerCases.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('pow')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === 'pow'
                ? 'bg-rose-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            戰俘 4h 後送 ({bundle.powRecords.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('returnee')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === 'returnee'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            被難歸來處置 ({bundle.returneeCases.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('s1_plan')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === 's1_plan'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            旅人事判斷／計畫 ({bundle.brigadeS1Plans.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rear_affairs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === 'rear_affairs'
                ? 'bg-amber-600 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            留守家屬／撫卹提醒 ({bundle.rearAffairsCases.length})
          </button>
        </div>
      </div>

      {subTab === 'rear_affairs' && (
        <RearAffairsTab
          profile={profile}
          bundle={bundle}
          selectedUnitId={selectedUnitId}
          onChanged={onChanged}
        />
      )}

      {(subTab === 'straggler' ||
        subTab === 'pow' ||
        subTab === 'returnee' ||
        subTab === 's1_plan') && (
        <S1WartimeOpsTabs
          activeTab={subTab}
          profile={profile}
          bundle={bundle}
          selectedUnitId={selectedUnitId}
          onChanged={onChanged}
        />
      )}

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

      {/* ================================================================= */}
      {/* 子分頁 1：戰鬥人員日報表 */}
      {/* ================================================================= */}
      {subTab === 'daily_report' && (
        <div className="space-y-4">
          {/* 快速結算工具列 */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="text-slate-300 font-semibold">統計截止時間（預設每日 1800）：</span>
              <input
                type="datetime-local"
                value={cutoffInput}
                onChange={(e) => setCutoffInput(e.target.value)}
                style={{ colorScheme: 'dark' }}
                className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white font-mono"
              />
              <span className="text-[11px] text-slate-400">
                自動回推前 24 小時（前日 1800 ～ 當日 1800）
              </span>
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleAutoBuildDailyReport}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition"
                >
                  <Sparkles className="w-4 h-4" />
                  一鍵自動結算日報表
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleAutoBuildDailyReport();
                    setEditingReport((prev) =>
                      prev
                        ? {
                            ...prev,
                            report_no: makeRocNo('EMR', bundle.dailyCombatReports.length + 1),
                            doc_number: `緊急兵力報字第${makeRocNo('EMR', bundle.dailyCombatReports.length + 1)}號`,
                            summary_notes:
                              '【緊急兵力報告 — 依據《陸軍人事教範》6-77 條】單位遭受重大打擊或短時間大量傷亡，立即呈報戰力現況並啟動緊急兵員補充與醫療後送機制。',
                          }
                        : prev
                    );
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/45 text-rose-200 text-xs font-semibold transition"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  緊急兵力報告
                </button>
              </div>
            )}
          </div>

          {/* 歷次日報表清冊 */}
          {scopedReports.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <div className="text-sm font-medium text-slate-300">尚未建立戰鬥人員日報表</div>
              <div className="text-xs text-slate-500">
                點擊右上方「一鍵自動結算日報表」，系統將自動依所選單位名冊與 24 小時異動紀錄產製官士兵編現與三大損耗表。
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {scopedReports.map((rep) => {
                const st = STATUS_BADGE[rep.status];
                const totalCombatLoss = rep.rows.reduce(
                  (s, r) =>
                    s +
                    r.combat_kia +
                    r.combat_wia_severe +
                    r.combat_wia_minor +
                    r.combat_mia +
                    r.combat_pow +
                    r.combat_detained,
                  0
                );
                const over30Units = rep.rows.filter((r) => {
                  const auth = r.authorized_officers + r.authorized_ncos + r.authorized_enlisted;
                  const loss =
                    r.combat_kia +
                    r.combat_wia_severe +
                    r.combat_wia_minor +
                    r.combat_mia +
                    r.combat_pow +
                    r.combat_detained;
                  return auth > 0 && (loss / auth) * 100 >= 30;
                });

                return (
                  <div
                    key={rep.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-800 text-sky-300 border border-slate-700 font-semibold">
                            {rep.report_no}
                          </span>
                          <span className="text-sm font-bold text-white">{rep.unit_name}</span>
                          <span className={`text-[11px] px-2 py-0.5 rounded-md border ${st.cls}`}>
                            {st.label}
                          </span>
                          {over30Units.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-200 border border-rose-500/45 font-semibold">
                              <AlertTriangle className="w-3 h-3" />
                              {over30Units.length} 單位損耗 ≥ 30%
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">
                          涵蓋：{formatDateTime(rep.period_start)} ～ {formatDateTime(rep.period_end)} ·
                          單位數：{rep.rows.length} · 本期作戰損耗：{totalCombatLoss} 員 · 重要人員傷亡：
                          {rep.key_casualties.length} 員
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => printDailyCombatReport(rep)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 text-xs font-semibold transition"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          列印 A4 日報表
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setEditingReport(structuredClone(rep))}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            檢視／審核編輯
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`確定刪除日報表 ${rep.report_no}？`)) return;
                              await deleteDailyCombatReport(profile, rep);
                              await onChanged();
                            }}
                            className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-600/80 text-slate-400 hover:text-white transition"
                            title="刪除"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 子分頁 2：兵員補充申請（附件八 ＋ 附件九） */}
      {/* ================================================================= */}
      {subTab === 'replacement' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              支援教範<strong>附件八《兵員判斷申請表》</strong>（兵科×階級矩陣＋附件二損耗試算）與
              <strong>附件九《官士兵人員申請回覆表》</strong>（依職稱／專長申請與核覆）
            </div>
            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCreateReplacementFromLosses('replenishment')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition"
                >
                  <Plus className="w-4 h-4" />
                  依實損建立補充申請（附件九）
                </button>
                <button
                  type="button"
                  onClick={() => handleCreateReplacementFromLosses('estimate')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/40 text-amber-200 text-xs font-semibold transition"
                >
                  <Calculator className="w-4 h-4" />
                  建立損耗判斷申請（附件八）
                </button>
              </div>
            )}
          </div>

          {scopedRequests.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <div className="text-sm font-medium text-slate-300">尚未建立兵員補充申請單</div>
              <div className="text-xs text-slate-500">
                點擊上方按鈕可自動讀取名冊傷亡缺員產生附件九明細，或使用附件二試算器產製附件八兵員判斷申請表。
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {scopedRequests.map((req) => {
                const st = STATUS_BADGE[req.status];
                const rt = REQ_TYPE_LABEL[req.request_type];
                const totalReq9 = req.annex9_items.reduce(
                  (s, i) => s + i.req_officers + i.req_ncos + i.req_enlisted,
                  0
                );
                const totalAlloc9 = req.annex9_items.reduce(
                  (s, i) => s + i.alloc_officers + i.alloc_ncos + i.alloc_enlisted,
                  0
                );
                const totalMatrix8 = Object.values(req.annex8_matrix).reduce(
                  (s, v) => s + (Number(v) || 0),
                  0
                );

                return (
                  <div
                    key={req.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-800 text-sky-300 border border-slate-700 font-semibold">
                            {req.request_no}
                          </span>
                          <span className={`text-[11px] px-2 py-0.5 rounded-md border ${rt.cls}`}>
                            {rt.label}
                          </span>
                          <span className="text-sm font-bold text-white">{req.unit_name}</span>
                          <span className={`text-[11px] px-2 py-0.5 rounded-md border ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">
                          申請時間：{formatDateTime(req.request_time)} · 方式：
                          {req.replacement_mode === 'unit' ? '單位補充' : '個人補充'} · 附件八總計：
                          {totalMatrix8} 員 · 附件九申請：{totalReq9} 員（已分配 {totalAlloc9} 員）
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => printAnnex8Sheet(req)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-200 text-xs font-medium transition"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          列印附件八
                        </button>
                        <button
                          type="button"
                          onClick={() => printAnnex9Sheet(req)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 text-xs font-semibold transition"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          列印附件九
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setReqEditTab(req.request_type === 'estimate' ? 'annex8' : 'annex9');
                              setEditingReq(structuredClone(req));
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            編輯／核覆
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`確定刪除申請單 ${req.request_no}？`)) return;
                              await deleteReplacementRequest(profile, req);
                              await onChanged();
                            }}
                            className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-600/80 text-slate-400 hover:text-white transition"
                            title="刪除"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗 1：戰鬥人員日報表編輯與審核 */}
      {/* ================================================================= */}
      {editingReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-6xl max-h-[94vh] flex flex-col bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">
                  戰鬥人員日報表 — {editingReport.report_no}
                </h2>
                <div className="text-xs text-slate-400">
                  統計區間：{formatDateTime(editingReport.period_start)} ～{' '}
                  {formatDateTime(editingReport.period_end)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingReport(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* 公文表頭 */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <div>
                  <label className="block text-slate-400 mb-1">受文者</label>
                  <input
                    type="text"
                    value={editingReport.recipient}
                    onChange={(e) =>
                      setEditingReport({ ...editingReport, recipient: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">發文者</label>
                  <input
                    type="text"
                    value={editingReport.sender}
                    onChange={(e) =>
                      setEditingReport({ ...editingReport, sender: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">文號</label>
                  <input
                    type="text"
                    value={editingReport.doc_number}
                    onChange={(e) =>
                      setEditingReport({ ...editingReport, doc_number: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">駐地／座標</label>
                  <input
                    type="text"
                    value={editingReport.station_location}
                    onChange={(e) =>
                      setEditingReport({ ...editingReport, station_location: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>

              {/* 各單位兵力與三大損耗表 */}
              <div className="overflow-x-auto border border-slate-800 rounded-xl">
                <table className="w-full min-w-[980px] text-xs text-left">
                  <thead className="bg-slate-950 text-[11px] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">單位</th>
                      <th className="px-2 py-2 text-right">定員(官/士/兵)</th>
                      <th className="px-2 py-2 text-right">現員(官/士/兵)</th>
                      <th className="px-2 py-2 text-right text-emerald-300">本期撥補</th>
                      <th className="px-2 py-2 text-right text-emerald-300">傷癒歸隊</th>
                      <th className="px-2 py-2 text-right text-rose-300">亡/重/輕/失/俘</th>
                      <th className="px-2 py-2 text-right text-amber-300">非戰損</th>
                      <th className="px-2 py-2 text-right text-slate-300">行政損</th>
                      <th className="px-2 py-2 text-right">損耗率</th>
                      <th className="px-2 py-2 text-right">緊急處置</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {editingReport.rows.map((row, idx) => {
                      const authSum =
                        row.authorized_officers + row.authorized_ncos + row.authorized_enlisted;
                      const combatLoss =
                        row.combat_kia +
                        row.combat_wia_severe +
                        row.combat_wia_minor +
                        row.combat_mia +
                        row.combat_pow +
                        row.combat_detained;
                      const lossPct = authSum > 0 ? (combatLoss / authSum) * 100 : 0;
                      const isOver30 = lossPct >= 30;

                      const updateNum = (field: keyof DailyCombatUnitRow, val: number) => {
                        const nextRows = [...editingReport.rows];
                        nextRows[idx] = { ...row, [field]: Math.max(0, Math.floor(val)) };
                        setEditingReport({ ...editingReport, rows: nextRows });
                      };

                      return (
                        <tr key={row.unit_id} className={isOver30 ? 'bg-rose-950/25' : ''}>
                          <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">
                            {row.unit_name}
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-slate-300">
                            {row.authorized_officers}/{row.authorized_ncos}/{row.authorized_enlisted}
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-sky-300">
                            {row.current_officers}/{row.current_ncos}/{row.current_enlisted}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={row.gain_replacement}
                              onChange={(e) => updateNum('gain_replacement', Number(e.target.value) || 0)}
                              className="w-14 text-right rounded bg-slate-950 border border-slate-700 px-1.5 py-0.5 text-emerald-300 font-mono"
                            />
                          </td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={row.gain_returned}
                              onChange={(e) => updateNum('gain_returned', Number(e.target.value) || 0)}
                              className="w-14 text-right rounded bg-slate-950 border border-slate-700 px-1.5 py-0.5 text-emerald-300 font-mono"
                            />
                          </td>
                          <td className="px-2 py-2 text-right font-mono text-rose-300">
                            {row.combat_kia}/{row.combat_wia_severe}/{row.combat_wia_minor}/
                            {row.combat_mia}/{row.combat_pow}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={row.non_combat_loss}
                              onChange={(e) => updateNum('non_combat_loss', Number(e.target.value) || 0)}
                              className="w-14 text-right rounded bg-slate-950 border border-slate-700 px-1.5 py-0.5 text-amber-300 font-mono"
                            />
                          </td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              value={row.admin_loss}
                              onChange={(e) => updateNum('admin_loss', Number(e.target.value) || 0)}
                              className="w-14 text-right rounded bg-slate-950 border border-slate-700 px-1.5 py-0.5 text-slate-200 font-mono"
                            />
                          </td>
                          <td
                            className={`px-2 py-2 text-right font-mono font-bold ${
                              isOver30 ? 'text-rose-400' : 'text-slate-300'
                            }`}
                          >
                            {lossPct.toFixed(1)}%
                          </td>
                          <td className="px-2 py-2 text-right">
                            {isOver30 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingReport(null);
                                  handleCreateReplacementFromLosses('emergency', row.unit_id);
                                }}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold whitespace-nowrap"
                              >
                                轉緊急補兵
                              </button>
                            ) : (
                              <span className="text-slate-600">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* 重要人員傷亡明細 */}
              {editingReport.key_casualties.length > 0 && (
                <div className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-3.5 space-y-2">
                  <div className="font-bold text-amber-300">
                    重要人員傷亡明細（共 {editingReport.key_casualties.length} 員）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {editingReport.key_casualties.map((k, i) => (
                      <div
                        key={i}
                        className="bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-bold text-white">
                            {k.rank} {k.person_name}
                          </span>{' '}
                          <span className="text-slate-400">
                            （{k.unit_name} · {k.duty_title}）
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[11px]">
                          {getPersonnelStateMeta(k.status).label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  綜合說明／兵力與補充研析
                </label>
                <textarea
                  rows={2}
                  value={editingReport.summary_notes}
                  onChange={(e) =>
                    setEditingReport({ ...editingReport, summary_notes: e.target.value })
                  }
                  placeholder="輸入本期兵力研判、散兵收容、軍墓處理進度或緊急補充建議..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => printDailyCombatReport(editingReport)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                預覽列印 A4 日報表
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditingReport(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleSaveReport(editingReport.status === 'reviewed' ? 'reviewed' : 'submitted')
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {editingReport.status === 'reviewed' ? '儲存修改' : '儲存並呈報'}
                </button>
                {isBrigadeReviewer && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveReport('reviewed')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    旅人事官審核核定
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗 2：兵員補充申請（整合附件八 ＋ 附件九 ＋ 附件二試算器） */}
      {/* ================================================================= */}
      {editingReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-6xl max-h-[94vh] flex flex-col bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">
                  兵員補充申請 — {editingReq.request_no}（{editingReq.unit_name}）
                </h2>
                <div className="text-xs text-slate-400">
                  同時維護《附件八：兵員判斷申請表》與《附件九：官士兵人員申請（回覆）表》
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingReq(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* 申請類型與公文表頭 */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <div>
                  <label className="block text-slate-400 mb-1">申請類型</label>
                  <select
                    value={editingReq.request_type}
                    onChange={(e) =>
                      setEditingReq({
                        ...editingReq,
                        request_type: e.target.value as ReplacementRequestType,
                      })
                    }
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  >
                    <option value="replenishment">補充申請（每日 1800 前）</option>
                    <option value="estimate">判斷申請（戰前／期前預判）</option>
                    <option value="emergency">緊急申請（損耗≥30%／重要軍職）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">補充方式</label>
                  <select
                    value={editingReq.replacement_mode}
                    onChange={(e) =>
                      setEditingReq({
                        ...editingReq,
                        replacement_mode: e.target.value as ReplacementMode,
                      })
                    }
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  >
                    <option value="individual">個人補充（常態恢復戰力）</option>
                    <option value="unit">單位補充（整體編組替換）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">受文者</label>
                  <input
                    type="text"
                    value={editingReq.recipient}
                    onChange={(e) => setEditingReq({ ...editingReq, recipient: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">文號</label>
                  <input
                    type="text"
                    value={editingReq.doc_number}
                    onChange={(e) => setEditingReq({ ...editingReq, doc_number: e.target.value })}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
              </div>

              {/* 切換附件九 / 附件八 */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setReqEditTab('annex9')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      reqEditTab === 'annex9'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    附件九：官士兵人員申請（回覆）表
                  </button>
                  <button
                    type="button"
                    onClick={() => setReqEditTab('annex8')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                      reqEditTab === 'annex8'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    附件八：兵員判斷申請表（兵科×階級矩陣）
                  </button>
                </div>
              </div>

              {/* 附件九編輯區 */}
              {reqEditTab === 'annex9' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-sky-300">申請人員明細與核轉單位處理情形</div>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingReq({
                          ...editingReq,
                          annex9_items: [
                            ...editingReq.annex9_items,
                            {
                              id: `item-${Date.now()}`,
                              duty_title: '',
                              mos_code: '',
                              req_officers: 0,
                              req_ncos: 0,
                              req_enlisted: 1,
                              reason: '作戰損耗補充',
                              desired_time: '儘速',
                              desired_location: '旅集結點',
                              notes: '',
                              alloc_officers: 0,
                              alloc_ncos: 0,
                              alloc_enlisted: 0,
                              pending_officers: 0,
                              pending_ncos: 0,
                              pending_enlisted: 1,
                              reply_notes: '',
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      新增申請列
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-800 rounded-xl">
                    <table className="w-full min-w-[960px] text-xs">
                      <thead className="bg-slate-950 text-[11px] text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="px-2 py-2">職稱</th>
                          <th className="px-2 py-2">專長號碼</th>
                          <th className="px-2 py-2 text-center">申請(官/士/兵)</th>
                          <th className="px-2 py-2">申請原因</th>
                          <th className="px-2 py-2">希望到達時間／地點</th>
                          <th className="px-2 py-2 text-center text-emerald-300">核覆已分配(官/士/兵)</th>
                          <th className="px-2 py-2">刪</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {editingReq.annex9_items.map((item, idx) => {
                          const upd = (patch: Partial<ReplacementLineItem>) => {
                            const next = [...editingReq.annex9_items];
                            const merged = { ...item, ...patch };
                            merged.pending_officers = Math.max(0, merged.req_officers - merged.alloc_officers);
                            merged.pending_ncos = Math.max(0, merged.req_ncos - merged.alloc_ncos);
                            merged.pending_enlisted = Math.max(0, merged.req_enlisted - merged.alloc_enlisted);
                            next[idx] = merged;
                            setEditingReq({ ...editingReq, annex9_items: next });
                          };
                          return (
                            <tr key={item.id}>
                              <td className="px-2 py-1.5">
                                <input
                                  type="text"
                                  value={item.duty_title}
                                  onChange={(e) => upd({ duty_title: e.target.value })}
                                  className="w-28 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="text"
                                  value={item.mos_code}
                                  onChange={(e) => upd({ mos_code: e.target.value })}
                                  className="w-24 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white font-mono"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <div className="flex items-center justify-center gap-1">
                                  <input
                                    type="number"
                                    min={0}
                                    value={item.req_officers}
                                    onChange={(e) => upd({ req_officers: Math.max(0, Number(e.target.value) || 0) })}
                                    className="w-11 text-right rounded bg-slate-950 border border-slate-700 px-1 py-1 text-white font-mono"
                                  />
                                  <input
                                    type="number"
                                    min={0}
                                    value={item.req_ncos}
                                    onChange={(e) => upd({ req_ncos: Math.max(0, Number(e.target.value) || 0) })}
                                    className="w-11 text-right rounded bg-slate-950 border border-slate-700 px-1 py-1 text-white font-mono"
                                  />
                                  <input
                                    type="number"
                                    min={0}
                                    value={item.req_enlisted}
                                    onChange={(e) => upd({ req_enlisted: Math.max(0, Number(e.target.value) || 0) })}
                                    className="w-11 text-right rounded bg-slate-950 border border-slate-700 px-1 py-1 text-white font-mono"
                                  />
                                </div>
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="text"
                                  value={item.reason}
                                  onChange={(e) => upd({ reason: e.target.value })}
                                  className="w-32 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <div className="flex gap-1">
                                  <input
                                    type="text"
                                    value={item.desired_time}
                                    onChange={(e) => upd({ desired_time: e.target.value })}
                                    placeholder="時間"
                                    className="w-24 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                                  />
                                  <input
                                    type="text"
                                    value={item.desired_location}
                                    onChange={(e) => upd({ desired_location: e.target.value })}
                                    placeholder="地點"
                                    className="w-28 rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                                  />
                                </div>
                              </td>
                              <td className="px-2 py-1.5">
                                <div className="flex items-center justify-center gap-1">
                                  <input
                                    type="number"
                                    min={0}
                                    value={item.alloc_officers}
                                    onChange={(e) => upd({ alloc_officers: Math.max(0, Number(e.target.value) || 0) })}
                                    className="w-11 text-right rounded bg-slate-950 border border-emerald-500/40 px-1 py-1 text-emerald-300 font-mono"
                                  />
                                  <input
                                    type="number"
                                    min={0}
                                    value={item.alloc_ncos}
                                    onChange={(e) => upd({ alloc_ncos: Math.max(0, Number(e.target.value) || 0) })}
                                    className="w-11 text-right rounded bg-slate-950 border border-emerald-500/40 px-1 py-1 text-emerald-300 font-mono"
                                  />
                                  <input
                                    type="number"
                                    min={0}
                                    value={item.alloc_enlisted}
                                    onChange={(e) => upd({ alloc_enlisted: Math.max(0, Number(e.target.value) || 0) })}
                                    className="w-11 text-right rounded bg-slate-950 border border-emerald-500/40 px-1 py-1 text-emerald-300 font-mono"
                                  />
                                </div>
                              </td>
                              <td className="px-2 py-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingReq({
                                      ...editingReq,
                                      annex9_items: editingReq.annex9_items.filter((x) => x.id !== item.id),
                                    })
                                  }
                                  className="text-slate-500 hover:text-rose-400"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* 旅人事官審查意見 */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 mb-1">核轉／審核單位</label>
                      <input
                        type="text"
                        value={editingReq.reviewer_unit}
                        onChange={(e) =>
                          setEditingReq({ ...editingReq, reviewer_unit: e.target.value })
                        }
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">旅人事官審查意見</label>
                      <input
                        type="text"
                        value={editingReq.review_opinion}
                        onChange={(e) =>
                          setEditingReq({ ...editingReq, review_opinion: e.target.value })
                        }
                        placeholder="例：核符戰損缺額，擬同意由戰耗梯隊優先撥補"
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 附件八矩陣與附件二損耗試算器 */}
              {reqEditTab === 'annex8' && (
                <div className="space-y-3">
                  {/* 附件二損耗試算器 */}
                  <div className="bg-amber-950/20 border border-amber-500/35 rounded-xl p-3.5 flex flex-wrap items-end gap-3">
                    <div>
                      <div className="text-amber-300 font-bold mb-1 flex items-center gap-1">
                        <Calculator className="w-3.5 h-3.5" />
                        附件二：國土防衛損耗率試算器
                      </div>
                      <select
                        value={calcUnitType}
                        onChange={(e) =>
                          setCalcUnitType(e.target.value as 'strike' | 'defense' | 'direct')
                        }
                        style={{ colorScheme: 'dark' }}
                        className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                      >
                        <option value="strike">打擊部隊（第1日 6.6%／後續日 4.1%）</option>
                        <option value="defense">守備部隊（第1日 4.1%／後續日 3.5%）</option>
                        <option value="direct">直屬部隊（第1日 3.5%／後續日 2.2%）</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">預估作戰天數</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={calcDays}
                        onChange={(e) => setCalcDays(Math.max(1, Number(e.target.value) || 1))}
                        className="w-20 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1">套用主兵科</label>
                      <select
                        value={calcBranch}
                        onChange={(e) => setCalcBranch(e.target.value)}
                        style={{ colorScheme: 'dark' }}
                        className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                      >
                        {ANNEX8_BRANCHES.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={applyAnnex2Estimate}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold"
                    >
                      依教範公式試算填入矩陣
                    </button>
                  </div>

                  {/* 兵科 × 階級矩陣 */}
                  <div className="overflow-x-auto border border-slate-800 rounded-xl">
                    <table className="w-full min-w-[980px] text-[11px]">
                      <thead className="bg-slate-950 text-slate-300 border-b border-slate-800">
                        <tr>
                          <th className="px-2 py-2 sticky left-0 bg-slate-950">階級＼兵科</th>
                          {ANNEX8_BRANCHES.map((b) => (
                            <th key={b} className="px-1.5 py-2 text-center">
                              {b}
                            </th>
                          ))}
                          <th className="px-2 py-2 text-right text-sky-300">合計</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {ANNEX8_RANKS.map((rank) => {
                          const rowSum = ANNEX8_BRANCHES.reduce(
                            (s, b) => s + (Number(editingReq.annex8_matrix[`${rank}__${b}`]) || 0),
                            0
                          );
                          return (
                            <tr key={rank}>
                              <td className="px-2 py-1 font-bold text-white sticky left-0 bg-slate-900 whitespace-nowrap">
                                {rank}
                              </td>
                              {ANNEX8_BRANCHES.map((branch) => {
                                const key = `${rank}__${branch}`;
                                const val = Number(editingReq.annex8_matrix[key]) || 0;
                                return (
                                  <td key={branch} className="px-1 py-1 text-center">
                                    <input
                                      type="number"
                                      min={0}
                                      value={val === 0 ? '' : val}
                                      placeholder="0"
                                      onChange={(e) => {
                                        const n = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                        const nextM = { ...editingReq.annex8_matrix };
                                        if (n === 0) delete nextM[key];
                                        else nextM[key] = n;
                                        setEditingReq({ ...editingReq, annex8_matrix: nextM });
                                      }}
                                      className="w-11 text-right rounded bg-slate-950 border border-slate-800 focus:border-sky-500 px-1 py-0.5 text-white font-mono"
                                    />
                                  </td>
                                );
                              })}
                              <td className="px-2 py-1 text-right font-mono font-bold text-sky-300">
                                {rowSum}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => printAnnex8Sheet(editingReq)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-200 text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  列印附件八（A4）
                </button>
                <button
                  type="button"
                  onClick={() => printAnnex9Sheet(editingReq)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  列印附件九（A4）
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditingReq(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleSaveRequest(editingReq.status === 'reviewed' ? 'reviewed' : 'submitted')
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {editingReq.status === 'reviewed' ? '儲存修改' : '儲存並呈報'}
                </button>
                {isBrigadeReviewer && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveRequest('reviewed')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    旅人事官核覆
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
