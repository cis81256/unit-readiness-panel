-- ============================================================================
-- 單位戰力、編現與人員名冊管理面板 (v2) - Supabase PostgreSQL 完整資料庫架構
-- 適用：全新 Supabase 專案（若已建置舊版 v1，請改執行 migration_v2_roster.sql）
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. 資料表定義
-- ============================================================================

-- 1.1 多層級單位主檔（旅 -> 營 -> 連 -> 排/組）
CREATE TABLE IF NOT EXISTS public.units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'company' CHECK (level IN ('brigade', 'battalion', 'company', 'platoon')),
  parent_id UUID REFERENCES public.units(id) ON DELETE SET NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.2 使用者資料與細粒度權限表（支援階層授權向下繼承）
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  is_active BOOLEAN NOT NULL DEFAULT false,
  all_units BOOLEAN NOT NULL DEFAULT false,
  allowed_unit_ids UUID[] NOT NULL DEFAULT '{}',
  can_view_manning BOOLEAN NOT NULL DEFAULT false,
  can_edit_manning BOOLEAN NOT NULL DEFAULT false,
  can_view_personnel BOOLEAN NOT NULL DEFAULT false,
  can_edit_personnel BOOLEAN NOT NULL DEFAULT false,
  can_view_equipment BOOLEAN NOT NULL DEFAULT false,
  can_edit_equipment BOOLEAN NOT NULL DEFAULT false,
  can_view_roster BOOLEAN NOT NULL DEFAULT false,
  can_edit_roster BOOLEAN NOT NULL DEFAULT false,
  can_manage_units BOOLEAN NOT NULL DEFAULT false,
  can_manage_users BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.3 單位編現
CREATE TABLE IF NOT EXISTS public.unit_manning (
  unit_id UUID PRIMARY KEY REFERENCES public.units(id) ON DELETE CASCADE,
  authorized_count INTEGER NOT NULL DEFAULT 0 CHECK (authorized_count >= 0),
  current_count INTEGER NOT NULL DEFAULT 0 CHECK (current_count >= 0),
  notes TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.4 現員狀態彙總（單位建立名冊後自動由名冊同步）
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

-- 1.5 主戰裝備現況
CREATE TABLE IF NOT EXISTS public.equipment_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('tank', 'armored_vehicle', 'artillery', 'wheeled_vehicle', 'uav')),
  total_count INTEGER NOT NULL DEFAULT 0 CHECK (total_count >= 0),
  operational_count INTEGER NOT NULL DEFAULT 0 CHECK (operational_count >= 0 AND operational_count <= total_count),
  notes TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (unit_id, category)
);

-- 1.6 單位個人名冊（含個資、即時狀態、地點座標與未來擴充欄位）
CREATE TABLE IF NOT EXISTS public.personnel_roster (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  rank TEXT NOT NULL DEFAULT '',
  duty_title TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL,
  mos_specialty TEXT NOT NULL DEFAULT '',
  blood_type TEXT NOT NULL DEFAULT '未知',
  birth_date TEXT NOT NULL DEFAULT '',
  service_no TEXT NOT NULL DEFAULT '',
  emergency_contact TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'alive' CHECK (status IN ('alive', 'minor_injury', 'severe_injury', 'deceased', 'missing')),
  status_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  location_name TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  mgrs TEXT NOT NULL DEFAULT '',
  status_notes TEXT NOT NULL DEFAULT '',
  extra_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.7 個人狀態變更歷程（完整記錄每次狀態標記之時間、座標地點與附記）
CREATE TABLE IF NOT EXISTS public.personnel_status_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  roster_id UUID NOT NULL REFERENCES public.personnel_roster(id) ON DELETE CASCADE,
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  person_name TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  event_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  location_name TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  mgrs TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  recorded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  recorded_by_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 1.8 系統異動稽核紀錄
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

CREATE INDEX IF NOT EXISTS idx_units_parent_id ON public.units(parent_id);
CREATE INDEX IF NOT EXISTS idx_equipment_unit_id ON public.equipment_status(unit_id);
CREATE INDEX IF NOT EXISTS idx_roster_unit_id ON public.personnel_roster(unit_id);
CREATE INDEX IF NOT EXISTS idx_roster_status ON public.personnel_roster(status);
CREATE INDEX IF NOT EXISTS idx_status_events_unit_time ON public.personnel_status_events(unit_id, event_time DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- ============================================================================
-- 2. 自動化 Trigger
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_units_updated_at ON public.units;
CREATE TRIGGER trg_units_updated_at BEFORE UPDATE ON public.units FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at BEFORE UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_unit_manning_updated_at ON public.unit_manning;
CREATE TRIGGER trg_unit_manning_updated_at BEFORE UPDATE ON public.unit_manning FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_personnel_status_updated_at ON public.personnel_status;
CREATE TRIGGER trg_personnel_status_updated_at BEFORE UPDATE ON public.personnel_status FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_equipment_status_updated_at ON public.equipment_status;
CREATE TRIGGER trg_equipment_status_updated_at BEFORE UPDATE ON public.equipment_status FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_roster_updated_at ON public.personnel_roster;
CREATE TRIGGER trg_roster_updated_at BEFORE UPDATE ON public.personnel_roster FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 建立單位時自動初始化對應資料列
CREATE OR REPLACE FUNCTION public.init_unit_records()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.unit_manning (unit_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO public.personnel_status (unit_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  INSERT INTO public.equipment_status (unit_id, category)
  VALUES
    (NEW.id, 'tank'),
    (NEW.id, 'armored_vehicle'),
    (NEW.id, 'artillery'),
    (NEW.id, 'wheeled_vehicle'),
    (NEW.id, 'uav')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_units_init_records ON public.units;
CREATE TRIGGER trg_units_init_records AFTER INSERT ON public.units FOR EACH ROW EXECUTE FUNCTION public.init_unit_records();

-- 名冊變動時自動同步該單位之現員狀態 (personnel_status) 與現員數 (unit_manning.current_count)
CREATE OR REPLACE FUNCTION public.recalc_unit_from_roster(p_unit_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_total INTEGER;
  v_alive INTEGER;
  v_minor INTEGER;
  v_severe INTEGER;
  v_deceased INTEGER;
  v_missing INTEGER;
BEGIN
  IF p_unit_id IS NULL THEN
    RETURN;
  END IF;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE status = 'alive'),
    COUNT(*) FILTER (WHERE status = 'minor_injury'),
    COUNT(*) FILTER (WHERE status = 'severe_injury'),
    COUNT(*) FILTER (WHERE status = 'deceased'),
    COUNT(*) FILTER (WHERE status = 'missing')
  INTO v_total, v_alive, v_minor, v_severe, v_deceased, v_missing
  FROM public.personnel_roster
  WHERE unit_id = p_unit_id;

  -- 若該單位已建立名冊（>= 1 員），自動即時同步至現員狀態與單位現員數
  IF v_total > 0 THEN
    INSERT INTO public.personnel_status (
      unit_id, alive_count, minor_injury_count, severe_injury_count, deceased_count, missing_count, notes
    )
    VALUES (
      p_unit_id, v_alive, v_minor, v_severe, v_deceased, v_missing,
      '由單位名冊即時同步（共 ' || v_total || ' 員）'
    )
    ON CONFLICT (unit_id) DO UPDATE SET
      alive_count = EXCLUDED.alive_count,
      minor_injury_count = EXCLUDED.minor_injury_count,
      severe_injury_count = EXCLUDED.severe_injury_count,
      deceased_count = EXCLUDED.deceased_count,
      missing_count = EXCLUDED.missing_count,
      notes = EXCLUDED.notes,
      updated_at = now();

    UPDATE public.unit_manning
    SET current_count = v_total,
        updated_at = now()
    WHERE unit_id = p_unit_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_sync_roster_fn()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recalc_unit_from_roster(OLD.unit_id);
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.unit_id IS DISTINCT FROM NEW.unit_id THEN
      PERFORM public.recalc_unit_from_roster(OLD.unit_id);
    END IF;
    PERFORM public.recalc_unit_from_roster(NEW.unit_id);
    RETURN NEW;
  ELSE
    PERFORM public.recalc_unit_from_roster(NEW.unit_id);
    RETURN NEW;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_roster_sync_counts ON public.personnel_roster;
CREATE TRIGGER trg_roster_sync_counts
  AFTER INSERT OR UPDATE OF unit_id, status OR DELETE ON public.personnel_roster
  FOR EACH ROW EXECUTE FUNCTION public.trg_sync_roster_fn();

-- 新註冊使用者自動建立 user_profiles（首位註冊者自動為最高權限管理員）
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    id, email, display_name, title, role, is_active, all_units,
    can_view_manning, can_edit_manning,
    can_view_personnel, can_edit_personnel,
    can_view_equipment, can_edit_equipment,
    can_view_roster, can_edit_roster,
    can_manage_units, can_manage_users
  )
  VALUES (
    NEW.id, COALESCE(NEW.email, ''), raw_name,
    CASE WHEN is_first_user THEN '系統管理員' ELSE '待審核人員' END,
    CASE WHEN is_first_user THEN 'admin' ELSE 'member' END,
    is_first_user, is_first_user,
    is_first_user, is_first_user,
    is_first_user, is_first_user,
    is_first_user, is_first_user,
    is_first_user, is_first_user,
    is_first_user, is_first_user
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 3. 階層式 RLS 權限檢查函式（授權上級單位自動向下繼承下屬單位權限）
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND is_active = true AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_users_fn()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND is_active = true AND (role = 'admin' OR can_manage_users = true)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_units_fn()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND is_active = true AND (role = 'admin' OR can_manage_units = true)
  );
$$;

-- 遞迴往上查父節點：只要自己或任一上級單位在 allowed_unit_ids 中即具存取權
CREATE OR REPLACE FUNCTION public.can_access_unit_fn(p_unit_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH RECURSIVE ancestors AS (
    SELECT id, parent_id FROM public.units WHERE id = p_unit_id
    UNION ALL
    SELECT u.id, u.parent_id FROM public.units u
    INNER JOIN ancestors a ON u.id = a.parent_id
  )
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid()
      AND up.is_active = true
      AND (
        up.role = 'admin'
        OR up.all_units = true
        OR EXISTS (SELECT 1 FROM ancestors anc WHERE anc.id = ANY(up.allowed_unit_ids))
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.has_module_perm_fn(p_module TEXT, p_action TEXT, p_unit_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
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

  IF NOT public.can_access_unit_fn(p_unit_id) THEN
    RETURN false;
  END IF;

  IF p_module = 'manning' THEN
    RETURN CASE WHEN p_action = 'edit' THEN p.can_edit_manning ELSE (p.can_view_manning OR p.can_edit_manning) END;
  ELSIF p_module = 'personnel' THEN
    RETURN CASE WHEN p_action = 'edit' THEN p.can_edit_personnel ELSE (p.can_view_personnel OR p.can_edit_personnel) END;
  ELSIF p_module = 'equipment' THEN
    RETURN CASE WHEN p_action = 'edit' THEN p.can_edit_equipment ELSE (p.can_view_equipment OR p.can_edit_equipment) END;
  ELSIF p_module = 'roster' THEN
    IF p_action = 'edit_profile' THEN
      RETURN p.can_edit_roster;
    ELSIF p_action = 'mark_status' THEN
      RETURN (p.can_edit_roster OR p.can_edit_personnel);
    ELSE
      RETURN (p.can_view_roster OR p.can_edit_roster OR p.can_view_personnel OR p.can_edit_personnel);
    END IF;
  END IF;

  RETURN false;
END;
$$;

-- ============================================================================
-- 4. Row Level Security (RLS) 政策
-- ============================================================================

ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unit_manning ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personnel_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personnel_roster ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personnel_status_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- units
DROP POLICY IF EXISTS "units_select" ON public.units;
CREATE POLICY "units_select" ON public.units FOR SELECT TO authenticated
  USING (public.can_access_unit_fn(id) OR public.can_manage_units_fn() OR public.can_manage_users_fn());

DROP POLICY IF EXISTS "units_insert" ON public.units;
CREATE POLICY "units_insert" ON public.units FOR INSERT TO authenticated WITH CHECK (public.can_manage_units_fn());

DROP POLICY IF EXISTS "units_update" ON public.units;
CREATE POLICY "units_update" ON public.units FOR UPDATE TO authenticated
  USING (public.can_manage_units_fn()) WITH CHECK (public.can_manage_units_fn());

DROP POLICY IF EXISTS "units_delete" ON public.units;
CREATE POLICY "units_delete" ON public.units FOR DELETE TO authenticated USING (public.can_manage_units_fn());

-- user_profiles
DROP POLICY IF EXISTS "profiles_select" ON public.user_profiles;
CREATE POLICY "profiles_select" ON public.user_profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.can_manage_users_fn());

DROP POLICY IF EXISTS "profiles_update" ON public.user_profiles;
CREATE POLICY "profiles_update" ON public.user_profiles FOR UPDATE TO authenticated
  USING (public.can_manage_users_fn()) WITH CHECK (public.can_manage_users_fn());

-- unit_manning
DROP POLICY IF EXISTS "manning_select" ON public.unit_manning;
CREATE POLICY "manning_select" ON public.unit_manning FOR SELECT TO authenticated
  USING (public.has_module_perm_fn('manning', 'view', unit_id));

DROP POLICY IF EXISTS "manning_update" ON public.unit_manning;
CREATE POLICY "manning_update" ON public.unit_manning FOR UPDATE TO authenticated
  USING (public.has_module_perm_fn('manning', 'edit', unit_id))
  WITH CHECK (public.has_module_perm_fn('manning', 'edit', unit_id));

DROP POLICY IF EXISTS "manning_insert" ON public.unit_manning;
CREATE POLICY "manning_insert" ON public.unit_manning FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm_fn('manning', 'edit', unit_id));

-- personnel_status
DROP POLICY IF EXISTS "personnel_select" ON public.personnel_status;
CREATE POLICY "personnel_select" ON public.personnel_status FOR SELECT TO authenticated
  USING (public.has_module_perm_fn('personnel', 'view', unit_id));

DROP POLICY IF EXISTS "personnel_update" ON public.personnel_status;
CREATE POLICY "personnel_update" ON public.personnel_status FOR UPDATE TO authenticated
  USING (public.has_module_perm_fn('personnel', 'edit', unit_id))
  WITH CHECK (public.has_module_perm_fn('personnel', 'edit', unit_id));

DROP POLICY IF EXISTS "personnel_insert" ON public.personnel_status;
CREATE POLICY "personnel_insert" ON public.personnel_status FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm_fn('personnel', 'edit', unit_id));

-- equipment_status
DROP POLICY IF EXISTS "equipment_select" ON public.equipment_status;
CREATE POLICY "equipment_select" ON public.equipment_status FOR SELECT TO authenticated
  USING (public.has_module_perm_fn('equipment', 'view', unit_id));

DROP POLICY IF EXISTS "equipment_update" ON public.equipment_status;
CREATE POLICY "equipment_update" ON public.equipment_status FOR UPDATE TO authenticated
  USING (public.has_module_perm_fn('equipment', 'edit', unit_id))
  WITH CHECK (public.has_module_perm_fn('equipment', 'edit', unit_id));

DROP POLICY IF EXISTS "equipment_insert" ON public.equipment_status;
CREATE POLICY "equipment_insert" ON public.equipment_status FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm_fn('equipment', 'edit', unit_id));

-- personnel_roster
DROP POLICY IF EXISTS "roster_select" ON public.personnel_roster;
CREATE POLICY "roster_select" ON public.personnel_roster FOR SELECT TO authenticated
  USING (public.has_module_perm_fn('roster', 'view', unit_id));

DROP POLICY IF EXISTS "roster_insert" ON public.personnel_roster;
CREATE POLICY "roster_insert" ON public.personnel_roster FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm_fn('roster', 'edit_profile', unit_id));

DROP POLICY IF EXISTS "roster_update" ON public.personnel_roster;
CREATE POLICY "roster_update" ON public.personnel_roster FOR UPDATE TO authenticated
  USING (public.has_module_perm_fn('roster', 'mark_status', unit_id))
  WITH CHECK (public.has_module_perm_fn('roster', 'mark_status', unit_id));

DROP POLICY IF EXISTS "roster_delete" ON public.personnel_roster;
CREATE POLICY "roster_delete" ON public.personnel_roster FOR DELETE TO authenticated
  USING (public.has_module_perm_fn('roster', 'edit_profile', unit_id));

-- personnel_status_events
DROP POLICY IF EXISTS "status_events_select" ON public.personnel_status_events;
CREATE POLICY "status_events_select" ON public.personnel_status_events FOR SELECT TO authenticated
  USING (public.has_module_perm_fn('roster', 'view', unit_id));

DROP POLICY IF EXISTS "status_events_insert" ON public.personnel_status_events;
CREATE POLICY "status_events_insert" ON public.personnel_status_events FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm_fn('roster', 'mark_status', unit_id));

-- audit_logs
DROP POLICY IF EXISTS "audit_select" ON public.audit_logs;
CREATE POLICY "audit_select" ON public.audit_logs FOR SELECT TO authenticated
  USING (public.can_manage_users_fn() OR public.is_active_admin());

DROP POLICY IF EXISTS "audit_insert" ON public.audit_logs;
CREATE POLICY "audit_insert" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND is_active = true));

-- ============================================================================
-- 5. 去機敏化模擬聯兵旅範例編組（參酌美軍 ABCT／國軍聯兵旅準則之虛構數據）
-- ============================================================================

DO $$
DECLARE
  v_bde UUID;
  v_u UUID;
  v_bn UUID;
  v_wpns UUID;
  v_cab1_tk1 UUID;
  v_cab1_snp UUID;
  v_cab1_uav UUID;
  v_bde_hq UUID;
  v_art_b1 UUID;
  i INTEGER;
  bn_names TEXT[] := ARRAY['聯兵一營', '聯兵二營', '聯兵三營'];
  bn_codes TEXT[] := ARRAY['CAB1', 'CAB2', 'CAB3'];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.units) THEN
    -- 頂層：模擬聯兵旅
    INSERT INTO public.units (code, name, level, description, sort_order)
    VALUES ('BDE', '模擬聯兵旅', 'brigade', '虛構演訓用模擬聯兵旅（旅級指揮總覽）', 1)
    RETURNING id INTO v_bde;
    UPDATE public.unit_manning SET authorized_count = 36, current_count = 34, notes = '旅部幕僚組' WHERE unit_id = v_bde;
    UPDATE public.personnel_status SET alive_count = 34 WHERE unit_id = v_bde;
    UPDATE public.equipment_status SET total_count = 2, operational_count = 2 WHERE unit_id = v_bde AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 8, operational_count = 8 WHERE unit_id = v_bde AND category = 'wheeled_vehicle';

    -- 旅直屬連（旅部連、通信連、修護連、工兵連、無人機連）
    INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
    VALUES ('BDE-HQ', '旅部連', 'company', v_bde, '指揮所警衛與行政支援', 10) RETURNING id INTO v_bde_hq;
    UPDATE public.unit_manning SET authorized_count = 118, current_count = 109 WHERE unit_id = v_bde_hq;
    UPDATE public.personnel_status SET alive_count = 107, minor_injury_count = 2 WHERE unit_id = v_bde_hq;
    UPDATE public.equipment_status SET total_count = 4, operational_count = 4 WHERE unit_id = v_bde_hq AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 20, operational_count = 19 WHERE unit_id = v_bde_hq AND category = 'wheeled_vehicle';

    INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
    VALUES ('BDE-SIG', '通信連', 'company', v_bde, '通資電節點與戰術網路維運', 11) RETURNING id INTO v_u;
    UPDATE public.unit_manning SET authorized_count = 92, current_count = 85 WHERE unit_id = v_u;
    UPDATE public.personnel_status SET alive_count = 84, minor_injury_count = 1 WHERE unit_id = v_u;
    UPDATE public.equipment_status SET total_count = 4, operational_count = 4 WHERE unit_id = v_u AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 18, operational_count = 17 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

    INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
    VALUES ('BDE-MNT', '修護連', 'company', v_bde, '野戰三級保修與救濟支援', 12) RETURNING id INTO v_u;
    UPDATE public.unit_manning SET authorized_count = 108, current_count = 96 WHERE unit_id = v_u;
    UPDATE public.personnel_status SET alive_count = 94, minor_injury_count = 2 WHERE unit_id = v_u;
    UPDATE public.equipment_status SET total_count = 4, operational_count = 3 WHERE unit_id = v_u AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 24, operational_count = 21 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

    INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
    VALUES ('BDE-ENG', '工兵連', 'company', v_bde, '機動開障、反機動阻絕與野戰工事', 13) RETURNING id INTO v_u;
    UPDATE public.unit_manning SET authorized_count = 114, current_count = 103 WHERE unit_id = v_u;
    UPDATE public.personnel_status SET alive_count = 100, minor_injury_count = 3 WHERE unit_id = v_u;
    UPDATE public.equipment_status SET total_count = 6, operational_count = 5 WHERE unit_id = v_u AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 16, operational_count = 15 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

    INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
    VALUES ('BDE-UAV', '無人機連', 'company', v_bde, '旅級戰術無人機情監偵與目標獲得', 14) RETURNING id INTO v_u;
    UPDATE public.unit_manning SET authorized_count = 76, current_count = 71 WHERE unit_id = v_u;
    UPDATE public.personnel_status SET alive_count = 71 WHERE unit_id = v_u;
    UPDATE public.equipment_status SET total_count = 14, operational_count = 13 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

    -- 聯兵一、二、三營
    FOR i IN 1..3 LOOP
      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i], bn_names[i], 'battalion', v_bde, '合成機動打擊營（含支援、火力、戰車與機步連）', 20 + i * 10)
      RETURNING id INTO v_bn;
      UPDATE public.unit_manning SET authorized_count = 26, current_count = 24, notes = '營部參謀組' WHERE unit_id = v_bn;
      UPDATE public.personnel_status SET alive_count = 24 WHERE unit_id = v_bn;
      UPDATE public.equipment_status SET total_count = 2, operational_count = 2 WHERE unit_id = v_bn AND category = 'armored_vehicle';
      UPDATE public.equipment_status SET total_count = 4, operational_count = 4 WHERE unit_id = v_bn AND category = 'wheeled_vehicle';

      -- 支援連
      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i] || '-SPT', '支援連', 'company', v_bn, '營級補給、衛勤與保修支援', 20 + i * 10 + 1)
      RETURNING id INTO v_u;
      UPDATE public.unit_manning SET authorized_count = 98 + i * 2, current_count = 89 + i WHERE unit_id = v_u;
      UPDATE public.personnel_status SET alive_count = 87 + i, minor_injury_count = 2 WHERE unit_id = v_u;
      UPDATE public.equipment_status SET total_count = 2, operational_count = 2 WHERE unit_id = v_u AND category = 'armored_vehicle';
      UPDATE public.equipment_status SET total_count = 22, operational_count = 20 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

      -- 火力連（連部 + 監偵組、UAV組、狙擊組、迫砲排）
      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i] || '-WPNS', '火力連', 'company', v_bn, '營級情監偵與直射／曲射火力支援', 20 + i * 10 + 2)
      RETURNING id INTO v_wpns;
      UPDATE public.unit_manning SET authorized_count = 18, current_count = 17, notes = '火力連連部' WHERE unit_id = v_wpns;
      UPDATE public.personnel_status SET alive_count = 17 WHERE unit_id = v_wpns;
      UPDATE public.equipment_status SET total_count = 4, operational_count = 4 WHERE unit_id = v_wpns AND category = 'wheeled_vehicle';

      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i] || '-RECON', '監偵組', 'platoon', v_wpns, '地面偵察與戰場監視', 20 + i * 10 + 3)
      RETURNING id INTO v_u;
      UPDATE public.unit_manning SET authorized_count = 24, current_count = 22 WHERE unit_id = v_u;
      UPDATE public.personnel_status SET alive_count = 21, minor_injury_count = 1 WHERE unit_id = v_u;
      UPDATE public.equipment_status SET total_count = 4, operational_count = 4 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i] || '-UAV', 'UAV組', 'platoon', v_wpns, '近程旋翼／定翼無人機偵照', 20 + i * 10 + 4)
      RETURNING id INTO v_u;
      IF i = 1 THEN v_cab1_uav := v_u; END IF;
      UPDATE public.unit_manning SET authorized_count = 18, current_count = 17 WHERE unit_id = v_u;
      UPDATE public.personnel_status SET alive_count = 17 WHERE unit_id = v_u;
      UPDATE public.equipment_status SET total_count = 3, operational_count = 3 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i] || '-SNP', '狙擊組', 'platoon', v_wpns, '精準射擊與高價值目標觀測', 20 + i * 10 + 5)
      RETURNING id INTO v_u;
      IF i = 1 THEN v_cab1_snp := v_u; END IF;
      UPDATE public.unit_manning SET authorized_count = 16, current_count = 15 WHERE unit_id = v_u;
      UPDATE public.personnel_status SET alive_count = 15 WHERE unit_id = v_u;
      UPDATE public.equipment_status SET total_count = 2, operational_count = 2 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i] || '-MTR', '迫砲排', 'platoon', v_wpns, '120公厘迫砲火力壓制', 20 + i * 10 + 6)
      RETURNING id INTO v_u;
      UPDATE public.unit_manning SET authorized_count = 36, current_count = 33 WHERE unit_id = v_u;
      UPDATE public.personnel_status SET alive_count = 32, minor_injury_count = 1 WHERE unit_id = v_u;
      UPDATE public.equipment_status SET total_count = 6, operational_count = 5 WHERE unit_id = v_u AND category = 'armored_vehicle';
      UPDATE public.equipment_status SET total_count = 6, operational_count = 6 WHERE unit_id = v_u AND category = 'artillery';

      -- 戰車一連
      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i] || '-TK1', '戰車一連', 'company', v_bn, '主力戰車裝甲突擊單位', 20 + i * 10 + 7)
      RETURNING id INTO v_u;
      IF i = 1 THEN v_cab1_tk1 := v_u; END IF;
      UPDATE public.unit_manning SET authorized_count = 70, current_count = 63 WHERE unit_id = v_u;
      UPDATE public.personnel_status SET alive_count = 61, minor_injury_count = 2 WHERE unit_id = v_u;
      UPDATE public.equipment_status SET total_count = 14, operational_count = 12 WHERE unit_id = v_u AND category = 'tank';
      UPDATE public.equipment_status SET total_count = 2, operational_count = 2 WHERE unit_id = v_u AND category = 'armored_vehicle';
      UPDATE public.equipment_status SET total_count = 8, operational_count = 7 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

      -- 戰車二連
      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i] || '-TK2', '戰車二連', 'company', v_bn, '主力戰車裝甲突擊單位', 20 + i * 10 + 8)
      RETURNING id INTO v_u;
      UPDATE public.unit_manning SET authorized_count = 70, current_count = 64 WHERE unit_id = v_u;
      UPDATE public.personnel_status SET alive_count = 63, minor_injury_count = 1 WHERE unit_id = v_u;
      UPDATE public.equipment_status SET total_count = 14, operational_count = 13 WHERE unit_id = v_u AND category = 'tank';
      UPDATE public.equipment_status SET total_count = 2, operational_count = 2 WHERE unit_id = v_u AND category = 'armored_vehicle';
      UPDATE public.equipment_status SET total_count = 8, operational_count = 8 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

      -- 機步連
      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES (bn_codes[i] || '-MECH', '機步連', 'company', v_bn, '裝甲步兵機動協同作戰單位', 20 + i * 10 + 9)
      RETURNING id INTO v_u;
      UPDATE public.unit_manning SET authorized_count = 134, current_count = 121 WHERE unit_id = v_u;
      UPDATE public.personnel_status SET alive_count = 117, minor_injury_count = 3, severe_injury_count = 1 WHERE unit_id = v_u;
      UPDATE public.equipment_status SET total_count = 14, operational_count = 12 WHERE unit_id = v_u AND category = 'armored_vehicle';
      UPDATE public.equipment_status SET total_count = 10, operational_count = 9 WHERE unit_id = v_u AND category = 'wheeled_vehicle';
    END LOOP;

    -- 砲兵營（營部連、砲兵一、二、三連）
    INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
    VALUES ('ARTB', '砲兵營', 'battalion', v_bde, '旅級遠程火力支援營', 70) RETURNING id INTO v_bn;
    UPDATE public.unit_manning SET authorized_count = 24, current_count = 22, notes = '砲兵營部射擊指揮組' WHERE unit_id = v_bn;
    UPDATE public.personnel_status SET alive_count = 22 WHERE unit_id = v_bn;
    UPDATE public.equipment_status SET total_count = 4, operational_count = 4 WHERE unit_id = v_bn AND category = 'wheeled_vehicle';

    INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
    VALUES ('ARTB-HQ', '營部連', 'company', v_bn, '測量、射指與通資支援', 71) RETURNING id INTO v_u;
    UPDATE public.unit_manning SET authorized_count = 94, current_count = 86 WHERE unit_id = v_u;
    UPDATE public.personnel_status SET alive_count = 85, minor_injury_count = 1 WHERE unit_id = v_u;
    UPDATE public.equipment_status SET total_count = 4, operational_count = 4 WHERE unit_id = v_u AND category = 'armored_vehicle';
    UPDATE public.equipment_status SET total_count = 16, operational_count = 15 WHERE unit_id = v_u AND category = 'wheeled_vehicle';

    FOR i IN 1..3 LOOP
      INSERT INTO public.units (code, name, level, parent_id, description, sort_order)
      VALUES ('ARTB-B' || i, '砲兵' || (ARRAY['一','二','三'])[i] || '連', 'company', v_bn, '155公厘自走砲火力連', 71 + i)
      RETURNING id INTO v_u;
      IF i = 1 THEN v_art_b1 := v_u; END IF;
      UPDATE public.unit_manning SET authorized_count = 86, current_count = 79 WHERE unit_id = v_u;
      UPDATE public.personnel_status SET alive_count = 78, minor_injury_count = 1 WHERE unit_id = v_u;
      UPDATE public.equipment_status SET total_count = 2, operational_count = 2 WHERE unit_id = v_u AND category = 'armored_vehicle';
      UPDATE public.equipment_status SET total_count = 6, operational_count = 6 - (CASE WHEN i = 2 THEN 1 ELSE 0 END) WHERE unit_id = v_u AND category = 'artillery';
      UPDATE public.equipment_status SET total_count = 12, operational_count = 11 WHERE unit_id = v_u AND category = 'wheeled_vehicle';
    END LOOP;

    -- 範例個人名冊（寫入後會自動觸發 Trigger 同步對應單位現員狀態）
    INSERT INTO public.personnel_roster
      (unit_id, rank, duty_title, full_name, mos_specialty, blood_type, birth_date, service_no, emergency_contact, status, location_name, latitude, longitude, mgrs, status_notes)
    VALUES
      (v_cab1_tk1, '上尉', '連長', '周柏宇', '裝甲指揮', 'O+', '1993-04-12', 'SIM-1001', '周父 0912-000-101', 'alive', '湖口演訓場北側集結區', 24.892400, 121.043100, '51RUQ 02345 53812', '正常指揮中'),
      (v_cab1_tk1, '中尉', '戰車排長', '陳建宏', '戰車戰術', 'A+', '1996-08-25', 'SIM-1002', '陳母 0912-000-102', 'alive', '湖口演訓場北側集結區', 24.893100, 121.044200, '51RUQ 02456 53889', '第一排陣地完成展開'),
      (v_cab1_tk1, '上士', '戰車車長', '王寶強', '戰車射擊', 'B+', '1994-11-03', 'SIM-1003', '王妻 0912-000-103', 'deceased', '北側高地 215 號陣地', 24.898650, 121.051820, '51RUQ 03231 54500', '模擬演訓遭反裝甲火力擊中判定陣亡，已標記座標並通報後送組'),
      (v_cab1_tk1, '中士', '戰車駕駛', '張家豪', '裝甲駕駛', 'AB+', '1998-02-19', 'SIM-1004', '張母 0912-000-104', 'minor_injury', '北側高地 215 號陣地', 24.898410, 121.051600, '51RUQ 03208 54474', '右肩擦挫傷，現場簡易包紮後待後送'),
      (v_cab1_tk1, '下士', '裝填手', '李宗翰', '戰車武器操作', 'O-', '2000-06-14', 'SIM-1005', '李父 0912-000-105', 'alive', '湖口演訓場北側集結區', 24.892800, 121.043500, '', '正常執勤'),
      (v_cab1_snp, '上士', '狙擊組長', '黃國峰', '精準射擊與觀測', 'A+', '1995-03-08', 'SIM-2001', '黃姐 0912-000-201', 'alive', '東側觀測稜線 304 高地', 24.901200, 121.062100, '51RUQ 04271 54779', '持續監視正面通路'),
      (v_cab1_snp, '中士', '觀測手', '劉冠廷', '戰場觀測通信', 'B+', '1997-09-21', 'SIM-2002', '劉母 0912-000-202', 'missing', '東側樹林轉移路線', 24.904500, 121.065800, '51RUQ 04646 55143', '於轉移陣地時通聯中斷，已標定最後定位座標協尋中'),
      (v_cab1_uav, '中尉', 'UAV組長', '林佳蓉', '無人機任務規劃', 'O+', '1997-01-17', 'SIM-2101', '林父 0912-000-211', 'alive', '營部後方起降點', 24.889100, 121.039800, '', '執行空中偵照任務中'),
      (v_bde_hq, '少校', '旅部連長', '鄭文凱', '指揮所作業', 'A-', '1990-12-05', 'SIM-0101', '鄭妻 0912-000-011', 'alive', '旅主指揮所', 24.885200, 121.031500, '', '旅指揮所開設完成'),
      (v_art_b1, '上尉', '砲兵一連長', '吳承恩', '野戰砲兵射指', 'B+', '1992-07-30', 'SIM-4101', '吳父 0912-000-411', 'alive', '南側砲兵陣地 A 區', 24.876300, 121.028900, '', '火力待命');
  END IF;
END $$;
