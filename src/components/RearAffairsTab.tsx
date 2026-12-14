import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  HeartHandshake,
  PhoneCall,
  Plus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { deleteRearAffairsCase, saveRearAffairsCase } from '../lib/dataService';
import { canEditModule, formatDateTime, getScopedUnits, getUnitFullPath } from '../lib/format';
import { printRearAffairsSheet } from '../lib/s1PrintTemplates';
import type {
  BenefitStage,
  DashboardBundle,
  FamilyNotificationLog,
  FamilyNotifyChannel,
  RearAffairsCase,
  RearIncidentType,
  RosterMember,
  UserProfile,
} from '../types';

interface RearAffairsTabProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onChanged: () => Promise<void>;
}

const INCIDENT_META: Record<RearIncidentType, { label: string; cls: string }> = {
  deceased: { label: '陣亡／死亡', cls: 'bg-rose-500/20 text-rose-200 border-rose-500/45' },
  severe_injury: { label: '重傷／身心障礙', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  missing: { label: '失蹤', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/40' },
  captured: { label: '被俘', cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40' },
};

const BENEFIT_STAGE_META: Record<BenefitStage, { label: string; cls: string }> = {
  pending: { label: '尚未申辦', cls: 'bg-slate-800 text-slate-300 border-slate-700' },
  submitted: { label: '已送件留守處', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  approved: { label: '核定作業中', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  paid: { label: '✓ 已核發結案', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
};

const CHANNEL_LABEL: Record<FamilyNotifyChannel, string> = {
  phone: '電話通知',
  in_person: '幹部親訪',
  reserve_office: '縣市後備協訪',
  written: '書面通報',
};

const OUTCOME_LABEL: Record<FamilyNotificationLog['outcome'], string> = {
  reached: '已聯繫通知',
  no_answer: '未接／待重聯',
  visited: '已完成親訪慰問',
};

function addDaysYmd(baseIso: string, days: number): string {
  const d = new Date(baseIso);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getDueAlert(status: BenefitStage, dueYmd: string | null): {
  level: 'paid' | 'overdue' | 'soon' | 'ok' | 'none';
  label: string;
  cls: string;
} {
  if (status === 'paid') {
    return {
      level: 'paid',
      label: '已核發',
      cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    };
  }
  if (!dueYmd) {
    return {
      level: 'none',
      label: '未設期限',
      cls: 'bg-slate-800 text-slate-400 border-slate-700',
    };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueYmd}T00:00:00`);
  if (Number.isNaN(due.getTime())) {
    return { level: 'none', label: '—', cls: 'bg-slate-800 text-slate-400 border-slate-700' };
  }
  const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return {
      level: 'overdue',
      label: `逾期 ${Math.abs(diffDays)} 天`,
      cls: 'bg-rose-500/20 text-rose-200 border-rose-500/55 font-bold',
    };
  }
  if (diffDays <= 7) {
    return {
      level: 'soon',
      label: diffDays === 0 ? '今日到期' : `剩 ${diffDays} 天到期`,
      cls: 'bg-amber-500/20 text-amber-200 border-amber-500/50 font-semibold',
    };
  }
  return {
    level: 'ok',
    label: `餘 ${diffDays} 天`,
    cls: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
  };
}

function makeRocSeq(count: number): string {
  const d = new Date();
  const roc = `${d.getFullYear() - 1911}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `${roc}-REAR-${String(count + 1).padStart(3, '0')}`;
}

export function RearAffairsTab({
  profile,
  bundle,
  selectedUnitId,
  onChanged,
}: RearAffairsTabProps) {
  const canEdit = canEditModule(profile, 's1_ops');
  const [editing, setEditing] = useState<RearAffairsCase | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // 新增家屬通知紀錄表單
  const [logChannel, setLogChannel] = useState<FamilyNotifyChannel>('phone');
  const [logOutcome, setLogOutcome] = useState<FamilyNotificationLog['outcome']>('reached');
  const [logContact, setLogContact] = useState('');
  const [logSummary, setLogSummary] = useState('');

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

  const scopedCases = useMemo(
    () =>
      selectedUnitId === 'ALL' && profile.all_units
        ? bundle.rearAffairsCases
        : bundle.rearAffairsCases.filter((c) => !c.unit_id || scopedIds.has(c.unit_id)),
    [bundle.rearAffairsCases, scopedIds, selectedUnitId, profile.all_units]
  );

  // 名冊中尚未建案之事故人員（陣亡／重傷／失蹤／被俘）
  const unloggedCandidates = useMemo(() => {
    const loggedRosterIds = new Set(bundle.rearAffairsCases.map((c) => c.roster_id).filter(Boolean));
    return bundle.roster.filter(
      (m) =>
        scopedIds.has(m.unit_id) &&
        ['deceased', 'severe_injury', 'missing', 'captured'].includes(m.status) &&
        !loggedRosterIds.has(m.id)
    );
  }, [bundle.roster, bundle.rearAffairsCases, scopedIds]);

  const kpis = useMemo(() => {
    let unnotified = 0;
    let overdueCount = 0;
    let soonCount = 0;
    for (const c of scopedCases) {
      if (!c.family_notified) unnotified++;
      const alerts = [
        getDueAlert(c.mil_insurance_status, c.mil_insurance_due),
        getDueAlert(c.group_insurance_status, c.group_insurance_due),
        getDueAlert(c.pension_status, c.pension_due),
      ];
      if (alerts.some((a) => a.level === 'overdue')) overdueCount++;
      else if (alerts.some((a) => a.level === 'soon')) soonCount++;
    }
    return { total: scopedCases.length, unnotified, overdueCount, soonCount };
  }, [scopedCases]);

  function openNewCase(fromMember?: RosterMember) {
    const now = new Date().toISOString();
    const incidentIso = fromMember?.status_changed_at || now;
    const rawEmergency = fromMember?.emergency_contact?.trim() || '';
    const phoneMatch = rawEmergency.match(/0\d[\d-]{7,11}/);
    const contactPhone = phoneMatch ? phoneMatch[0] : '';
    const contactName = rawEmergency.replace(contactPhone, '').trim();

    const incidentType: RearIncidentType =
      fromMember?.status === 'severe_injury'
        ? 'severe_injury'
        : fromMember?.status === 'missing'
          ? 'missing'
          : fromMember?.status === 'captured'
            ? 'captured'
            : 'deceased';

    setEditing({
      id: '',
      case_no: makeRocSeq(bundle.rearAffairsCases.length),
      roster_id: fromMember?.id ?? null,
      unit_id: fromMember?.unit_id ?? anchorUnit?.id ?? null,
      unit_name: fromMember
        ? getUnitFullPath(bundle.units, fromMember.unit_id)
        : anchorUnit?.name ?? '',
      rank: fromMember?.rank ?? '',
      person_name: fromMember?.full_name ?? '',
      service_no: fromMember?.service_no ?? '',
      incident_type: incidentType,
      incident_date: incidentIso,
      family_contact_name: contactName,
      family_contact_relation: '家屬',
      family_contact_phone: contactPhone,
      family_notified: false,
      first_notified_at: null,
      notification_logs: [],
      reserve_office_name: '桃園市後備指揮部',
      mil_insurance_status: 'pending',
      mil_insurance_due: addDaysYmd(incidentIso, 7),
      mil_insurance_paid_at: null,
      group_insurance_status: 'pending',
      group_insurance_due: addDaysYmd(incidentIso, 14),
      group_insurance_paid_at: null,
      pension_status: 'pending',
      pension_due: addDaysYmd(incidentIso, 30),
      pension_paid_at: null,
      salary_allotment_done: false,
      belongings_returned: false,
      shrine_or_cemetery_note: '',
      notes: '',
      recorded_by_name: profile.display_name || profile.email,
      created_at: now,
      updated_at: now,
    });
    setLogContact(contactName);
    setLogSummary('');
  }

  function handleAppendNotificationLog() {
    if (!editing) return;
    const summary = logSummary.trim();
    if (!summary) return;
    const now = new Date().toISOString();
    const newLog: FamilyNotificationLog = {
      id: `log-${Date.now()}`,
      notified_at: now,
      channel: logChannel,
      contact_person: logContact.trim() || editing.family_contact_name || '家屬',
      officer_name: profile.display_name || profile.email,
      outcome: logOutcome,
      summary,
    };
    const reachedNow = logOutcome === 'reached' || logOutcome === 'visited';
    setEditing({
      ...editing,
      family_notified: editing.family_notified || reachedNow,
      first_notified_at: editing.first_notified_at || (reachedNow ? now : null),
      notification_logs: [newLog, ...editing.notification_logs],
    });
    setLogSummary('');
  }

  async function handleSave() {
    if (!editing) return;
    if (!editing.person_name.trim()) {
      setFeedback({ type: 'err', text: '請填寫官兵姓名' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await saveRearAffairsCase(profile, editing);
      await onChanged();
      setEditing(null);
      setFeedback({
        type: 'ok',
        text: `已儲存留守業務管制案件「${editing.case_no}」（${editing.person_name}）`,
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

      {/* 頂部 KPI 時程提醒卡 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <HeartHandshake className="w-4 h-4 text-sky-400" />
            留守列管總案數
          </div>
          <div className="text-2xl font-bold text-white tabular-nums mt-1">{kpis.total}</div>
        </div>
        <div
          className={`rounded-2xl border p-4 ${
            kpis.unnotified > 0
              ? 'bg-rose-950/35 border-rose-500/50'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="text-xs text-slate-300 flex items-center gap-1.5">
            <PhoneCall className="w-4 h-4 text-rose-400" />
            尚未完成家屬通知
          </div>
          <div
            className={`text-2xl font-bold tabular-nums mt-1 ${
              kpis.unnotified > 0 ? 'text-rose-300' : 'text-emerald-400'
            }`}
          >
            {kpis.unnotified}
          </div>
        </div>
        <div
          className={`rounded-2xl border p-4 ${
            kpis.overdueCount > 0
              ? 'bg-rose-950/35 border-rose-500/50'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="text-xs text-slate-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            保險／撫卹已逾期
          </div>
          <div
            className={`text-2xl font-bold tabular-nums mt-1 ${
              kpis.overdueCount > 0 ? 'text-rose-300' : 'text-emerald-400'
            }`}
          >
            {kpis.overdueCount}
          </div>
        </div>
        <div
          className={`rounded-2xl border p-4 ${
            kpis.soonCount > 0
              ? 'bg-amber-950/30 border-amber-500/45'
              : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="text-xs text-slate-300 flex items-center gap-1.5">
            <BellRing className="w-4 h-4 text-amber-400" />
            7 天內核發到期提醒
          </div>
          <div
            className={`text-2xl font-bold tabular-nums mt-1 ${
              kpis.soonCount > 0 ? 'text-amber-300' : 'text-sky-300'
            }`}
          >
            {kpis.soonCount}
          </div>
        </div>
      </div>

      {/* 標題與一鍵帶入列 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-sky-400" />
              留守業務：家屬通知紀錄與保險／撫卹核發時程提醒（教範 第十一章第六節）
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              追蹤聯兵旅所屬陣亡、重傷、失蹤、被俘官兵之家屬通知歷程，並自動提醒「軍人保險、團體意外保險、軍人撫卹」核發期限
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => openNewCase()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              新增留守管制案件
            </button>
          )}
        </div>

        {canEdit && unloggedCandidates.length > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/35 rounded-xl p-3 space-y-2">
            <div className="text-xs font-semibold text-amber-200">
              ⚡ 名冊中尚未建立留守管制之事故人員（{unloggedCandidates.length} 員）— 點選自動帶入家屬聯絡資訊與預設核發期限：
            </div>
            <div className="flex flex-wrap gap-2">
              {unloggedCandidates.slice(0, 12).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => openNewCase(m)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-amber-600/30 border border-amber-500/40 text-amber-100 transition"
                >
                  + {m.rank} {m.full_name}（
                  {m.status === 'deceased'
                    ? '死亡'
                    : m.status === 'severe_injury'
                      ? '重傷'
                      : m.status === 'missing'
                        ? '失蹤'
                        : '被俘'}
                  ）
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 案件清單 */}
      {scopedCases.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
          目前尚無留守業務管制案件；可由上方名冊事故人員一鍵帶入或手動建立。
        </div>
      ) : (
        <div className="space-y-3">
          {scopedCases.map((c) => {
            const inc = INCIDENT_META[c.incident_type] ?? INCIDENT_META.deceased;
            const milAlert = getDueAlert(c.mil_insurance_status, c.mil_insurance_due);
            const grpAlert = getDueAlert(c.group_insurance_status, c.group_insurance_due);
            const penAlert = getDueAlert(c.pension_status, c.pension_due);
            const hasUrgent =
              !c.family_notified ||
              [milAlert, grpAlert, penAlert].some((a) => a.level === 'overdue');

            return (
              <div
                key={c.id}
                className={`rounded-2xl border p-4 space-y-3 ${
                  hasUrgent
                    ? 'bg-slate-900 border-rose-500/45'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-sky-300">
                        {c.case_no}
                      </span>
                      <span className="font-bold text-white text-sm">
                        {c.rank} {c.person_name}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded border ${inc.cls}`}>
                        {inc.label}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded border font-semibold ${
                          c.family_notified
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            : 'bg-rose-500/20 text-rose-200 border-rose-500/50'
                        }`}
                      >
                        {c.family_notified
                          ? `✓ 家屬已通知（紀錄 ${c.notification_logs.length} 筆）`
                          : '⚠ 尚未通知家屬'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      單位：{c.unit_name} ｜ 家屬：{c.family_contact_name || '待補'}（
                      {c.family_contact_phone || '無電話'}）｜ 協辦後備：{c.reserve_office_name || '—'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditing({
                            ...c,
                            notification_logs: [...c.notification_logs],
                          });
                          setLogContact(c.family_contact_name || '');
                          setLogSummary('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600 text-sky-200 hover:text-white border border-sky-500/40 text-xs font-semibold transition"
                      >
                        家屬通知／更新時程
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => printRearAffairsSheet(c)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      列印 A4 管制表
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`確定刪除留守業務案件 ${c.case_no}？`)) return;
                          await deleteRearAffairsCase(profile, c);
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

                {/* 三項給付時程倒數小卡 */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  {[
                    {
                      name: '軍人保險（軍保給付）',
                      stage: BENEFIT_STAGE_META[c.mil_insurance_status],
                      due: c.mil_insurance_due,
                      paid: c.mil_insurance_paid_at,
                      alert: milAlert,
                    },
                    {
                      name: '國軍團體意外保險',
                      stage: BENEFIT_STAGE_META[c.group_insurance_status],
                      due: c.group_insurance_due,
                      paid: c.group_insurance_paid_at,
                      alert: grpAlert,
                    },
                    {
                      name: '軍人撫卹（撫卹金／旌忠狀）',
                      stage: BENEFIT_STAGE_META[c.pension_status],
                      due: c.pension_due,
                      paid: c.pension_paid_at,
                      alert: penAlert,
                    },
                  ].map((b) => (
                    <div
                      key={b.name}
                      className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-slate-200">{b.name}</span>
                        <span className={`text-[11px] px-2 py-0.5 rounded border ${b.alert.cls}`}>
                          {b.alert.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>{b.stage.label}</span>
                        <span className="font-mono">
                          {b.paid ? `核發 ${b.paid}` : b.due ? `期限 ${b.due}` : '未定'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 編輯與通知紀錄彈窗 */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-3xl max-h-[94vh] flex flex-col bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">
                  留守業務管制 — {editing.case_no}（{editing.rank} {editing.person_name || '新案件'}）
                </h3>
                <div className="text-xs text-slate-400">{editing.unit_name}</div>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
              {/* 一、基本與家屬聯絡資料 */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">級職</label>
                  <input
                    value={editing.rank}
                    onChange={(e) => setEditing({ ...editing, rank: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">官兵姓名 *</label>
                  <input
                    value={editing.person_name}
                    onChange={(e) => setEditing({ ...editing, person_name: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">事故類別</label>
                  <select
                    value={editing.incident_type}
                    onChange={(e) =>
                      setEditing({ ...editing, incident_type: e.target.value as RearIncidentType })
                    }
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white"
                  >
                    {Object.entries(INCIDENT_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">家屬聯絡人姓名</label>
                  <input
                    value={editing.family_contact_name}
                    onChange={(e) => setEditing({ ...editing, family_contact_name: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">家屬電話</label>
                  <input
                    value={editing.family_contact_phone}
                    onChange={(e) => setEditing({ ...editing, family_contact_phone: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">協辦縣市後備指揮部</label>
                  <input
                    value={editing.reserve_office_name}
                    onChange={(e) => setEditing({ ...editing, reserve_office_name: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-white"
                  />
                </div>
              </div>

              {/* 二、家屬通知與慰問紀錄 */}
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sky-300">一、家屬通知與親訪慰問紀錄</div>
                  <label className="inline-flex items-center gap-1.5 text-emerald-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editing.family_notified}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          family_notified: e.target.checked,
                          first_notified_at:
                            e.target.checked && !editing.first_notified_at
                              ? new Date().toISOString()
                              : editing.first_notified_at,
                        })
                      }
                      className="accent-emerald-500"
                    />
                    已完成首次家屬通知
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={logChannel}
                    onChange={(e) => setLogChannel(e.target.value as FamilyNotifyChannel)}
                    style={{ colorScheme: 'dark' }}
                    className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  >
                    {Object.entries(CHANNEL_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <select
                    value={logOutcome}
                    onChange={(e) =>
                      setLogOutcome(e.target.value as FamilyNotificationLog['outcome'])
                    }
                    style={{ colorScheme: 'dark' }}
                    className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  >
                    {Object.entries(OUTCOME_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <input
                    value={logContact}
                    onChange={(e) => setLogContact(e.target.value)}
                    placeholder="受通知家屬姓名／稱謂"
                    className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    value={logSummary}
                    onChange={(e) => setLogSummary(e.target.value)}
                    placeholder="輸入通知／親訪紀要（例：已由營輔導長陪同桃園後備幹部親訪說明治喪與撫卹流程）"
                    className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAppendNotificationLog}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold shrink-0"
                  >
                    + 加入紀錄
                  </button>
                </div>

                {editing.notification_logs.length > 0 && (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                    {editing.notification_logs.map((l) => (
                      <div
                        key={l.id}
                        className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 flex flex-col gap-0.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-sky-300 font-semibold">
                            {CHANNEL_LABEL[l.channel]} · {OUTCOME_LABEL[l.outcome]}（對象：{l.contact_person}）
                          </span>
                          <span className="text-slate-400">
                            {formatDateTime(l.notified_at)} · {l.officer_name}
                          </span>
                        </div>
                        <div className="text-slate-200">{l.summary}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 三、保險／撫卹核發時程管制 */}
              <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 space-y-3">
                <div className="font-bold text-amber-300">
                  二、軍保／團保／撫卹核發時程管制（逾期自動紅燈、7 天內黃燈提醒）
                </div>
                {(
                  [
                    {
                      title: '軍人保險（軍保給付）',
                      sKey: 'mil_insurance_status' as const,
                      dKey: 'mil_insurance_due' as const,
                      pKey: 'mil_insurance_paid_at' as const,
                    },
                    {
                      title: '國軍官兵團體意外保險',
                      sKey: 'group_insurance_status' as const,
                      dKey: 'group_insurance_due' as const,
                      pKey: 'group_insurance_paid_at' as const,
                    },
                    {
                      title: '軍人撫卹（撫卹金／旌忠狀）',
                      sKey: 'pension_status' as const,
                      dKey: 'pension_due' as const,
                      pKey: 'pension_paid_at' as const,
                    },
                  ] as const
                ).map((row) => (
                  <div
                    key={row.title}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center bg-slate-900 border border-slate-800 rounded-lg p-2.5"
                  >
                    <div className="font-semibold text-white">{row.title}</div>
                    <select
                      value={editing[row.sKey]}
                      onChange={(e) =>
                        setEditing({ ...editing, [row.sKey]: e.target.value as BenefitStage })
                      }
                      style={{ colorScheme: 'dark' }}
                      className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-white"
                    >
                      {Object.entries(BENEFIT_STAGE_META).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                    <div>
                      <span className="block text-[10px] text-slate-400">應核發／追蹤期限</span>
                      <input
                        type="date"
                        value={editing[row.dKey] ?? ''}
                        onChange={(e) =>
                          setEditing({ ...editing, [row.dKey]: e.target.value || null })
                        }
                        style={{ colorScheme: 'dark' }}
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-white font-mono"
                      />
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">實際核發日</span>
                      <input
                        type="date"
                        value={editing[row.pKey] ?? ''}
                        onChange={(e) =>
                          setEditing({ ...editing, [row.pKey]: e.target.value || null })
                        }
                        style={{ colorScheme: 'dark' }}
                        className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-white font-mono"
                      />
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editing.salary_allotment_done}
                      onChange={(e) =>
                        setEditing({ ...editing, salary_allotment_done: e.target.checked })
                      }
                      className="accent-emerald-500"
                    />
                    官兵留薪處理完成
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editing.belongings_returned}
                      onChange={(e) =>
                        setEditing({ ...editing, belongings_returned: e.target.checked })
                      }
                      className="accent-emerald-500"
                    />
                    個人遺物已發還家屬
                  </label>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">忠烈祠入祀／軍人公墓安厝與綜合備註</label>
                  <input
                    value={editing.shrine_or_cemetery_note}
                    onChange={(e) =>
                      setEditing({ ...editing, shrine_or_cemetery_note: e.target.value })
                    }
                    placeholder="例：協請縣市後備辦理五指山／地區忠靈塔安厝申請"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => printRearAffairsSheet(editing)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                列印 A4 留守管制表
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditing(null)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  儲存留守管制資料
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
