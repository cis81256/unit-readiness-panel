import {
  ANNEX8_BRANCHES,
  ANNEX8_RANKS,
  type BrigadeS1Plan,
  type DailyCombatReport,
  type PowRecord,
  type RearAffairsCase,
  type ReplacementRequest,
  type ReturneeCase,
  type StragglerCase,
} from '../types';
import { formatDateTime, getPersonnelStateMeta } from './format';

function esc(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function chk(flag: boolean): string {
  return flag ? '☑' : '☐';
}

function openPrintWindow(html: string) {
  const win = window.open('', '_blank', 'width=1180,height=820');
  if (!win) {
    window.alert('瀏覽器封鎖了彈出式列印視窗，請允許本網站顯示彈出式視窗後再試一次。');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

const COMMON_LANDSCAPE_CSS = `
  @page { size: A4 landscape; margin: 1.0cm 1.1cm; }
  * { box-sizing: border-box; }
  body {
    font-family: "DFKai-SB", "BiauKai", "標楷體", "Noto Serif TC", serif;
    color: #000;
    background: #fff;
    margin: 0;
    padding: 0;
    font-size: 9.5pt;
    line-height: 1.3;
  }
  .toolbar { text-align: right; margin: 8px 0 10px; font-family: "Microsoft JhengHei", sans-serif; }
  .toolbar button {
    padding: 6px 14px; font-size: 13px; cursor: pointer;
    background: #0284c7; color: #fff; border: 0; border-radius: 6px;
  }
  @media print { .toolbar { display: none; } }
  .cls-top { text-align: center; font-size: 9.5pt; font-weight: bold; margin-bottom: 2px; }
  h1 { text-align: center; font-size: 15.5pt; margin: 2px 0 6px; letter-spacing: 2px; }
  table { width: 100%; border-collapse: collapse; border: 1.6px solid #000; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th, td { border: 1px solid #000; padding: 3px 4px; vertical-align: middle; word-break: break-word; }
  th { background: #eef2f7; font-weight: bold; text-align: center; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .ctr { text-align: center; }
  .banner { background: #d9d9d9; font-weight: bold; text-align: left; font-size: 10pt; }
  .warn { color: #b91c1c; font-weight: bold; }
  .meta-grid { width: 100%; border-collapse: collapse; margin-bottom: 6px; border: 1px solid #000; }
  .meta-grid td { border: 1px solid #000; padding: 3px 6px; font-size: 9pt; }
  .foot { margin-top: 6px; font-size: 8.8pt; display: flex; justify-content: space-between; }
`;

/** 列印 1：戰鬥人員日報表（A4 橫式・依《陸軍人事教範》第六章與附件七） */
export function printDailyCombatReport(r: DailyCombatReport) {
  const totals = r.rows.reduce(
    (a, row) => ({
      ao: a.ao + row.authorized_officers,
      an: a.an + row.authorized_ncos,
      ae: a.ae + row.authorized_enlisted,
      co: a.co + row.current_officers,
      cn: a.cn + row.current_ncos,
      ce: a.ce + row.current_enlisted,
      gr: a.gr + row.gain_replacement,
      gret: a.gret + row.gain_returned,
      kia: a.kia + row.combat_kia,
      ws: a.ws + row.combat_wia_severe,
      wm: a.wm + row.combat_wia_minor,
      mia: a.mia + row.combat_mia,
      pow: a.pow + row.combat_pow,
      det: a.det + row.combat_detained,
      nc: a.nc + row.non_combat_loss,
      adm: a.adm + row.admin_loss,
    }),
    { ao: 0, an: 0, ae: 0, co: 0, cn: 0, ce: 0, gr: 0, gret: 0, kia: 0, ws: 0, wm: 0, mia: 0, pow: 0, det: 0, nc: 0, adm: 0 }
  );

  const authTotalAll = totals.ao + totals.an + totals.ae;
  const curTotalAll = totals.co + totals.cn + totals.ce;
  const combatLossAll = totals.kia + totals.ws + totals.wm + totals.mia + totals.pow + totals.det;
  const allPct = authTotalAll > 0 ? ((curTotalAll / authTotalAll) * 100).toFixed(1) + '%' : '—';
  const allLossPct = authTotalAll > 0 ? ((combatLossAll / authTotalAll) * 100).toFixed(1) + '%' : '0.0%';

  const rowsHtml = r.rows
    .map((row) => {
      const aSum = row.authorized_officers + row.authorized_ncos + row.authorized_enlisted;
      const cSum = row.current_officers + row.current_ncos + row.current_enlisted;
      const cLoss =
        row.combat_kia +
        row.combat_wia_severe +
        row.combat_wia_minor +
        row.combat_mia +
        row.combat_pow +
        row.combat_detained;
      const fillPct = aSum > 0 ? ((cSum / aSum) * 100).toFixed(1) + '%' : '—';
      const lossPctNum = aSum > 0 ? (cLoss / aSum) * 100 : 0;
      const lossCls = lossPctNum >= 30 ? 'num warn' : 'num';
      return `<tr>
        <td>${esc(row.unit_name)}</td>
        <td class="num">${row.authorized_officers}</td>
        <td class="num">${row.authorized_ncos}</td>
        <td class="num">${row.authorized_enlisted}</td>
        <td class="num"><strong>${aSum}</strong></td>
        <td class="num">${row.current_officers}</td>
        <td class="num">${row.current_ncos}</td>
        <td class="num">${row.current_enlisted}</td>
        <td class="num"><strong>${cSum}</strong></td>
        <td class="num">${fillPct}</td>
        <td class="num">${row.gain_replacement}</td>
        <td class="num">${row.gain_returned}</td>
        <td class="num">${row.combat_kia}</td>
        <td class="num">${row.combat_wia_severe}</td>
        <td class="num">${row.combat_wia_minor}</td>
        <td class="num">${row.combat_mia}</td>
        <td class="num">${row.combat_pow}</td>
        <td class="num">${row.combat_detained}</td>
        <td class="num">${row.non_combat_loss}</td>
        <td class="num">${row.admin_loss}</td>
        <td class="${lossCls}">${lossPctNum.toFixed(1)}%${lossPctNum >= 30 ? '▲' : ''}</td>
      </tr>`;
    })
    .join('');

  const keyHtml =
    r.key_casualties.length === 0
      ? '<tr><td colspan="6" class="ctr">本期無重要人員（主官／副主官／幕僚／關鍵專長）傷亡</td></tr>'
      : r.key_casualties
          .map(
            (k) => `<tr>
          <td>${esc(k.unit_name)}</td>
          <td class="ctr">${esc(k.rank)}</td>
          <td>${esc(k.duty_title)}</td>
          <td class="ctr"><strong>${esc(k.person_name)}</strong></td>
          <td class="ctr">${esc(getPersonnelStateMeta(k.status).label)}</td>
          <td>${esc(k.notes || '—')}</td>
        </tr>`
          )
          .join('');

  const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8" />
<title>戰鬥人員日報表 - ${esc(r.report_no)}</title>
<style>${COMMON_LANDSCAPE_CSS}</style>
</head><body>
  <div class="toolbar"><button onclick="window.print()">列印／另存 PDF（A4 橫式）</button></div>
  <div class="cls-top">${esc(r.classification)}</div>
  <h1>戰 鬥 人 員 日 報 表</h1>
  <table class="meta-grid">
    <tr>
      <td style="width:26%"><strong>報告編號：</strong>${esc(r.report_no)}</td>
      <td style="width:34%"><strong>受文者：</strong>${esc(r.recipient)}</td>
      <td style="width:22%"><strong>發文者：</strong>${esc(r.sender || r.unit_name)}</td>
      <td style="width:18%"><strong>文號：</strong>${esc(r.doc_number || '—')}</td>
    </tr>
    <tr>
      <td colspan="2"><strong>統計涵蓋時間：</strong>${esc(formatDateTime(r.period_start))} ～ ${esc(formatDateTime(r.period_end))}</td>
      <td><strong>駐地／座標：</strong>${esc(r.station_location || '—')}</td>
      <td><strong>審核狀態：</strong>${r.status === 'reviewed' ? '旅人事官已審核' : r.status === 'submitted' ? '已呈報' : '調製中'}</td>
    </tr>
  </table>

  <table>
    <thead>
      <tr>
        <th rowspan="2" style="width:13%">單位</th>
        <th colspan="4">核定編制數（定員）</th>
        <th colspan="4">當日現有兵力（現員）</th>
        <th rowspan="2" style="width:5%">編現比</th>
        <th colspan="2">本期增加</th>
        <th colspan="6">本期作戰損耗</th>
        <th rowspan="2" style="width:4%">非戰<br/>損耗</th>
        <th rowspan="2" style="width:4%">行政<br/>損耗</th>
        <th rowspan="2" style="width:5.5%">作戰<br/>損耗率</th>
      </tr>
      <tr>
        <th>官</th><th>士</th><th>兵</th><th>計</th>
        <th>官</th><th>士</th><th>兵</th><th>計</th>
        <th>撥補</th><th>歸隊</th>
        <th>陣亡</th><th>重傷</th><th>輕傷</th><th>失蹤</th><th>被俘</th><th>拘留</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      <tr style="background:#f3f4f6;font-weight:bold;">
        <td class="ctr">合　計</td>
        <td class="num">${totals.ao}</td><td class="num">${totals.an}</td><td class="num">${totals.ae}</td><td class="num">${authTotalAll}</td>
        <td class="num">${totals.co}</td><td class="num">${totals.cn}</td><td class="num">${totals.ce}</td><td class="num">${curTotalAll}</td>
        <td class="num">${allPct}</td>
        <td class="num">${totals.gr}</td><td class="num">${totals.gret}</td>
        <td class="num">${totals.kia}</td><td class="num">${totals.ws}</td><td class="num">${totals.wm}</td>
        <td class="num">${totals.mia}</td><td class="num">${totals.pow}</td><td class="num">${totals.det}</td>
        <td class="num">${totals.nc}</td><td class="num">${totals.adm}</td>
        <td class="num">${allLossPct}</td>
      </tr>
    </tbody>
  </table>

  <table style="margin-top:6px;">
    <tr><td colspan="6" class="banner">重要人員傷亡明細（主官／副主官／幕僚／關鍵專長）</td></tr>
    <tr>
      <th style="width:20%">單位</th><th style="width:10%">階級</th><th style="width:16%">職稱</th>
      <th style="width:12%">姓名</th><th style="width:10%">狀態</th><th>處置與附記</th>
    </tr>
    ${keyHtml}
  </table>

  <table style="margin-top:6px;">
    <tr>
      <td style="width:58%;vertical-align:top;white-space:pre-wrap;"><strong>綜合說明／兵力與補充研析：</strong><br/>${esc(r.summary_notes || '無。註：凡作戰損耗達 30% 以上單位標記「▲」，依教範規定得隨時提出緊急兵員補充申請。')}</td>
      <td style="width:14%;vertical-align:top;"><strong>調製人：</strong><br/><br/>${esc(r.prepared_by_name || '—')}</td>
      <td style="width:14%;vertical-align:top;"><strong>旅人事官審核：</strong><br/><br/>${esc(r.reviewed_by_name || '__________')}</td>
      <td style="width:14%;vertical-align:top;"><strong>主官批示：</strong><br/><br/>__________</td>
    </tr>
  </table>

  <div class="foot">
    <span>※ 依據《陸軍人事教範》規定：每日 1800 時前呈報；官士兵陣（死）亡須於 24 小時內向後備留守業務處發出死亡報告。</span>
    <span>${esc(r.classification)}</span>
  </div>
</body></html>`;

  openPrintWindow(html);
}

/** 列印 2：附件八《兵員判斷申請表》（A4 橫式・100% 還原教範第 443 頁矩陣） */
export function printAnnex8Sheet(req: ReplacementRequest) {
  const colTotals = ANNEX8_BRANCHES.map((branch) =>
    ANNEX8_RANKS.reduce((s, rank) => s + (Number(req.annex8_matrix[`${rank}__${branch}`]) || 0), 0)
  );
  const grandTotal = colTotals.reduce((a, b) => a + b, 0);

  const bodyRows = ANNEX8_RANKS.map((rank) => {
    const rowSum = ANNEX8_BRANCHES.reduce(
      (s, branch) => s + (Number(req.annex8_matrix[`${rank}__${branch}`]) || 0),
      0
    );
    const cells = ANNEX8_BRANCHES.map((branch) => {
      const v = Number(req.annex8_matrix[`${rank}__${branch}`]) || 0;
      return `<td class="num">${v > 0 ? v : ''}</td>`;
    }).join('');
    return `<tr><td class="ctr" style="font-weight:bold;">${esc(rank)}</td>${cells}<td class="num" style="font-weight:bold;background:#fafafa;">${rowSum > 0 ? rowSum : 0}</td></tr>`;
  }).join('');

  const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8" />
<title>附件八 兵員判斷申請表 - ${esc(req.request_no)}</title>
<style>${COMMON_LANDSCAPE_CSS}</style>
</head><body>
  <div class="toolbar"><button onclick="window.print()">列印／另存 PDF（A4 橫式）</button></div>
  <div style="text-align:right;font-size:9.5pt;font-weight:bold;">附件八（陸軍人事教範）</div>
  <h1>兵 員 判 斷 申 請 表</h1>
  <table class="meta-grid">
    <tr>
      <td style="width:24%"><strong>受文者：</strong>${esc(req.recipient)}</td>
      <td style="width:24%"><strong>發文者：</strong>${esc(req.sender || req.unit_name)}</td>
      <td style="width:18%"><strong>時間：</strong>${esc(formatDateTime(req.request_time))}</td>
      <td style="width:16%"><strong>文號：</strong>${esc(req.doc_number || req.request_no)}</td>
      <td style="width:18%;vertical-align:top;" rowspan="2" class="ctr"><strong>蓋　印</strong></td>
    </tr>
    <tr>
      <td colspan="2"><strong>密等及解密條件：</strong>${esc(req.classification)}</td>
      <td colspan="2"><strong>駐地：</strong>${esc(req.station_location || '—')}</td>
    </tr>
  </table>

  <table>
    <thead>
      <tr>
        <th style="width:7%">區分＼兵科</th>
        ${ANNEX8_BRANCHES.map((b) => `<th>${esc(b)}</th>`).join('')}
        <th style="width:6%">合計</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows}
      <tr style="background:#eef2f7;font-weight:bold;">
        <td class="ctr">合　計</td>
        ${colTotals.map((t) => `<td class="num">${t > 0 ? t : ''}</td>`).join('')}
        <td class="num">${grandTotal}</td>
      </tr>
      <tr>
        <td class="ctr" style="font-weight:bold;">附　記</td>
        <td colspan="${ANNEX8_BRANCHES.length + 1}">${esc(req.annex8_notes || '科別依填報單位實際需求自行調整')}</td>
      </tr>
    </tbody>
  </table>

  <div class="foot">
    <span><strong>正本：</strong>${esc(req.recipient)}　　<strong>副本：</strong>${esc(req.copy_to || '—')}</span>
    <span>調製：${esc(req.prepared_by_name || '—')} ｜ 審核：${esc(req.reviewed_by_name || '__________')}</span>
  </div>
</body></html>`;

  openPrintWindow(html);
}

/** 列印 3：附件九《官士兵人員申請（回覆）表》（A4 橫式・100% 還原教範第 444 頁雙表頭） */
export function printAnnex9Sheet(req: ReplacementRequest) {
  const t = req.annex9_items.reduce(
    (a, item) => ({
      ro: a.ro + item.req_officers,
      rn: a.rn + item.req_ncos,
      re: a.re + item.req_enlisted,
      ao: a.ao + item.alloc_officers,
      an: a.an + item.alloc_ncos,
      ae: a.ae + item.alloc_enlisted,
      po: a.po + item.pending_officers,
      pn: a.pn + item.pending_ncos,
      pe: a.pe + item.pending_enlisted,
    }),
    { ro: 0, rn: 0, re: 0, ao: 0, an: 0, ae: 0, po: 0, pn: 0, pe: 0 }
  );

  const itemRows =
    req.annex9_items.length === 0
      ? '<tr><td colspan="16" class="ctr">尚無申請明細列</td></tr>'
      : req.annex9_items
          .map(
            (item) => `<tr>
          <td>${esc(item.duty_title)}</td>
          <td class="ctr">${esc(item.mos_code || '—')}</td>
          <td class="num">${item.req_officers || ''}</td>
          <td class="num">${item.req_ncos || ''}</td>
          <td class="num">${item.req_enlisted || ''}</td>
          <td>${esc(item.reason)}</td>
          <td class="ctr">${esc(item.desired_time || '—')}</td>
          <td>${esc(item.desired_location || '—')}</td>
          <td>${esc(item.notes || '')}</td>
          <td class="num">${item.alloc_officers || ''}</td>
          <td class="num">${item.alloc_ncos || ''}</td>
          <td class="num">${item.alloc_enlisted || ''}</td>
          <td class="num">${item.pending_officers || ''}</td>
          <td class="num">${item.pending_ncos || ''}</td>
          <td class="num">${item.pending_enlisted || ''}</td>
          <td>${esc(item.reply_notes || '')}</td>
        </tr>`
          )
          .join('');

  const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8" />
<title>附件九 官士兵人員申請（回覆）表 - ${esc(req.request_no)}</title>
<style>${COMMON_LANDSCAPE_CSS}</style>
</head><body>
  <div class="toolbar"><button onclick="window.print()">列印／另存 PDF（A4 橫式）</button></div>
  <div style="text-align:right;font-size:9.5pt;font-weight:bold;">附件九（陸軍人事教範）</div>
  <h1>官 士 兵 人 員 申 請 （ 回 覆 ） 表</h1>

  <table class="meta-grid">
    <tr>
      <td style="width:52%;vertical-align:top;">
        <div><strong>【申請單位】</strong>　${chk(req.request_type === 'estimate')} 判斷申請　${chk(req.request_type === 'replenishment')} 補充申請　${chk(req.request_type === 'emergency')} 緊急申請　（${req.replacement_mode === 'unit' ? '單位補充' : '個人補充'}）</div>
        <div><strong>受文者：</strong>${esc(req.recipient)}　　<strong>發文者：</strong>${esc(req.sender || req.unit_name)}</div>
        <div><strong>時間：</strong>${esc(formatDateTime(req.request_time))}　<strong>文號：</strong>${esc(req.doc_number || req.request_no)}　<strong>駐地：</strong>${esc(req.station_location || '—')}</div>
        <div><strong>密等及解密條件：</strong>${esc(req.classification)}</div>
      </td>
      <td style="width:36%;vertical-align:top;">
        <div><strong>【核轉單位回覆】</strong></div>
        <div><strong>受文者：</strong>${esc(req.review_recipient || req.sender || req.unit_name)}　<strong>核轉者：</strong>${esc(req.reviewer_unit)}</div>
        <div><strong>時間：</strong>${esc(formatDateTime(req.review_time))}　<strong>文號：</strong>${esc(req.review_doc_number || '—')}　<strong>駐地：</strong>${esc(req.review_station || '—')}</div>
        <div><strong>審查意見：</strong>${esc(req.review_opinion || '（待核覆）')}</div>
      </td>
      <td style="width:12%;vertical-align:top;" class="ctr"><strong>蓋　印</strong></td>
    </tr>
  </table>

  <table>
    <thead>
      <tr>
        <th colspan="9">申　請　人　員</th>
        <th colspan="7">核　轉　單　位　處　理　情　形</th>
      </tr>
      <tr>
        <th rowspan="2" style="width:10%">職稱</th>
        <th rowspan="2" style="width:8%">專長號碼</th>
        <th colspan="3">申請數</th>
        <th rowspan="2" style="width:10%">申請原因</th>
        <th colspan="2">希望到達</th>
        <th rowspan="2" style="width:8%">備註</th>
        <th colspan="3">已分配</th>
        <th colspan="3">已申請（未撥）</th>
        <th rowspan="2" style="width:9%">備註</th>
      </tr>
      <tr>
        <th>官</th><th>士</th><th>兵</th>
        <th>時間</th><th>地點</th>
        <th>官</th><th>士</th><th>兵</th>
        <th>官</th><th>士</th><th>兵</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
      <tr style="background:#eef2f7;font-weight:bold;">
        <td colspan="2" class="ctr">合　計</td>
        <td class="num">${t.ro}</td><td class="num">${t.rn}</td><td class="num">${t.re}</td>
        <td colspan="4" class="ctr">總申請數：${t.ro + t.rn + t.re} 員</td>
        <td class="num">${t.ao}</td><td class="num">${t.an}</td><td class="num">${t.ae}</td>
        <td class="num">${t.po}</td><td class="num">${t.pn}</td><td class="num">${t.pe}</td>
        <td class="ctr">已撥 ${t.ao + t.an + t.ae} 員</td>
      </tr>
    </tbody>
  </table>

  <div class="foot">
    <span>調製人：${esc(req.prepared_by_name || '—')} ｜ 旅人事官核覆：${esc(req.reviewed_by_name || '__________')}</span>
    <span>※ 每日 1800 時前呈報；作戰損耗達 30% 以上或重要軍職出缺隨時提出緊急申請。</span>
  </div>
</body></html>`;

  openPrintWindow(html);
}

/** 列印 4：戰場散兵收容登記與臨時通行證（教範 第七章第三節） */
export function printStragglerPass(c: StragglerCase) {
  const catMap: Record<StragglerCase['category'], string> = {
    lost_direction: '迷失方向',
    wounded_straggler: '傷病落伍',
    mental_distress: '精神異常',
    awol_desertion: '私自脫離陣地（解送軍檢）',
  };
  const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"/>
<title>散兵收容登記與臨時通行證_${esc(c.case_no)}</title>
<style>
  @page { size: A4 portrait; margin: 1.5cm; }
  body { font-family: "DFKai-SB","標楷體","Microsoft JhengHei",serif; color:#000; font-size: 11pt; line-height: 1.5; }
  .toolbar { text-align:right; margin-bottom:10px; font-family:"Microsoft JhengHei",sans-serif; }
  .toolbar button { padding:6px 14px; background:#0284c7; color:#fff; border:0; border-radius:6px; cursor:pointer; }
  @media print { .toolbar { display:none; } }
  h1 { text-align:center; font-size:17pt; letter-spacing:2px; margin:4px 0 10px; }
  table { width:100%; border-collapse:collapse; border:1.8px solid #000; }
  td, th { border:1px solid #000; padding:6px 8px; }
  th { background:#eef2f7; width:22%; text-align:left; }
</style></head><body>
  <div class="toolbar"><button onclick="window.print()">列印 ／ 另存 PDF</button></div>
  <h1>戰場散兵收容登記暨臨時通行證</h1>
  <table>
    <tr><th>登記單號</th><td>${esc(c.case_no)}</td><th>臨時通行證號</th><td>${esc(c.temp_pass_no || '—')}</td></tr>
    <tr><th>級職／姓名</th><td>${esc(c.rank)} <strong>${esc(c.person_name)}</strong></td><th>兵籍代號</th><td>${esc(c.service_no || '—')}</td></tr>
    <tr><th>原屬單位</th><td>${esc(c.unit_name || '查核中')}</td><th>散兵類別</th><td>${esc(catMap[c.category])}</td></tr>
    <tr><th>收容點／站</th><td>${esc(c.collection_point || '—')}</td><th>收容時間</th><td>${esc(formatDateTime(c.found_time))}</td></tr>
    <tr><th>發現地點／座標</th><td colspan="3">${esc(c.found_location || '—')} ${c.mgrs ? `（${esc(c.mgrs)}）` : ''}</td></tr>
    <tr><th>處置作為</th><td colspan="3">${esc(c.handling_action || '核對身分後發給臨時通行證，指導或護送歸建原部隊')}</td></tr>
    <tr><th>備註</th><td colspan="3" style="white-space:pre-wrap;">${esc(c.notes || '無')}</td></tr>
    <tr style="height:80px;vertical-align:top;">
      <th colspan="2">收容站登記官簽章：${esc(c.recorded_by_name || '')}</th>
      <th colspan="2">原屬部隊領回簽收：${esc(c.escort_officer || '')}<br/>歸建時間：${esc(formatDateTime(c.returned_at))}</th>
    </tr>
  </table>
</body></html>`;
  openPrintWindow(html);
}

/** 列印 5：戰俘俘獲登記卡與 4 小時後送移交單（教範 第八章第二節） */
export function printPowCard(p: PowRecord) {
  const gradeLabel: Record<PowRecord['pow_grade'], string> = {
    A: '甲級（將官）',
    B: '乙級（校官）',
    C: '丙級（尉官）',
    D: '丁級（士官兵）',
    E: '戊級（外籍人員）',
  };
  const chk = (v: boolean) => (v ? '☑' : '☐');
  const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"/>
<title>戰俘俘獲登記卡_${esc(p.pow_no)}</title>
<style>
  @page { size: A4 portrait; margin: 1.5cm; }
  body { font-family: "DFKai-SB","標楷體","Microsoft JhengHei",serif; color:#000; font-size: 11pt; line-height: 1.5; }
  .toolbar { text-align:right; margin-bottom:10px; font-family:"Microsoft JhengHei",sans-serif; }
  .toolbar button { padding:6px 14px; background:#0284c7; color:#fff; border:0; border-radius:6px; cursor:pointer; }
  @media print { .toolbar { display:none; } }
  h1 { text-align:center; font-size:17pt; letter-spacing:2px; margin:4px 0 8px; }
  table { width:100%; border-collapse:collapse; border:1.8px solid #000; }
  td, th { border:1px solid #000; padding:6px 8px; }
  th { background:#eef2f7; width:22%; text-align:left; }
</style></head><body>
  <div class="toolbar"><button onclick="window.print()">列印 ／ 另存 PDF</button></div>
  <h1>戰俘俘獲登記卡暨後送移交單（4 小時後送管制）</h1>
  <table>
    <tr><th>戰俘編號</th><td><strong>${esc(p.pow_no)}</strong></td><th>俘獲時間</th><td>${esc(formatDateTime(p.captured_at))}</td></tr>
    <tr><th>俘獲單位</th><td>${esc(p.capturing_unit_name)}</td><th>俘獲地點／座標</th><td>${esc(p.capture_location)} ${p.mgrs ? `（${esc(p.mgrs)}）` : ''}</td></tr>
    <tr><th>戰俘等級</th><td>${esc(gradeLabel[p.pow_grade])}</td><th>特殊隔離註記</th><td>${chk(p.is_female)} 女性單獨編組隔離　${chk(p.is_aircrew)} 海空軍飛行員優先訊問</td></tr>
    <tr><th>敵軍番號／級職姓名</th><td colspan="3">${esc(p.enemy_unit || '待查')} ／ ${esc(p.enemy_rank_name || '待查')}</td></tr>
    <tr><th>戰場處置檢核</th><td colspan="3">${chk(p.disarmed)} 解除武裝　${chk(p.searched)} 搜查文件及危險品　${chk(p.isolated)} 隔離管制　${chk(p.briefly_interrogated)} 必要簡易訊問</td></tr>
    <tr><th>查扣物品與文件</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.confiscated_items || '無')}</td></tr>
    <tr><th>後送目的設施</th><td>${esc(p.holding_facility || '作戰分區戰俘留置點')}</td><th>押解部隊</th><td>${esc(p.escort_unit || '—')}</td></tr>
    <tr><th>憲兵接收簽章</th><td>${esc(p.mp_signer_name || '__________')}</td><th>送達時間</th><td>${esc(formatDateTime(p.evacuated_at))}</td></tr>
    <tr><th>備註</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.notes || '依日內瓦公約給予人道待遇，滯留原則不超過 4 小時。')}</td></tr>
  </table>
</body></html>`;
  openPrintWindow(html);
}

/** 列印 6：被難（被俘）歸來人員處置報告表（教範 第八章第三節） */
export function printReturneeSheet(r: ReturneeCase) {
  const typeMap: Record<ReturneeCase['return_type'], string> = {
    self_returned: '失聯自動歸隊',
    escaped_pow: '被俘潛離歸來',
    rescued: '營救歸來',
    released: '獲釋歸來',
  };
  const chk = (v: boolean) => (v ? '☑' : '☐');
  const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"/>
<title>被難歸來人員處置表_${esc(r.case_no)}</title>
<style>
  @page { size: A4 portrait; margin: 1.5cm; }
  body { font-family: "DFKai-SB","標楷體","Microsoft JhengHei",serif; color:#000; font-size: 11pt; line-height: 1.5; }
  .toolbar { text-align:right; margin-bottom:10px; font-family:"Microsoft JhengHei",sans-serif; }
  .toolbar button { padding:6px 14px; background:#0284c7; color:#fff; border:0; border-radius:6px; cursor:pointer; }
  @media print { .toolbar { display:none; } }
  h1 { text-align:center; font-size:17pt; letter-spacing:2px; margin:4px 0 8px; }
  table { width:100%; border-collapse:collapse; border:1.8px solid #000; }
  td, th { border:1px solid #000; padding:6px 8px; }
  th { background:#eef2f7; width:22%; text-align:left; }
</style></head><body>
  <div class="toolbar"><button onclick="window.print()">列印 ／ 另存 PDF</button></div>
  <h1>被難（被俘）歸來人員收容考核暨歸隊報告表</h1>
  <table>
    <tr><th>管制單號</th><td>${esc(r.case_no)}</td><th>歸來方式</th><td>${esc(typeMap[r.return_type])}</td></tr>
    <tr><th>級職／姓名</th><td>${esc(r.rank)} <strong>${esc(r.person_name)}</strong></td><th>兵籍代號</th><td>${esc(r.service_no || '—')}</td></tr>
    <tr><th>原屬單位</th><td>${esc(r.unit_name)}</td><th>歸來時間／地點</th><td>${esc(formatDateTime(r.returned_at))} ／ ${esc(r.return_location || '—')}</td></tr>
    <tr><th>處置四原則檢核</th><td colspan="3">
      ${chk(r.medical_checked)} 主動收容與身體醫療檢傷　
      ${chk(r.intel_debriefed)} 情報／作戰優先詢問<br/>
      ${chk(r.security_cleared)} 保防安全嚴密考核　　　
      ${chk(r.psych_counseled)} 政戰心輔激勵關懷
    </td></tr>
    <tr><th>核定歸隊單位</th><td>${esc(r.reassigned_unit || r.unit_name)}</td><th>核定主官／時間</th><td>${esc(r.approved_by_name || '—')} ／ ${esc(formatDateTime(r.approved_at))}</td></tr>
    <tr><th>綜合紀要</th><td colspan="3" style="white-space:pre-wrap;">${esc(r.notes || '無')}</td></tr>
  </table>
</body></html>`;
  openPrintWindow(html);
}

/** 列印 7：聯兵旅人事判斷（附件四）或 聯兵旅人事計畫（附件六） */
export function printBrigadeS1Plan(doc: BrigadeS1Plan) {
  const p = doc.payload || {};
  const isEstimate = doc.doc_kind === 'estimate';
  const bodyRows = isEstimate
    ? `
      <tr><th>任務</th><td colspan="3" style="white-space:pre-wrap;">${esc(doc.mission_text || '—')}</td></tr>
      <tr><th>兵力現況（自動帶入）</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.strength_summary || '—')}</td></tr>
      <tr><th>兵員補充狀況</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.replacement_situation || '—')}</td></tr>
      <tr><th>法紀維護（散兵／違紀）</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.discipline_situation || '—')}</td></tr>
      <tr><th>特種人員處理（戰俘）</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.special_personnel_situation || '—')}</td></tr>
      <tr><th>軍墓勤務與冷鏈量能</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.mortuary_situation || '—')}</td></tr>
      <tr><th>特殊因素</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.special_factors || '—')}</td></tr>
      <tr><td colspan="4" class="banner">行動方案人員損耗與補充分析比較（附件四）</td></tr>
      <tr>
        <th>比較項目</th>
        <th style="width:26%">甲案：${esc(p.coa_a_name || '—')}</th>
        <th style="width:26%">乙案：${esc(p.coa_b_name || '—')}</th>
        <th style="width:26%">丙案：${esc(p.coa_c_name || '—')}</th>
      </tr>
      <tr><th>作戰損耗研判</th><td style="white-space:pre-wrap;">${esc(p.coa_a_loss || '—')}</td><td style="white-space:pre-wrap;">${esc(p.coa_b_loss || '—')}</td><td style="white-space:pre-wrap;">${esc(p.coa_c_loss || '—')}</td></tr>
      <tr><th>補充需求與難易</th><td style="white-space:pre-wrap;">${esc(p.coa_a_repl || '—')}</td><td style="white-space:pre-wrap;">${esc(p.coa_b_repl || '—')}</td><td style="white-space:pre-wrap;">${esc(p.coa_c_repl || '—')}</td></tr>
      <tr><th>建議採行方案</th><td colspan="3" style="white-space:pre-wrap;font-weight:bold;">${esc(p.recommended_coa || '—')}</td></tr>
    `
    : `
      <tr><th>任務</th><td colspan="3" style="white-space:pre-wrap;">${esc(doc.mission_text || '—')}</td></tr>
      <tr><th>假定事項</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.assumptions || '—')}</td></tr>
      <tr><th>執行目的與手段</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.purpose_and_means || '—')}</td></tr>
      <tr><th>人事設施開設（含殯儀館／收容點）</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.facilities_deployment || '—')}</td></tr>
      <tr><th>支援重點單位</th><td colspan="3">${esc(p.priority_unit || '—')}</td></tr>
      <tr><td colspan="4" class="banner">執行要項（附件六）</td></tr>
      <tr><th>一、兵力回報</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.exec_strength || '—')}</td></tr>
      <tr><th>二、兵員補充</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.exec_replacement || '—')}</td></tr>
      <tr><th>三、法紀維護（散兵）</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.exec_discipline || '—')}</td></tr>
      <tr><th>四、特種人員（戰俘）</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.exec_special_personnel || '—')}</td></tr>
      <tr><th>五、軍墓勤務</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.exec_mortuary || '—')}</td></tr>
      <tr><th>六、人事勤務與代理</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.exec_personnel_services || '—')}</td></tr>
      <tr><th>指揮官重要情報需求 (CCIR)</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.ccir || '—')}</td></tr>
      <tr><th>風險管制</th><td colspan="3" style="white-space:pre-wrap;">${esc(p.risk_control || '—')}</td></tr>
    `;

  const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"/>
<title>${esc(doc.title)}_${esc(doc.doc_no)}</title>
<style>
  @page { size: A4 portrait; margin: 1.3cm; }
  body { font-family: "DFKai-SB","標楷體","Microsoft JhengHei",serif; color:#000; font-size: 10pt; line-height: 1.45; }
  .toolbar { text-align:right; margin-bottom:8px; font-family:"Microsoft JhengHei",sans-serif; }
  .toolbar button { padding:6px 14px; background:#0284c7; color:#fff; border:0; border-radius:6px; cursor:pointer; }
  @media print { .toolbar { display:none; } }
  .cls { text-align:center; font-weight:bold; font-size:10pt; }
  h1 { text-align:center; font-size:16pt; letter-spacing:2px; margin:4px 0 8px; }
  table { width:100%; border-collapse:collapse; border:1.6px solid #000; }
  th, td { border:1px solid #000; padding:5px 7px; vertical-align:top; }
  th { background:#eef2f7; width:20%; text-align:left; }
  .banner { background:#d9d9d9; font-weight:bold; text-align:center; }
  .foot { margin-top:8px; display:flex; justify-content:space-between; font-size:9.5pt; }
</style></head><body>
  <div class="toolbar"><button onclick="window.print()">列印 ／ 另存 PDF</button></div>
  <div class="cls">${esc(doc.classification || '演訓模擬')}</div>
  <h1>${esc(doc.title || (isEstimate ? '聯兵旅人事判斷（附件四）' : '聯兵旅人事計畫（附件六）'))}</h1>
  <table>
    <tr><th>文書編號</th><td>${esc(doc.doc_no)}</td><th>單位</th><td>${esc(doc.unit_name)}</td></tr>
    <tr><th>地點</th><td>${esc(doc.location || '—')}</td><th>時間</th><td>${esc(doc.doc_time || formatDateTime(doc.created_at))}</td></tr>
    ${bodyRows}
  </table>
  <div class="foot">
    <span>調製人：${esc(doc.prepared_by_name || '—')}</span>
    <span>旅人事官／主官核定：${esc(doc.reviewed_by_name || '__________')}</span>
  </div>
</body></html>`;
  openPrintWindow(html);
}

/** 列印 8：聯兵旅留守業務家屬通知暨保險撫卹核發管制表（教範 第十一章第六節） */
export function printRearAffairsSheet(c: RearAffairsCase) {
  const incMap: Record<RearAffairsCase['incident_type'], string> = {
    deceased: '陣亡／死亡',
    severe_injury: '重傷／身心障礙',
    missing: '失蹤',
    captured: '被俘',
  };
  const stageMap: Record<RearAffairsCase['mil_insurance_status'], string> = {
    pending: '尚未申辦',
    submitted: '已送件留守處',
    approved: '核定中',
    paid: '已核發結案',
  };
  const chMap = {
    phone: '電話通知',
    in_person: '幹部親訪',
    reserve_office: '縣市後備協訪',
    written: '書面通報',
  };
  const outMap = {
    reached: '已聯繫通知',
    no_answer: '未接／待重聯',
    visited: '已完成親訪慰問',
  };
  const chk = (v: boolean) => (v ? '☑' : '☐');
  const logsHtml =
    c.notification_logs.length === 0
      ? '<tr><td colspan="5" style="text-align:center;color:#666;">尚無家屬聯繫紀錄</td></tr>'
      : c.notification_logs
          .map(
            (l) => `<tr>
              <td>${esc(formatDateTime(l.notified_at))}</td>
              <td>${esc(chMap[l.channel])}</td>
              <td>${esc(l.contact_person)}</td>
              <td>${esc(outMap[l.outcome])}（${esc(l.officer_name)}）</td>
              <td style="white-space:pre-wrap;">${esc(l.summary)}</td>
            </tr>`
          )
          .join('');

  const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"/>
<title>留守業務家屬通知暨撫卹管制表_${esc(c.case_no)}</title>
<style>
  @page { size: A4 portrait; margin: 1.4cm; }
  body { font-family: "DFKai-SB","標楷體","Microsoft JhengHei",serif; color:#000; font-size: 10.5pt; line-height: 1.45; }
  .toolbar { text-align:right; margin-bottom:8px; font-family:"Microsoft JhengHei",sans-serif; }
  .toolbar button { padding:6px 14px; background:#0284c7; color:#fff; border:0; border-radius:6px; cursor:pointer; }
  @media print { .toolbar { display:none; } }
  h1 { text-align:center; font-size:16pt; letter-spacing:2px; margin:4px 0 10px; }
  table { width:100%; border-collapse:collapse; border:1.6px solid #000; margin-bottom:10px; }
  th, td { border:1px solid #000; padding:5px 7px; vertical-align:top; }
  th { background:#eef2f7; text-align:left; }
  .banner { background:#d9d9d9; font-weight:bold; text-align:center; }
</style></head><body>
  <div class="toolbar"><button onclick="window.print()">列印 ／ 另存 PDF</button></div>
  <h1>聯兵旅留守業務 — 家屬通知暨保險撫卹核發管制表</h1>
  <table>
    <tr><th style="width:18%">管制單號</th><td style="width:32%">${esc(c.case_no)}</td><th style="width:18%">事故類別</th><td><strong>${esc(incMap[c.incident_type])}</strong></td></tr>
    <tr><th>級職／姓名</th><td>${esc(c.rank)} <strong>${esc(c.person_name)}</strong>（${esc(c.service_no || '—')}）</td><th>所屬單位</th><td>${esc(c.unit_name)}</td></tr>
    <tr><th>事故時間</th><td>${esc(formatDateTime(c.incident_date))}</td><th>協辦後備單位</th><td>${esc(c.reserve_office_name || '縣市後備指揮部')}</td></tr>
    <tr><th>家屬聯絡人</th><td>${esc(c.family_contact_name || '—')}（${esc(c.family_contact_relation || '家屬')}）</td><th>聯絡電話</th><td>${esc(c.family_contact_phone || '—')}</td></tr>
    <tr><th>首次通知狀態</th><td colspan="3">${chk(c.family_notified)} 已完成家屬首次通知（時間：${esc(formatDateTime(c.first_notified_at))}）</td></tr>
  </table>

  <table>
    <tr><td colspan="4" class="banner">保險與撫卹核發時程管制（教範 第十一章第六節）</td></tr>
    <tr><th style="width:26%">權益給付項目</th><th style="width:24%">辦理狀態</th><th style="width:25%">應核發／追蹤期限</th><th style="width:25%">實際核發日期</th></tr>
    <tr><td>軍人保險（軍保給付）</td><td>${esc(stageMap[c.mil_insurance_status])}</td><td>${esc(c.mil_insurance_due || '—')}</td><td>${esc(c.mil_insurance_paid_at || '—')}</td></tr>
    <tr><td>國軍官兵團體意外保險</td><td>${esc(stageMap[c.group_insurance_status])}</td><td>${esc(c.group_insurance_due || '—')}</td><td>${esc(c.group_insurance_paid_at || '—')}</td></tr>
    <tr><td>軍人撫卹（撫卹金／旌忠狀）</td><td>${esc(stageMap[c.pension_status])}</td><td>${esc(c.pension_due || '—')}</td><td>${esc(c.pension_paid_at || '—')}</td></tr>
    <tr><th>其他留守權益</th><td colspan="3">${chk(c.salary_allotment_done)} 官兵留薪處理完成　${chk(c.belongings_returned)} 個人遺物發還家屬　忠烈祠／軍人公墓註記：${esc(c.shrine_or_cemetery_note || '—')}</td></tr>
  </table>

  <table>
    <tr><td colspan="5" class="banner">家屬通知與慰問聯繫紀錄</td></tr>
    <tr><th style="width:18%">聯繫時間</th><th style="width:14%">方式</th><th style="width:14%">聯繫對象</th><th style="width:20%">結果／承辦幹部</th><th>聯繫紀要</th></tr>
    ${logsHtml}
  </table>
  <div style="font-size:9.5pt;display:flex;justify-content:space-between;">
    <span>承辦人：${esc(c.recorded_by_name || '—')}</span>
    <span>備註：${esc(c.notes || '無')}</span>
  </div>
</body></html>`;
  openPrintWindow(html);
}
