-- ============================================================================
-- 單位戰力與編現管理面板 - Supabase PostgreSQL 資料庫架構與 RLS 權限規則
-- 請在 Supabase Dashboard -> SQL Editor 中貼上並執行整份腳本
-- ============================================================================

-- 1. 啟用 UUID 擴充套件
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 2. 建立資料表
-- ============================================================================

-- 2.1 單位主檔 (支援多單位與層級結構)
CREATE TABLE IF NOT EXISTS public.units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  parent_id UUID REFERENCES public.units(id) ON DELETE SET NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.2 使用者資料與細粒度權限表
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  is_active BOOLEAN NOT NULL DEFAULT false,
  -- 單位存取範圍
  all_units BOOLEAN NOT NULL DEFAULT false,
  allowed_unit_ids UUID[] NOT NULL DEFAULT '{}',
  -- 模組別權限（每個內容可分別管理）
  can_view_manning BOOLEAN NOT NULL DEFAULT false,
  can_edit_manning BOOLEAN NOT NULL DEFAULT false,
  can_view_personnel BOOLEAN NOT NULL DEFAULT false,
  can_edit_personnel BOOLEAN NOT NULL DEFAULT false,
  can_view_equipment BOOLEAN NOT NULL DEFAULT false,
  can_edit_equipment BOOLEAN NOT NULL DEFAULT false,
  -- 後台管理權限
  can_manage_units BOOLEAN NOT NULL DEFAULT false,
  can_manage_users BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.3 單位編現 (編制、現員、編現比由現員/編制計算)
CREATE TABLE IF NOT EXISTS public.unit_manning (
  unit_id UUID PRIMARY KEY REFERENCES public.units(id) ON DELETE CASCADE,
  authorized_count INTEGER NOT NULL DEFAULT 0 CHECK (authorized_count >= 0),
  current_count INTEGER NOT NULL DEFAULT 0 CHECK (current_count >= 0),
  notes TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.4 現員狀態 (存活、輕傷、重傷、死亡、失蹤)
CREATE TABLE IF NOT EXISTS public.personnel_status (
  unit_id UUID PRIMARY KEY REFERENCES public.units(id) ON DELETE CASCADE,
  alive_count INTEGER NOT NULL DEFAULT 0 CHECK (alive_count >= 0),
  minor_injury_count INTEGER NOT NULL DEFAULT 0 CHECK (minor_injury_count >= 0),
  severe_injury_count INTEGER NOT NULL DEFAULT 0 CHECK (severe_injury_count >= 0),
  deceased_count INTEGER NOT NULL DEFAULT 0 CHECK (deceased_count >= 0),
  missing_count INTEGER NOT NULL DEFAULT 0 CHECK (missing_count >= 0),
  notes TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2.5 主戰裝備現況 (戰車、甲車、砲車、輪車；各類別記錄現有數與妥善數)
CREATE TABLE IF NOT EXISTS public.equipment_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('tank', 'armored_vehicle', 'artillery', 'wheeled_vehicle')),
  total_count INTEGER NOT NULL DEFAULT 0 CHECK (total_count >= 0),
  operational_count INTEGER NOT NULL DEFAULT 0 CHECK (operational_count >= 0 AND operational_count <= total_count),
  notes TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (unit_id, category)
);

-- 2.6 系統異動稽核紀錄
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL DEFAULT '',
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  unit_id UUID REFERENCES public.units(id) ON DELETE SET NULL,
  unit_name TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_equipment_unit_id ON public.equipment_status(unit_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- ============================================================================
-- 3. 自動化 Trigger（更新時間戳、新建單位自動初始化模組資料、首次註冊自動為管理員）
-- ============================================================================

-- 3.1 自動維護 updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_units_updated_at ON public.units;
CREATE TRIGGER trg_units_updated_at
  BEFORE UPDATE ON public.units
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_unit_manning_updated_at ON public.unit_manning;
CREATE TRIGGER trg_unit_manning_updated_at
  BEFORE UPDATE ON public.unit_manning
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_personnel_status_updated_at ON public.personnel_status;
CREATE TRIGGER trg_personnel_status_updated_at
  BEFORE UPDATE ON public.personnel_status
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_equipment_status_updated_at ON public.equipment_status;
CREATE TRIGGER trg_equipment_status_updated_at
  BEFORE UPDATE ON public.equipment_status
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.2 建立單位時自動建立對應的編現、現員狀態與四類裝備初始資料列
CREATE OR REPLACE FUNCTION public.init_unit_records()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.unit_manning (unit_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO public.personnel_status (unit_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO public.equipment_status (unit_id, category)
  VALUES
    (NEW.id, 'tank'),
    (NEW.id, 'armored_vehicle'),
    (NEW.id, 'artillery'),
    (NEW.id, 'wheeled_vehicle')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_units_init_records ON public.units;
CREATE TRIGGER trg_units_init_records
  AFTER INSERT ON public.units
  FOR EACH ROW EXECUTE FUNCTION public.init_unit_records();

-- 3.3 新註冊使用者自動建立 user_profiles
-- 第一位註冊者將自動成為系統管理員並立即啟用；後續註冊者須待管理員於後台啟用並指派權限
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_first_user BOOLEAN;
  raw_name TEXT;
BEGIN
  SELECT NOT EXISTS (SELECT 1 FROM public.user_profiles) INTO is_first_user;
  raw_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data ->> 'display_name', ''),
    split_part(COALESCE(NEW.email, ''), '@', 1)
  );

  INSERT INTO public.user_profiles (
    id,
    email,
    display_name,
    title,
    role,
    is_active,
    all_units,
    can_view_manning,
    can_edit_manning,
    can_view_personnel,
    can_edit_personnel,
    can_view_equipment,
    can_edit_equipment,
    can_manage_units,
    can_manage_users
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    raw_name,
    CASE WHEN is_first_user THEN '系統管理員' ELSE '待審核人員' END,
    CASE WHEN is_first_user THEN 'admin' ELSE 'member' END,
    is_first_user,
    is_first_user,
    is_first_user,
    is_first_user,
    is_first_user,
    is_first_user,
    is_first_user,
    is_first_user,
    is_first_user,
    is_first_user
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 4. RLS 權限檢查函式 (使用 SECURITY DEFINER 避免 RLS 遞迴查詢)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND is_active = true
      AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_users_fn()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND is_active = true
      AND (role = 'admin' OR can_manage_users = true)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_units_fn()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND is_active = true
      AND (role = 'admin' OR can_manage_units = true)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_unit_fn(p_unit_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND is_active = true
      AND (
        role = 'admin'
        OR all_units = true
        OR p_unit_id = ANY(allowed_unit_ids)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.has_module_perm_fn(p_module TEXT, p_action TEXT, p_unit_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.user_profiles%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.user_profiles WHERE id = auth.uid();
  IF NOT FOUND OR p.is_active = false THEN
    RETURN false;
  END IF;

  IF p.role = 'admin' THEN
    RETURN true;
  END IF;

  IF NOT (p.all_units = true OR p_unit_id = ANY(p.allowed_unit_ids)) THEN
    RETURN false;
  END IF;

  IF p_module = 'manning' THEN
    RETURN CASE WHEN p_action = 'edit' THEN p.can_edit_manning ELSE (p.can_view_manning OR p.can_edit_manning) END;
  ELSIF p_module = 'personnel' THEN
    RETURN CASE WHEN p_action = 'edit' THEN p.can_edit_personnel ELSE (p.can_view_personnel OR p.can_edit_personnel) END;
  ELSIF p_module = 'equipment' THEN
    RETURN CASE WHEN p_action = 'edit' THEN p.can_edit_equipment ELSE (p.can_view_equipment OR p.can_edit_equipment) END;
  END IF;

  RETURN false;
END;
$$;

-- ============================================================================
-- 5. 啟用並設定 Row Level Security (RLS) 規則
-- ============================================================================

ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unit_manning ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personnel_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 5.1 units
DROP POLICY IF EXISTS "units_select" ON public.units;
CREATE POLICY "units_select" ON public.units
  FOR SELECT TO authenticated
  USING (public.can_access_unit_fn(id) OR public.can_manage_units_fn() OR public.can_manage_users_fn());

DROP POLICY IF EXISTS "units_insert" ON public.units;
CREATE POLICY "units_insert" ON public.units
  FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_units_fn());

DROP POLICY IF EXISTS "units_update" ON public.units;
CREATE POLICY "units_update" ON public.units
  FOR UPDATE TO authenticated
  USING (public.can_manage_units_fn())
  WITH CHECK (public.can_manage_units_fn());

DROP POLICY IF EXISTS "units_delete" ON public.units;
CREATE POLICY "units_delete" ON public.units
  FOR DELETE TO authenticated
  USING (public.can_manage_units_fn());

-- 5.2 user_profiles
DROP POLICY IF EXISTS "profiles_select" ON public.user_profiles;
CREATE POLICY "profiles_select" ON public.user_profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.can_manage_users_fn());

DROP POLICY IF EXISTS "profiles_update" ON public.user_profiles;
CREATE POLICY "profiles_update" ON public.user_profiles
  FOR UPDATE TO authenticated
  USING (public.can_manage_users_fn())
  WITH CHECK (public.can_manage_users_fn());

-- 5.3 unit_manning
DROP POLICY IF EXISTS "manning_select" ON public.unit_manning;
CREATE POLICY "manning_select" ON public.unit_manning
  FOR SELECT TO authenticated
  USING (public.has_module_perm_fn('manning', 'view', unit_id));

DROP POLICY IF EXISTS "manning_update" ON public.unit_manning;
CREATE POLICY "manning_update" ON public.unit_manning
  FOR UPDATE TO authenticated
  USING (public.has_module_perm_fn('manning', 'edit', unit_id))
  WITH CHECK (public.has_module_perm_fn('manning', 'edit', unit_id));

DROP POLICY IF EXISTS "manning_insert" ON public.unit_manning;
CREATE POLICY "manning_insert" ON public.unit_manning
  FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm_fn('manning', 'edit', unit_id));

-- 5.4 personnel_status
DROP POLICY IF EXISTS "personnel_select" ON public.personnel_status;
CREATE POLICY "personnel_select" ON public.personnel_status
  FOR SELECT TO authenticated
  USING (public.has_module_perm_fn('personnel', 'view', unit_id));

DROP POLICY IF EXISTS "personnel_update" ON public.personnel_status;
CREATE POLICY "personnel_update" ON public.personnel_status
  FOR UPDATE TO authenticated
  USING (public.has_module_perm_fn('personnel', 'edit', unit_id))
  WITH CHECK (public.has_module_perm_fn('personnel', 'edit', unit_id));

DROP POLICY IF EXISTS "personnel_insert" ON public.personnel_status;
CREATE POLICY "personnel_insert" ON public.personnel_status
  FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm_fn('personnel', 'edit', unit_id));

-- 5.5 equipment_status
DROP POLICY IF EXISTS "equipment_select" ON public.equipment_status;
CREATE POLICY "equipment_select" ON public.equipment_status
  FOR SELECT TO authenticated
  USING (public.has_module_perm_fn('equipment', 'view', unit_id));

DROP POLICY IF EXISTS "equipment_update" ON public.equipment_status;
CREATE POLICY "equipment_update" ON public.equipment_status
  FOR UPDATE TO authenticated
  USING (public.has_module_perm_fn('equipment', 'edit', unit_id))
  WITH CHECK (public.has_module_perm_fn('equipment', 'edit', unit_id));

DROP POLICY IF EXISTS "equipment_insert" ON public.equipment_status;
CREATE POLICY "equipment_insert" ON public.equipment_status
  FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm_fn('equipment', 'edit', unit_id));

-- 5.6 audit_logs
DROP POLICY IF EXISTS "audit_select" ON public.audit_logs;
CREATE POLICY "audit_select" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.can_manage_users_fn() OR public.is_active_admin());

DROP POLICY IF EXISTS "audit_insert" ON public.audit_logs;
CREATE POLICY "audit_insert" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles
      WHERE id = auth.uid() AND is_active = true
    )
  );

-- ============================================================================
-- 6. 預設範例單位與初始資料（可自由修改或於網站後台調整）
-- ============================================================================

DO $$
DECLARE
  v_hq UUID;
  v_tk1 UUID;
  v_ifv1 UUID;
  v_art1 UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.units) THEN
    INSERT INTO public.units (code, name, description, sort_order)
    VALUES ('HQ', '旅部連', '指揮與幕僚支援單位', 1)
    RETURNING id INTO v_hq;

    INSERT INTO public.units (code, name, parent_id, description, sort_order)
    VALUES ('TK1', '戰車第一連', v_hq, '主力裝甲打擊單位', 2)
    RETURNING id INTO v_tk1;

    INSERT INTO public.units (code, name, parent_id, description, sort_order)
    VALUES ('IFV1', '機步第一營', v_hq, '機械化步兵機動單位', 3)
    RETURNING id INTO v_ifv1;

    INSERT INTO public.units (code, name, parent_id, description, sort_order)
    VALUES ('ART1', '砲兵第一連', v_hq, '火力支援與壓制單位', 4)
    RETURNING id INTO v_art1;

    -- 更新編現範例數據
    UPDATE public.unit_manning SET authorized_count = 120, current_count = 112 WHERE unit_id = v_hq;
    UPDATE public.unit_manning SET authorized_count = 105, current_count = 94  WHERE unit_id = v_tk1;
    UPDATE public.unit_manning SET authorized_count = 360, current_count = 318 WHERE unit_id = v_ifv1;
    UPDATE public.unit_manning SET authorized_count = 140, current_count = 126 WHERE unit_id = v_art1;

    -- 更新現員狀態範例數據
    UPDATE public.personnel_status SET alive_count = 110, minor_injury_count = 2, severe_injury_count = 0, deceased_count = 0, missing_count = 0 WHERE unit_id = v_hq;
    UPDATE public.personnel_status SET alive_count = 88,  minor_injury_count = 4, severe_injury_count = 1, deceased_count = 0, missing_count = 1 WHERE unit_id = v_tk1;
    UPDATE public.personnel_status SET alive_count = 305, minor_injury_count = 9, severe_injury_count = 3, deceased_count = 1, missing_count = 0 WHERE unit_id = v_ifv1;
    UPDATE public.personnel_status SET alive_count = 122, minor_injury_count = 3, severe_injury_count = 1, deceased_count = 0, missing_count = 0 WHERE unit_id = v_art1;

    -- 更新主戰裝備範例數據
    UPDATE public.equipment_status SET total_count = 0,  operational_count = 0  WHERE unit_id = v_hq   AND category = 'tank';
    UPDATE public.equipment_status SET total_count = 4,  operational_count = 4  WHERE unit_id = v_hq   AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 0,  operational_count = 0  WHERE unit_id = v_hq   AND category = 'artillery';
    UPDATE public.equipment_status SET total_count = 18, operational_count = 17 WHERE unit_id = v_hq   AND category = 'wheeled_vehicle';

    UPDATE public.equipment_status SET total_count = 14, operational_count = 12 WHERE unit_id = v_tk1  AND category = 'tank';
    UPDATE public.equipment_status SET total_count = 4,  operational_count = 4  WHERE unit_id = v_tk1  AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 0,  operational_count = 0  WHERE unit_id = v_tk1  AND category = 'artillery';
    UPDATE public.equipment_status SET total_count = 10, operational_count = 9  WHERE unit_id = v_tk1  AND category = 'wheeled_vehicle';

    UPDATE public.equipment_status SET total_count = 0,  operational_count = 0  WHERE unit_id = v_ifv1 AND category = 'tank';
    UPDATE public.equipment_status SET total_count = 36, operational_count = 31 WHERE unit_id = v_ifv1 AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 6,  operational_count = 5  WHERE unit_id = v_ifv1 AND category = 'artillery';
    UPDATE public.equipment_status SET total_count = 28, operational_count = 25 WHERE unit_id = v_ifv1 AND category = 'wheeled_vehicle';

    UPDATE public.equipment_status SET total_count = 0,  operational_count = 0  WHERE unit_id = v_art1 AND category = 'tank';
    UPDATE public.equipment_status SET total_count = 6,  operational_count = 5  WHERE unit_id = v_art1 AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 12, operational_count = 11 WHERE unit_id = v_art1 AND category = 'artillery';
    UPDATE public.equipment_status SET total_count = 16, operational_count = 14 WHERE unit_id = v_art1 AND category = 'wheeled_vehicle';
  END IF;
END $$;
