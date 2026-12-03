import { Clock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function PendingApproval() {
  const { profile, signOut, refreshProfile, isDemoMode, signInDemoUser } = useAuth();

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-5">
          {profile ? <Clock className="w-7 h-7" /> : <ShieldAlert className="w-7 h-7" />}
        </div>

        <h2 className="text-xl font-bold text-white">帳號尚未啟用權限</h2>
        <p className="mt-3 text-sm text-slate-400 leading-relaxed">
          {profile
            ? `您好，${profile.display_name || profile.email}！您的帳號目前處於「待審核／停用」狀態，請聯繫系統管理員於後台啟用帳號並指派可存取的單位與模組權限。`
            : '系統無法讀取您的使用者權限設定，請稍後重新整理或聯繫系統管理員。'}
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-2.5 justify-center">
          <button
            type="button"
            onClick={() => void refreshProfile()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium transition"
          >
            <RefreshCw className="w-4 h-4" />
            重新檢查權限
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition"
          >
            <LogOut className="w-4 h-4" />
            登出帳號
          </button>
        </div>

        {isDemoMode && (
          <div className="mt-6 pt-5 border-t border-slate-800">
            <button
              type="button"
              onClick={() => signInDemoUser('aaaa1111-1111-4111-8111-000000000001')}
              className="text-xs text-sky-400 hover:text-sky-300 underline"
            >
              展示模式快捷：切換為「系統管理員」並前往後台開通此帳號
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
