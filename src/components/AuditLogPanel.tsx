import { useEffect, useState } from 'react';
import { ClipboardList, AlertCircle } from 'lucide-react';
import { fetchAuditLogs } from '../lib/dataService';
import { formatDateTime, getModuleLabel } from '../lib/format';
import type { AuditLog } from '../types';

export function AuditLogPanel() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAuditLogs()
      .then((data) => {
        if (active) setLogs(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : '無法讀取異動紀錄');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2.5">
          <ClipboardList className="w-6 h-6 text-sky-400" />
          系統異動稽核紀錄
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          保留最近 100 筆資料編輯、單位異動與帳號權限變更紀錄
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl border bg-rose-500/10 border-rose-500/30 text-rose-200 text-sm">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm text-left">
            <thead className="bg-slate-950/80 text-xs text-slate-400 border-b border-slate-800 whitespace-nowrap">
              <tr>
                <th className="px-5 py-3.5 font-medium">異動時間</th>
                <th className="px-4 py-3.5 font-medium">操作人員</th>
                <th className="px-4 py-3.5 font-medium">所屬模組</th>
                <th className="px-4 py-3.5 font-medium">對象單位</th>
                <th className="px-5 py-3.5 font-medium">異動摘要</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    讀取紀錄中...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                    目前尚無任何異動紀錄
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/40">
                    <td className="px-5 py-3.5 text-xs text-slate-400 whitespace-nowrap font-mono">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-white whitespace-nowrap">
                      {log.actor_name || '系統'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="text-xs px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-sky-300">
                        {getModuleLabel(log.module)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-300 whitespace-nowrap">
                      {log.unit_name || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-300">
                      <span className="text-slate-400 mr-1.5">[{log.action}]</span>
                      {log.summary}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
