import { useEffect, useMemo, useRef, useState } from 'react';

export interface DualWatermarkProps {
  zoneLabel: string;
  account: string;
  displayName: string;
  unitLabel: string;
  sessionId: string;
}

const ZW_ZERO = '\u200B';
const ZW_ONE = '\u200C';
const ZW_MARK = '\u200D';

export function embedZeroWidthTag(visibleText: string, forensicTag: string): string {
  const bytes = new TextEncoder().encode(forensicTag);
  let bits = '';
  for (const b of bytes) {
    bits += b.toString(2).padStart(8, '0');
  }
  const encoded = bits
    .split('')
    .map((bit) => (bit === '1' ? ZW_ONE : ZW_ZERO))
    .join('');
  return `${visibleText}${ZW_MARK}${encoded}${ZW_MARK}`;
}

export function extractZeroWidthTag(copiedText: string): string | null {
  const matches = copiedText.match(/\u200D[\u200B\u200C]{8,}\u200D/g);
  if (!matches) return null;
  for (const m of matches) {
    const raw = m.slice(1, -1);
    let bits = '';
    for (const ch of raw) {
      if (ch === ZW_ZERO) bits += '0';
      else if (ch === ZW_ONE) bits += '1';
    }
    if (bits.length < 8 || bits.length % 8 !== 0) continue;
    const bytes = new Uint8Array(bits.length / 8);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
    }
    try {
      const decoded = new TextDecoder().decode(bytes);
      if (decoded.trim()) return decoded;
    } catch {
      // try next match
    }
  }
  return null;
}

function simpleHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 = Math.imul(h2 ^ c, 2654435761);
  }
  return (
    ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'))
      .toUpperCase()
      .slice(0, 12)
  );
}

/** 第一層：可視斜向淡浮水印 PNG Data URL */
function buildVisibleWatermarkTile(line1: string, line2: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(180, 110);
  ctx.rotate((-24 * Math.PI) / 180);
  ctx.textAlign = 'center';
  ctx.font = '700 13px "Microsoft JhengHei", sans-serif';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.11)';
  ctx.fillText(line1, 0, -6);
  ctx.font = '600 11px Consolas, monospace';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.095)';
  ctx.fillText(line2, 0, 14);
  ctx.restore();
  return canvas.toDataURL('image/png');
}

/**
 * 第二層：不可視 AI／保防鑑識微點陣浮水印
 * 以極低對比度（alpha ~0.018）重複刻錄 AI-WM 簽章碼、帳號與時間，並搭配 12x4 微點陣位元圖騰；
 * 肉眼幾乎不可見，將外流截圖匯入「保防浮水印鑑識工具」增強對比度即可還原追查。
 */
function buildInvisibleForensicTile(forensicCode: string, compactLabel: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(120, 70);
  ctx.rotate((18 * Math.PI) / 180);
  ctx.textAlign = 'center';
  ctx.font = '700 12px Consolas, monospace';
  ctx.fillStyle = 'rgba(56, 255, 210, 0.018)';
  ctx.fillText(`AI-WM:${forensicCode}`, 0, -4);
  ctx.font = '600 10px Consolas, monospace';
  ctx.fillText(compactLabel, 0, 12);
  ctx.restore();

  const bits = forensicCode
    .split('')
    .map((ch) => parseInt(ch, 16).toString(2).padStart(4, '0'))
    .join('');
  ctx.fillStyle = 'rgba(255, 255, 120, 0.022)';
  ctx.fillRect(8, 8, 4, 4);
  ctx.fillRect(228, 8, 4, 4);
  ctx.fillRect(8, 128, 4, 4);
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') {
      const col = i % 16;
      const row = Math.floor(i / 16);
      ctx.fillRect(24 + col * 12, 16 + row * 12, 3, 3);
    }
  }

  return canvas.toDataURL('image/png');
}

export function DualWatermarkLayer({
  zoneLabel,
  account,
  displayName,
  unitLabel,
  sessionId,
}: DualWatermarkProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [rebuildTick, setRebuildTick] = useState(0);

  const stamp = useMemo(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }, []);

  const forensicCode = useMemo(
    () => simpleHashHex(`${zoneLabel}|${account}|${sessionId}`),
    [zoneLabel, account, sessionId]
  );

  const tiles = useMemo(() => {
    if (typeof document === 'undefined') return { visible: '', invisible: '' };
    const line1 = `【${zoneLabel}・嚴禁翻拍外流】${displayName} (${account})`;
    const line2 = `${unitLabel} · ${stamp} · SID:${sessionId.slice(0, 8)}`;
    const visible = buildVisibleWatermarkTile(line1, line2);
    const invisible = buildInvisibleForensicTile(
      forensicCode,
      `${account}|${sessionId.slice(0, 8)}|${stamp}`
    );
    return { visible, invisible };
  }, [zoneLabel, account, displayName, unitLabel, stamp, sessionId, forensicCode]);

  // 全站複製事件攔截：複製任意頁面文字時自動嵌入不可見零寬字元隱寫追蹤標記（跳過加密同步碼輸入框以免破壞密文）
  useEffect(() => {
    const handleCopy = (e: ClipboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      const selected = window.getSelection()?.toString() ?? '';
      if (!selected.trim()) return;
      if (
        selected.trim().startsWith('S1SYNC:') ||
        selected.trim().startsWith('S1ID:') ||
        (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA'))
      ) {
        return;
      }
      if (!e.clipboardData) return;
      const forensicTag = `${zoneLabel}|${account}|${displayName}|SID:${sessionId.slice(0, 8)}|${stamp}`;
      e.clipboardData.setData('text/plain', embedZeroWidthTag(selected, forensicTag));
      e.preventDefault();
    };
    document.addEventListener('copy', handleCopy);
    return () => document.removeEventListener('copy', handleCopy);
  }, [zoneLabel, account, displayName, sessionId, stamp]);

  // MutationObserver 防 F12 刪除或隱藏浮水印保護
  useEffect(() => {
    const target = hostRef.current;
    if (!target || typeof MutationObserver === 'undefined') return;
    const parent = target.parentElement;
    if (!parent) return;

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          for (const removed of Array.from(m.removedNodes)) {
            if (removed === target) {
              setRebuildTick((t) => t + 1);
              return;
            }
          }
        } else if (m.type === 'attributes' && m.target === target) {
          const el = target as HTMLElement;
          if (
            el.style.display === 'none' ||
            el.style.visibility === 'hidden' ||
            Number(el.style.opacity || '1') < 0.9
          ) {
            el.style.display = 'block';
            el.style.visibility = 'visible';
            el.style.opacity = '1';
          }
        }
      }
    });

    observer.observe(parent, { childList: true });
    observer.observe(target, { attributes: true, attributeFilter: ['style', 'class'] });
    return () => observer.disconnect();
  }, [rebuildTick]);

  return (
    <div
      key={rebuildTick}
      ref={hostRef}
      data-wm-forensic={forensicCode}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9990,
        pointerEvents: 'none',
        userSelect: 'none',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: tiles.visible ? `url(${tiles.visible})` : undefined,
          backgroundRepeat: 'repeat',
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: tiles.invisible ? `url(${tiles.invisible})` : undefined,
          backgroundRepeat: 'repeat',
          mixBlendMode: 'screen',
        }}
      />
    </div>
  );
}

/** 保防浮水印鑑識還原面板 */
export function WatermarkInspectorPanel() {
  const [enhancedUrl, setEnhancedUrl] = useState<string | null>(null);
  const [imgInfo, setImgInfo] = useState('');
  const [gain, setGain] = useState(28);
  const [rawImage, setRawImage] = useState<HTMLImageElement | null>(null);
  const [pasteInput, setPasteInput] = useState('');
  const [decodedZw, setDecodedZw] = useState<string | null>(null);

  function renderEnhanced(img: HTMLImageElement, factor: number) {
    const canvas = document.createElement('canvas');
    const maxW = 1200;
    const scale = Math.min(1, maxW / img.width);
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const diffG = Math.max(0, g - r) * factor;
      const diffB = Math.max(0, b - r) * factor;
      const boost = ((r + g + b) / 3) * 0.25;
      d[i] = Math.min(255, boost + diffG * 0.8);
      d[i + 1] = Math.min(255, boost + diffG * 1.4);
      d[i + 2] = Math.min(255, boost + diffB * 1.2);
      d[i + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
    setEnhancedUrl(canvas.toDataURL('image/png'));
  }

  function handleFileChange(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setRawImage(img);
        setImgInfo(`${file.name} (${img.width}×${img.height} px)`);
        renderEnhanced(img, gain);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-white">
            1. 外流截圖不可視浮水印增強還原（AI-WM 鑑識）
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            上傳疑似外流截圖，透過通道差分與高增益放大，將肉眼不可見之 <code className="text-sky-300">AI-WM:簽章碼</code>、帳號與時間戳顯影還原。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer">
            選擇疑似外流截圖 (.png / .jpg)
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            />
          </label>
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span>訊號增益：{gain}x</span>
            <input
              type="range"
              min={8}
              max={60}
              value={gain}
              onChange={(e) => {
                const v = Number(e.target.value);
                setGain(v);
                if (rawImage) renderEnhanced(rawImage, v);
              }}
              className="w-32 accent-sky-500"
            />
          </div>
          {imgInfo && <span className="text-xs text-emerald-300 font-mono">{imgInfo}</span>}
        </div>

        {enhancedUrl && (
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-2.5">
            <div className="text-[11px] text-amber-300 mb-1.5 font-semibold">
              顯影結果（背景斜向呈現 AI-WM 簽章碼與帳號時間）：
            </div>
            <img
              src={enhancedUrl}
              alt="浮水印鑑識顯影結果"
              className="w-full max-h-[380px] object-contain rounded-lg"
            />
          </div>
        )}
      </div>

      <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-2.5">
        <div>
          <h3 className="text-sm font-bold text-white">2. 複製文字「零寬字元隱寫」追蹤解碼</h3>
          <p className="text-xs text-slate-400 mt-1">
            貼上疑似遭複製外傳之文字，自動解碼其中嵌入的操作者隱寫標記。
          </p>
        </div>
        <textarea
          rows={3}
          value={pasteInput}
          onChange={(e) => {
            const v = e.target.value;
            setPasteInput(v);
            setDecodedZw(extractZeroWidthTag(v));
          }}
          placeholder="在此貼上疑似外流文字..."
          className="w-full rounded-xl bg-slate-900 border border-slate-700 p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
        />
        {pasteInput && (
          <div
            className={`px-3 py-2 rounded-xl border text-xs font-mono ${
              decodedZw
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            {decodedZw ? `✅ 成功還原隱寫追蹤標記：${decodedZw}` : '未偵測到零寬隱寫標記。'}
          </div>
        )}
      </div>
    </div>
  );
}
