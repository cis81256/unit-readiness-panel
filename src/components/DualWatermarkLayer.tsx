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

// 緊湊 192×96 CSS px 區塊（每格 6×6 px = 32×16 格），在窄螢幕手機上也能鋪滿 10+ 塊供疊加抗干擾解碼
const TILE_W = 192;
const TILE_H = 96;
const CELL = 6;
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
  ctx.fillStyle = 'rgba(148, 163, 184, 0.055)';
  ctx.fillText(line1, 0, -5);
  ctx.font = '500 10px Consolas, monospace';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.045)';
  ctx.fillText(line2, 0, 12);
  ctx.restore();
  return canvas.toDataURL('image/png');
}

/**
 * 第二層：肉眼無感（alpha 0.015，僅抬升 ~3 色階）之高通差分微點陣 (192x96)
 * - bit=1 在 6x6 格子的中央 4x4 畫上微弱青色，外圍 1px 留空；
 * - 解碼時計算「格內中心 - 格邊外框」高通差分，完全消除底下彩條／卡片顏色干擾！
 */
function buildInvisibleForensicTile(compactPayload: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_W;
  canvas.height = TILE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, TILE_W, TILE_H);

  const bits = encodeForensicPayloadBits(compactPayload);
  ctx.fillStyle = 'rgba(0, 255, 190, 0.016)';
  for (let i = 0; i < bits.length && i < COLS * ROWS; i++) {
    if (bits[i] === '1') {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      ctx.fillRect(col * CELL + 1, row * CELL + 1, CELL - 2, CELL - 2);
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
    const zCode = zoneLabel.includes('軍網')
      ? 'MIL'
      : zoneLabel.includes('民網')
        ? 'CIV'
        : zoneLabel.includes('冷鏈')
          ? 'DRV'
          : zoneLabel.includes('檢傷')
            ? 'MED'
            : 'S1';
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
      invisible: buildInvisibleForensicTile(compactPayload),
    };
  }, [zoneLabel, account, displayName, unitLabel, stamp, sessionId, compactPayload]);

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

function trimmedMean(vals: number[]): number {
  if (vals.length === 0) return 0;
  if (vals.length <= 2) return vals.reduce((a, b) => a + b, 0) / vals.length;
  const sorted = [...vals].sort((a, b) => a - b);
  const trim = Math.floor(sorted.length * 0.25);
  const slice = sorted.slice(trim, sorted.length - trim);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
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

  // 1) (G - R) 色彩差分通道：白字、灰字、深藍卡片邊框之 G-R 接近 0，只留青色微點陣訊號
  const sig = new Float32Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    sig[p] = data[i + 1] - data[i];
  }

  // 2) O(N) 可分離 7x7 局部均值濾波 + 限幅 [-5, +5] 高通殘差（徹底消滅彩條與亮字干擾）
  const rad = 3;
  const horiz = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      const x0 = Math.max(0, x - rad);
      const x1 = Math.min(w - 1, x + rad);
      for (let kx = x0; kx <= x1; kx++) sum += sig[rowOff + kx];
      horiz[rowOff + x] = sum / (x1 - x0 + 1);
    }
  }
  const hp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - rad);
    const y1 = Math.min(h - 1, y + rad);
    const span = y1 - y0 + 1;
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let ky = y0; ky <= y1; ky++) sum += horiz[ky * w + x];
      const residual = sig[rowOff + x] - sum / span;
      hp[rowOff + x] = Math.max(-5, Math.min(5, residual));
    }
  }

  function cellHighPass(x0: number, y0: number): number {
    let inSum = 0;
    let outSum = 0;
    for (let dy = 0; dy < CELL; dy++) {
      const rowOff = (y0 + dy) * w + x0;
      for (let dx = 0; dx < CELL; dx++) {
        const v = hp[rowOff + dx];
        if (dx >= 1 && dx <= CELL - 2 && dy >= 1 && dy <= CELL - 2) inSum += v;
        else outSum += v;
      }
    }
    return inSum / 16 - outSum / 20;
  }

  // 3) 將限幅高通圖折疊至 192×96 精確鎖定單像素相位 (bestOx, bestOy)
  const folded = new Float32Array(TILE_W * TILE_H);
  const foldedCnt = new Uint16Array(TILE_W * TILE_H);
  const startY = h > TILE_H * 3 ? Math.floor(h * 0.14) : 0;
  const endY = h > TILE_H * 3 ? Math.floor(h * 0.92) : h;

  for (let y = startY; y < endY; y++) {
    const ty = y % TILE_H;
    const rowSrc = y * w;
    const rowDst = ty * TILE_W;
    for (let x = 0; x < w; x++) {
      const tx = x % TILE_W;
      folded[rowDst + tx] += hp[rowSrc + x];
      foldedCnt[rowDst + tx]++;
    }
  }
  for (let i = 0; i < folded.length; i++) {
    if (foldedCnt[i] > 0) folded[i] /= foldedCnt[i];
  }

  function foldedCellHP(fx: number, fy: number): number {
    let inSum = 0;
    let outSum = 0;
    for (let dy = 0; dy < CELL; dy++) {
      const py = (fy + dy) % TILE_H;
      const rowOff = py * TILE_W;
      for (let dx = 0; dx < CELL; dx++) {
        const px = (fx + dx) % TILE_W;
        const v = folded[rowOff + px];
        if (dx >= 1 && dx <= CELL - 2 && dy >= 1 && dy <= CELL - 2) inSum += v;
        else outSum += v;
      }
    }
    return inSum / 16 - outSum / 20;
  }

  // 全週期精確掃描最佳相位 (bestOx, bestOy)（步長 2px 粗掃 + 1px 精調，耗時 < 15ms）
  let bestOx = 0;
  let bestOy = 0;
  let bestScore = -1e9;
  for (let oy = 0; oy < TILE_H; oy += 2) {
    for (let ox = 0; ox < TILE_W; ox += 2) {
      let s1 = 0, c1 = 0, s0 = 0, c0 = 0;
      for (let c = 0; c < COLS; c++) {
        const val = foldedCellHP((ox + c * CELL) % TILE_W, oy);
        if (SYNC_BITS[c] === '1') { s1 += val; c1++; }
        else { s0 += val; c0++; }
      }
      const score = s1 / c1 - s0 / c0;
      if (score > bestScore) {
        bestScore = score;
        bestOx = ox;
        bestOy = oy;
      }
    }
  }
  const cOx = bestOx, cOy = bestOy;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const ox = (cOx + dx + TILE_W) % TILE_W;
      const oy = (cOy + dy + TILE_H) % TILE_H;
      let s1 = 0, c1 = 0, s0 = 0, c0 = 0;
      for (let c = 0; c < COLS; c++) {
        const val = foldedCellHP((ox + c * CELL) % TILE_W, oy);
        if (SYNC_BITS[c] === '1') { s1 += val; c1++; }
        else { s0 += val; c0++; }
      }
      const score = s1 / c1 - s0 / c0;
      if (score > bestScore) {
        bestScore = score;
        bestOx = ox;
        bestOy = oy;
      }
    }
  }

  // 多區塊修剪均值疊加（Trimmed-Mean Stacking）：僅取網頁內容區內完整區塊，避開上下瀏覽器工具列
  const tileCoords: { bx: number; by: number }[] = [];
  for (let by = bestOy; by + TILE_H <= h; by += TILE_H) {
    if (by < startY - 8 || by + TILE_H > endY + 8) continue;
    for (let bx = bestOx; bx + TILE_W <= w; bx += TILE_W) {
      tileCoords.push({ bx, by });
    }
  }
  // 若螢幕過小導致嚴格邊界無完整區塊，放寬邊界再取一次
  if (tileCoords.length === 0) {
    for (let by = bestOy; by + TILE_H <= h; by += TILE_H) {
      if (by + TILE_H < startY || by > endY) continue;
      for (let bx = bestOx; bx + TILE_W <= w; bx += TILE_W) {
        tileCoords.push({ bx, by });
      }
    }
  }
  if (tileCoords.length === 0) return null;

  const totalBits = COLS * ROWS;
  const stackedSignals = new Float32Array(totalBits);
  for (let bitIdx = 0; bitIdx < totalBits; bitIdx++) {
    const col = bitIdx % COLS;
    const row = Math.floor(bitIdx / COLS);
    const samples: number[] = [];
    for (const { bx, by } of tileCoords) {
      samples.push(cellHighPass(bx + col * CELL, by + row * CELL));
    }
    stackedSignals[bitIdx] = trimmedMean(samples);
  }

  const decodeFromSignals = (sigs: Float32Array) => {
    let s1 = 0, n1 = 0, s0 = 0, n0 = 0;
    for (let c = 0; c < COLS; c++) {
      if (SYNC_BITS[c] === '1') { s1 += sigs[c]; n1++; }
      else { s0 += sigs[c]; n0++; }
    }
    const th = (s1 / n1 + s0 / n0) / 2;
    let bStr = '';
    for (let i = 0; i < totalBits; i++) bStr += sigs[i] >= th ? '1' : '0';
    return { payload: decodeBitsToPayload(bStr), thresh: th };
  };

  let { payload: winningPayload, thresh } = decodeFromSignals(stackedSignals);

  // 直式窄螢幕（例如 w=382 < 2*192）右半邊區塊會被裁掉 2px；改由全畫面折疊圖 folded 直接解碼可運用 100% 雙欄像素！
  if (!winningPayload) {
    const foldedSignals = new Float32Array(totalBits);
    for (let bitIdx = 0; bitIdx < totalBits; bitIdx++) {
      const col = bitIdx % COLS;
      const row = Math.floor(bitIdx / COLS);
      foldedSignals[bitIdx] = foldedCellHP(
        (bestOx + col * CELL) % TILE_W,
        (bestOy + row * CELL) % TILE_H
      );
    }
    const foldedRes = decodeFromSignals(foldedSignals);
    if (foldedRes.payload) {
      winningPayload = foldedRes.payload;
      // 區塊校驗門檻仍以單區塊訊號強度為準
      let s1 = 0, n1 = 0, s0 = 0, n0 = 0;
      for (let c = 0; c < COLS; c++) {
        if (SYNC_BITS[c] === '1') { s1 += stackedSignals[c]; n1++; }
        else { s0 += stackedSignals[c]; n0++; }
      }
      thresh = (s1 / n1 + s0 / n0) / 2;
    }
  }
  if (!winningPayload) {
    return {
      dpr,
      score: bestScore,
      winningPayload: null,
      validTiles: 0,
      totalTiles: tileCoords.length,
      tamperedTiles: [] as { x: number; y: number; w: number; h: number }[],
    };
  }

  // 逐區塊變造偵測：將每個區塊的高通位元與正確 expectedBits 比對吻合率
  const expectedBits = encodeForensicPayloadBits(winningPayload);
  let validTiles = 0;
  const tamperedTiles: { x: number; y: number; w: number; h: number }[] = [];

  for (const { bx, by } of tileCoords) {
    let matched = 0;
    const checkLen = Math.min(expectedBits.length, totalBits);
    for (let i = 0; i < checkLen; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const bit = cellHighPass(bx + col * CELL, by + row * CELL) >= thresh ? '1' : '0';
      if (bit === expectedBits[i]) matched++;
    }
    const matchRate = matched / checkLen;
    // 未遭塗改之區塊（即使疊有文字／進度條）吻合率仍遠高於隨機 50%，通常 >= 64%
    if (matchRate >= 0.62) {
      validTiles++;
    } else {
      tamperedTiles.push({ x: bx * dpr, y: by * dpr, w: TILE_W * dpr, h: TILE_H * dpr });
    }
  }

  return {
    dpr,
    score: bestScore,
    winningPayload,
    validTiles,
    totalTiles: tileCoords.length,
    tamperedTiles,
  };
}

/**
 * 尺度無關自相關週期估測器（Scale-Invariant Autocorrelation Estimator）：
 * 自動量測任意螢幕縮放（例如 iPhone 放大顯示 3.16x、瀏覽器縮放 110%、Android 2.75x、甚至遭縮圖重存）的精確浮點倍率！
 */
function estimateDprCandidates(img: HTMLImageElement): number[] {
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  const aw = Math.min(nw, 640);
  const down = aw / nw;
  const ah = Math.round(nh * down);
  if (aw < 120 || ah < 120) return [3, 2, 1, 1.5, 1.25];

  const cv = document.createElement('canvas');
  cv.width = aw;
  cv.height = ah;
  const ctx = cv.getContext('2d')!;
  ctx.drawImage(img, 0, 0, aw, ah);
  const data = ctx.getImageData(0, 0, aw, ah).data;

  const sig = new Float32Array(aw * ah);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    sig[p] = data[i + 1] - data[i];
  }

  // O(N) 可分離 9x9 高通濾波 + 限幅 [-4, +4]
  const rad = 4;
  const horiz = new Float32Array(aw * ah);
  for (let y = 0; y < ah; y++) {
    const rowOff = y * aw;
    for (let x = 0; x < aw; x++) {
      let sum = 0;
      const x0 = Math.max(0, x - rad);
      const x1 = Math.min(aw - 1, x + rad);
      for (let kx = x0; kx <= x1; kx++) sum += sig[rowOff + kx];
      horiz[rowOff + x] = sum / (x1 - x0 + 1);
    }
  }
  const hp = new Float32Array(aw * ah);
  for (let y = 0; y < ah; y++) {
    const y0 = Math.max(0, y - rad);
    const y1 = Math.min(ah - 1, y + rad);
    const span = y1 - y0 + 1;
    const rowOff = y * aw;
    for (let x = 0; x < aw; x++) {
      let sum = 0;
      for (let ky = y0; ky <= y1; ky++) sum += horiz[ky * aw + x];
      const res = sig[rowOff + x] - sum / span;
      hp[rowOff + x] = Math.max(-4, Math.min(4, res));
    }
  }

  const yStart = ah > 300 ? Math.floor(ah * 0.14) : 0;
  const yEnd = ah > 300 ? Math.floor(ah * 0.92) : ah;
  const roiH = yEnd - yStart;
  const minLag = Math.max(24, Math.floor(TILE_H * 0.55 * down));
  const maxLag = Math.min(Math.floor(roiH * 0.65), Math.ceil(TILE_H * 4.5 * down));
  if (maxLag <= minLag + 2) return [3, 2, 1, 1.5, 1.25];

  const evalLag = (lag: number): number => {
    if (lag < 1 || lag >= roiH - 20) return 0;
    let acc = 0;
    let cnt = 0;
    const rows = yEnd - lag;
    for (let y = yStart; y < rows; y += 2) {
      const r1 = y * aw;
      const r2 = (y + lag) * aw;
      for (let x = 0; x < aw; x += 2) {
        acc += hp[r1 + x] * hp[r2 + x];
        cnt++;
      }
    }
    return cnt > 0 ? acc / cnt : 0;
  };

  const evalLagX = (lagX: number): number => {
    if (lagX < 20 || lagX >= aw - 20) return 0;
    let acc = 0;
    let cnt = 0;
    const cols = aw - lagX;
    for (let y = yStart; y < yEnd; y += 2) {
      const r = y * aw;
      for (let x = 0; x < cols; x += 2) {
        acc += hp[r + x] * hp[r + x + lagX];
        cnt++;
      }
    }
    return cnt > 0 ? acc / cnt : 0;
  };

  const scores = new Float32Array(maxLag + 1);
  for (let lag = minLag; lag <= maxLag; lag++) {
    const sy = evalLag(lag);
    // 結合 2:1 橫向週期驗證（TILE_W = 2 * TILE_H），徹底排除直式頁面卡片上下間距的假峰值
    const sx = lag * 2 < aw - 20 ? evalLagX(lag * 2) : 0;
    scores[lag] = sy > 0 ? sy + Math.max(0, sx) * 1.2 : sy;
  }

  const refineTriplet = (center: number, sPrev: number, sMid: number, sNext: number): number => {
    const denom = sPrev - 2 * sMid + sNext;
    if (Math.abs(denom) < 1e-9) return center;
    const delta = Math.max(-0.5, Math.min(0.5, (0.5 * (sPrev - sNext)) / denom));
    return center + delta;
  };

  const peaks: { score: number; lag: number }[] = [];
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (scores[lag] > scores[lag - 1] && scores[lag] >= scores[lag + 1] && scores[lag] > 0.01) {
      peaks.push({
        score: scores[lag],
        lag: refineTriplet(lag, scores[lag - 1], scores[lag], scores[lag + 1]),
      });
    }
  }
  peaks.sort((a, b) => b.score - a.score);

  const selected: number[] = [];
  const pushUnique = (d: number) => {
    if (!Number.isFinite(d) || d < 0.5 || d > 5.0) return;
    if (selected.some((x) => Math.abs(x - d) < 0.0025)) return;
    selected.push(d);
  };

  let taken = 0;
  for (const p of peaks) {
    if (taken >= 3) break;
    // 直接在 3x / 2x 諧波附近 ±5px 精確量測週期，精度提升 3 倍（< 0.1% 誤差）
    let bestLag = p.lag;
    for (const mult of [3, 2]) {
      const target = Math.round(p.lag * mult);
      if (target + 6 < roiH - 20) {
        let locBest = target;
        let locScore = -1e9;
        const winScores = new Map<number, number>();
        for (let k = target - 5; k <= target + 5; k++) {
          const sc = evalLag(k);
          winScores.set(k, sc);
          if (sc > locScore) {
            locScore = sc;
            locBest = k;
          }
        }
        if (locScore > p.score * 0.3) {
          const sPrev = winScores.get(locBest - 1) ?? evalLag(locBest - 1);
          const sNext = winScores.get(locBest + 1) ?? evalLag(locBest + 1);
          bestLag = refineTriplet(locBest, sPrev, locScore, sNext) / mult;
          break;
        }
      }
    }
    const estDpr = bestLag / down / TILE_H;
    pushUnique(estDpr);
    if (taken === 0) {
      pushUnique(estDpr * 1.003);
      pushUnique(estDpr * 0.997);
      pushUnique(estDpr * 1.006);
      pushUnique(estDpr * 0.994);
    }
    if (estDpr > 1.8) pushUnique(estDpr / 2);
    taken++;
  }

  for (const fb of [3, 2, 1, 1.5, 1.25]) pushUnique(fb);
  return selected;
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

  // 尺度無關自動偵測倍率（支援 iPhone 放大顯示 3.16x、標準 3x、平板 2x、桌機 1x/1.25x/1.5x 及任意縮放）
  const dprCandidates = estimateDprCandidates(img);
  let bestResult: ReturnType<typeof tryDecodeAtDpr> = null;
  for (const dpr of dprCandidates) {
    const res = tryDecodeAtDpr(img, dpr);
    if (!res) continue;
    if (
      !bestResult ||
      (res.winningPayload && !bestResult.winningPayload) ||
      (Boolean(res.winningPayload) === Boolean(bestResult.winningPayload) && res.score > bestResult.score)
    ) {
      bestResult = res;
    }
    if (res.winningPayload) break;
  }

  const winningPayload = bestResult?.winningPayload ?? null;
  const totalTiles = bestResult?.totalTiles ?? 0;
  const validTiles = bestResult?.validTiles ?? 0;
  const tamperedTiles = bestResult?.tamperedTiles ?? [];
  const detectedDpr = Number((bestResult?.dpr ?? 1).toFixed(2));
  const integrityPct = totalTiles > 0 ? Math.round((validTiles / totalTiles) * 100) : 0;

  // 增強顯影圖 + 疊繪疑似變造紅框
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

  if (winningPayload && tamperedTiles.length > 0 && integrityPct < 80) {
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
      verdictDetail = `已自動還原外流者身分（偵測倍率 ${detectedDpr}x），但檔案含修圖軟體編輯紀錄，且有 ${tamperedTiles.length}/${totalTiles} 區塊吻合異常（完整率 ${integrityPct}%）。`;
    } else if (integrityPct >= 75) {
      verdict = 'intact';
      verdictTitle = '✔ 原圖完整（未偵測到明顯人為變造）';
      verdictDetail = `已自動鎖定 ${detectedDpr}x 螢幕倍率，網頁內容區 ${validTiles}/${totalTiles} 個隱寫區塊通過高通校驗（完整率 ${integrityPct}%），無修圖軟體痕跡，外流來源高度可信。`;
    } else if (integrityPct >= 30) {
      verdict = 'tampered';
      verdictTitle = `⚠ 偵測到局部異常變造／塗抹區域（完整率 ${integrityPct}%）`;
      verdictDetail = `已自動辨識外流來源（${detectedDpr}x），但網頁內容區有 ${tamperedTiles.length}/${totalTiles} 個區塊隱寫訊號遭破壞（顯影圖已標紅框），疑似遭塗抹、馬賽克或改字！`;
    } else {
      verdict = 'compressed_or_cropped';
      verdictTitle = `△ 疑似經過劇烈壓縮或裁切（完整率 ${integrityPct}%）`;
      verdictDetail = `雖經壓縮或裁切，系統仍透過多區塊疊加成功還原外流者資訊（${detectedDpr}x）。`;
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
            上傳疑似外流截圖（支援桌機 1x、平板 2x、iPhone 3x Retina 原圖），系統以高通差分＋多區塊疊加自動解碼不可視隱寫點陣並執行 <strong className="text-slate-200">CRC-16 完整性校驗</strong>，直接還原外流帳號與時間，並以紅框標出疑似塗改處。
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
              增強顯影與變造熱區圖（紅框為隱寫訊號遭破壞之疑似塗改／遮蔽區域）：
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
