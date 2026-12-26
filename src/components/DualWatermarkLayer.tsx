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

const TILE_W = 256;
const TILE_H = 128;
const CELL = 8;
const COLS = TILE_W / CELL; // 32
const ROWS = TILE_H / CELL; // 16
const SYNC_BITS = '10110100110010101010011001011001';

export function embedZeroWidthTag(visibleText: string, forensicTag: string): string {
  const bytes = new TextEncoder().encode(forensicTag);
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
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
      // ignore
    }
  }
  return null;
}

function crc16Ccitt(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let b = 0; b < 8; b++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function encodeForensicPayloadBits(payloadText: string): string {
  const rawBytes = new TextEncoder().encode(payloadText).slice(0, 44);
  const frame = new Uint8Array(1 + rawBytes.length + 2);
  frame[0] = rawBytes.length;
  frame.set(rawBytes, 1);
  const crc = crc16Ccitt(frame.slice(0, 1 + rawBytes.length));
  frame[1 + rawBytes.length] = (crc >> 8) & 0xff;
  frame[2 + rawBytes.length] = crc & 0xff;

  let bits = SYNC_BITS;
  for (const b of frame) bits += b.toString(2).padStart(8, '0');
  return bits;
}

function decodeBitsToPayload(bits: string): string | null {
  if (bits.length < 32 + 24) return null;
  const dataBits = bits.slice(32);
  const len = parseInt(dataBits.slice(0, 8), 2);
  if (!Number.isFinite(len) || len < 4 || len > 44) return null;
  const needBits = (1 + len + 2) * 8;
  if (dataBits.length < needBits) return null;

  const bytes = new Uint8Array(1 + len + 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(dataBits.slice(i * 8, i * 8 + 8), 2);
  }
  const expectedCrc = (bytes[1 + len] << 8) | bytes[2 + len];
  const actualCrc = crc16Ccitt(bytes.slice(0, 1 + len));
  if (expectedCrc !== actualCrc) return null;
  try {
    return new TextDecoder().decode(bytes.slice(1, 1 + len));
  } catch {
    return null;
  }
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

/** 第一層：極致清爽不干擾閱讀之可視淡浮水印 */
function buildVisibleWatermarkTile(line1: string, line2: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 260;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(220, 130);
  ctx.rotate((-24 * Math.PI) / 180);
  ctx.textAlign = 'center';
  ctx.font = '600 12px "Microsoft JhengHei", sans-serif';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.058)';
  ctx.fillText(line1, 0, -5);
  ctx.font = '500 10px Consolas, monospace';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.048)';
  ctx.fillText(line2, 0, 12);
  ctx.restore();
  return canvas.toDataURL('image/png');
}

/**
 * 第二層：真正肉眼無感（alpha 0.012，僅抬升 ~2-3 色階）之不可視結構化微點陣浮水印 (256x128)
 * 由於每格以 8x8=64 像素取均值解碼，信噪比提升 8 倍，肉眼在 OLED 螢幕上亦幾乎不可察覺，但仍可自動解碼。
 */
function buildInvisibleForensicTile(compactPayload: string, forensicCode: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_W;
  canvas.height = TILE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, TILE_W, TILE_H);

  const bits = encodeForensicPayloadBits(compactPayload);
  ctx.fillStyle = 'rgba(0, 255, 185, 0.013)';
  for (let i = 0; i < bits.length && i < COLS * (ROWS - 2); i++) {
    if (bits[i] === '1') {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      ctx.fillRect(col * CELL + 1, row * CELL + 1, CELL - 2, CELL - 2);
    }
  }

  ctx.font = '600 9px Consolas, monospace';
  ctx.fillStyle = 'rgba(56, 255, 210, 0.011)';
  ctx.fillText(`AI-WM:${forensicCode} ${compactPayload}`, 8, TILE_H - 4);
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

  const { stamp, compactStamp } = useMemo(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      stamp: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
      compactStamp: `${String(now.getFullYear()).slice(2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}`,
    };
  }, []);

  const forensicCode = useMemo(
    () => simpleHashHex(`${zoneLabel}|${account}|${sessionId}`),
    [zoneLabel, account, sessionId]
  );

  const compactPayload = useMemo(() => {
    const zCode = zoneLabel.includes('冷鏈') ? 'DRV' : zoneLabel.includes('檢傷') ? 'MED' : 'S1';
    const shortAcc = account.replace(/@.*/, '').slice(0, 16);
    const sid = sessionId.slice(0, 6).toUpperCase();
    return `${zCode}|${shortAcc}|${sid}|${compactStamp}`;
  }, [zoneLabel, account, sessionId, compactStamp]);

  const tiles = useMemo(() => {
    if (typeof document === 'undefined') return { visible: '', invisible: '' };
    const line1 = `【${zoneLabel}・嚴禁翻拍外流】${displayName} (${account})`;
    const line2 = `${unitLabel} · ${stamp} · SID:${sessionId.slice(0, 8)}`;
    return {
      visible: buildVisibleWatermarkTile(line1, line2),
      invisible: buildInvisibleForensicTile(compactPayload, forensicCode),
    };
  }, [zoneLabel, account, displayName, unitLabel, stamp, sessionId, forensicCode, compactPayload]);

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
        }}
      />
    </div>
  );
}

interface ForensicReport {
  decodedPayload: string | null;
  detectedDpr: number;
  parsedIdentity: {
    zone: string;
    account: string;
    sessionId: string;
    timestamp: string;
  } | null;
  totalTiles: number;
  validTiles: number;
  tamperedTiles: { x: number; y: number; w: number; h: number }[];
  integrityPct: number;
  softwareTraces: string[];
  fileFormatNote: string;
  verdict: 'intact' | 'compressed_or_cropped' | 'tampered' | 'unrecognized';
  verdictTitle: string;
  verdictDetail: string;
}

/** 僅比對明確修圖軟體「製作工具宣告」，避免誤報 iOS 原生截圖的 ICC/XMP 色彩描述檔 */
const EDITING_SOFTWARE_PATTERNS: { name: string; re: RegExp }[] = [
  { name: 'Adobe Photoshop', re: /(CreatorTool|Software)[^<\n]{0,20}Adobe Photoshop/i },
  { name: 'GIMP', re: /Created with GIMP|GIMP\s+\d/i },
  { name: 'Canva', re: /Canva\s*\(|Created with Canva/i },
  { name: 'Photopea', re: /Photopea/i },
  { name: 'Snapseed', re: /Snapseed/i },
  { name: 'Meitu 美圖', re: /Meitu|MTXX/i },
  { name: 'PicsArt', re: /PicsArt/i },
  { name: 'Affinity Photo', re: /Affinity Photo/i },
];

function parseCompactIdentity(payload: string) {
  const parts = payload.split('|');
  if (parts.length < 4) return null;
  const [zCode, account, sessionId, ts] = parts;
  const zoneMap: Record<string, string> = {
    MIL: '軍網內網機敏版',
    CIV: '民網去識別化協作版',
    DRV: '民間冷鏈隔離視圖',
    MED: '野戰檢傷機敏',
    S1: '勤務支援管理系統',
  };
  const formattedTime =
    ts.length === 10
      ? `20${ts.slice(0, 2)}-${ts.slice(2, 4)}-${ts.slice(4, 6)} ${ts.slice(6, 8)}:${ts.slice(8, 10)}`
      : ts;
  return {
    zone: zoneMap[zCode] || zCode,
    account,
    sessionId,
    timestamp: formattedTime,
  };
}

function tryDecodeAtDpr(img: HTMLImageElement, dpr: number) {
  const w = Math.round(img.naturalWidth / dpr);
  const h = Math.round(img.naturalHeight / dpr);
  if (w < TILE_W || h < TILE_H) return null;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const sigMap = new Float32Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    sigMap[p] = (data[i + 1] - data[i]) * 0.65 + (data[i + 2] - data[i]) * 0.35;
  }

  function avgCellSignal(x0: number, y0: number): number {
    let sum = 0;
    let cnt = 0;
    const xEnd = Math.min(w, x0 + CELL - 1);
    const yEnd = Math.min(h, y0 + CELL - 1);
    for (let y = y0 + 1; y < yEnd; y++) {
      const rowOff = y * w;
      for (let x = x0 + 1; x < xEnd; x++) {
        sum += sigMap[rowOff + x];
        cnt++;
      }
    }
    return cnt > 0 ? sum / cnt : 0;
  }

  // 抗手機頂部網址列與任意裁切：先以 4px 粗掃描再 1px 精調鎖定 (ox, oy)
  let bestOx = 0;
  let bestOy = 0;
  let bestScore = -1e9;
  const maxOx = Math.min(TILE_W, w - TILE_W + 1);
  const maxOy = Math.min(TILE_H, h - TILE_H + 1);
  // 跳過手機最上方 15% 可能的瀏覽器網址列取樣
  const sampleBaseY = h > TILE_H * 3 ? Math.floor((h * 0.2) / TILE_H) * TILE_H : 0;

  for (let oy = 0; oy < maxOy; oy += 4) {
    for (let ox = 0; ox < maxOx; ox += 4) {
      let sum1 = 0, cnt1 = 0, sum0 = 0, cnt0 = 0;
      const tilesX = Math.min(3, Math.floor((w - ox) / TILE_W));
      const tilesY = Math.min(3, Math.floor((h - sampleBaseY - oy) / TILE_H));
      for (let ty = 0; ty < Math.max(1, tilesY); ty++) {
        const by = sampleBaseY + oy + ty * TILE_H;
        if (by + TILE_H > h) continue;
        for (let tx = 0; tx < Math.max(1, tilesX); tx++) {
          const bx = ox + tx * TILE_W;
          if (bx + TILE_W > w) continue;
          for (let c = 0; c < COLS; c++) {
            const val = avgCellSignal(bx + c * CELL, by);
            if (SYNC_BITS[c] === '1') { sum1 += val; cnt1++; }
            else { sum0 += val; cnt0++; }
          }
        }
      }
      const diff = (cnt1 ? sum1 / cnt1 : 0) - (cnt0 ? sum0 / cnt0 : 0);
      if (diff > bestScore) {
        bestScore = diff;
        bestOx = ox;
        bestOy = oy;
      }
    }
  }

  // 1px 精調微對齊（處理手機瀏覽器網址列高度非 4 倍數的偏移！）
  const coarseOx = bestOx;
  const coarseOy = bestOy;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const ox = (coarseOx + dx + TILE_W) % TILE_W;
      const oy = (coarseOy + dy + TILE_H) % TILE_H;
      if (ox + TILE_W > w || sampleBaseY + oy + TILE_H > h) continue;
      let sum1 = 0, cnt1 = 0, sum0 = 0, cnt0 = 0;
      const by = sampleBaseY + oy;
      const bx = ox;
      for (let c = 0; c < COLS; c++) {
        const val = avgCellSignal(bx + c * CELL, by);
        if (SYNC_BITS[c] === '1') { sum1 += val; cnt1++; }
        else { sum0 += val; cnt0++; }
      }
      const diff = (cnt1 ? sum1 / cnt1 : 0) - (cnt0 ? sum0 / cnt0 : 0);
      if (diff > bestScore) {
        bestScore = diff;
        bestOx = ox;
        bestOy = oy;
      }
    }
  }

  const payloadVotes = new Map<string, number>();
  const tileResults: { bx: number; by: number; valid: boolean }[] = [];

  for (let by = bestOy; by + TILE_H <= h; by += TILE_H) {
    for (let bx = bestOx; bx + TILE_W <= w; bx += TILE_W) {
      let s1 = 0, c1 = 0, s0 = 0, c0 = 0;
      for (let c = 0; c < COLS; c++) {
        const v = avgCellSignal(bx + c * CELL, by);
        if (SYNC_BITS[c] === '1') { s1 += v; c1++; }
        else { s0 += v; c0++; }
      }
      const m1 = c1 ? s1 / c1 : 0;
      const m0 = c0 ? s0 / c0 : 0;
      const thresh = (m1 + m0) / 2;

      if (m1 - m0 < 0.35) {
        tileResults.push({ bx, by, valid: false });
        continue;
      }

      let bits = '';
      for (let r = 0; r < ROWS - 2; r++) {
        for (let c = 0; c < COLS; c++) {
          bits += avgCellSignal(bx + c * CELL, by + r * CELL) >= thresh ? '1' : '0';
        }
      }
      const decoded = decodeBitsToPayload(bits);
      if (decoded) {
        payloadVotes.set(decoded, (payloadVotes.get(decoded) ?? 0) + 1);
        tileResults.push({ bx, by, valid: true });
      } else {
        tileResults.push({ bx, by, valid: false });
      }
    }
  }

  let winningPayload: string | null = null;
  let maxVotes = 0;
  for (const [k, v] of payloadVotes.entries()) {
    if (v > maxVotes) { maxVotes = v; winningPayload = k; }
  }

  // 排除手機頂部／底部系統瀏覽器工具列：僅在「有效網頁邊界（首個有效列 ~ 末個有效列）」內計算變造區塊
  const validRows = tileResults.filter((t) => t.valid).map((t) => t.by);
  const minValidY = validRows.length ? Math.min(...validRows) : 0;
  const maxValidY = validRows.length ? Math.max(...validRows) : h;

  const activeTiles = validRows.length
    ? tileResults.filter((t) => t.by >= minValidY && t.by <= maxValidY)
    : tileResults;

  const validTiles = activeTiles.filter((t) => t.valid).length;
  const tamperedTiles = activeTiles
    .filter((t) => !t.valid)
    .map((t) => ({ x: t.bx * dpr, y: t.by * dpr, w: TILE_W * dpr, h: TILE_H * dpr }));

  return {
    dpr,
    score: bestScore,
    winningPayload,
    validTiles,
    totalTiles: activeTiles.length,
    tamperedTiles,
  };
}

function analyzeScreenshotForensics(
  img: HTMLImageElement,
  rawBuffer: ArrayBuffer,
  fileName: string,
  gainFactor: number
): { report: ForensicReport; enhancedUrl: string } {
  const headerBytes = new Uint8Array(rawBuffer.slice(0, Math.min(rawBuffer.byteLength, 65536)));
  let asciiHeader = '';
  for (let i = 0; i < headerBytes.length; i++) {
    const b = headerBytes[i];
    asciiHeader += b >= 32 && b <= 126 ? String.fromCharCode(b) : ' ';
  }
  const softwareTraces = EDITING_SOFTWARE_PATTERNS.filter((p) => p.re.test(asciiHeader)).map(
    (p) => p.name
  );
  const isJpeg =
    fileName.toLowerCase().endsWith('.jpg') ||
    fileName.toLowerCase().endsWith('.jpeg') ||
    (headerBytes[0] === 0xff && headerBytes[1] === 0xd8);
  const fileFormatNote = isJpeg
    ? 'JPEG 有損壓縮格式（可能經通訊軟體轉傳或重存）'
    : 'PNG 無損截圖格式';

  // 自動偵測 Retina 縮放倍率（支援 iPhone 3x、Mac/iPad 2x、桌機 1x / 1.25x / 1.5x）
  const dprCandidates = [3, 2, 1, 1.5, 1.25];
  let bestResult: ReturnType<typeof tryDecodeAtDpr> = null;
  for (const dpr of dprCandidates) {
    const res = tryDecodeAtDpr(img, dpr);
    if (!res) continue;
    if (
      !bestResult ||
      (res.winningPayload && !bestResult.winningPayload) ||
      (Boolean(res.winningPayload) === Boolean(bestResult.winningPayload) &&
        (res.validTiles > bestResult.validTiles ||
          (res.validTiles === bestResult.validTiles && res.score > bestResult.score)))
    ) {
      bestResult = res;
    }
    if (res.winningPayload && res.validTiles >= 3) break;
  }

  const winningPayload = bestResult?.winningPayload ?? null;
  const totalTiles = bestResult?.totalTiles ?? 0;
  const validTiles = bestResult?.validTiles ?? 0;
  const tamperedTiles = bestResult?.tamperedTiles ?? [];
  const detectedDpr = bestResult?.dpr ?? 1;
  const integrityPct = totalTiles > 0 ? Math.round((validTiles / totalTiles) * 100) : 0;

  // 產生增強顯影圖 + 疊繪疑似變造紅框
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const outCanvas = document.createElement('canvas');
  const scale = Math.min(1, 1200 / w);
  outCanvas.width = Math.round(w * scale);
  outCanvas.height = Math.round(h * scale);
  const octx = outCanvas.getContext('2d')!;
  octx.drawImage(img, 0, 0, outCanvas.width, outCanvas.height);
  const oData = octx.getImageData(0, 0, outCanvas.width, outCanvas.height);
  const d = oData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const diffG = Math.max(0, g - r) * gainFactor;
    const diffB = Math.max(0, b - r) * gainFactor;
    const boost = ((r + g + b) / 3) * 0.25;
    d[i] = Math.min(255, boost + diffG * 0.6);
    d[i + 1] = Math.min(255, boost + diffG * 1.45);
    d[i + 2] = Math.min(255, boost + diffB * 1.25);
    d[i + 3] = 255;
  }
  octx.putImageData(oData, 0, 0);

  if (winningPayload && tamperedTiles.length > 0 && integrityPct < 85) {
    octx.strokeStyle = 'rgba(244, 63, 94, 0.92)';
    octx.fillStyle = 'rgba(244, 63, 94, 0.18)';
    octx.lineWidth = 2;
    for (const t of tamperedTiles) {
      const rx = Math.round(t.x * scale);
      const ry = Math.round(t.y * scale);
      const rw = Math.round(t.w * scale);
      const rh = Math.round(t.h * scale);
      octx.fillRect(rx, ry, rw, rh);
      octx.strokeRect(rx, ry, rw, rh);
    }
  }

  let verdict: ForensicReport['verdict'] = 'unrecognized';
  let verdictTitle = '未偵測到本系統隱寫結構碼';
  let verdictDetail =
    '此圖可能非本系統截圖、經過過度縮放／翻拍，或整張圖片浮水印遭徹底破壞。請檢視下方增強顯影圖輔以人工判讀。';

  if (winningPayload) {
    if (softwareTraces.length > 0) {
      verdict = 'tampered';
      verdictTitle = `⚠ 高度疑似遭修圖軟體變造（偵測痕跡：${softwareTraces.join(', ')}）`;
      verdictDetail = `已自動還原外流者身分（偵測倍率 ${detectedDpr}x），但檔案含修圖軟體編輯紀錄，且有 ${tamperedTiles.length}/${totalTiles} 區塊校驗失效（完整率 ${integrityPct}%）。`;
    } else if (integrityPct >= 75) {
      verdict = 'intact';
      verdictTitle = '✔ 原圖完整（未偵測到明顯人為變造）';
      verdictDetail = `已自動鎖定 ${detectedDpr}x 螢幕倍率，網頁內容區 ${validTiles}/${totalTiles} 個隱寫區塊通過 CRC-16 校驗（完整率 ${integrityPct}%），無修圖軟體痕跡，外流來源高度可信。`;
    } else if (integrityPct >= 30) {
      verdict = 'tampered';
      verdictTitle = `⚠ 偵測到局部異常變造／塗抹區域（完整率 ${integrityPct}%）`;
      verdictDetail = `已自動辨識外流來源（${detectedDpr}x），但網頁內容區有 ${tamperedTiles.length}/${totalTiles} 個區塊 CRC-16 失效（顯影圖已標紅框），疑似遭塗抹、馬賽克或改字！`;
    } else {
      verdict = 'compressed_or_cropped';
      verdictTitle = `△ 疑似經過劇烈壓縮或裁切（完整率 ${integrityPct}%）`;
      verdictDetail = `雖經壓縮或裁切，系統仍透過多區塊投票成功還原外流者資訊（${detectedDpr}x）。`;
    }
  } else if (softwareTraces.length > 0) {
    verdict = 'tampered';
    verdictTitle = `⚠ 未通過隱寫校驗且含修圖軟體痕跡（${softwareTraces.join(', ')}）`;
    verdictDetail = '檔案含修圖軟體編輯紀錄且隱寫結構已損毀，高度疑似經變造。';
  }

  return {
    report: {
      decodedPayload: winningPayload,
      detectedDpr,
      parsedIdentity: winningPayload ? parseCompactIdentity(winningPayload) : null,
      totalTiles,
      validTiles,
      tamperedTiles,
      integrityPct,
      softwareTraces,
      fileFormatNote,
      verdict,
      verdictTitle,
      verdictDetail,
    },
    enhancedUrl: outCanvas.toDataURL('image/png'),
  };
}

export function WatermarkInspectorPanel() {
  const [enhancedUrl, setEnhancedUrl] = useState<string | null>(null);
  const [report, setReport] = useState<ForensicReport | null>(null);
  const [imgInfo, setImgInfo] = useState('');
  const [gain, setGain] = useState(32);
  const [cachedInput, setCachedInput] = useState<{
    img: HTMLImageElement;
    buf: ArrayBuffer;
    name: string;
  } | null>(null);
  const [pasteInput, setPasteInput] = useState('');
  const [decodedZw, setDecodedZw] = useState<string | null>(null);

  function runAnalysis(img: HTMLImageElement, buf: ArrayBuffer, name: string, g: number) {
    const res = analyzeScreenshotForensics(img, buf, name, g);
    setReport(res.report);
    setEnhancedUrl(res.enhancedUrl);
  }

  function handleFileChange(file: File | null) {
    if (!file) return;
    const readerBuf = new FileReader();
    readerBuf.onload = () => {
      const buf = readerBuf.result as ArrayBuffer;
      const blobUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(blobUrl);
        setCachedInput({ img, buf, name: file.name });
        setImgInfo(`${file.name} (${img.naturalWidth}×${img.naturalHeight} px)`);
        runAnalysis(img, buf, file.name, gain);
      };
      img.src = blobUrl;
    };
    readerBuf.readAsArrayBuffer(file);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-white">
            1. 外流截圖自動鑑識（自動辨識外流者 ＋ 變造／修圖偵測）
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            上傳疑似外流截圖（支援桌機 1x、平板 2x、iPhone 3x Retina 原圖），系統自動對齊並解碼不可視隱寫點陣、執行 <strong className="text-slate-200">CRC-16 完整性校驗</strong>，直接還原外流帳號與時間，並以紅框標出疑似塗改處。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer">
            上傳疑似外流截圖 (.png / .jpg)
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            />
          </label>
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span>顯影增益：{gain}x</span>
            <input
              type="range"
              min={8}
              max={60}
              value={gain}
              onChange={(e) => {
                const v = Number(e.target.value);
                setGain(v);
                if (cachedInput) runAnalysis(cachedInput.img, cachedInput.buf, cachedInput.name, v);
              }}
              className="w-32 accent-sky-500"
            />
          </div>
          {imgInfo && <span className="text-xs text-emerald-300 font-mono">{imgInfo}</span>}
        </div>

        {report && (
          <div className="space-y-2.5">
            <div
              className={`rounded-xl border p-3.5 space-y-1.5 text-xs ${
                report.verdict === 'intact'
                  ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-100'
                  : report.verdict === 'tampered'
                    ? 'bg-rose-500/15 border-rose-500/50 text-rose-100'
                    : 'bg-amber-500/15 border-amber-500/45 text-amber-100'
              }`}
            >
              <div className="text-sm font-bold">{report.verdictTitle}</div>
              <div className="opacity-90 leading-relaxed">{report.verdictDetail}</div>
              <div className="flex flex-wrap gap-3 pt-1 font-mono text-[11px] opacity-85">
                <span>格式：{report.fileFormatNote}</span>
                <span>· 偵測倍率：{report.detectedDpr}x</span>
                <span>· 區塊校驗：{report.validTiles}/{report.totalTiles} ({report.integrityPct}%)</span>
                <span>· 修圖痕跡：{report.softwareTraces.length ? report.softwareTraces.join(', ') : '未檢出'}</span>
              </div>
            </div>

            {report.parsedIdentity && (
              <div className="rounded-xl bg-slate-900 border border-sky-500/40 p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <div className="text-slate-400">自動辨識外流帳號</div>
                  <div className="text-sm font-bold text-sky-300 font-mono mt-0.5">
                    {report.parsedIdentity.account}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">截圖時間</div>
                  <div className="text-sm font-bold text-white font-mono mt-0.5">
                    {report.parsedIdentity.timestamp}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">來源系統區段</div>
                  <div className="text-sm font-bold text-emerald-300 mt-0.5">
                    {report.parsedIdentity.zone}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Session 簽章</div>
                  <div className="text-sm font-bold text-amber-300 font-mono mt-0.5">
                    SID:{report.parsedIdentity.sessionId}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {enhancedUrl && (
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-2.5">
            <div className="text-[11px] text-amber-300 mb-1.5 font-semibold">
              增強顯影與變造熱區圖（紅框為 CRC-16 校驗失敗之疑似塗改／遮蔽區域）：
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
