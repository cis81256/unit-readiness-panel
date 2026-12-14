import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Printer,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  deleteBrigadeS1Plan,
  deletePowRecord,
  deleteReturneeCase,
  deleteStragglerCase,
  markRosterMemberStatus,
  saveBrigadeS1Plan,
  savePowRecord,
  saveReturneeCase,
  saveStragglerCase,
} from '../lib/dataService';
import {
  calcPercent,
  canEditModule,
  formatDateTime,
  getElapsedHours,
  getScopedUnits,
  getUnitFullPath,
} from '../lib/format';
import {
  printBrigadeS1Plan,
  printPowCard,
  printReturneeSheet,
  printStragglerPass,
} from '../lib/s1PrintTemplates';
import { MilitaryGridInput } from './MilitaryGridInput';
import type {
  BrigadeS1DocKind,
  BrigadeS1Plan,
  DashboardBundle,
  PowEvacMethod,
  PowGrade,
  PowRecord,
  PowStage,
  ReturneeCase,
  ReturneeStage,
  ReturneeType,
  RosterMember,
  S1DocStatus,
  StragglerCase,
  StragglerCategory,
  StragglerStage,
  UserProfile,
} from '../types';

export type S1WartimeTabKey = 'straggler' | 'pow' | 'returnee' | 's1_plan';

interface S1WartimeOpsTabsProps {
  activeTab: S1WartimeTabKey;
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onChanged: () => Promise<void>;
}

const STRAGGLER_CAT_META: Record<StragglerCategory, { label: string; cls: string }> = {
  lost_direction: { label: '迷失方向', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  wounded_straggler: { label: '傷病落伍', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  mental_distress: { label: '精神異常', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/35' },
  awol_desertion: { label: '私自脫離陣地（軍檢）', cls: 'bg-rose-500/20 text-rose-200 border-rose-500/45' },
};

const STRAGGLER_STAGE_META: Record<StragglerStage, { label: string; cls: string }> = {
  collected: { label: '收容點登記', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  verified: { label: '已核對身分／發通行證', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  in_transit: { label: '護送歸建中', cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35' },
  returned: { label: '已歸建原單位', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
  referred_medical: { label: '已後送醫療機關', cls: 'bg-teal-500/15 text-teal-300 border-teal-500/35' },
  referred_prosecutor: { label: '已解送軍事檢察', cls: 'bg-rose-500/20 text-rose-200 border-rose-500/45' },
};

const POW_GRADE_META: Record<PowGrade, string> = {
  A: '甲級（將官）',
  B: '乙級（校官）',
  C: '丙級（尉官）',
  D: '丁級（士官兵）',
  E: '戊級（外籍人員）',
};

const POW_STAGE_META: Record<PowStage, { label: string; cls: string }> = {
  company: { label: '連級俘獲初處', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35' },
  battalion: { label: '營級搜查後送中', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  brigade_holding: { label: '作戰分區留置點', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  evacuated_to_camp: { label: '已移交憲兵戰俘收容所', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
};

const POW_EVAC_METHOD: Record<PowEvacMethod, string> = {
  vehicle: '汽車後送（回程空車／專車）',
  foot: '徒步後送',
  rail: '火車後送',
  ship: '輪船後送',
  air: '航空後送（重要戰俘）',
};

const RETURNEE_TYPE_META: Record<ReturneeType, string> = {
  self_returned: '失聯自動歸隊',
  escaped_pow: '被俘潛離歸來',
  rescued: '營救歸來',
  released: '獲釋歸來',
};

const RETURNEE_STAGE_META: Record<ReturneeStage, { label: string; cls: string }> = {
  received: { label: '收容檢傷中', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  debriefing: { label: '情資詢問／保防考核中', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  reintegrated: { label: '已核定歸隊原單位', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
};

function makeRocSeqNo(prefix: string, count: number): string {
  const d = new Date();
  const roc = `${d.getFullYear() - 1911}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `${roc}-${prefix}-${String(count + 1).padStart(3, '0')}`;
}

export function S1WartimeOpsTabs({
  activeTab,
  profile,
  bundle,
  selectedUnitId,
  onChanged,
}: S1WartimeOpsTabsProps) {
  const canEdit = canEditModule(profile, 's1_ops');
  const isBrigadeReviewer = profile.role === 'admin' || profile.all_units;

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingStraggler, setEditingStraggler] = useState<StragglerCase | null>(null);
  const [editingPow, setEditingPow] = useState<PowRecord | null>(null);
  const [editingReturnee, setEditingReturnee] = useState<ReturneeCase | null>(null);
  const [editingPlan, setEditingPlan] = useState<BrigadeS1Plan | null>(null);

  const scopedUnits = useMemo(
    () => getScopedUnits(bundle.units, selectedUnitId),
    [bundle.units, selectedUnitId]
  );
  const scopedIds = useMemo(() => new Set(scopedUnits.map((u) => u.id)), [scopedUnits]);
  const anchorUnit = useMemo(() => {
    if (selectedUnitId !== 'ALL') {
      return bundle.units.find((u) => u.id === selectedUnitId) ?? scopedUnits[0] ?? bundle.units[0];
    }
    return scopedUnits[0] ?? bundle.units[0];
  }, [bundle.units, scopedUnits, selectedUnitId]);

  const missingRoster = useMemo(
    () => bundle.roster.filter((m) => scopedIds.has(m.unit_id) && m.status === 'missing'),
    [bundle.roster, scopedIds]
  );
  const missingOrCapturedRoster = useMemo(
    () =>
      bundle.roster.filter(
        (m) => scopedIds.has(m.unit_id) && (m.status === 'missing' || m.status === 'captured')
      ),
    [bundle.roster, scopedIds]
  );

  const scopedStragglers = useMemo(
    () =>
      selectedUnitId === 'ALL' && profile.all_units
        ? bundle.stragglerCases
        : bundle.stragglerCases.filter((c) => !c.unit_id || scopedIds.has(c.unit_id)),
    [bundle.stragglerCases, scopedIds, selectedUnitId, profile.all_units]
  );

  const scopedPows = useMemo(
    () =>
      selectedUnitId === 'ALL' && profile.all_units
        ? bundle.powRecords
        : bundle.powRecords.filter((p) => !p.capturing_unit_id || scopedIds.has(p.capturing_unit_id)),
    [bundle.powRecords, scopedIds, selectedUnitId, profile.all_units]
  );

  const scopedReturnees = useMemo(
    () =>
      selectedUnitId === 'ALL' && profile.all_units
        ? bundle.returneeCases
        : bundle.returneeCases.filter((r) => !r.unit_id || scopedIds.has(r.unit_id)),
    [bundle.returneeCases, scopedIds, selectedUnitId, profile.all_units]
  );

  const scopedPlans = useMemo(
    () =>
      selectedUnitId === 'ALL' && profile.all_units
        ? bundle.brigadeS1Plans
        : bundle.brigadeS1Plans.filter((d) => !d.unit_id || scopedIds.has(d.unit_id)),
    [bundle.brigadeS1Plans, scopedIds, selectedUnitId, profile.all_units]
  );

  // =========================================================================
  // 1. 戰場散兵收容、查核與歸建管制
  // =========================================================================
  function openNewStraggler(fromMember?: RosterMember) {
    const now = new Date().toISOString();
    const uName = fromMember
      ? getUnitFullPath(bundle.units, fromMember.unit_id)
      : anchorUnit?.name ?? '';
    setEditingStraggler({
      id: '',
      case_no: makeRocSeqNo('STR', bundle.stragglerCases.length),
      roster_id: fromMember?.id ?? null,
      unit_id: fromMember?.unit_id ?? anchorUnit?.id ?? null,
      unit_name: uName,
      rank: fromMember?.rank ?? '',
      person_name: fromMember?.full_name ?? '',
      service_no: fromMember?.service_no ?? '',
      category: 'lost_direction',
      stage: fromMember ? 'verified' : 'collected',
      collection_point: '散兵收容點（中路派出所）',
      found_time: now,
      found_location: fromMember?.location_name ?? '',
      mgrs: fromMember?.mgrs ?? '',
      temp_pass_no: makeRocSeqNo('PASS', bundle.stragglerCases.length),
      handling_action: '核對身分後發給臨時通行證，指導或護送歸建原部隊',
      returned_at: null,
      escort_officer: '',
      notes: '',
      recorded_by_name: profile.display_name || profile.email,
      created_at: now,
      updated_at: now,
    });
  }

  async function handleSaveStraggler(syncRosterReturn = false) {
    if (!editingStraggler) return;
    if (!editingStraggler.person_name.trim()) {
      setFeedback({ type: 'err', text: '請填寫散兵姓名' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      const toSave: StragglerCase = syncRosterReturn
        ? {
            ...editingStraggler,
            stage: 'returned',
            returned_at: editingStraggler.returned_at || now,
          }
        : editingStraggler;
      await saveStragglerCase(profile, toSave);

      // 若連結名冊且執行歸建，自動將名冊「失蹤」狀態恢復為「存活」
      if (syncRosterReturn && toSave.roster_id) {
        const member = bundle.roster.find((m) => m.id === toSave.roster_id);
        const unit = member ? bundle.units.find((u) => u.id === member.unit_id) : undefined;
        if (member && unit && member.status !== 'alive') {
          await markRosterMemberStatus(profile, unit, member, {
            status: 'alive',
            event_time: now,
            location_name: toSave.collection_point || '散兵收容點歸建',
            latitude: member.latitude,
            longitude: member.longitude,
            mgrs: toSave.mgrs || member.mgrs,
            notes: `由散兵收容管制（單號 ${toSave.case_no}）完成歸建原單位`,
            is_key_personnel: false,
          });
        }
      }

      await onChanged();
      setEditingStraggler(null);
      setFeedback({
        type: 'ok',
        text: syncRosterReturn
          ? `已完成「${toSave.person_name}」歸建原單位，並同步更新名冊與全旅戰力！`
          : `已儲存散兵收容紀錄「${toSave.case_no}」`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '儲存失敗' });
    } finally {
      setBusy(false);
    }
  }

  // =========================================================================
  // 2. 戰俘俘獲清查與 4 小時內後送管制
  // =========================================================================
  function openNewPow() {
    const now = new Date().toISOString();
    setEditingPow({
      id: '',
      pow_no: makeRocSeqNo('POW', bundle.powRecords.length),
      capturing_unit_id: anchorUnit?.id ?? null,
      capturing_unit_name: anchorUnit ? getUnitFullPath(bundle.units, anchorUnit.id) : '',
      captured_at: now,
      capture_location: '',
      mgrs: '',
      pow_grade: 'D',
      is_female: false,
      is_aircrew: false,
      enemy_unit: '',
      enemy_rank_name: '',
      health_status: 'intact',
      disarmed: true,
      searched: true,
      isolated: true,
      briefly_interrogated: false,
      confiscated_items: '',
      stage: 'company',
      evac_method: 'vehicle',
      escort_unit: '旅預備隊押解班',
      holding_facility: '作戰分區戰俘留置點（青埔／南崁）',
      evacuated_at: null,
      mp_signer_name: '',
      notes: '',
      recorded_by_name: profile.display_name || profile.email,
      created_at: now,
      updated_at: now,
    });
  }

  async function handleSavePow() {
    if (!editingPow) return;
    setBusy(true);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      const toSave: PowRecord = {
        ...editingPow,
        evacuated_at:
          editingPow.stage === 'evacuated_to_camp'
            ? editingPow.evacuated_at || now
            : editingPow.evacuated_at,
      };
      await savePowRecord(profile, toSave);
      await onChanged();
      setEditingPow(null);
      setFeedback({ type: 'ok', text: `已儲存戰俘後送紀錄「${toSave.pow_no}」` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '儲存失敗' });
    } finally {
      setBusy(false);
    }
  }

  // =========================================================================
  // 3. 被難（被俘）歸來人員處置與歸隊
  // =========================================================================
  function openNewReturnee(fromMember?: RosterMember) {
    const now = new Date().toISOString();
    const uName = fromMember
      ? getUnitFullPath(bundle.units, fromMember.unit_id)
      : anchorUnit?.name ?? '';
    setEditingReturnee({
      id: '',
      case_no: makeRocSeqNo('RET', bundle.returneeCases.length),
      roster_id: fromMember?.id ?? null,
      unit_id: fromMember?.unit_id ?? anchorUnit?.id ?? null,
      unit_name: uName,
      rank: fromMember?.rank ?? '',
      person_name: fromMember?.full_name ?? '',
      service_no: fromMember?.service_no ?? '',
      return_type: fromMember?.status === 'captured' ? 'escaped_pow' : 'self_returned',
      returned_at: now,
      return_location: '旅指揮所人事中心',
      stage: 'received',
      medical_checked: false,
      intel_debriefed: false,
      security_cleared: false,
      psych_counseled: false,
      reassigned_unit: uName,
      approved_by_name: '',
      approved_at: null,
      notes: '',
      recorded_by_name: profile.display_name || profile.email,
      created_at: now,
      updated_at: now,
    });
  }

  async function handleSaveReturnee(approveReintegrate = false) {
    if (!editingReturnee) return;
    if (!editingReturnee.person_name.trim()) {
      setFeedback({ type: 'err', text: '請填寫歸來人員姓名' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      const toSave: ReturneeCase = approveReintegrate
        ? {
            ...editingReturnee,
            stage: 'reintegrated',
            approved_by_name: editingReturnee.approved_by_name || profile.display_name || profile.email,
            approved_at: editingReturnee.approved_at || now,
          }
        : editingReturnee;
      await saveReturneeCase(profile, toSave);

      if (approveReintegrate && toSave.roster_id) {
        const member = bundle.roster.find((m) => m.id === toSave.roster_id);
        const unit = member ? bundle.units.find((u) => u.id === member.unit_id) : undefined;
        if (member && unit && member.status !== 'alive') {
          await markRosterMemberStatus(profile, unit, member, {
            status: 'alive',
            event_time: now,
            location_name: toSave.return_location || '被難歸來核定歸隊',
            latitude: member.latitude,
            longitude: member.longitude,
            mgrs: member.mgrs,
            notes: `被難（被俘）歸來核定歸隊（單號 ${toSave.case_no}）`,
            is_key_personnel: false,
          });
        }
      }

      await onChanged();
      setEditingReturnee(null);
      setFeedback({
        type: 'ok',
        text: approveReintegrate
          ? `已核定「${toSave.person_name}」歸隊原單位，並同步恢復名冊為存活！`
          : `已儲存被難歸來處置紀錄「${toSave.case_no}」`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '儲存失敗' });
    } finally {
      setBusy(false);
    }
  }

  // =========================================================================
  // 4. 聯兵旅人事判斷（附件四）與人事計畫（附件六）自動帶入全旅數據
  // =========================================================================
  async function handleAutoBuildBrigadePlan(kind: BrigadeS1DocKind) {
    setBusy(true);
    setFeedback(null);
    try {
      // 彙整各營級／直屬編現
      const manningMap = new Map(bundle.manning.map((m) => [m.unit_id, m]));
      let totalAuth = 0;
      let totalCur = 0;
      const lines: string[] = [];
      for (const u of scopedUnits.filter((x) => x.level === 'brigade' || x.level === 'battalion')) {
        const sub = getScopedUnits(bundle.units, u.id);
        const a = sub.reduce((s, x) => s + (manningMap.get(x.id)?.authorized_count ?? 0), 0);
        const c = sub.reduce((s, x) => s + (manningMap.get(x.id)?.current_count ?? 0), 0);
        if (u.level === 'brigade') {
          totalAuth = a;
          totalCur = c;
        } else {
          lines.push(`・${u.name}：編制 ${a} 員 ／ 現員 ${c} 員（編現比 ${calcPercent(c, a) ?? 0}%）`);
        }
      }
      if (totalAuth === 0) {
        totalAuth = scopedUnits.reduce((s, x) => s + (manningMap.get(x.id)?.authorized_count ?? 0), 0);
        totalCur = scopedUnits.reduce((s, x) => s + (manningMap.get(x.id)?.current_count ?? 0), 0);
      }
      const strengthSummary = [
        `全旅合計：編制 ${totalAuth} 員 ／ 現員 ${totalCur} 員（編現比 ${calcPercent(totalCur, totalAuth) ?? 0}%）`,
        ...lines,
      ].join('\n');

      // 嘗試抓取即時冷凍櫃空位
      let freezerSummary = '桃園館、中壢館軍墓收集站開設，遺體依 24 小時內物動冷鏈離場。';
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}data/freezer_status.json?t=${Date.now()}`);
        if (res.ok) {
          const json = (await res.json()) as {
            facilities?: { facility: string; available: number; total: number; occupancy_rate: number }[];
          };
          if (Array.isArray(json.facilities) && json.facilities.length > 0) {
            freezerSummary =
              '即時公立殯儀館冷凍櫃量能：\n' +
              json.facilities
                .map(
                  (f) =>
                    `・${f.facility}：剩餘空櫃 ${f.available} / ${f.total} 櫃（使用率 ${f.occupancy_rate.toFixed(1)}%）`
                )
                .join('\n') +
              `\n・本旅列管軍墓案件共 ${bundle.mortuaryCases.length} 案，採 24h 物動冷鏈離場。`;
          }
        }
      } catch {
        // 忽略
      }

      const activeStragglers = scopedStragglers.filter((s) => s.stage !== 'returned').length;
      const activePows = scopedPows.filter((p) => p.stage !== 'evacuated_to_camp').length;
      const now = new Date().toISOString();
      const d = new Date();
      const docTime = `${d.getFullYear() - 1911}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;

      setEditingPlan({
        id: '',
        doc_no: makeRocSeqNo(kind === 'estimate' ? 'EST' : 'PLN', bundle.brigadeS1Plans.length),
        doc_kind: kind,
        unit_id: anchorUnit?.id ?? null,
        unit_name: anchorUnit?.name ?? '模擬聯兵旅',
        title:
          kind === 'estimate'
            ? `${anchorUnit?.name ?? '模擬聯兵旅'} 人事判斷（附件四）`
            : `${anchorUnit?.name ?? '模擬聯兵旅'} 人事計畫（附件六）`,
        classification: '演訓模擬（去識別化）',
        location: '旅指揮所（模擬駐地）',
        doc_time: docTime,
        mission_text:
          '旅任機動打擊部隊，依令向作戰目標發起反擊，殲滅進犯敵軍，並控領地區要點以利爾後作戰。',
        payload:
          kind === 'estimate'
            ? {
                strength_summary: strengthSummary,
                replacement_situation: `現有待補缺員 ${Math.max(0, totalAuth - totalCur)} 員；作戰區人事中心戰耗梯隊可於 36 小時內支援本旅，損耗達 30% 以上啟動緊急補充。`,
                discipline_situation: `目前列管散兵 ${scopedStragglers.length} 員（待歸建 ${activeStragglers} 員）；各營連持續強化營規與戰場紀律維護。`,
                special_personnel_situation: `旅目前留置待後送戰俘 ${activePows} 員（累計 ${scopedPows.length} 員），均依規定於 4 小時內後送至作戰分區留置點；被難歸來列管 ${scopedReturnees.length} 員。`,
                mortuary_situation: freezerSummary,
                special_factors: '預判本次作戰需時 3～5 天，須防範高強度戰損與單一殯儀館冰櫃飽和風險。',
                coa_a_name: '西側迂迴反擊',
                coa_a_loss: '指向敵側翼，城鎮障礙較多，預判人員損耗中等。',
                coa_a_repl: '預估需求約 180 員，交通路線良好，補充容易。',
                coa_b_name: '正面主攻突破',
                coa_b_loss: '直擊敵防禦重點且地形開闊，預判人員傷亡最大。',
                coa_b_repl: '預估需求約 290 員，運補路線易遭截斷，補充困難。',
                coa_c_name: '東側外翼包圍',
                coa_c_loss: '遠離敵主力部署且機動道路良好，預判人員傷亡最少。',
                coa_c_repl: '預估需求約 130 員，道路網便利，補充最為容易。',
                recommended_coa: '就人事觀點分析，建議採行【丙案】人員損耗最少且補充與軍墓後送最為順暢。',
              }
            : {
                assumptions:
                  '一、地區後備補充兵營可滿足本旅戰耗需求。\n二、我方人事設施未納入敵軍高價值目標。\n三、作戰地區內主補給線道路及橋樑狀況良好。',
                purpose_and_means:
                  '目的：以人事勤務全力支援旅反擊作戰。\n手段：協調憲警執行法紀維護與戰俘後送，整合物動冷鏈與公立殯儀館執行軍墓勤務。',
                facilities_deployment:
                  `・後備補充兵營：地區預置集結點\n・散兵收容點：憲兵納編轄區派出所開設，散兵查緝線沿主幹道劃定\n・戰俘留置點：青埔／南崁留置點 → 作戰區戰俘收容所（4 小時內後送）\n・軍墓收集站：\n${freezerSummary}`,
                priority_unit: '反擊時期優先支援主攻聯兵營。',
                exec_strength:
                  '各單位於每日 1900 時前以本系統呈報戰鬥人員日報表；戰鬥期間每 4 小時回報陣亡、輕重傷、失蹤、被俘與俘獲統計。',
                exec_replacement:
                  '各營先期完成 3～5 天戰損預判申請；一般戰損採戰術優先個人補充，逾 30% 大量傷亡啟動單位緊急補充。',
                exec_discipline:
                  '各部隊防範官兵離散；散兵收容點完成身分核對後發給臨時通行證歸建，私自脫離陣地者解送軍檢。',
                exec_special_personnel:
                  '未奉核准禁用戰俘從事心戰；戰俘落實解除武裝、搜查、隔離與 4 小時內後送憲兵收容所（飛行員優先情資訊問）。',
                exec_mortuary:
                  '落實前線 20% 最小化處置 → 24 小時內物動冷鏈離場 → 地方民政接管 80%；民間司機採軍民資訊隔離視圖簽收。',
                exec_personnel_services:
                  '各單位重要軍職建立五級代理名冊；作戰有功人員即時呈報敘獎，留守業務與政戰減壓關懷同步追蹤。',
                ccir: '一、地區補充兵營是否可滿足本旅戰耗需求？\n二、人事與冷鏈設施是否納入敵高價值目標？\n三、桃園／中壢館冰櫃空位是否足夠負荷當日戰損？',
                risk_control: '各營接收補充兵及冷鏈後送前，須對運補路線加強警戒搜索，並落實軍民交接點視線隔離與單向進出。',
              },
        status: 'draft',
        prepared_by_name: profile.display_name || profile.email,
        reviewed_by_name: '',
        reviewed_at: null,
        created_at: now,
        updated_at: now,
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBrigadePlan(status: S1DocStatus) {
    if (!editingPlan) return;
    setBusy(true);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      const next: BrigadeS1Plan = {
        ...editingPlan,
        status,
        reviewed_by_name:
          status === 'reviewed'
            ? profile.display_name || profile.email
            : editingPlan.reviewed_by_name,
        reviewed_at: status === 'reviewed' ? now : editingPlan.reviewed_at,
      };
      await saveBrigadeS1Plan(profile, next);
      await onChanged();
      setEditingPlan(null);
      setFeedback({
        type: 'ok',
        text: `已儲存「${next.title}」（編號：${next.doc_no}）`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '儲存失敗' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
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
      {/* 分頁 A：戰場散兵收容、查核與歸建管制（教範 第七章第三節） */}
      {/* ================================================================= */}
      {activeTab === 'straggler' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-400" />
                  戰場散兵收容、查核與歸建管制（教範 第七章第三節）
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  收容點登記 → 核對原屬單位與失蹤名冊 → 發給臨時通行證／送醫／解送軍檢 → 一鍵歸建同步名冊
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => openNewStraggler()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增散兵收容登記
                </button>
              )}
            </div>

            {canEdit && missingRoster.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-3 space-y-2">
                <div className="text-xs font-semibold text-amber-200">
                  ⚡ 目前名冊「失蹤」人員（{missingRoster.length} 員）— 點選可直接建立收容歸建案件：
                </div>
                <div className="flex flex-wrap gap-2">
                  {missingRoster.slice(0, 12).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => openNewStraggler(m)}
                      className="text-xs px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-amber-600/30 border border-amber-500/40 text-amber-100 transition"
                    >
                      + {m.rank} {m.full_name}（{getUnitFullPath(bundle.units, m.unit_id)}）
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {scopedStragglers.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              尚無戰場散兵收容案件；可點選上方「新增散兵收容登記」或直接由失蹤名冊帶入建立。
            </div>
          ) : (
            <div className="space-y-3">
              {scopedStragglers.map((c) => {
                const cat = STRAGGLER_CAT_META[c.category] ?? STRAGGLER_CAT_META.lost_direction;
                const st = STRAGGLER_STAGE_META[c.stage] ?? STRAGGLER_STAGE_META.collected;
                return (
                  <div
                    key={c.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-sky-300">
                          {c.case_no}
                        </span>
                        <span className="font-bold text-white text-sm">
                          {c.rank} {c.person_name}
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded border ${cat.cls}`}>{cat.label}</span>
                        <span className={`text-xs px-2 py-0.5 rounded border ${st.cls}`}>{st.label}</span>
                      </div>
                      <div className="text-xs text-slate-400">
                        原屬單位：{c.unit_name || '查核中'} ｜ 收容點：{c.collection_point || '—'} ｜ 通行證：
                        <span className="font-mono text-slate-200">{c.temp_pass_no || '—'}</span> ｜ 時間：
                        {formatDateTime(c.found_time)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setEditingStraggler({ ...c })}
                          className="px-3 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600 text-sky-200 hover:text-white border border-sky-500/40 text-xs font-semibold transition"
                        >
                          編輯／歸建處置
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => printStragglerPass(c)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                      >
                        <Printer className="w-3.5 h-3.5 text-emerald-400" />
                        列印通行證
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`確定刪除散兵紀錄 ${c.case_no}？`)) return;
                            await deleteStragglerCase(profile, c);
                            await onChanged();
                          }}
                          className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-600/80 text-slate-400 hover:text-white"
                          title="刪除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
      {/* 分頁 B：戰俘俘獲清查與 4 小時內後送管制（教範 第八章第二節） */}
      {/* ================================================================= */}
      {activeTab === 'pow' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                戰俘俘獲清查與「4 小時內」後送管制（教範 第八章第二節）
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                依日內瓦公約與教範圖 8-1：連→營→作戰分區留置點→憲兵收容所，滯留原則不超過 4 小時（飛行員立即優先後送）
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={openNewPow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                登錄俘獲戰俘
              </button>
            )}
          </div>

          {scopedPows.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              目前無留置或後送中之戰俘紀錄。
            </div>
          ) : (
            <div className="space-y-3">
              {scopedPows.map((p) => {
                const st = POW_STAGE_META[p.stage] ?? POW_STAGE_META.company;
                const elapsed = getElapsedHours(p.captured_at);
                const isDone = p.stage === 'evacuated_to_camp';
                const overdue = !isDone && elapsed >= 4;
                const warn = !isDone && elapsed >= 3 && elapsed < 4;

                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      overdue
                        ? 'bg-rose-950/30 border-rose-500/60'
                        : 'bg-slate-900 border-slate-800'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-rose-300 font-semibold">
                          {p.pow_no}
                        </span>
                        <span className="font-bold text-white text-sm">
                          {POW_GRADE_META[p.pow_grade]}
                        </span>
                        {p.is_aircrew && (
                          <span className="text-xs px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-500/50 font-bold">
                            ✈️ 飛行員優先後送
                          </span>
                        )}
                        {p.is_female && (
                          <span className="text-xs px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-500/45">
                            女性單獨編組隔離
                          </span>
                        )}
                        <span className={`text-xs px-2 py-0.5 rounded border ${st.cls}`}>{st.label}</span>
                        {!isDone && (
                          <span
                            className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border font-semibold tabular-nums ${
                              overdue
                                ? 'bg-rose-500/25 text-rose-200 border-rose-500/60'
                                : warn
                                  ? 'bg-amber-500/20 text-amber-200 border-amber-500/50'
                                  : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            {overdue
                              ? `逾 4h 紅線（已 ${elapsed.toFixed(1)}h）`
                              : `距 4h 紅線餘 ${(4 - elapsed).toFixed(1)}h`}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        俘獲單位：{p.capturing_unit_name} ｜ 敵軍資料：{p.enemy_unit || '待查'}{' '}
                        {p.enemy_rank_name || ''} ｜ 目的設施：{p.holding_facility}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setEditingPow({ ...p })}
                          className="px-3 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600 text-sky-200 hover:text-white border border-sky-500/40 text-xs font-semibold transition"
                        >
                          更新後送／憲兵簽收
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => printPowCard(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                      >
                        <Printer className="w-3.5 h-3.5 text-amber-400" />
                        列印登記卡
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`確定刪除戰俘紀錄 ${p.pow_no}？`)) return;
                            await deletePowRecord(profile, p);
                            await onChanged();
                          }}
                          className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-600/80 text-slate-400 hover:text-white"
                          title="刪除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
      {/* 分頁 C：被難（被俘）歸來人員處置與歸隊（教範 第八章第三節） */}
      {/* ================================================================= */}
      {activeTab === 'returnee' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  被難（被俘）歸來人員處置與歸隊（教範 第八章第三節）
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  落實四原則：主動收容檢傷 → 情報優先詢問 → 保防嚴密考核 → 政戰心輔激勵與核定歸隊
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => openNewReturnee()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增被難歸來登記
                </button>
              )}
            </div>

            {canEdit && missingOrCapturedRoster.length > 0 && (
              <div className="bg-indigo-500/10 border border-indigo-500/35 rounded-xl p-3 space-y-2">
                <div className="text-xs font-semibold text-indigo-200">
                  ⚡ 目前名冊「失蹤／被俘」人員（{missingOrCapturedRoster.length} 員）— 點選一鍵建立歸來處置案件：
                </div>
                <div className="flex flex-wrap gap-2">
                  {missingOrCapturedRoster.slice(0, 12).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => openNewReturnee(m)}
                      className="text-xs px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-100 transition"
                    >
                      + {m.rank} {m.full_name}（{m.status === 'captured' ? '被俘' : '失蹤'}）
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {scopedReturnees.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              目前無被難（被俘）歸來處置案件。
            </div>
          ) : (
            <div className="space-y-3">
              {scopedReturnees.map((r) => {
                const st = RETURNEE_STAGE_META[r.stage] ?? RETURNEE_STAGE_META.received;
                const doneChecks = [
                  r.medical_checked,
                  r.intel_debriefed,
                  r.security_cleared,
                  r.psych_counseled,
                ].filter(Boolean).length;
                return (
                  <div
                    key={r.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                          {r.case_no}
                        </span>
                        <span className="font-bold text-white text-sm">
                          {r.rank} {r.person_name}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {RETURNEE_TYPE_META[r.return_type]}
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded border ${st.cls}`}>{st.label}</span>
                        <span className="text-xs text-sky-300">四原則檢核 {doneChecks}/4</span>
                      </div>
                      <div className="text-xs text-slate-400">
                        原屬單位：{r.unit_name} ｜ 歸來時間：{formatDateTime(r.returned_at)} ｜ 地點：
                        {r.return_location || '—'}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setEditingReturnee({ ...r })}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/40 text-xs font-semibold transition"
                        >
                          檢核考核／核定歸隊
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => printReturneeSheet(r)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
                      >
                        <Printer className="w-3.5 h-3.5 text-sky-400" />
                        列印處置表
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`確定刪除被難歸來紀錄 ${r.case_no}？`)) return;
                            await deleteReturneeCase(profile, r);
                            await onChanged();
                          }}
                          className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-600/80 text-slate-400 hover:text-white"
                          title="刪除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
      {/* 分頁 D：聯兵旅人事判斷（附件四）與人事計畫（附件六） */}
      {/* ================================================================= */}
      {activeTab === 's1_plan' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-400" />
                聯兵旅人事判斷（附件四）與人事計畫（附件六）
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                一鍵自動帶入全旅最新編現比、散兵數、戰俘數與公立殯儀館即時冰櫃空位，並輸出 A4 標準公文
              </p>
            </div>
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAutoBuildBrigadePlan('estimate')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  自動生成人事判斷（附件四）
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAutoBuildBrigadePlan('plan')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  自動生成人事計畫（附件六）
                </button>
              </div>
            )}
          </div>

          {scopedPlans.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              尚未建立聯兵旅人事判斷或人事計畫，請點選上方按鈕一鍵自動帶入全旅即時數據產生。
            </div>
          ) : (
            <div className="space-y-3">
              {scopedPlans.map((doc) => (
                <div
                  key={doc.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-sky-300">
                        {doc.doc_no}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded border ${
                          doc.doc_kind === 'estimate'
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        }`}
                      >
                        {doc.doc_kind === 'estimate' ? '附件四・人事判斷' : '附件六・人事計畫'}
                      </span>
                      <span className="font-bold text-white text-sm">{doc.title}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        {doc.status === 'reviewed'
                          ? '✓ 已核定'
                          : doc.status === 'submitted'
                            ? '已呈報'
                            : '調製中'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      調製：{doc.prepared_by_name} ｜ 時間：{formatDateTime(doc.updated_at)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setEditingPlan({ ...doc, payload: { ...doc.payload } })}
                        className="px-3 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600 text-sky-200 hover:text-white border border-sky-500/40 text-xs font-semibold transition"
                      >
                        檢視／編輯內容
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => printBrigadeS1Plan(doc)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      列印 A4 公文
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`確定刪除文書 ${doc.doc_no}？`)) return;
                          await deleteBrigadeS1Plan(profile, doc);
                          await onChanged();
                        }}
                        className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-600/80 text-slate-400 hover:text-white"
                        title="刪除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗 1：散兵收容與歸建編輯 */}
      {/* ================================================================= */}
      {editingStraggler && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                戰場散兵收容與歸建 — {editingStraggler.case_no}
              </h3>
              <button
                type="button"
                onClick={() => setEditingStraggler(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">級職</label>
                  <input
                    value={editingStraggler.rank}
                    onChange={(e) => setEditingStraggler({ ...editingStraggler, rank: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">姓名 *</label>
                  <input
                    value={editingStraggler.person_name}
                    onChange={(e) =>
                      setEditingStraggler({ ...editingStraggler, person_name: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">兵籍代號</label>
                  <input
                    value={editingStraggler.service_no}
                    onChange={(e) =>
                      setEditingStraggler({ ...editingStraggler, service_no: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">散兵類別（教範 07007）</label>
                  <select
                    value={editingStraggler.category}
                    onChange={(e) =>
                      setEditingStraggler({
                        ...editingStraggler,
                        category: e.target.value as StragglerCategory,
                      })
                    }
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  >
                    {Object.entries(STRAGGLER_CAT_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">目前處置階段</label>
                  <select
                    value={editingStraggler.stage}
                    onChange={(e) =>
                      setEditingStraggler({
                        ...editingStraggler,
                        stage: e.target.value as StragglerStage,
                      })
                    }
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  >
                    {Object.entries(STRAGGLER_STAGE_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">原屬單位</label>
                  <input
                    value={editingStraggler.unit_name}
                    onChange={(e) =>
                      setEditingStraggler({ ...editingStraggler, unit_name: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">收容點／收容站</label>
                  <input
                    value={editingStraggler.collection_point}
                    onChange={(e) =>
                      setEditingStraggler({ ...editingStraggler, collection_point: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">臨時通行證號</label>
                  <input
                    value={editingStraggler.temp_pass_no}
                    onChange={(e) =>
                      setEditingStraggler({ ...editingStraggler, temp_pass_no: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">領回／護送幹部</label>
                  <input
                    value={editingStraggler.escort_officer}
                    onChange={(e) =>
                      setEditingStraggler({ ...editingStraggler, escort_officer: e.target.value })
                    }
                    placeholder="原屬部隊領回幹部級職姓名"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
              </div>
              <MilitaryGridInput
                label="發現／收容位置軍用方格座標（UTM 6／8／10 碼）"
                mgrs={editingStraggler.mgrs}
                onChangeMgrs={(val) => setEditingStraggler({ ...editingStraggler, mgrs: val })}
              />
              <div>
                <label className="block text-slate-400 mb-1">處置作為與備註</label>
                <textarea
                  rows={2}
                  value={editingStraggler.notes}
                  onChange={(e) => setEditingStraggler({ ...editingStraggler, notes: e.target.value })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingStraggler(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveStraggler(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                儲存紀錄
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveStraggler(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                完成歸建並同步名冊
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗 2：戰俘 4 小時後送編輯 */}
      {/* ================================================================= */}
      {editingPow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-rose-500/50 rounded-2xl shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                戰俘俘獲清查與 4h 後送 — {editingPow.pow_no}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPow(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">戰俘等級（教範 08009）</label>
                  <select
                    value={editingPow.pow_grade}
                    onChange={(e) =>
                      setEditingPow({ ...editingPow, pow_grade: e.target.value as PowGrade })
                    }
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  >
                    {Object.entries(POW_GRADE_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">目前後送階段（4h 紅線）</label>
                  <select
                    value={editingPow.stage}
                    onChange={(e) =>
                      setEditingPow({ ...editingPow, stage: e.target.value as PowStage })
                    }
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  >
                    {Object.entries(POW_STAGE_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">敵軍番號</label>
                  <input
                    value={editingPow.enemy_unit}
                    onChange={(e) => setEditingPow({ ...editingPow, enemy_unit: e.target.value })}
                    placeholder="例：敵第 X 合成旅"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">敵軍級職／姓名（選填）</label>
                  <input
                    value={editingPow.enemy_rank_name}
                    onChange={(e) =>
                      setEditingPow({ ...editingPow, enemy_rank_name: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">俘獲地點</label>
                  <input
                    value={editingPow.capture_location}
                    onChange={(e) =>
                      setEditingPow({ ...editingPow, capture_location: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">後送方法</label>
                  <select
                    value={editingPow.evac_method}
                    onChange={(e) =>
                      setEditingPow({ ...editingPow, evac_method: e.target.value as PowEvacMethod })
                    }
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  >
                    {Object.entries(POW_EVAC_METHOD).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">目的留置點／收容所</label>
                  <input
                    value={editingPow.holding_facility}
                    onChange={(e) =>
                      setEditingPow({ ...editingPow, holding_facility: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">憲兵接收簽收人</label>
                  <input
                    value={editingPow.mp_signer_name}
                    onChange={(e) =>
                      setEditingPow({ ...editingPow, mp_signer_name: e.target.value })
                    }
                    placeholder="交接憲兵單位級職姓名"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['disarmed', '立即解除武裝'],
                    ['searched', '搜查文件與危險品'],
                    ['isolated', '隔離編組管制'],
                    ['briefly_interrogated', '完成必要簡易訊問'],
                    ['is_female', '女性戰俘單獨隔離'],
                    ['is_aircrew', '✈️ 海空軍飛行員優先後送'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingPow[key])}
                      onChange={(e) => setEditingPow({ ...editingPow, [key]: e.target.checked })}
                      className="accent-sky-500"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <MilitaryGridInput
                label="戰俘俘獲地點軍用方格座標（UTM 6／8／10 碼）"
                mgrs={editingPow.mgrs}
                onChangeMgrs={(val) => setEditingPow({ ...editingPow, mgrs: val })}
              />
              <div>
                <label className="block text-slate-400 mb-1">查扣軍用品／文件清冊與備註</label>
                <textarea
                  rows={2}
                  value={editingPow.confiscated_items}
                  onChange={(e) =>
                    setEditingPow({ ...editingPow, confiscated_items: e.target.value })
                  }
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingPow(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSavePow()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                儲存戰俘紀錄
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗 3：被難歸來人員處置與核定歸隊 */}
      {/* ================================================================= */}
      {editingReturnee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-emerald-500/50 rounded-2xl shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                被難（被俘）歸來人員處置 — {editingReturnee.case_no}
              </h3>
              <button
                type="button"
                onClick={() => setEditingReturnee(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">級職</label>
                  <input
                    value={editingReturnee.rank}
                    onChange={(e) => setEditingReturnee({ ...editingReturnee, rank: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">姓名 *</label>
                  <input
                    value={editingReturnee.person_name}
                    onChange={(e) =>
                      setEditingReturnee({ ...editingReturnee, person_name: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">歸來方式</label>
                  <select
                    value={editingReturnee.return_type}
                    onChange={(e) =>
                      setEditingReturnee({
                        ...editingReturnee,
                        return_type: e.target.value as ReturneeType,
                      })
                    }
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  >
                    {Object.entries(RETURNEE_TYPE_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">原屬單位</label>
                  <input
                    value={editingReturnee.unit_name}
                    onChange={(e) =>
                      setEditingReturnee({ ...editingReturnee, unit_name: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">歸來報到地點</label>
                  <input
                    value={editingReturnee.return_location}
                    onChange={(e) =>
                      setEditingReturnee({ ...editingReturnee, return_location: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(
                  [
                    ['medical_checked', '① 主動收容與身體醫療檢傷'],
                    ['intel_debriefed', '② 情報／作戰優先詢問'],
                    ['security_cleared', '③ 保防安全嚴密考核'],
                    ['psych_counseled', '④ 政戰心理輔導與激勵關懷'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingReturnee[key])}
                      onChange={(e) =>
                        setEditingReturnee({ ...editingReturnee, [key]: e.target.checked })
                      }
                      className="accent-emerald-500"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <div>
                <label className="block text-slate-400 mb-1">綜合考核紀要與備註</label>
                <textarea
                  rows={2}
                  value={editingReturnee.notes}
                  onChange={(e) => setEditingReturnee({ ...editingReturnee, notes: e.target.value })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingReturnee(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveReturnee(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                儲存考核進度
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveReturnee(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                核定歸隊並恢復名冊存活
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗 4：聯兵旅人事判斷（附件四）與人事計畫（附件六）編輯器 */}
      {/* ================================================================= */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[94vh] flex flex-col bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">{editingPlan.title}</h3>
                <div className="text-xs text-slate-400 font-mono">
                  編號：{editingPlan.doc_no} ｜ 時間：{editingPlan.doc_time}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">文書標題</label>
                  <input
                    value={editingPlan.title}
                    onChange={(e) => setEditingPlan({ ...editingPlan, title: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">地點</label>
                  <input
                    value={editingPlan.location}
                    onChange={(e) => setEditingPlan({ ...editingPlan, location: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">保密等級</label>
                  <input
                    value={editingPlan.classification}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, classification: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">任務</label>
                <textarea
                  rows={2}
                  value={editingPlan.mission_text}
                  onChange={(e) => setEditingPlan({ ...editingPlan, mission_text: e.target.value })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                />
              </div>

              {editingPlan.doc_kind === 'estimate' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        ['strength_summary', '兵力現況（自動帶入全旅編現）'],
                        ['replacement_situation', '兵員補充狀況'],
                        ['discipline_situation', '法紀維護（散兵／違紀）'],
                        ['special_personnel_situation', '特種人員（戰俘／被難歸來）'],
                        ['mortuary_situation', '軍墓勤務與即時冷鏈冰櫃量能'],
                        ['special_factors', '特殊因素'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <div key={k}>
                        <label className="block text-slate-300 font-semibold mb-1">{lbl}</label>
                        <textarea
                          rows={3}
                          value={editingPlan.payload[k] ?? ''}
                          onChange={(e) =>
                            setEditingPlan({
                              ...editingPlan,
                              payload: { ...editingPlan.payload, [k]: e.target.value },
                            })
                          }
                          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
                    <div className="font-bold text-sky-300">行動方案損耗與補充比較（甲／乙／丙案）</div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {(
                        [
                          ['coa_a_name', 'coa_a_loss', 'coa_a_repl', '甲案'],
                          ['coa_b_name', 'coa_b_loss', 'coa_b_repl', '乙案'],
                          ['coa_c_name', 'coa_c_loss', 'coa_c_repl', '丙案'],
                        ] as const
                      ).map(([nk, lk, rk, tag]) => (
                        <div key={tag} className="space-y-1.5 bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                          <input
                            value={editingPlan.payload[nk] ?? ''}
                            onChange={(e) =>
                              setEditingPlan({
                                ...editingPlan,
                                payload: { ...editingPlan.payload, [nk]: e.target.value },
                              })
                            }
                            placeholder={`${tag}名稱`}
                            className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white font-semibold"
                          />
                          <textarea
                            rows={2}
                            value={editingPlan.payload[lk] ?? ''}
                            onChange={(e) =>
                              setEditingPlan({
                                ...editingPlan,
                                payload: { ...editingPlan.payload, [lk]: e.target.value },
                              })
                            }
                            placeholder="作戰損耗研判"
                            className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                          />
                          <textarea
                            rows={2}
                            value={editingPlan.payload[rk] ?? ''}
                            onChange={(e) =>
                              setEditingPlan({
                                ...editingPlan,
                                payload: { ...editingPlan.payload, [rk]: e.target.value },
                              })
                            }
                            placeholder="兵員補充需求與難易"
                            className="w-full rounded bg-slate-950 border border-slate-700 px-2 py-1 text-white"
                          />
                        </div>
                      ))}
                    </div>
                    <div>
                      <label className="block text-emerald-300 font-semibold mb-1">建議採行方案</label>
                      <input
                        value={editingPlan.payload.recommended_coa ?? ''}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            payload: { ...editingPlan.payload, recommended_coa: e.target.value },
                          })
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      ['assumptions', '假定事項'],
                      ['purpose_and_means', '執行目的與手段'],
                      ['facilities_deployment', '人事設施開設（補充營／散兵／戰俘／軍墓）'],
                      ['priority_unit', '支援重點單位'],
                      ['exec_strength', '執行要項一：兵力回報'],
                      ['exec_replacement', '執行要項二：兵員補充'],
                      ['exec_discipline', '執行要項三：法紀維護（散兵）'],
                      ['exec_special_personnel', '執行要項四：特種人員（戰俘）'],
                      ['exec_mortuary', '執行要項五：軍墓勤務'],
                      ['exec_personnel_services', '執行要項六：人事勤務與五級代理'],
                      ['ccir', '指揮官重要情報需求（CCIR）'],
                      ['risk_control', '風險管制'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <div key={k}>
                      <label className="block text-slate-300 font-semibold mb-1">{lbl}</label>
                      <textarea
                        rows={3}
                        value={editingPlan.payload[k] ?? ''}
                        onChange={(e) =>
                          setEditingPlan({
                            ...editingPlan,
                            payload: { ...editingPlan.payload, [k]: e.target.value },
                          })
                        }
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => printBrigadeS1Plan(editingPlan)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                預覽列印 A4 公文
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditingPlan(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void handleSaveBrigadePlan(
                      editingPlan.status === 'reviewed' ? 'reviewed' : 'submitted'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  儲存並呈報
                </button>
                {isBrigadeReviewer && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveBrigadePlan('reviewed')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    旅人事官核定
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
