import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Stethoscope,
  Search,
  CheckCircle2,
  AlertCircle,
  Camera,
  ImagePlus,
  Crosshair,
  Save,
  Eye,
  X,
  ShieldCheck,
  CheckSquare,
  Square,
  MapPin,
} from 'lucide-react';
import {
  batchMarkRosterStatus,
  markRosterMemberStatus,
  medicCertifyDeathCase,
} from '../lib/dataService';
import {
  compressImageToDataUrl,
  formatDateTime,
  getPersonnelStateMeta,
  getScopedUnits,
  getUnitFullPath,
} from '../lib/format';
import type {
  DashboardBundle,
  MortuaryCase,
  PersonnelState,
  RosterMember,
  UserProfile,
} from '../types';

interface MedicTriageModuleProps {
  profile: UserProfile;
  bundle: DashboardBundle;
  selectedUnitId: string;
  onChanged: () => Promise<void>;
}

const MEDIC_STATES: {
  key: Extract<PersonnelState, 'alive' | 'minor_injury' | 'severe_injury' | 'deceased'>;
  label: string;
  activeCls: string;
  idleCls: string;
}[] = [
  {
    key: 'alive',
    label: '存活',
    activeCls: 'bg-emerald-600 text-white border-emerald-400 shadow',
    idleCls: 'bg-slate-950 text-emerald-300 border-slate-700 hover:border-emerald-500/60',
  },
  {
    key: 'minor_injury',
    label: '輕傷',
    activeCls: 'bg-amber-600 text-white border-amber-400 shadow',
    idleCls: 'bg-slate-950 text-amber-300 border-slate-700 hover:border-amber-500/60',
  },
  {
    key: 'severe_injury',
    label: '重傷',
    activeCls: 'bg-orange-600 text-white border-orange-400 shadow',
    idleCls: 'bg-slate-950 text-orange-300 border-slate-700 hover:border-orange-500/60',
  },
  {
    key: 'deceased',
    label: '死亡',
    activeCls: 'bg-rose-600 text-white border-rose-400 shadow',
    idleCls: 'bg-slate-950 text-rose-300 border-slate-700 hover:border-rose-500/60',
  },
];

const PRIORITY_ORDER: Record<PersonnelState, number> = {
  severe_injury: 1,
  minor_injury: 2,
  deceased: 3,
  missing: 4,
  captured: 5,
  alive: 6,
};

export function MedicTriageModule({
  profile,
  bundle,
  selectedUnitId,
  onChanged,
}: MedicTriageModuleProps) {
  const [searchText, setSearchText] = useState('');
  const [filterMode, setFilterMode] = useState<'casualties' | 'all' | 'severe' | 'minor' | 'deceased'>('casualties');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [quickNote, setQuickNote] = useState('');
  // 醫務站／檢傷預設地點與 GPS（供批次檢傷與死亡判定快速帶入）
  const [stationLocation, setStationLocation] = useState('野戰救護站');
  const [stationLat, setStationLat] = useState('');
  const [stationLng, setStationLng] = useState('');
  const [stationMgrs, setStationMgrs] = useState('');
  const [locatingStationGps, setLocatingStationGps] = useState(false);

  // 醫官死亡判定與遺體定位確認彈窗
  const [deathTarget, setDeathTarget] = useState<RosterMember | null>(null);
  const [deathLoc, setDeathLoc] = useState('');
  const [deathLat, setDeathLat] = useState('');
  const [deathLng, setDeathLng] = useState('');
  const [deathMgrs, setDeathMgrs] = useState('');
  const [deathNotes, setDeathNotes] = useState('');
  const [deathPhotoRef, setDeathPhotoRef] = useState('');
  const [deathPhotoDataUrl, setDeathPhotoDataUrl] = useState<string | null>(null);
  const [locatingDeathGps, setLocatingDeathGps] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ title: string; url: string; ref: string } | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 40;

  useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
  }, [selectedUnitId, filterMode, searchText]);

  const scopedUnits = useMemo(
    () => getScopedUnits(bundle.units, selectedUnitId),
    [bundle.units, selectedUnitId]
  );
  const scopedIds = useMemo(() => new Set(scopedUnits.map((u) => u.id)), [scopedUnits]);
  const unitMap = useMemo(() => new Map(bundle.units.map((u) => [u.id, u])), [bundle.units]);

  const mortuaryByRosterId = useMemo(() => {
    const map = new Map<string, MortuaryCase>();
    for (const c of bundle.mortuaryCases) {
      if (c.roster_id) map.set(c.roster_id, c);
    }
    return map;
  }, [bundle.mortuaryCases]);

  const scopedRoster = useMemo(
    () => bundle.roster.filter((m) => scopedIds.has(m.unit_id)),
    [bundle.roster, scopedIds]
  );

  const stats = useMemo(() => {
    let severe = 0;
    let minor = 0;
    let deceased = 0;
    let uncertifiedDeath = 0;
    for (const m of scopedRoster) {
      if (m.status === 'severe_injury') severe++;
      else if (m.status === 'minor_injury') minor++;
      else if (m.status === 'deceased') {
        deceased++;
        const mc = mortuaryByRosterId.get(m.id);
        if (!mc || !mc.medic_confirmed) uncertifiedDeath++;
      }
    }
    return { total: scopedRoster.length, severe, minor, deceased, uncertifiedDeath };
  }, [scopedRoster, mortuaryByRosterId]);

  const filteredRoster = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return scopedRoster
      .filter((m) => {
        if (
          filterMode === 'casualties' &&
          !['severe_injury', 'minor_injury', 'deceased'].includes(m.status)
        )
          return false;
        if (filterMode === 'severe' && m.status !== 'severe_injury') return false;
        if (filterMode === 'minor' && m.status !== 'minor_injury') return false;
        if (filterMode === 'deceased' && m.status !== 'deceased') return false;
        if (!q) return true;
        const path = getUnitFullPath(bundle.units, m.unit_id).toLowerCase();
        return (
          m.full_name.toLowerCase().includes(q) ||
          m.rank.toLowerCase().includes(q) ||
          m.blood_type.toLowerCase().includes(q) ||
          m.status_notes.toLowerCase().includes(q) ||
          m.service_no.toLowerCase().includes(q) ||
          path.includes(q)
        );
      })
      .sort((a, b) => {
        const pa = PRIORITY_ORDER[a.status] ?? 9;
        const pb = PRIORITY_ORDER[b.status] ?? 9;
        if (pa !== pb) return pa - pb;
        return new Date(b.status_changed_at).getTime() - new Date(a.status_changed_at).getTime();
      });
  }, [scopedRoster, filterMode, searchText, bundle.units]);

  const totalPages = Math.max(1, Math.ceil(filteredRoster.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredRoster.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function grabGpsTo(
    onSuccess: (lat: string, lng: string) => void,
    setLoading: (v: boolean) => void
  ) {
    if (!navigator.geolocation) {
      setFeedback({ type: 'err', text: '此瀏覽器不支援 GPS 定位功能' });
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onSuccess(pos.coords.latitude.toFixed(6), pos.coords.longitude.toFixed(6));
        setLoading(false);
      },
      (err) => {
        setFeedback({ type: 'err', text: `無法取得 GPS 定位：${err.message}` });
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function openDeathConfirmModal(member: RosterMember) {
    setFeedback(null);
    setDeathTarget(member);
    setDeathLoc(member.location_name || stationLocation || '野戰救護站');
    setDeathLat(
      member.latitude !== null ? String(member.latitude) : stationLat
    );
    setDeathLng(
      member.longitude !== null ? String(member.longitude) : stationLng
    );
    setDeathMgrs(member.mgrs || stationMgrs || '');
    setDeathNotes(
      quickNote.trim() || member.status_notes || '經醫務人員檢傷急救無效，宣告死亡'
    );
    setDeathPhotoRef('');
    setDeathPhotoDataUrl(null);
  }

  async function handleDeathPhotoFile(file: File | null | undefined) {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setDeathPhotoDataUrl(dataUrl);
      if (!deathPhotoRef.trim()) {
        setDeathPhotoRef(file.name || `MEDIC-${Date.now().toString().slice(-6)}.jpg`);
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '處理照片失敗' });
    }
  }

  async function handleSubmitDeathConfirm(e: FormEvent) {
    e.preventDefault();
    if (!deathTarget) return;
    const unit = unitMap.get(deathTarget.unit_id);
    if (!unit) return;

    const parsedLat = deathLat.trim() === '' ? null : Number(deathLat.trim());
    const parsedLng = deathLng.trim() === '' ? null : Number(deathLng.trim());
    if (
      (parsedLat !== null && (Number.isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLng !== null && (Number.isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180))
    ) {
      setFeedback({ type: 'err', text: '請輸入正確的緯度 (-90~90) 與經度 (-180~180)' });
      return;
    }

    setBusyId(deathTarget.id);
    setFeedback(null);
    try {
      await markRosterMemberStatus(profile, unit, deathTarget, {
        status: 'deceased',
        event_time: new Date().toISOString(),
        location_name: deathLoc.trim() || '野戰救護站',
        latitude: parsedLat,
        longitude: parsedLng,
        mgrs: deathMgrs.trim(),
        notes: deathNotes.trim() || '經醫務人員宣告死亡',
        loss_category: deathTarget.loss_category ?? 'combat',
        is_key_personnel: deathTarget.is_key_personnel,
        photo_ref: deathPhotoRef.trim() || undefined,
        photo_data_url: deathPhotoDataUrl,
      });
      await onChanged();
      setFeedback({
        type: 'ok',
        text: profile.is_medic
          ? `已由醫務帳號（${profile.display_name || profile.email}）判定「${deathTarget.rank} ${deathTarget.full_name}」死亡，並同步紀錄遺體位置與軍墓點交表判定人`
          : `已標記「${deathTarget.rank} ${deathTarget.full_name}」死亡並紀錄遺體位置（尚待醫務帳號完成死亡判定複核）`,
      });
      setDeathTarget(null);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '死亡判定失敗' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickStatus(
    member: RosterMember,
    nextStatus: Extract<PersonnelState, 'alive' | 'minor_injury' | 'severe_injury' | 'deceased'>
  ) {
    // 判定死亡時開啟快速定位與拍照確認彈窗，確保遺體位置精確紀錄
    if (nextStatus === 'deceased') {
      openDeathConfirmModal(member);
      return;
    }
    const unit = unitMap.get(member.unit_id);
    if (!unit) return;
    setBusyId(member.id);
    setFeedback(null);
    try {
      const sLat = stationLat.trim() === '' ? null : Number(stationLat.trim());
      const sLng = stationLng.trim() === '' ? null : Number(stationLng.trim());
      const notePrefix = quickNote.trim()
        ? quickNote.trim()
        : member.status_notes || `醫務人員檢傷修正為「${getPersonnelStateMeta(nextStatus).label}」`;
      await markRosterMemberStatus(profile, unit, member, {
        status: nextStatus,
        event_time: new Date().toISOString(),
        location_name: member.location_name || stationLocation.trim() || '野戰救護站',
        latitude: member.latitude ?? (sLat !== null && Number.isFinite(sLat) ? sLat : null),
        longitude: member.longitude ?? (sLng !== null && Number.isFinite(sLng) ? sLng : null),
        mgrs: member.mgrs || stationMgrs.trim(),
        notes: notePrefix,
        loss_category: nextStatus === 'alive' ? 'combat' : (member.loss_category ?? 'combat'),
        is_key_personnel: nextStatus === 'alive' ? false : member.is_key_personnel,
      });
      await onChanged();
      const label = getPersonnelStateMeta(nextStatus).label;
      setFeedback({
        type: 'ok',
        text: `已修正「${member.rank} ${member.full_name}」狀態為「${label}」`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '檢傷更新失敗' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCertifyExistingDeath(member: RosterMember, mc: MortuaryCase) {
    setBusyId(member.id);
    setFeedback(null);
    try {
      const unitPath = getUnitFullPath(bundle.units, member.unit_id);
      await medicCertifyDeathCase(profile, unitPath, mc);
      await onChanged();
      setFeedback({
        type: 'ok',
        text: `已完成單號 ${mc.case_no}（${member.full_name}）醫官死亡複核確認，判定帳號已寫入點交表`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '複核失敗' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleBatchTriage(
    targetStatus: Extract<PersonnelState, 'alive' | 'minor_injury' | 'severe_injury' | 'deceased'>
  ) {
    const targets = scopedRoster.filter((m) => selectedIds.has(m.id));
    if (targets.length === 0) return;
    if (
      targetStatus === 'deceased' &&
      !window.confirm(
        `確定將已勾選的 ${targets.length} 員批次判定為「死亡」？系統將自動留存您的醫務判定帳號紀錄並同步軍墓點交表。`
      )
    ) {
      return;
    }
    setBatchBusy(true);
    setFeedback(null);
    try {
      const label = getPersonnelStateMeta(targetStatus).label;
      const sLat = stationLat.trim() === '' ? null : Number(stationLat.trim());
      const sLng = stationLng.trim() === '' ? null : Number(stationLng.trim());
      const count = await batchMarkRosterStatus(
        profile,
        bundle.units,
        targets.map((member) => ({ member, status: targetStatus })),
        {
          event_time: new Date().toISOString(),
          location_name: stationLocation.trim() || '野戰救護站（批次檢傷）',
          latitude: sLat !== null && Number.isFinite(sLat) ? sLat : null,
          longitude: sLng !== null && Number.isFinite(sLng) ? sLng : null,
          mgrs: stationMgrs.trim(),
          notes: quickNote.trim() || `醫務人員批次檢傷判定為「${label}」`,
          loss_category: 'combat',
        }
      );
      await onChanged();
      setSelectedIds(new Set());
      setFeedback({
        type: 'ok',
        text: `已完成 ${count} 員批次檢傷修正為「${label}」（操作帳號：${profile.display_name || profile.email}）`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '批次檢傷失敗' });
    } finally {
      setBatchBusy(false);
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 標題 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
            <Stethoscope className="w-6 h-6 text-emerald-400 shrink-0" />
            野戰檢傷與死亡判定工作台
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            全旅人員極速醫療修正（存活／輕傷／重傷／死亡），可檢視人員狀態備註與軍墓現場存證照片；死亡判定自動記錄操作帳號
          </p>
        </div>
        <span className="self-start inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold">
          <ShieldCheck className="w-4 h-4" />
          判定帳號：{profile.display_name || profile.email}（{profile.email}）
        </span>
      </div>

      {/* KPI 快覽 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setFilterMode('severe');
            setPage(1);
          }}
          className="text-left bg-slate-900 border border-orange-500/35 rounded-2xl p-3.5 hover:border-orange-400 transition"
        >
          <div className="text-xs text-slate-400">重傷（優先急救）</div>
          <div className="text-2xl font-bold text-orange-400 tabular-nums mt-1">{stats.severe}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterMode('minor');
            setPage(1);
          }}
          className="text-left bg-slate-900 border border-amber-500/35 rounded-2xl p-3.5 hover:border-amber-400 transition"
        >
          <div className="text-xs text-slate-400">輕傷</div>
          <div className="text-2xl font-bold text-amber-300 tabular-nums mt-1">{stats.minor}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterMode('deceased');
            setPage(1);
          }}
          className="text-left bg-slate-900 border border-rose-500/35 rounded-2xl p-3.5 hover:border-rose-400 transition"
        >
          <div className="text-xs text-slate-400">死亡（待醫官複核 {stats.uncertifiedDeath}）</div>
          <div className="text-2xl font-bold text-rose-400 tabular-nums mt-1">{stats.deceased}</div>
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterMode('all');
            setPage(1);
          }}
          className="text-left bg-slate-900 border border-slate-800 rounded-2xl p-3.5 hover:border-sky-500/50 transition"
        >
          <div className="text-xs text-slate-400">全旅監控名冊</div>
          <div className="text-2xl font-bold text-white tabular-nums mt-1">{stats.total}</div>
        </button>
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

      {/* 搜尋、篩選與共用檢傷備註列 */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(1);
              }}
              placeholder="秒搜姓名、單位、血型（如 O+）、狀態備註或兵籍代號..."
              className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['casualties', '傷亡優先'],
                ['severe', '重傷'],
                ['minor', '輕傷'],
                ['deceased', '死亡'],
                ['all', '顯示全旅'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setFilterMode(k);
                  setPage(1);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                  filterMode === k
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* 醫務站／檢傷地點與 GPS 預設設定列 */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 text-xs">
          <div className="flex items-center gap-1.5 sm:col-span-2">
            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <input
              type="text"
              value={stationLocation}
              onChange={(e) => setStationLocation(e.target.value)}
              placeholder="目前救護站／檢傷地點（如：聯兵一營野戰救護站）"
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-white"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={stationMgrs}
              onChange={(e) => setStationMgrs(e.target.value)}
              placeholder="MGRS（選填）"
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 font-mono text-white"
            />
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              disabled={locatingStationGps}
              onClick={() =>
                grabGpsTo(
                  (lat, lng) => {
                    setStationLat(lat);
                    setStationLng(lng);
                  },
                  setLocatingStationGps
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 font-semibold whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5" />
              {locatingStationGps
                ? '定位中...'
                : stationLat && stationLng
                  ? `GPS ✓ (${stationLat.slice(0, 6)}, ${stationLng.slice(0, 7)})`
                  : '抓取救護站 GPS'}
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <input
            type="text"
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            placeholder="（選填）醫務處置備註：點下方狀態鍵時自動寫入，例如「救護站止血處置穩定」、「心肺復甦無效宣告死亡」..."
            className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 bg-emerald-950/40 border border-emerald-500/40 rounded-xl px-3 py-1.5">
              <span className="text-xs font-bold text-emerald-200 mr-1">
                批次檢傷 ({selectedIds.size} 員)：
              </span>
              {MEDIC_STATES.map((st) => (
                <button
                  key={st.key}
                  type="button"
                  disabled={batchBusy}
                  onClick={() => void handleBatchTriage(st.key)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition disabled:opacity-50 ${st.idleCls}`}
                >
                  全設{st.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-[11px] text-slate-400 hover:text-white ml-1"
              >
                清除
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 檢傷人員清單 */}
      {pageItems.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <div className="text-sm font-medium text-slate-300">目前篩選條件下無人員資料</div>
          <div className="text-xs text-slate-500">可點選「顯示全旅」或輸入姓名查詢全旅官兵進行檢傷修正。</div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {pageItems.map((m) => {
            const stMeta = getPersonnelStateMeta(m.status);
            const unitPath = getUnitFullPath(bundle.units, m.unit_id);
            const mc = mortuaryByRosterId.get(m.id);
            const isSelected = selectedIds.has(m.id);
            const rowBusy = busyId === m.id || batchBusy;

            return (
              <div
                key={m.id}
                className={`rounded-2xl border p-3.5 sm:p-4 transition space-y-2.5 ${
                  isSelected
                    ? 'bg-emerald-950/20 border-emerald-500/50'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  {/* 左側：多選＋人員資訊＋備註＋軍墓照片 */}
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleSelect(m.id)}
                      className="mt-0.5 text-slate-400 hover:text-emerald-300 shrink-0"
                      title="勾選加入批次檢傷"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm sm:text-base font-bold text-white">
                          {m.rank} {m.full_name}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-200 border border-rose-500/35 font-mono font-bold">
                          血型 {m.blood_type || '未知'}
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-md border font-semibold ${stMeta.badgeClass}`}>
                          {stMeta.label}
                        </span>
                        {m.status === 'deceased' && mc && (
                          mc.medic_confirmed ? (
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              ✓ 已由醫官判定：{mc.medic_name}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => void handleCertifyExistingDeath(m, mc)}
                              className="text-[11px] px-2.5 py-0.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                            >
                              點此醫官複核確認死亡
                            </button>
                          )
                        )}
                      </div>

                      <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span>{unitPath}</span>
                        {m.duty_title && <span>職務：{m.duty_title}</span>}
                        {m.location_name && (
                          <span className="inline-flex items-center gap-1 text-slate-300">
                            <MapPin className="w-3 h-3 text-sky-400" />
                            {m.location_name}
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-slate-500">
                          更新：{formatDateTime(m.status_changed_at)}
                        </span>
                      </div>

                      {/* 人員狀態備註 */}
                      {m.status_notes && (
                        <div className="text-xs text-amber-200/90 bg-amber-500/5 border border-amber-500/20 rounded-xl px-2.5 py-1.5">
                          狀態備註：{m.status_notes}
                        </div>
                      )}

                      {/* 軍墓存證照片縮圖（醫務人員可直接檢視放大） */}
                      {mc?.photo_data_url && (
                        <div className="flex items-center gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                title: `${mc.case_no} · ${m.rank} ${m.full_name}`,
                                url: mc.photo_data_url!,
                                ref: mc.photo_ref || '現場存證照片',
                              })
                            }
                            className="group relative rounded-lg overflow-hidden border border-slate-700 shrink-0"
                          >
                            <img
                              src={mc.photo_data_url}
                              alt="軍墓現場存證照片"
                              className="w-16 h-11 object-cover group-hover:opacity-80 transition"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 group-hover:opacity-100 transition">
                              <Eye className="w-3.5 h-3.5 text-white" />
                            </span>
                          </button>
                          <div className="text-[11px] text-emerald-300 flex items-center gap-1">
                            <Camera className="w-3.5 h-3.5" />
                            <span>軍墓現場存證照片（點擊放大檢視 · {mc.photo_ref || mc.case_no}）</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 右側：四鍵極速醫療狀態切換 */}
                  <div className="flex items-center gap-1.5 shrink-0 pl-7 lg:pl-0">
                    {MEDIC_STATES.map((st) => {
                      const active = m.status === st.key;
                      return (
                        <button
                          key={st.key}
                          type="button"
                          disabled={rowBusy}
                          onClick={() => void handleQuickStatus(m, st.key)}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition disabled:opacity-50 ${
                            active ? st.activeCls : st.idleCls
                          }`}
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 分頁 */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
          <span>
            共 {filteredRoster.length} 員 · 第 {safePage} / {totalPages} 頁
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-40"
            >
              上一頁
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 disabled:opacity-40"
            >
              下一頁
            </button>
          </div>
        </div>
      )}

      {/* 醫官死亡判定與遺體定位／拍照確認彈窗 */}
      {deathTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitDeathConfirm}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-slate-900 border border-rose-500/55 rounded-2xl shadow-2xl"
          >
            <div className="sticky top-0 bg-slate-900 px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">
                  醫官死亡判定與遺體位置登載 — {deathTarget.rank} {deathTarget.full_name}
                </h2>
                <div className="text-xs text-emerald-300 mt-0.5">
                  判定帳號：{profile.title ? `${profile.title} ` : ''}
                  {profile.display_name || profile.email}（{profile.email}）
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeathTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-300">遺體停放／陣亡地點 *</label>
                  <button
                    type="button"
                    disabled={locatingDeathGps}
                    onClick={() =>
                      grabGpsTo(
                        (lat, lng) => {
                          setDeathLat(lat);
                          setDeathLng(lng);
                        },
                        setLocatingDeathGps
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-sky-300 font-semibold"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    {locatingDeathGps ? '定位中...' : '抓取目前手機 GPS'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={deathLoc}
                  onChange={(e) => setDeathLoc(e.target.value)}
                  placeholder="例：聯兵一營野戰救護站遺體暫置區"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">緯度 (Lat)</label>
                  <input
                    type="text"
                    value={deathLat}
                    onChange={(e) => setDeathLat(e.target.value)}
                    placeholder="24.898650"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">經度 (Lng)</label>
                  <input
                    type="text"
                    value={deathLng}
                    onChange={(e) => setDeathLng(e.target.value)}
                    placeholder="121.051820"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">MGRS（ATAK）</label>
                  <input
                    type="text"
                    value={deathMgrs}
                    onChange={(e) => setDeathMgrs(e.target.value)}
                    placeholder="51RUQ 03231 54500"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
              </div>

              {/* 遺體存證拍照／上傳（選填） */}
              <div className="bg-rose-950/25 border border-rose-500/35 rounded-xl p-3 space-y-2">
                <div className="font-semibold text-rose-200 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-rose-400" />
                  遺體存證拍照／上傳（選填，同步至軍墓點交表）
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    即時拍照
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => {
                        void handleDeathPhotoFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-sky-400" />
                    相簿上傳
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        void handleDeathPhotoFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={deathPhotoRef}
                    onChange={(e) => setDeathPhotoRef(e.target.value)}
                    placeholder="照片編號"
                    className="flex-1 min-w-[120px] rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                {deathPhotoDataUrl && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={deathPhotoDataUrl}
                      alt="預覽"
                      className="w-24 h-16 object-cover rounded-lg border border-rose-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setDeathPhotoDataUrl(null);
                        setDeathPhotoRef('');
                      }}
                      className="text-rose-300 underline"
                    >
                      移除照片
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">醫療死亡判定備註</label>
                <textarea
                  rows={2}
                  value={deathNotes}
                  onChange={(e) => setDeathNotes(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="sticky bottom-0 bg-slate-900 px-5 py-3.5 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busyId === deathTarget.id}
                onClick={() => setDeathTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={busyId === deathTarget.id}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {busyId === deathTarget.id ? '同步中...' : '確認宣告死亡並登載遺體位置'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 存證照片放大燈箱 */}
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
