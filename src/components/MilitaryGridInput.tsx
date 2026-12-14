import { useMemo, useState } from 'react';
import { Compass, Copy, Check, ArrowRightLeft } from 'lucide-react';
import {
  latLngToMilitaryGrid,
  parseMilitaryGridToLatLng,
  TAIWAN_GRID_SQUARES,
} from '../lib/mgrs';

interface MilitaryGridInputProps {
  /** 目前的 MGRS / 方格字串 */
  mgrs: string;
  /** 目前的緯度（字串或數字） */
  lat?: string | number | null;
  /** 目前的經度（字串或數字） */
  lng?: string | number | null;
  /** 當 MGRS 文字或自動換算更新時回呼 */
  onChangeMgrs: (nextMgrs: string) => void;
  /** 當由方格座標反推出經緯度時回呼（可選，若模組有經緯度欄位則同步更新） */
  onResolvedLatLng?: (lat: number, lng: number, fullMgrs: string) => void;
  /** 標題（預設：軍用方格座標） */
  label?: string;
}

/**
 * 純離線軍用方格座標輸入與換算元件
 * 支援 1:50,000（UTM 6 碼 100m）、1:25,000（8 碼 10m）、10 碼（1m）與完整 MGRS ↔ WGS84 經緯度雙向轉換
 */
export function MilitaryGridInput({
  mgrs,
  lat,
  lng,
  onChangeMgrs,
  onResolvedLatLng,
  label = '軍用方格座標（支援 UTM 6 碼／1:25,000 8 碼／完整 MGRS）',
}: MilitaryGridInputProps) {
  const [defaultSquare, setDefaultSquare] = useState('51RUQ');
  const [parseMsg, setParseMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const numericLat =
    lat === null || lat === undefined || String(lat).trim() === '' ? null : Number(lat);
  const numericLng =
    lng === null || lng === undefined || String(lng).trim() === '' ? null : Number(lng);

  // 由目前經緯度即時反算三種精度（6 碼 / 8 碼 / 10 碼）
  const derivedFromLatLng = useMemo(() => {
    if (
      numericLat !== null &&
      numericLng !== null &&
      Number.isFinite(numericLat) &&
      Number.isFinite(numericLng)
    ) {
      return latLngToMilitaryGrid(numericLat, numericLng);
    }
    return null;
  }, [numericLat, numericLng]);

  // 若尚無經緯度，也可直接由已輸入的 MGRS 推算顯示 6/8/10 碼
  const derivedFromMgrs = useMemo(() => {
    if (!mgrs.trim()) return null;
    const parsed = parseMilitaryGridToLatLng(mgrs, defaultSquare);
    return parsed ? parsed.grid : null;
  }, [mgrs, defaultSquare]);

  const activeGrid = derivedFromMgrs ?? derivedFromLatLng;

  function handleConvertGridToLatLng() {
    const parsed = parseMilitaryGridToLatLng(mgrs, defaultSquare);
    if (!parsed) {
      setParseMsg({
        ok: false,
        text: '無法解析方格座標，請輸入 6 碼（如 032545）、8 碼（如 03235450）、10 碼或完整 MGRS（如 51RUQ 03231 54500）',
      });
      return;
    }
    const normalized =
      parsed.digits === 6
        ? parsed.grid.full6
        : parsed.digits === 8
          ? parsed.grid.full8
          : parsed.grid.full10;
    onChangeMgrs(normalized);
    onResolvedLatLng?.(parsed.lat, parsed.lng, normalized);
    setParseMsg({
      ok: true,
      text: `已換算為 WGS84 (${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)})｜火力支援 6 碼：${parsed.grid.grid6}｜1:25,000 8 碼：${parsed.grid.grid8}`,
    });
  }

  function handleApplyFromLatLng() {
    if (!derivedFromLatLng) return;
    onChangeMgrs(derivedFromLatLng.full10);
    setParseMsg({
      ok: true,
      text: `已由經緯度帶入完整 MGRS：${derivedFromLatLng.full10}`,
    });
  }

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // 忽略純內網無 clipboard 權限情境
    }
  }

  return (
    <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="font-semibold text-sky-300 flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 shrink-0" />
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400">預設 100km 方格：</span>
          <select
            value={defaultSquare}
            onChange={(e) => setDefaultSquare(e.target.value)}
            style={{ colorScheme: 'dark' }}
            className="rounded-lg bg-slate-900 border border-slate-700 px-2 py-0.5 text-[11px] text-white font-mono"
          >
            {TAIWAN_GRID_SQUARES.map((sq) => (
              <option key={sq.code} value={sq.code} className="bg-slate-900 text-white">
                {sq.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={mgrs}
          onChange={(e) => {
            onChangeMgrs(e.target.value);
            setParseMsg(null);
          }}
          placeholder="例：032545（6碼）/ 03235450（8碼）/ 51RUQ 03231 54500"
          className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white font-mono focus:outline-none focus:border-sky-500"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleConvertGridToLatLng}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600 border border-sky-500/40 text-sky-200 hover:text-white font-semibold transition whitespace-nowrap"
            title="將輸入的 6/8/10 碼方格座標離線換算為 WGS84 經緯度"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            方格→經緯度
          </button>
          {derivedFromLatLng && (
            <button
              type="button"
              onClick={handleApplyFromLatLng}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-200 hover:text-white font-semibold transition whitespace-nowrap"
              title="依目前經緯度自動填入完整 MGRS 方格"
            >
              經緯度→方格
            </button>
          )}
        </div>
      </div>

      {activeGrid && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => void copyText('g6', activeGrid.grid6)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/35 font-mono"
            title="點選複製火力支援 UTM 6 碼（100m）"
          >
            火力支援 6 碼：{activeGrid.grid6}
            {copiedKey === 'g6' ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3 opacity-70" />}
          </button>
          <button
            type="button"
            onClick={() => void copyText('g8', activeGrid.grid8)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-500/35 font-mono"
            title="點選複製 1:25,000 軍圖精準 8 碼（10m）"
          >
            1:25k 8 碼：{activeGrid.grid8}
            {copiedKey === 'g8' ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3 opacity-70" />}
          </button>
          <button
            type="button"
            onClick={() => void copyText('g10', activeGrid.full10)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-mono"
            title="點選複製完整 10 碼 MGRS（1m）"
          >
            完整 MGRS：{activeGrid.full10}
            {copiedKey === 'g10' ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3 opacity-70" />}
          </button>
        </div>
      )}

      {parseMsg && (
        <div
          className={`text-[11px] px-2.5 py-1 rounded-lg border ${
            parseMsg.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
          }`}
        >
          {parseMsg.text}
        </div>
      )}
    </div>
  );
}
