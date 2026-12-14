import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  UserSquare2,
  Plus,
  Search,
  MapPin,
  Download,
  Crosshair,
  Pencil,
  Trash2,
  Activity,
  History,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  X,
  Save,
  Radio,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  Camera,
  ImagePlus,
  CheckSquare,
  Square,
  Users,
  FileSpreadsheet,
  Upload,
  ShieldCheck,
} from 'lucide-react';
import {
  batchMarkRosterStatus,
  createRosterMember,
  deleteRosterMember,
  markRosterMemberStatus,
  updateRosterMemberProfile,
  type RosterProfileInput,
} from '../lib/dataService';
import { exportNianjiWorkbook } from '../lib/nianjiExcel';
import { MilitaryGridInput } from './MilitaryGridInput';
import { NianjiImportModal } from './NianjiImportModal';
import {
  buildAtakCotXml,
  buildGoogleMapsUrl,
  buildUnitTreeList,
  canEditModule,
  compressImageToDataUrl,
  formatDateTime,
  formatPercent,
  getPersonnelStateMeta,
  getScopedUnits,
  getUnitFullPath,
} from '../lib/format';
import {
  BLOOD_TYPES,
  COMMON_RANKS,
  LOSS_CATEGORIES,
  PERSONNEL_STATES,
  type DashboardBundle,
  type LossCategory,
  type PersonnelState,
  type RosterMember,
  type UserProfile,
} from '../types';

interface RosterModuleProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onChanged: () => Promise<void>;
  onJumpToMortuary?: () => void;
}

function toLocalDatetimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function RosterModule({
  profile,
  bundle,
  selectedUnitId,
  onChanged,
  onJumpToMortuary,
}: RosterModuleProps) {
  const [subTab, setSubTab] = useState<'list' | 'events'>('list');
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<PersonnelState | 'ALL'>('ALL');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // 狀態標記彈窗
  const [markingMember, setMarkingMember] = useState<RosterMember | null>(null);
  const [markStatus, setMarkStatus] = useState<PersonnelState>('alive');
  const [markTime, setMarkTime] = useState('');
  const [markLocation, setMarkLocation] = useState('');
  const [markLat, setMarkLat] = useState('');
  const [markLng, setMarkLng] = useState('');
  const [markMgrs, setMarkMgrs] = useState('');
  const [markNotes, setMarkNotes] = useState('');
  const [markLossCategory, setMarkLossCategory] = useState<LossCategory>('combat');
  const [markIsKeyPersonnel, setMarkIsKeyPersonnel] = useState(false);
  const [markPhotoRef, setMarkPhotoRef] = useState('');
  const [markPhotoDataUrl, setMarkPhotoDataUrl] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  // 大量傷亡多選與批次標記狀態
  const [selectedRosterIds, setSelectedRosterIds] = useState<Set<string>>(new Set());
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchDefaultStatus, setBatchDefaultStatus] = useState<PersonnelState>('severe_injury');
  const [batchMemberStatuses, setBatchMemberStatuses] = useState<Record<string, PersonnelState>>({});
  const [batchLossCategory, setBatchLossCategory] = useState<LossCategory>('combat');
  const [batchTime, setBatchTime] = useState('');
  const [batchLocation, setBatchLocation] = useState('');
  const [batchLat, setBatchLat] = useState('');
  const [batchLng, setBatchLng] = useState('');
  const [batchMgrs, setBatchMgrs] = useState('');
  const [batchNotes, setBatchNotes] = useState('');

  // 新增／編輯名冊個資彈窗
  const [editingMember, setEditingMember] = useState<RosterMember | 'NEW' | null>(null);
  const [formState, setFormState] = useState<RosterProfileInput>({
    unit_id: '',
    rank: '下士',
    duty_title: '',
    full_name: '',
    mos_specialty: '',
    blood_type: 'O+',
    birth_date: '',
    service_no: '',
    emergency_contact: '',
  });

  // 內嵌地圖預覽目標
  const [mapPreview, setMapPreview] = useState<{
    title: string;
    lat: number;
    lng: number;
    subtitle: string;
  } | null>(null);

  // 年籍冊匯入與詞綴檢核彈窗
  const [nianjiModalMode, setNianjiModalMode] = useState<'import' | 'audit' | null>(null);

  const scopedUnits = useMemo(
    () => getScopedUnits(bundle.units, selectedUnitId),
    [bundle.units, selectedUnitId]
  );
  const scopedIds = useMemo(() => new Set(scopedUnits.map((u) => u.id)), [scopedUnits]);
  const unitTree = useMemo(() => buildUnitTreeList(bundle.units), [bundle.units]);
  const unitMap = useMemo(() => new Map(bundle.units.map((u) => [u.id, u])), [bundle.units]);

  const canEditProfiles = canEditModule(profile, 'roster');
  const canMarkStatusGlobal =
    canEditModule(profile, 'roster') || canEditModule(profile, 'personnel');

  const scopedRoster = useMemo(
    () => bundle.roster.filter((r) => scopedIds.has(r.unit_id)),
    [bundle.roster, scopedIds]
  );

  const scopedEvents = useMemo(
    () => bundle.statusEvents.filter((ev) => scopedIds.has(ev.unit_id)),
    [bundle.statusEvents, scopedIds]
  );

  const filteredRoster = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return scopedRoster.filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (!q) return true;
      const unitPath = getUnitFullPath(bundle.units, m.unit_id).toLowerCase();
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.rank.toLowerCase().includes(q) ||
        m.duty_title.toLowerCase().includes(q) ||
        m.mos_specialty.toLowerCase().includes(q) ||
        m.service_no.toLowerCase().includes(q) ||
        m.location_name.toLowerCase().includes(q) ||
        unitPath.includes(q)
      );
    });
  }, [scopedRoster, statusFilter, searchText, bundle.units]);

  const scopedAuthorized = useMemo(
    () =>
      bundle.manning
        .filter((m) => scopedIds.has(m.unit_id))
        .reduce((sum, m) => sum + m.authorized_count, 0),
    [bundle.manning, scopedIds]
  );

  useEffect(() => {
    setPage(1);
    setSelectedRosterIds(new Set());
  }, [selectedUnitId, statusFilter, searchText]);

  const totalPages = Math.max(1, Math.ceil(filteredRoster.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRoster = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRoster.slice(start, start + PAGE_SIZE);
  }, [filteredRoster, safePage]);

  const stateCounts = useMemo(() => {
    const counts: Record<PersonnelState, number> = {
      alive: 0,
      minor_injury: 0,
      severe_injury: 0,
      deceased: 0,
      missing: 0,
      captured: 0,
    };
    for (const m of scopedRoster) {
      counts[m.status] = (counts[m.status] ?? 0) + 1;
    }
    return counts;
  }, [scopedRoster]);

  function openNewMemberModal() {
    setFeedback(null);
    const defaultUnitId =
      selectedUnitId !== 'ALL' && scopedIds.has(selectedUnitId)
        ? selectedUnitId
        : scopedUnits[0]?.id ?? bundle.units[0]?.id ?? '';
    setFormState({
      unit_id: defaultUnitId,
      rank: '下士',
      duty_title: '',
      full_name: '',
      mos_specialty: '',
      blood_type: 'O+',
      birth_date: '',
      service_no: '',
      emergency_contact: '',
    });
    setEditingMember('NEW');
  }

  function openEditMemberModal(member: RosterMember) {
    setFeedback(null);
    setFormState({
      unit_id: member.unit_id,
      rank: member.rank,
      duty_title: member.duty_title,
      full_name: member.full_name,
      mos_specialty: member.mos_specialty,
      blood_type: member.blood_type || '未知',
      birth_date: member.birth_date || '',
      service_no: member.service_no || '',
      emergency_contact: member.emergency_contact || '',
    });
    setEditingMember(member);
  }

  async function handleSaveMemberProfile(e: FormEvent) {
    e.preventDefault();
    const targetUnit = bundle.units.find((u) => u.id === formState.unit_id);
    if (!targetUnit) {
      setFeedback({ type: 'err', text: '請選擇有效的所屬單位' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      if (editingMember === 'NEW') {
        await createRosterMember(profile, targetUnit, formState);
        setFeedback({
          type: 'ok',
          text: `已新增「${formState.rank} ${formState.full_name}」並自動同步單位現員數據`,
        });
      } else if (editingMember) {
        await updateRosterMemberProfile(
          profile,
          targetUnit,
          editingMember.id,
          editingMember.unit_id,
          formState
        );
        setFeedback({
          type: 'ok',
          text: `已更新「${formState.rank} ${formState.full_name}」基本資料`,
        });
      }
      await onChanged();
      setEditingMember(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '儲存名冊人員失敗',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteMember(member: RosterMember) {
    const unit = bundle.units.find((u) => u.id === member.unit_id);
    if (!unit) return;
    const confirmed = window.confirm(
      `確定要從名冊移除「${member.rank} ${member.full_name}」嗎？\n移除後將自動重新統計「${unit.name}」的現員狀態。`
    );
    if (!confirmed) return;

    setBusy(true);
    setFeedback(null);
    try {
      await deleteRosterMember(profile, unit, member);
      await onChanged();
      setFeedback({ type: 'ok', text: `已移除「${member.full_name}」並同步更新單位數據` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '移除失敗',
      });
    } finally {
      setBusy(false);
    }
  }

  function openMarkStatusModal(member: RosterMember) {
    setFeedback(null);
    setMarkingMember(member);
    setMarkStatus(member.status);
    setMarkTime(toLocalDatetimeInput());
    setMarkLocation(member.location_name || '');
    setMarkLat(member.latitude !== null ? String(member.latitude) : '');
    setMarkLng(member.longitude !== null ? String(member.longitude) : '');
    setMarkMgrs(member.mgrs || '');
    setMarkNotes(member.status_notes || '');
    setMarkLossCategory(member.loss_category || 'combat');
    setMarkIsKeyPersonnel(Boolean(member.is_key_personnel));
    setMarkPhotoRef('');
    setMarkPhotoDataUrl(null);
  }

  async function handleMarkPhotoFile(file: File | null | undefined) {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setMarkPhotoDataUrl(dataUrl);
      if (!markPhotoRef.trim()) {
        const cleanName = file.name || `FIELD-${Date.now().toString().slice(-6)}.jpg`;
        setMarkPhotoRef(cleanName);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '處理照片失敗',
      });
    }
  }

  function toggleSelectMember(id: string) {
    setSelectedRosterIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllPage() {
    const pageIds = paginatedRoster
      .filter(
        (m) =>
          canEditModule(profile, 'roster', m.unit_id, bundle.units) ||
          canEditModule(profile, 'personnel', m.unit_id, bundle.units)
      )
      .map((m) => m.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedRosterIds.has(id));
    setSelectedRosterIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  function openBatchMarkModal() {
    const targets = scopedRoster.filter((m) => selectedRosterIds.has(m.id));
    if (targets.length === 0) return;
    const initMap: Record<string, PersonnelState> = {};
    targets.forEach((m) => {
      initMap[m.id] = batchDefaultStatus;
    });
    setBatchMemberStatuses(initMap);
    setBatchTime(toLocalDatetimeInput());
    setBatchLocation('');
    setBatchLat('');
    setBatchLng('');
    setBatchMgrs('');
    setBatchNotes('');
    setBatchLossCategory('combat');
    setBatchModalOpen(true);
  }

  async function handleSubmitBatchMark(e: FormEvent) {
    e.preventDefault();
    const targets = scopedRoster.filter((m) => selectedRosterIds.has(m.id));
    if (targets.length === 0) return;
    const parsedLat = batchLat.trim() === '' ? null : Number(batchLat.trim());
    const parsedLng = batchLng.trim() === '' ? null : Number(batchLng.trim());
    if (
      (parsedLat !== null && (Number.isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLng !== null && (Number.isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180))
    ) {
      setFeedback({ type: 'err', text: '請輸入正確的緯度 (-90~90) 與經度 (-180~180)' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const isoTime = batchTime ? new Date(batchTime).toISOString() : new Date().toISOString();
      const entries = targets.map((member) => ({
        member,
        status: batchMemberStatuses[member.id] ?? batchDefaultStatus,
      }));
      const count = await batchMarkRosterStatus(profile, bundle.units, entries, {
        event_time: isoTime,
        location_name: batchLocation,
        latitude: parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null,
        longitude: parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null,
        mgrs: batchMgrs,
        notes: batchNotes,
        loss_category: batchLossCategory,
      });
      await onChanged();
      setBatchModalOpen(false);
      setSelectedRosterIds(new Set());
      setFeedback({
        type: 'ok',
        text: `已完成 ${count} 員大量傷亡批次狀態標記，並自動同步各單位現員戰力與軍墓立案`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '批次標記失敗',
      });
    } finally {
      setBusy(false);
    }
  }

  function handleFillCurrentGps() {
    if (!navigator.geolocation) {
      setFeedback({ type: 'err', text: '此瀏覽器不支援 GPS 定位功能' });
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMarkLat(pos.coords.latitude.toFixed(6));
        setMarkLng(pos.coords.longitude.toFixed(6));
        setLocatingGps(false);
      },
      (err) => {
        setFeedback({ type: 'err', text: `無法取得定位：${err.message}` });
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSubmitMarkStatus(e: FormEvent) {
    e.preventDefault();
    if (!markingMember) return;
    const unit = bundle.units.find((u) => u.id === markingMember.unit_id);
    if (!unit) return;

    const parsedLat = markLat.trim() === '' ? null : Number(markLat.trim());
    const parsedLng = markLng.trim() === '' ? null : Number(markLng.trim());
    if (
      (parsedLat !== null && (Number.isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLng !== null && (Number.isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180))
    ) {
      setFeedback({ type: 'err', text: '請輸入正確的緯度 (-90~90) 與經度 (-180~180)' });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const isoTime = markTime ? new Date(markTime).toISOString() : new Date().toISOString();
      await markRosterMemberStatus(profile, unit, markingMember, {
        status: markStatus,
        event_time: isoTime,
        location_name: markLocation,
        latitude: parsedLat,
        longitude: parsedLng,
        mgrs: markMgrs,
        notes: markNotes,
        loss_category: markStatus !== 'alive' ? markLossCategory : undefined,
        is_key_personnel: markStatus !== 'alive' ? markIsKeyPersonnel : false,
        photo_ref: markStatus === 'deceased' ? markPhotoRef : undefined,
        photo_data_url: markStatus === 'deceased' ? markPhotoDataUrl : undefined,
      });
      await onChanged();
      const label = getPersonnelStateMeta(markStatus).label;
      setFeedback({
        type: 'ok',
        text: `已標記「${markingMember.full_name}」為「${label}」，並自動同步更新「${unit.name}」的現員狀態與總覽數據`,
      });
      setMarkingMember(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '狀態標記失敗',
      });
    } finally {
      setBusy(false);
    }
  }

  function handleDownloadAtakCot(member: RosterMember) {
    const unitPath = getUnitFullPath(bundle.units, member.unit_id);
    const xml = buildAtakCotXml(member, unitPath);
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ATAK-${member.full_name}-${member.status}.cot`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleExportCsv() {
    const headers = [
      '隸屬單位',
      '階級',
      '職務',
      '姓名',
      '編制專長',
      '血型',
      '生日',
      '兵籍代號',
      '緊急聯絡人',
      '目前狀態',
      '損耗類別',
      '重要人員傷亡',
      '異動時間',
      '地點名稱',
      '緯度',
      '經度',
      'MGRS',
      '附記',
    ];
    const rows = filteredRoster.map((m) => [
      getUnitFullPath(bundle.units, m.unit_id),
      m.rank,
      m.duty_title,
      m.full_name,
      m.mos_specialty,
      m.blood_type,
      m.birth_date,
      m.service_no,
      m.emergency_contact,
      getPersonnelStateMeta(m.status).label,
      m.status === 'alive'
        ? ''
        : m.loss_category === 'non_combat'
          ? '非作戰損耗'
          : m.loss_category === 'admin'
            ? '行政損耗'
            : '作戰損耗',
      m.is_key_personnel ? '是' : '',
      formatDateTime(m.status_changed_at),
      m.location_name,
      m.latitude ?? '',
      m.longitude ?? '',
      m.mgrs,
      m.status_notes,
    ]);

    const csvLines = [headers, ...rows]
      .map((cols) =>
        cols
          .map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\r\n');

    // 加入 UTF-8 BOM 確保 Windows Excel 開啟繁體中文不亂碼
    const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `單位人員名冊-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* 標頭與主要動作 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
            <UserSquare2 className="w-6 h-6 text-sky-400" />
            單位人員名冊與狀態標記
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            依授權階層顯示所屬名冊；直接標記個人狀態、時間、座標與附記，系統自動即時同步回現員數據並支援 Google Maps／ATAK 定位
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEditProfiles && (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setNianjiModalMode('import');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-semibold transition shadow-lg shadow-emerald-950/30"
            >
              <Upload className="w-3.5 h-3.5" />
              匯入年籍冊
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              exportNianjiWorkbook(filteredRoster, unitMap, '單位年籍冊');
              setFeedback({
                type: 'ok',
                text: `已依 28 欄標準年籍冊格式匯出 ${filteredRoster.length.toLocaleString()} 筆人員資料 (.xlsx)`,
              });
            }}
            disabled={filteredRoster.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-500/35 disabled:opacity-40 text-emerald-200 text-xs font-medium transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            匯出年籍冊 (.xlsx)
          </button>

          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setNianjiModalMode('audit');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-950/60 hover:bg-amber-900/60 border border-amber-500/35 text-amber-200 text-xs font-medium transition"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            詞綴檢核
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRoster.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-medium transition"
          >
            <Download className="w-3.5 h-3.5" />
            匯出 CSV 名冊
          </button>

          {canEditProfiles && (
            <button
              type="button"
              onClick={openNewMemberModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition shadow-lg shadow-sky-900/30"
            >
              <Plus className="w-4 h-4" />
              新增名冊人員
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-sm ${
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

      {/* 狀態快篩統計卡（全部＋六項狀態） */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`col-span-2 sm:col-span-2 lg:col-span-1 text-left rounded-xl border p-3 transition ${
            statusFilter === 'ALL'
              ? 'bg-sky-500/15 border-sky-500/50 text-white'
              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
          }`}
        >
          <div className="text-xs text-slate-400 whitespace-nowrap">名冊實有／編制</div>
          <div className="mt-1 text-xl font-bold tabular-nums leading-tight">
            {scopedRoster.length.toLocaleString()}
          </div>
          {scopedAuthorized > 0 && (
            <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums whitespace-nowrap">
              編制 {scopedAuthorized.toLocaleString()}（{formatPercent(scopedRoster.length, scopedAuthorized)}）
            </div>
          )}
        </button>

        {PERSONNEL_STATES.map((st) => {
          const active = statusFilter === st.key;
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setStatusFilter(st.key)}
              className={`text-left rounded-xl border p-3 transition ${
                active
                  ? `${st.badgeClass} ring-1 ring-current`
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs text-slate-300">
                <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />
                {st.label}
              </div>
              <div className={`mt-1 text-xl font-bold tabular-nums ${st.textClass}`}>
                {stateCounts[st.key]}
              </div>
            </button>
          );
        })}
      </div>

      {/* 子頁籤與搜尋列 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex w-full sm:w-auto sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('list')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
              subTab === 'list'
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <UserSquare2 className="w-3.5 h-3.5 shrink-0" />
            <span>人員名冊（{filteredRoster.length.toLocaleString()}）</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('events')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
              subTab === 'events'
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">異動紀錄（{scopedEvents.length}）</span>
            <span className="hidden sm:inline">狀態異動與定位紀錄（{scopedEvents.length}）</span>
          </button>
        </div>

        {subTab === 'list' && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="搜尋姓名、職務、專長、單位、地點..."
              className="w-full rounded-xl bg-slate-900 border border-slate-800 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
        )}
      </div>

      {/* 內嵌地圖預覽框（點選任一具座標人員或事件時展開） */}
      {mapPreview && (
        <div className="bg-slate-900 border border-sky-500/40 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-400" />
                位置預覽：{mapPreview.title}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">{mapPreview.subtitle}</div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={buildGoogleMapsUrl(mapPreview.lat, mapPreview.lng) ?? '#'}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                在 Google Maps 開啟
              </a>
              <button
                type="button"
                onClick={() => setMapPreview(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <iframe
            title="地點預覽地圖"
            src={`https://maps.google.com/maps?q=${mapPreview.lat.toFixed(6)},${mapPreview.lng.toFixed(6)}&z=15&output=embed`}
            className="w-full h-72 border-0 bg-slate-950"
            loading="lazy"
          />
        </div>
      )}

      {/* 頁籤 1：名冊總表 */}
      {subTab === 'list' ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          {/* 大量傷亡多選批次操作工具列 */}
          {canMarkStatusGlobal && selectedRosterIds.size > 0 && (
            <div className="px-4 py-3 bg-rose-950/35 border-b border-rose-500/35 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-rose-200 font-semibold flex items-center gap-2">
                <Users className="w-4 h-4 text-rose-400" />
                已勾選 <strong className="text-white text-sm">{selectedRosterIds.size}</strong> 員（大量傷亡批次處理模式）
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openBatchMarkModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition"
                >
                  <Activity className="w-3.5 h-3.5" />
                  批次標記狀態 ({selectedRosterIds.size} 員)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRosterIds(new Set())}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                >
                  取消全選
                </button>
              </div>
            </div>
          )}

          {/* 手機版名冊卡片（徹底消除窄螢幕中文直排與右側截斷） */}
          <div className="md:hidden divide-y divide-slate-800/80">
            {filteredRoster.length === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-slate-500">
                此單位範圍目前尚未建立名冊資料（或無符合篩選條件之人員）。
                {canEditProfiles && ' 可點上方「新增名冊人員」開始建立並自動同步現員數據。'}
              </div>
            ) : (
              paginatedRoster.map((m) => {
                const st = getPersonnelStateMeta(m.status);
                const unitPath = getUnitFullPath(bundle.units, m.unit_id);
                const mapsUrl = buildGoogleMapsUrl(m.latitude, m.longitude, m.location_name);
                const hasCoords = m.latitude !== null && m.longitude !== null;
                const rowCanMark =
                  canEditModule(profile, 'roster', m.unit_id, bundle.units) ||
                  canEditModule(profile, 'personnel', m.unit_id, bundle.units);
                const rowCanEditProfile = canEditModule(
                  profile,
                  'roster',
                  m.unit_id,
                  bundle.units
                );

                return (
                  <div key={m.id} className="p-4 space-y-3">
                    {/* 第一列：階級＋姓名＋狀態徽章 */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center flex-wrap gap-1.5">
                          {rowCanMark && (
                            <button
                              type="button"
                              onClick={() => toggleSelectMember(m.id)}
                              className="text-slate-400 hover:text-sky-300 mr-0.5"
                              title="勾選加入批次標記"
                            >
                              {selectedRosterIds.has(m.id) ? (
                                <CheckSquare className="w-4 h-4 text-rose-400" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          <span className="text-xs px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 border border-slate-700 whitespace-nowrap shrink-0">
                            {m.rank || '—'}
                          </span>
                          <span className="font-semibold text-white text-base">
                            {m.full_name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/25 font-mono text-[11px] whitespace-nowrap shrink-0">
                            血型 {m.blood_type || '未知'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          {m.duty_title || '未填職務'}
                          {m.service_no && (
                            <span className="ml-1.5 font-mono text-slate-500">
                              #{m.service_no}
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border ${st.badgeClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                        {st.label}
                      </span>
                    </div>

                    {/* 第二列：單位路徑與個人資料 */}
                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3 space-y-1.5 text-xs">
                      <div className="text-slate-300 font-medium leading-snug">{unitPath}</div>
                      <div className="text-slate-400">
                        專長：<span className="text-slate-200">{m.mos_specialty || '未填專長'}</span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
                        <span>生日：{m.birth_date || '—'}</span>
                        {m.emergency_contact && <span>聯絡：{m.emergency_contact}</span>}
                      </div>
                    </div>

                    {/* 第三列：時間／地點／附記 */}
                    {(m.status_changed_at || m.location_name || hasCoords || m.status_notes) && (
                      <div className="text-xs space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-400">
                          <span className="text-slate-300">{m.location_name || '已標定座標'}</span>
                          <span className="font-mono">{formatDateTime(m.status_changed_at)}</span>
                        </div>
                        {hasCoords && (
                          <div className="text-[11px] text-sky-400/90 font-mono">
                            {m.latitude!.toFixed(5)}, {m.longitude!.toFixed(5)}
                            {m.mgrs ? ` · ${m.mgrs}` : ''}
                          </div>
                        )}
                        {m.status_notes && (
                          <div className="text-xs text-amber-200/85 leading-snug">
                            附記：{m.status_notes}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 第四列：操作按鈕 */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {rowCanMark && (
                        <button
                          type="button"
                          onClick={() => openMarkStatusModal(m)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition whitespace-nowrap"
                        >
                          <Activity className="w-3.5 h-3.5" />
                          標記狀態
                        </button>
                      )}

                      {m.status === 'deceased' && onJumpToMortuary && (
                        <button
                          type="button"
                          onClick={onJumpToMortuary}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/40 text-xs font-medium transition whitespace-nowrap"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          軍墓點交
                        </button>
                      )}

                      {hasCoords ? (
                        <button
                          type="button"
                          onClick={() =>
                            setMapPreview({
                              title: `${m.rank} ${m.full_name}（${st.label}）`,
                              lat: m.latitude!,
                              lng: m.longitude!,
                              subtitle: `${unitPath} · ${m.location_name || ''} · ${formatDateTime(m.status_changed_at)}`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600/80 text-emerald-300 hover:text-white text-xs transition whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          地圖
                        </button>
                      ) : mapsUrl ? (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600/80 text-emerald-300 hover:text-white text-xs transition whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          地圖
                        </a>
                      ) : null}

                      {hasCoords && (
                        <button
                          type="button"
                          onClick={() => handleDownloadAtakCot(m)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-600/80 text-amber-300 hover:text-white text-xs transition whitespace-nowrap"
                        >
                          <Radio className="w-3.5 h-3.5" />
                          ATAK
                        </button>
                      )}

                      {rowCanEditProfile && (
                        <div className="ml-auto inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditMemberModal(m)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                            title="編輯人員基本資料"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteMember(m)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition"
                            title="從名冊移除"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 桌機／平板版名冊表格 */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[1020px] text-sm text-left">
              <thead className="bg-slate-950/80 text-xs text-slate-400 border-b border-slate-800 whitespace-nowrap">
                <tr>
                  {canMarkStatusGlobal && (
                    <th className="px-3 py-3.5 w-10 text-center">
                      <button
                        type="button"
                        onClick={toggleSelectAllPage}
                        className="text-slate-400 hover:text-white"
                        title="全選／取消全選本頁"
                      >
                        {paginatedRoster.length > 0 &&
                        paginatedRoster.every((m) => selectedRosterIds.has(m.id)) ? (
                          <CheckSquare className="w-4 h-4 text-rose-400 mx-auto" />
                        ) : (
                          <Square className="w-4 h-4 mx-auto" />
                        )}
                      </button>
                    </th>
                  )}
                  <th className="px-4 py-3.5 font-medium">單位階層</th>
                  <th className="px-4 py-3.5 font-medium">階級／職務／姓名</th>
                  <th className="px-4 py-3.5 font-medium">專長與個人資料</th>
                  <th className="px-4 py-3.5 font-medium">即時狀態</th>
                  <th className="px-4 py-3.5 font-medium">時間／地點／附記</th>
                  <th className="px-4 py-3.5 font-medium text-right">標記與定位</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredRoster.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canMarkStatusGlobal ? 7 : 6}
                      className="px-5 py-12 text-center text-slate-500"
                    >
                      此單位範圍目前尚未建立名冊資料（或無符合篩選條件之人員）。
                      {canEditProfiles && ' 可點右上角「新增名冊人員」開始建立並自動同步現員數據。'}
                    </td>
                  </tr>
                ) : (
                  paginatedRoster.map((m) => {
                    const st = getPersonnelStateMeta(m.status);
                    const unitPath = getUnitFullPath(bundle.units, m.unit_id);
                    const mapsUrl = buildGoogleMapsUrl(m.latitude, m.longitude, m.location_name);
                    const hasCoords = m.latitude !== null && m.longitude !== null;
                    const rowCanMark =
                      canEditModule(profile, 'roster', m.unit_id, bundle.units) ||
                      canEditModule(profile, 'personnel', m.unit_id, bundle.units);
                    const rowCanEditProfile = canEditModule(
                      profile,
                      'roster',
                      m.unit_id,
                      bundle.units
                    );

                    return (
                      <tr key={m.id} className="hover:bg-slate-800/40 transition align-top">
                        {canMarkStatusGlobal && (
                          <td className="px-3 py-3.5 text-center">
                            {rowCanMark ? (
                              <button
                                type="button"
                                onClick={() => toggleSelectMember(m.id)}
                                className="text-slate-400 hover:text-white mt-0.5"
                              >
                                {selectedRosterIds.has(m.id) ? (
                                  <CheckSquare className="w-4 h-4 text-rose-400 mx-auto" />
                                ) : (
                                  <Square className="w-4 h-4 mx-auto" />
                                )}
                              </button>
                            ) : null}
                          </td>
                        )}
                        <td className="px-4 py-3.5 min-w-[160px] max-w-[220px]">
                          <div className="text-xs font-medium text-slate-200 leading-snug">
                            {unitPath}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 border border-slate-700">
                              {m.rank || '—'}
                            </span>
                            <span className="font-semibold text-white">{m.full_name}</span>
                          </div>
                          <div className="text-xs text-slate-400 mt-1">
                            {m.duty_title || '未填職務'}
                            {m.service_no && (
                              <span className="ml-1.5 font-mono text-slate-500">
                                #{m.service_no}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 min-w-[210px]">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="text-slate-200">{m.mos_specialty || '未填專長'}</span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/25 font-mono text-[11px] whitespace-nowrap">
                              血型 {m.blood_type || '未知'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                            <span className="whitespace-nowrap">生日：{m.birth_date || '—'}</span>
                            {m.emergency_contact && (
                              <span className="whitespace-nowrap">｜聯絡：{m.emergency_contact}</span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border ${st.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${st.dotClass}`} />
                            {st.label}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 max-w-xs">
                          <div className="text-[11px] text-slate-400 font-mono">
                            {formatDateTime(m.status_changed_at)}
                          </div>
                          {(m.location_name || hasCoords || m.mgrs) && (
                            <div className="text-xs text-slate-200 mt-0.5">
                              {m.location_name || '已標定座標'}
                              {hasCoords && (
                                <span className="block text-[11px] text-sky-400/90 font-mono">
                                  {m.latitude!.toFixed(5)}, {m.longitude!.toFixed(5)}
                                  {m.mgrs ? ` · ${m.mgrs}` : ''}
                                </span>
                              )}
                            </div>
                          )}
                          {m.status_notes && (
                            <div className="text-xs text-amber-200/85 mt-1 leading-snug">
                              附記：{m.status_notes}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                            {rowCanMark && (
                              <button
                                type="button"
                                onClick={() => openMarkStatusModal(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition"
                                title="標記個人最新狀態、地點與附記，並自動同步數據"
                              >
                                <Activity className="w-3.5 h-3.5" />
                                標記狀態
                              </button>
                            )}

                            {m.status === 'deceased' && onJumpToMortuary && (
                              <button
                                type="button"
                                onClick={onJumpToMortuary}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/40 text-xs font-medium transition"
                                title="前往軍墓勤務管制執行三段式點交與冷鏈後送"
                              >
                                <FileCheck2 className="w-3.5 h-3.5" />
                                軍墓點交
                              </button>
                            )}

                            {hasCoords ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setMapPreview({
                                    title: `${m.rank} ${m.full_name}（${st.label}）`,
                                    lat: m.latitude!,
                                    lng: m.longitude!,
                                    subtitle: `${unitPath} · ${m.location_name || ''} · ${formatDateTime(m.status_changed_at)}`,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600/80 text-emerald-300 hover:text-white text-xs transition"
                                title="檢視 Google 地圖定位"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                地圖
                              </button>
                            ) : mapsUrl ? (
                              <a
                                href={mapsUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600/80 text-emerald-300 hover:text-white text-xs transition"
                                title="以地點名稱搜尋 Google Maps"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                地圖
                              </a>
                            ) : null}

                            {hasCoords && (
                              <button
                                type="button"
                                onClick={() => handleDownloadAtakCot(m)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-600/80 text-amber-300 hover:text-white text-xs transition"
                                title="匯出 ATAK CoT XML 地圖標記檔（可直接匯入平板 CivTAK 顯示位置）"
                              >
                                <Radio className="w-3.5 h-3.5" />
                                ATAK
                              </button>
                            )}

                            {rowCanEditProfile && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditMemberModal(m)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                                  title="編輯人員基本資料"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteMember(m)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition"
                                  title="從名冊移除"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {filteredRoster.length > PAGE_SIZE && (
            <div className="px-4 py-3 bg-slate-950/60 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
              <div className="tabular-nums">
                顯示第 {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredRoster.length)} 筆，共{' '}
                <strong className="text-slate-200">{filteredRoster.length.toLocaleString()}</strong> 筆人員資料
              </div>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage(1)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
                >
                  首頁
                </button>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  上一頁
                </button>
                <span className="px-2 tabular-nums text-slate-300">
                  第 {safePage} / {totalPages} 頁
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
                >
                  下一頁
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage(totalPages)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
                >
                  末頁
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* 頁籤 2：狀態異動歷程與定位紀錄 */
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          {/* 手機版歷程卡片 */}
          <div className="md:hidden divide-y divide-slate-800/80">
            {scopedEvents.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                尚無狀態異動歷程紀錄
              </div>
            ) : (
              scopedEvents.map((ev) => {
                const prevMeta = getPersonnelStateMeta(ev.previous_status);
                const nextMeta = getPersonnelStateMeta(ev.new_status);
                const unitPath = getUnitFullPath(bundle.units, ev.unit_id);
                const hasCoords = ev.latitude !== null && ev.longitude !== null;

                return (
                  <div key={ev.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-white text-sm">{ev.person_name}</div>
                        <div className="text-slate-400 mt-0.5">{unitPath}</div>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                        {formatDateTime(ev.event_time)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded border whitespace-nowrap ${prevMeta.badgeClass}`}>
                          {prevMeta.label}
                        </span>
                        <span className="text-slate-500">→</span>
                        <span className={`font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${nextMeta.badgeClass}`}>
                          {nextMeta.label}
                        </span>
                      </div>
                      {hasCoords && (
                        <button
                          type="button"
                          onClick={() =>
                            setMapPreview({
                              title: `${ev.person_name}（${nextMeta.label}）`,
                              lat: ev.latitude!,
                              lng: ev.longitude!,
                              subtitle: `${unitPath} · ${ev.location_name} · ${formatDateTime(ev.event_time)}`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          定位
                        </button>
                      )}
                    </div>

                    <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 space-y-1">
                      <div className="text-slate-200">{ev.location_name || '—'}</div>
                      {hasCoords && (
                        <div className="font-mono text-[11px] text-sky-400">
                          {ev.latitude!.toFixed(5)}, {ev.longitude!.toFixed(5)}
                          {ev.mgrs ? ` (${ev.mgrs})` : ''}
                        </div>
                      )}
                      {ev.notes && <div className="text-amber-200/85 leading-snug">{ev.notes}</div>}
                      <div className="text-[11px] text-slate-500">
                        回報人：{ev.recorded_by_name || '系統'}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 桌機／平板版歷程表格 */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm text-left">
              <thead className="bg-slate-950/80 text-xs text-slate-400 border-b border-slate-800 whitespace-nowrap">
                <tr>
                  <th className="px-4 py-3.5 font-medium">事件時間</th>
                  <th className="px-4 py-3.5 font-medium">單位與人員</th>
                  <th className="px-4 py-3.5 font-medium">狀態變更</th>
                  <th className="px-4 py-3.5 font-medium">地點座標</th>
                  <th className="px-4 py-3.5 font-medium">附記與回報人</th>
                  <th className="px-4 py-3.5 font-medium text-right">地圖</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {scopedEvents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      尚無狀態異動歷程紀錄
                    </td>
                  </tr>
                ) : (
                  scopedEvents.map((ev) => {
                    const prevMeta = getPersonnelStateMeta(ev.previous_status);
                    const nextMeta = getPersonnelStateMeta(ev.new_status);
                    const unitPath = getUnitFullPath(bundle.units, ev.unit_id);
                    const hasCoords = ev.latitude !== null && ev.longitude !== null;

                    return (
                      <tr key={ev.id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3.5 text-xs font-mono text-slate-400 whitespace-nowrap">
                          {formatDateTime(ev.event_time)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-white">{ev.person_name}</div>
                          <div className="text-xs text-slate-400">{unitPath}</div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className={`text-xs px-2 py-0.5 rounded border ${prevMeta.badgeClass}`}>
                            {prevMeta.label}
                          </span>
                          <span className="mx-1.5 text-slate-500">→</span>
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded border ${nextMeta.badgeClass}`}>
                            {nextMeta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="text-slate-200">{ev.location_name || '—'}</div>
                          {hasCoords && (
                            <div className="font-mono text-[11px] text-sky-400">
                              {ev.latitude!.toFixed(5)}, {ev.longitude!.toFixed(5)}
                              {ev.mgrs ? ` (${ev.mgrs})` : ''}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs max-w-xs">
                          <div className="text-slate-200">{ev.notes || '—'}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            回報人：{ev.recorded_by_name || '系統'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          {hasCoords ? (
                            <button
                              type="button"
                              onClick={() =>
                                setMapPreview({
                                  title: `${ev.person_name}（${nextMeta.label}）`,
                                  lat: ev.latitude!,
                                  lng: ev.longitude!,
                                  subtitle: `${unitPath} · ${ev.location_name} · ${formatDateTime(ev.event_time)}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white text-xs"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              定位
                            </button>
                          ) : (
                            <span className="text-xs text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗 1：標記個人狀態、時間、座標與附記（自動同步單位現員數據） */}
      {/* ================================================================= */}
      {markingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitMarkStatus}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl"
          >
            <div className="sticky top-0 bg-slate-900 px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">
                  標記人員狀態 — {markingMember.rank} {markingMember.full_name}
                </h2>
                <div className="text-xs text-slate-400 mt-0.5">
                  {getUnitFullPath(bundle.units, markingMember.unit_id)} · 血型{' '}
                  {markingMember.blood_type || '未知'} · 送出後自動同步更新單位現員統計
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMarkingMember(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* 狀態六選一（含被俘） */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  人員最新狀態 *
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {PERSONNEL_STATES.map((st) => {
                    const selected = markStatus === st.key;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setMarkStatus(st.key)}
                        className={`py-2.5 rounded-xl border text-xs font-semibold transition ${
                          selected
                            ? `${st.badgeClass} ring-2 ring-current`
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 紀錄時間 */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  紀錄時間
                </label>
                <input
                  type="datetime-local"
                  required
                  value={markTime}
                  onChange={(e) => setMarkTime(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* 地點與 GPS 座標 */}
              <div className="space-y-3 bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    位置資訊（結合 Google Maps 與 ATAK 座標定位）
                  </span>
                  <button
                    type="button"
                    disabled={locatingGps}
                    onClick={handleFillCurrentGps}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 text-xs"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    {locatingGps ? '定位中...' : '抓取目前 GPS'}
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">地點名稱／陣地描述</label>
                  <input
                    type="text"
                    value={markLocation}
                    onChange={(e) => setMarkLocation(e.target.value)}
                    placeholder="例如：北側高地 215 號陣地"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">緯度 (Latitude)</label>
                    <input
                      type="text"
                      value={markLat}
                      onChange={(e) => setMarkLat(e.target.value)}
                      placeholder="24.898650"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">經度 (Longitude)</label>
                    <input
                      type="text"
                      value={markLng}
                      onChange={(e) => setMarkLng(e.target.value)}
                      placeholder="121.051820"
                      className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
                <MilitaryGridInput
                  mgrs={markMgrs}
                  lat={markLat}
                  lng={markLng}
                  onChangeMgrs={setMarkMgrs}
                  onResolvedLatLng={(la, ln, full) => {
                    setMarkLat(la.toFixed(6));
                    setMarkLng(ln.toFixed(6));
                    setMarkMgrs(full);
                  }}
                />
              </div>

              {/* 非存活狀態：損耗類別與重要人員傷亡註記（連動戰鬥人員日報表） */}
              {markStatus !== 'alive' && (
                <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                  <div className="text-xs font-semibold text-sky-300">
                    戰時損耗分類（依《陸軍人事教範》自動計入戰鬥人員日報表）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {LOSS_CATEGORIES.map((cat) => (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setMarkLossCategory(cat.key)}
                        className={`text-left px-3 py-2 rounded-xl border text-xs transition ${
                          markLossCategory === cat.key
                            ? 'bg-sky-600/20 border-sky-500 text-sky-200 font-semibold'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div>{cat.label}</div>
                        <div className="text-[10px] text-slate-400 font-normal mt-0.5 line-clamp-1">
                          {cat.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-xs text-amber-200 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={markIsKeyPersonnel}
                      onChange={(e) => setMarkIsKeyPersonnel(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>列為「重要人員傷亡」（主官／副主官／幕僚／關鍵專長，單獨列記於戰鬥人員日報表）</span>
                  </label>
                </div>
              )}

              {/* 死亡狀態專屬：前線即時拍照／上傳遺體存證照片 */}
              {markStatus === 'deceased' && (
                <div className="bg-rose-950/25 border border-rose-500/35 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-rose-200 flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-rose-400" />
                        前線遺體／現場拍照存證（同步至旅級軍墓點交表）
                      </div>
                      <div className="text-[11px] text-rose-200/70 mt-0.5">
                        支援手機即時拍照或相簿上傳，系統將自動壓縮並同步顯示於旅指揮所軍墓模組
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer transition">
                      <Camera className="w-3.5 h-3.5" />
                      <span>即時拍照</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => {
                          void handleMarkPhotoFile(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium cursor-pointer transition">
                      <ImagePlus className="w-3.5 h-3.5 text-sky-400" />
                      <span>相簿上傳</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          void handleMarkPhotoFile(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={markPhotoRef}
                      onChange={(e) => setMarkPhotoRef(e.target.value)}
                      placeholder="照片編號（例：IMG-0825.jpg）"
                      className="flex-1 min-w-[140px] rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  {markPhotoDataUrl && (
                    <div className="flex items-start gap-3 pt-1">
                      <img
                        src={markPhotoDataUrl}
                        alt="現場存證預覽"
                        className="w-28 h-20 object-cover rounded-lg border border-rose-500/40 bg-slate-950"
                      />
                      <div className="flex-1 text-[11px] text-slate-300 space-y-1">
                        <div className="text-emerald-300 font-medium">已附加存證照片，送出後自動帶入三段式點交表</div>
                        <button
                          type="button"
                          onClick={() => {
                            setMarkPhotoDataUrl(null);
                            setMarkPhotoRef('');
                          }}
                          className="text-rose-300 hover:text-rose-200 underline"
                        >
                          移除此照片
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 附記 */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  附記／狀況處置說明
                </label>
                <textarea
                  rows={3}
                  value={markNotes}
                  onChange={(e) => setMarkNotes(e.target.value)}
                  placeholder="例如：遭火力波及、傷勢部位、後送處置或最後通聯時間..."
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="sticky bottom-0 bg-slate-900 px-6 py-4 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setMarkingMember(null)}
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
                {busy ? '同步中...' : '確認標記並同步數據'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗 2：新增／編輯後台個人名冊基本資料 */}
      {/* ================================================================= */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={handleSaveMemberProfile}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl"
          >
            <div className="sticky top-0 bg-slate-900 px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                {editingMember === 'NEW' ? '新增名冊人員' : `編輯基本資料 — ${editingMember.full_name}`}
              </h2>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">所屬單位 *</label>
                <select
                  required
                  value={formState.unit_id}
                  onChange={(e) => setFormState({ ...formState, unit_id: e.target.value })}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                >
                  {unitTree
                    .filter((item) =>
                      canEditModule(profile, 'roster', item.unit.id, bundle.units)
                    )
                    .map((item) => (
                      <option
                        key={item.unit.id}
                        value={item.unit.id}
                        className="bg-slate-900 text-white"
                      >
                        {'　'.repeat(item.depth)}
                        {item.depth > 0 ? '└ ' : ''}[{item.unit.code}] {item.unit.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">階級 *</label>
                  <input
                    list="rank-options"
                    required
                    value={formState.rank}
                    onChange={(e) => setFormState({ ...formState, rank: e.target.value })}
                    placeholder="如：上士"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                  <datalist id="rank-options">
                    {COMMON_RANKS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">職務 *</label>
                  <input
                    type="text"
                    required
                    value={formState.duty_title}
                    onChange={(e) => setFormState({ ...formState, duty_title: e.target.value })}
                    placeholder="如：戰車車長"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">姓名 *</label>
                  <input
                    type="text"
                    required
                    value={formState.full_name}
                    onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                    placeholder="如：王寶強"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">編制專長</label>
                  <input
                    type="text"
                    value={formState.mos_specialty}
                    onChange={(e) => setFormState({ ...formState, mos_specialty: e.target.value })}
                    placeholder="如：戰車射擊、UAV操作"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">血型</label>
                  <select
                    value={formState.blood_type}
                    onChange={(e) => setFormState({ ...formState, blood_type: e.target.value })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  >
                    {BLOOD_TYPES.map((bt) => (
                      <option key={bt} value={bt} className="bg-slate-900 text-white">
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">生日</label>
                  <input
                    type="date"
                    value={formState.birth_date}
                    onChange={(e) => setFormState({ ...formState, birth_date: e.target.value })}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    兵籍／識別代號（擴充用）
                  </label>
                  <input
                    type="text"
                    value={formState.service_no}
                    onChange={(e) => setFormState({ ...formState, service_no: e.target.value })}
                    placeholder="如：SIM-1003"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    緊急聯絡人／備用個資（擴充用）
                  </label>
                  <input
                    type="text"
                    value={formState.emergency_contact}
                    onChange={(e) =>
                      setFormState({ ...formState, emergency_contact: e.target.value })
                    }
                    placeholder="如：王妻 0912-000-103"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {!canMarkStatusGlobal && (
                <p className="text-xs text-slate-500">
                  註：新增後預設狀態為「存活」。
                </p>
              )}
            </div>

            <div className="sticky bottom-0 bg-slate-900 px-6 py-4 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingMember(null)}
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
                {busy ? '儲存中...' : '儲存名冊人員'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* 彈窗 3：大量傷亡批次標記狀態（支援同事件不同傷勢微調） */}
      {/* ================================================================= */}
      {batchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitBatchMark}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-slate-900 border border-rose-500/50 rounded-2xl shadow-2xl"
          >
            <div className="sticky top-0 bg-slate-900 px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-rose-400" />
                  大量傷亡批次狀態標記（共 {selectedRosterIds.size} 員）
                </h2>
                <div className="text-xs text-slate-400 mt-0.5">
                  可一次套用共用事件時間與座標，並於下方針對個別人員微調輕傷／重傷／死亡／失蹤／被俘
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* 一鍵套用全部狀態 */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-300">一鍵套用全部人員預設狀態</div>
                <div className="flex flex-wrap gap-1.5">
                  {PERSONNEL_STATES.map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => {
                        setBatchDefaultStatus(st.key);
                        const next: Record<string, PersonnelState> = {};
                        selectedRosterIds.forEach((id) => {
                          next[id] = st.key;
                        });
                        setBatchMemberStatuses(next);
                      }}
                      className={`px-3 py-1.5 rounded-xl border font-semibold transition ${
                        batchDefaultStatus === st.key
                          ? st.badgeClass
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      全設為「{st.label}」
                    </button>
                  ))}
                </div>
              </div>

              {/* 損耗類別與時間地點 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <div>
                  <label className="block text-slate-400 mb-1">損耗類別</label>
                  <select
                    value={batchLossCategory}
                    onChange={(e) => setBatchLossCategory(e.target.value as LossCategory)}
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  >
                    {LOSS_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">事件時間</label>
                  <input
                    type="datetime-local"
                    value={batchTime}
                    onChange={(e) => setBatchTime(e.target.value)}
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-400 mb-1">共同事件地點</label>
                  <input
                    type="text"
                    value={batchLocation}
                    onChange={(e) => setBatchLocation(e.target.value)}
                    placeholder="例：戰車一連北側集結區（遭敵砲火覆蓋）"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">緯度 / 經度（選填）</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={batchLat}
                      onChange={(e) => setBatchLat(e.target.value)}
                      placeholder="24.89865"
                      className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 font-mono text-white"
                    />
                    <input
                      type="text"
                      value={batchLng}
                      onChange={(e) => setBatchLng(e.target.value)}
                      placeholder="121.05182"
                      className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 font-mono text-white"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <MilitaryGridInput
                    mgrs={batchMgrs}
                    lat={batchLat}
                    lng={batchLng}
                    onChangeMgrs={setBatchMgrs}
                    onResolvedLatLng={(la, ln, full) => {
                      setBatchLat(la.toFixed(6));
                      setBatchLng(ln.toFixed(6));
                      setBatchMgrs(full);
                    }}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-400 mb-1">共同狀況附記</label>
                  <input
                    type="text"
                    value={batchNotes}
                    onChange={(e) => setBatchNotes(e.target.value)}
                    placeholder="例：1340 遭敵砲擊波及，已就地分傷並通報救護站與旅指揮所"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>

              {/* 個別人員狀態微調清單 */}
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-300">個別人員狀態微調</div>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-800 border border-slate-800 rounded-xl bg-slate-950/60">
                  {scopedRoster
                    .filter((m) => selectedRosterIds.has(m.id))
                    .map((m) => {
                      const curSt = batchMemberStatuses[m.id] ?? batchDefaultStatus;
                      return (
                        <div
                          key={m.id}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-bold text-white">
                              {m.rank} {m.full_name}
                            </span>{' '}
                            <span className="text-slate-400">
                              （{m.duty_title || '—'} · 血型 {m.blood_type || '未知'}）
                            </span>
                          </div>
                          <select
                            value={curSt}
                            onChange={(e) =>
                              setBatchMemberStatuses((prev) => ({
                                ...prev,
                                [m.id]: e.target.value as PersonnelState,
                              }))
                            }
                            style={{ colorScheme: 'dark' }}
                            className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-white"
                          >
                            {PERSONNEL_STATES.map((st) => (
                              <option key={st.key} value={st.key}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 bg-slate-900 px-5 py-3.5 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setBatchModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {busy ? '批次同步中...' : `確認批次同步（${selectedRosterIds.size} 員）`}
              </button>
            </div>
          </form>
        </div>
      )}

      {nianjiModalMode && (
        <NianjiImportModal
          mode={nianjiModalMode}
          profile={profile}
          units={bundle.units}
          scopedRoster={scopedRoster}
          allRoster={bundle.roster}
          defaultUnitId={selectedUnitId}
          onClose={() => setNianjiModalMode(null)}
          onImported={async (msg) => {
            setNianjiModalMode(null);
            setFeedback({ type: 'ok', text: msg });
            await onChanged();
          }}
        />
      )}
    </div>
  );
}
