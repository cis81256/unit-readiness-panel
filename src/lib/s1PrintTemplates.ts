import {
  ANNEX8_BRANCHES,
  ANNEX8_RANKS,
  type DailyCombatReport,
  type ReplacementRequest,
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
