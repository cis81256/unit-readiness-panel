import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { loadDemoStore, saveDemoStore } from '../lib/dataService';
import type { UserProfile } from '../types';

const DEMO_SESSION_KEY = 'unit_readiness_demo_user_id_v1';

interface AuthContextValue {
  profile: UserProfile | null;
  loading: boolean;
  isDemoMode: boolean;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signUpWithPassword: (email: string, password: string, displayName: string) => Promise<string>;
  signInDemoUser: (userId: string) => void;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const isDemoMode = !isSupabaseConfigured;

  const fetchSupabaseProfile = useCallback(async (userId: string): Promise<UserProfile | null> => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (error) {
      console.error('讀取使用者權限資料失敗:', error.message);
      return null;
    }
    return (data as UserProfile | null) ?? null;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (user) {
        const p = await fetchSupabaseProfile(user.id);
        setProfile(p);
      } else {
        setProfile(null);
      }
      return;
    }

    const savedUserId = localStorage.getItem(DEMO_SESSION_KEY);
    if (!savedUserId) {
      setProfile(null);
      return;
    }
    const store = loadDemoStore();
    const found = store.users.find((u) => u.id === savedUserId) ?? null;
    setProfile(found);
  }, [fetchSupabaseProfile]);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      setLoading(true);
      try {
        if (isSupabaseConfigured && supabase) {
          const { data } = await supabase.auth.getSession();
          const user = data.session?.user;
          if (user && active) {
            const p = await fetchSupabaseProfile(user.id);
            if (active) setProfile(p);
          } else if (active) {
            setProfile(null);
          }
        } else {
          const savedUserId = localStorage.getItem(DEMO_SESSION_KEY);
          if (savedUserId) {
            const store = loadDemoStore();
            const found = store.users.find((u) => u.id === savedUserId) ?? null;
            if (active) setProfile(found);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void bootstrap();

    if (isSupabaseConfigured && supabase) {
      const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
        const user = session?.user;
        if (!user) {
          setProfile(null);
          return;
        }
        void fetchSupabaseProfile(user.id).then((p) => {
          if (active) setProfile(p);
        });
      });

      return () => {
        active = false;
        subscription.subscription.unsubscribe();
      };
    }

    return () => {
      active = false;
    };
  }, [fetchSupabaseProfile]);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('請輸入電子郵件與密碼');
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        throw new Error(
          error.message === 'Invalid login credentials'
            ? '帳號或密碼錯誤，請重新確認'
            : `登入失敗：${error.message}`
        );
      }
      if (data.user) {
        const p = await fetchSupabaseProfile(data.user.id);
        setProfile(p);
      }
      return;
    }

    // Demo 模式登入驗證
    const store = loadDemoStore();
    const matched = store.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!matched) {
      throw new Error('展示模式找不到此帳號，請點選下方展示帳號快速登入或先註冊');
    }
    localStorage.setItem(DEMO_SESSION_KEY, matched.id);
    setProfile(matched);
  }, [fetchSupabaseProfile]);

  const signUpWithPassword = useCallback(
    async (email: string, password: string, displayName: string): Promise<string> => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = displayName.trim();
      if (!cleanEmail || !password || !cleanName) {
        throw new Error('請完整填寫姓名、電子郵件與密碼');
      }
      if (password.length < 6) {
        throw new Error('密碼長度至少需 6 碼');
      }

      if (isSupabaseConfigured && supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { display_name: cleanName },
          },
        });
        if (error) {
          throw new Error(`註冊失敗：${error.message}`);
        }
        if (data.session && data.user) {
          const p = await fetchSupabaseProfile(data.user.id);
          setProfile(p);
          return '註冊完成並已自動登入！';
        }
        return '註冊申請已送出！請至信箱確認驗證信（或通知管理員於後台開通權限）。';
      }

      // Demo 模式註冊（建立一個待審核的新帳號）
      const store = loadDemoStore();
      if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
        throw new Error('此電子郵件已註冊');
      }
      const ts = new Date().toISOString();
      const newUser: UserProfile = {
        id: `demo-user-${Date.now()}`,
        email: cleanEmail,
        display_name: cleanName,
        title: '新註冊人員',
        role: 'member',
        is_active: false,
        all_units: false,
        allowed_unit_ids: [],
        can_view_manning: false,
        can_edit_manning: false,
        can_view_personnel: false,
        can_edit_personnel: false,
        can_view_equipment: false,
        can_edit_equipment: false,
        can_view_roster: false,
        can_edit_roster: false,
        can_view_mortuary: false,
        can_edit_mortuary: false,
        can_view_s1_ops: false,
        can_edit_s1_ops: false,
        is_civil_carrier: false,
        is_medic: false,
        can_manage_units: false,
        can_manage_users: false,
        created_at: ts,
        updated_at: ts,
      };
      store.users.push(newUser);
      saveDemoStore(store);
      localStorage.setItem(DEMO_SESSION_KEY, newUser.id);
      setProfile(newUser);
      return '展示模式帳號已建立！目前為待審核狀態，可切換「系統管理員」於後台開通權限。';
    },
    [fetchSupabaseProfile]
  );

  const signInDemoUser = useCallback((userId: string) => {
    const store = loadDemoStore();
    const found = store.users.find((u) => u.id === userId);
    if (!found) return;
    localStorage.setItem(DEMO_SESSION_KEY, found.id);
    setProfile(found);
  }, []);

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    } else {
      localStorage.removeItem(DEMO_SESSION_KEY);
    }
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        isDemoMode,
        signInWithPassword,
        signUpWithPassword,
        signInDemoUser,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth 必須在 AuthProvider 內使用');
  }
  return ctx;
}
