import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { importNianjiRosterBatch } from '../lib/dataService';
import {
  auditRosterMemberAffixes,
  parseNianjiFile,
  type NianjiParseResult,
} from '../lib/nianjiExcel';
import { buildUnitTreeList } from '../lib/format';
import type { RosterMember, Unit, UserProfile } from '../types';

interface NianjiImportModalProps {
  mode: 'import' | 'audit';
  profile: UserProfile;
  units: Unit[];
  scopedRoster: RosterMember[];
  allRoster: RosterMember[];
  defaultUnitId: string;
  onClose: () => void;
  onImported: (msg: string) => Promise<void>;
}

export function NianjiImportModal({
  mode,
  profile,
  units,
  scopedRoster,
  allRoster,
  defaultUnitId,
  onClose,
  onImported,
}: NianjiImportModalProps) {
  const unitTree = useMemo(() => buildUnitTreeList(units), [units]);
  const [targetUnitId, setTargetUnitId] = useState<string>(
    defaultUnitId !== 'ALL' ? defaultUnitId : units[0]?.id ?? ''
  );
  const [forceTargetUnit, setForceTargetUnit] = useState<boolean>(false);
  const [parsed, setParsed] = useState<NianjiParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 現有資料庫詞綴檢核報告
  const auditSummary = useMemo(() => {
    if (mode !== 'audit') return null;
    const items = scopedRoster.map((m) => ({
      member: m,
      ...auditRosterMemberAffixes(m),
    }));
    const compliantCount = items.filter((i) => i.compliant).length;
    const withNianjiCount = items.filter((i) => i.hasNianjiData).length;
    const issueItems = items.filter((i) => !i.compliant);
    return { total: items.length, compliantCount, withNianjiCount, issueItems };
  }, [mode, scopedRoster]);

  async function handleFileChange(file: File | null | undefined) {
    if (!file) return;
    setError(null);
    try {
      const res = await parseNianjiFile(file, units, targetUnitId);
      setParsed(res);
    } catch (err) {
      setParsed(null);
      setError(err instanceof Error ? err.message : '解析年籍冊檔案失敗');
    }
  }

  async function handleConfirmImport() {
    if (!parsed || parsed.rows.length === 0) return;
    if (!targetUnitId) {
      setError('請選擇預設歸屬單位');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const entries = parsed.rows.map((r) => ({
        unit_id: forceTargetUnit ? targetUnitId : r.matched_unit_id || targetUnitId,
        full_name: r.full_name,
        service_no: r.service_no,
        rank: r.rank,
        duty_title: r.duty_title,
        mos_specialty: r.mos_specialty,
        birth_date: r.birth_date,
        extra_data: r.extra_data,
      }));
      const res = await importNianjiRosterBatch(profile, units, allRoster, entries);
      await onImported(
        `年籍冊匯入成功：新增 ${res.inserted} 員、更新 ${res.updated} 員（原有血型、緊急聯絡人與狀態皆已完整保留）`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '匯入資料庫失敗');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              {mode === 'import' ? (
                <>
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  一鍵匯入國軍標準年籍冊（.xlsx / .csv）
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                  人員資料庫「年籍冊詞綴格式」檢核報告
                </>
              )}
            </h3>
            <div className="text-xs text-slate-400 mt-0.5">
              {mode === 'import'
                ? '支援標準 28 欄年籍冊格式，自動檢核 [代碼]名稱 詞綴與民國年日期，並保留原本面板之個人狀態與血型'
                : '檢核目前檢視範圍內人員之 [代碼]名稱 詞綴（如 [41]上尉、[0057]連長、[EN]工兵）與民國年日期是否符合年籍冊規範'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {error && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/45 text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'import' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    預設歸屬單位（無法自動比對單位名稱時匯入此單位）
                  </label>
                  <select
                    value={targetUnitId}
                    onChange={(e) => setTargetUnitId(e.target.value)}
                    style={{ colorScheme: 'dark' }}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-white"
                  >
                    {unitTree.map((item) => (
                      <option key={item.unit.id} value={item.unit.id}>
                        {'　'.repeat(item.depth)}[{item.unit.code}] {item.unit.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={forceTargetUnit}
                      onChange={(e) => setForceTargetUnit(e.target.checked)}
                      className="accent-sky-500"
                    />
                    全部人員強制匯入上方選定單位（忽略檔案內原單位名稱）
                  </label>
                  <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer transition">
                    <Upload className="w-4 h-4" />
                    選擇年籍冊 Excel (.xlsx / .xls / .csv)
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={(e) => void handleFileChange(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>

              {parsed && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                      <div className="text-slate-400">可匯入現員</div>
                      <div className="text-xl font-bold text-white tabular-nums">
                        {parsed.rows.length} 員
                      </div>
                    </div>
                    <div className="bg-slate-950/80 border border-emerald-500/30 rounded-xl p-3">
                      <div className="text-emerald-300">詞綴完全合規</div>
                      <div className="text-xl font-bold text-emerald-400 tabular-nums">
                        {parsed.validAffixCount} 員
                      </div>
                    </div>
                    <div className="bg-slate-950/80 border border-amber-500/35 rounded-xl p-3">
                      <div className="text-amber-300">詞綴／日期異常</div>
                      <div className="text-xl font-bold text-amber-300 tabular-nums">
                        {parsed.issueRowCount} 員
                      </div>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                      <div className="text-slate-400">空白缺員列（略過）</div>
                      <div className="text-xl font-bold text-slate-300 tabular-nums">
                        {parsed.vacancyCount} 筆
                      </div>
                    </div>
                  </div>

                  {parsed.missingHeaders.length > 0 && (
                    <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        檔案缺少部分標準 28 欄表頭（共 {parsed.missingHeaders.length} 欄，仍可匯入既有欄位）：
                        {parsed.missingHeaders.join('、')}
                      </span>
                    </div>
                  )}

                  <div className="overflow-x-auto border border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="px-3 py-2">列</th>
                          <th className="px-3 py-2">兵籍代碼</th>
                          <th className="px-3 py-2">姓名</th>
                          <th className="px-3 py-2">階級／職稱</th>
                          <th className="px-3 py-2">現員主專</th>
                          <th className="px-3 py-2">詞綴格式檢核</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {parsed.rows.slice(0, 50).map((r) => (
                          <tr key={r.rowIndex} className="hover:bg-slate-800/30">
                            <td className="px-3 py-2 font-mono text-slate-400">R{r.rowIndex}</td>
                            <td className="px-3 py-2 font-mono text-sky-300">{r.service_no || '—'}</td>
                            <td className="px-3 py-2 font-bold text-white">{r.full_name}</td>
                            <td className="px-3 py-2 text-slate-200">
                              {r.rank} · {r.duty_title}
                            </td>
                            <td className="px-3 py-2 text-slate-300">{r.mos_specialty || '—'}</td>
                            <td className="px-3 py-2">
                              {r.affixIssues.length === 0 ? (
                                <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  符合年籍冊詞綴
                                </span>
                              ) : (
                                <span className="text-amber-300">
                                  ⚠ {r.affixIssues.slice(0, 2).join('；')}
                                  {r.affixIssues.length > 2 ? `（等 ${r.affixIssues.length} 項）` : ''}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {parsed.rows.length > 50 && (
                      <div className="px-3 py-2 text-center text-slate-400 bg-slate-950/60">
                        僅預覽前 50 筆（共 {parsed.rows.length} 筆將全數匯入）
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            auditSummary && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                    <div className="text-slate-400">檢核範圍總人數</div>
                    <div className="text-xl font-bold text-white tabular-nums">
                      {auditSummary.total} 員
                    </div>
                  </div>
                  <div className="bg-slate-950/80 border border-emerald-500/35 rounded-xl p-3">
                    <div className="text-emerald-300">符合年籍冊詞綴格式</div>
                    <div className="text-xl font-bold text-emerald-400 tabular-nums">
                      {auditSummary.compliantCount} 員（已匯入年籍冊 {auditSummary.withNianjiCount} 員）
                    </div>
                  </div>
                  <div className="bg-slate-950/80 border border-amber-500/35 rounded-xl p-3">
                    <div className="text-amber-300">待補齊 [代碼] 詞綴</div>
                    <div className="text-xl font-bold text-amber-300 tabular-nums">
                      {auditSummary.issueItems.length} 員
                    </div>
                  </div>
                </div>

                {auditSummary.issueItems.length === 0 ? (
                  <div className="p-6 text-center text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
                    ✓ 目前檢視範圍內全部人員皆已符合標準年籍冊 [代碼]名稱 詞綴格式！
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="px-3 py-2">兵籍代碼</th>
                          <th className="px-3 py-2">階級／姓名</th>
                          <th className="px-3 py-2">詞綴檢核建議（匯入年籍冊即可自動補齊）</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {auditSummary.issueItems.slice(0, 60).map(({ member, issues }) => (
                          <tr key={member.id} className="hover:bg-slate-800/30">
                            <td className="px-3 py-2 font-mono text-sky-300">
                              {member.service_no || '—'}
                            </td>
                            <td className="px-3 py-2 font-semibold text-white">
                              {member.rank} {member.full_name}
                            </td>
                            <td className="px-3 py-2 text-amber-200">{issues.join('；')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {auditSummary.issueItems.length > 60 && (
                      <div className="px-3 py-2 text-center text-slate-400 bg-slate-950/60">
                        顯示前 60 筆（共 {auditSummary.issueItems.length} 員待補齊詞綴；直接匯出年籍冊時系統亦會自動補齊常用階級詞綴）
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-950/80 border-t border-slate-800 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs"
          >
            關閉
          </button>
          {mode === 'import' && parsed && parsed.rows.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmImport()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy ? '匯入寫入中...' : `確認匯入 ${parsed.rows.length} 員至資料庫`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
