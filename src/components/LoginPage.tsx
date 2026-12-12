import { useState, type FormEvent } from 'react';
import { ShieldCheck, LogIn, UserPlus, AlertCircle, CheckCircle2, Sparkles, Database } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DEMO_ACCOUNT_PRESETS } from '../lib/demoData';

export function LoginPage() {
  const { isDemoMode, signInWithPassword, signUpWithPassword, signInDemoUser } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithPassword(email, password);
      } else {
        const msg = await signUpWithPassword(email, password, displayName);
        setInfoMsg(msg);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '操作發生錯誤，請稍後再試');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden">
      {/* 背景格線裝飾 */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(14,165,233,0.22), transparent 45%), radial-gradient(circle at 80% 80%, rgba(16,185,129,0.16), transparent 45%)',
        }}
      />

      <div className="w-full max-w-4xl relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 左側：系統簡介與模式狀態 */}
        <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-300 text-xs font-medium mb-6">
              <ShieldCheck className="w-4 h-4" />
              <span>授權人員專用管制系統</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              單位戰力與編現管理面板
            </h1>
            <p className="mt-3 text-sm text-slate-400 leading-relaxed">
              整合多單位「單位編現」、「現員狀態」、「人員名冊」、「主戰裝備」、「人事報表」、「野戰檢傷」與「軍墓勤務」即時回報與統計，搭配模組別與單位別細粒度權限控管。
            </p>

            <div className="mt-6 space-y-3 text-xs text-slate-300">
              <div className="flex items-start gap-2.5 bg-slate-950/70 border border-slate-800/80 rounded-xl p-3">
                <span className="w-2 h-2 rounded-full bg-sky-400 mt-1.5 shrink-0" />
                <div>
                  <div className="font-semibold text-slate-100">單位編現與人事作業</div>
                  <div className="text-slate-400 mt-0.5">編制、現員、編現比、戰鬥人員日報表與兵員補充申請</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5 bg-slate-950/70 border border-slate-800/80 rounded-xl p-3">
                <span className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                <div>
                  <div className="font-semibold text-slate-100">現員狀態、檢傷與軍墓管制</div>
                  <div className="text-slate-400 mt-0.5">存活、輕傷、重傷、死亡、失蹤、被俘六項連動與冷鏈交接</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5 bg-slate-950/70 border border-slate-800/80 rounded-xl p-3">
                <span className="w-2 h-2 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                <div>
                  <div className="font-semibold text-slate-100">主戰裝備妥善</div>
                  <div className="text-slate-400 mt-0.5">戰車、甲車、砲車、輪車、無人機現有數、妥善數與妥善率</div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-800">
            {isDemoMode ? (
              <div className="flex items-start gap-2.5 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">目前為「離線展示模式」</div>
                  <div className="text-amber-200/80 mt-0.5 leading-relaxed">
                    尚未偵測到 Supabase 環境變數，資料將暫存於本機瀏覽器。設定{' '}
                    <code className="text-amber-100">VITE_SUPABASE_URL</code> 後將自動切換為雲端多人同步模式。
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3">
                <Database className="w-4 h-4 shrink-0" />
                <span>已連線至 Supabase 雲端認證與即時資料庫</span>
              </div>
            )}
          </div>
        </div>

        {/* 右側：登入／註冊表單 */}
        <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg transition ${
                  mode === 'login'
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LogIn className="w-4 h-4" />
                帳號登入
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-lg transition ${
                  mode === 'signup'
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                申請帳號
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 px-3.5 py-3 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 px-3.5 py-3 text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                <span>{infoMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    姓名／級職顯示名稱
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="例如：王小明 上尉"
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  電子郵件帳號
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  密碼
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? '至少 6 碼' : '請輸入密碼'}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold py-2.5 text-sm transition shadow-lg shadow-sky-900/30"
              >
                {submitting ? '處理中...' : mode === 'login' ? '登入系統' : '送出註冊申請'}
              </button>

              {mode === 'signup' && (
                <p className="text-xs text-slate-400 leading-relaxed">
                  提示：系統第一位註冊的帳號會自動成為「系統管理員」；後續註冊帳號需由管理員在後台啟用並指派單位與模組權限。
                </p>
              )}
            </form>
          </div>

          {/* 展示模式快速體驗角色 */}
          {isDemoMode && (
            <div className="mt-7 pt-6 border-t border-slate-800">
              <div className="text-xs font-semibold text-slate-300 mb-3 flex items-center justify-between">
                <span>離線展示模式 — 快速切換測試帳號</span>
                <span className="text-slate-500 font-normal">點選直接登入體驗權限差異</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DEMO_ACCOUNT_PRESETS.map((preset) => (
                  <button
                    key={preset.profile.id}
                    type="button"
                    onClick={() => signInDemoUser(preset.profile.id)}
                    className="text-left p-3 rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-100 group-hover:text-sky-300">
                        {preset.profile.display_name}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30">
                        {preset.badge}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1">{preset.profile.title}</div>
                    <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                      {preset.summary}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
