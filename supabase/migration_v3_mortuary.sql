-- ============================================================================
-- 增量升級腳本 (v2 -> v3)：旅級軍墓勤務管制模組、死亡自動立案 Trigger、
-- 現場存證照片欄位、冷鏈司機軍民隔離旗標與 Supabase Realtime 即時同步
-- 適用：已執行過 schema.sql（及 migration_v2_roster.sql）之 Supabase 專案
-- ============================================================================

-- 1. 補齊 user_profiles 軍墓權限與民間冷鏈承運商隔離旗標
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS can_view_mortuary BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_edit_mortuary BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_civil_carrier BOOLEAN NOT NULL DEFAULT false;

-- 既有管理員自動開通軍墓模組權限
UPDATE public.user_profiles
SET can_view_mortuary = true, can_edit_mortuary = true
WHERE role = 'admin';

-- 2. 建立軍墓勤務五大資料表
CREATE TABLE IF NOT EXISTS public.mortuary_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_no TEXT NOT NULL UNIQUE,
  roster_id UUID REFERENCES public.personnel_roster(id) ON DELETE SET NULL,
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  person_name TEXT NOT NULL,
  rank TEXT NOT NULL DEFAULT '',
  duty_title TEXT NOT NULL DEFAULT '',
  service_no TEXT NOT NULL DEFAULT '',
  blood_type TEXT NOT NULL DEFAULT '未知',
  death_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  death_location TEXT NOT NULL DEFAULT '',
  death_lat DOUBLE PRECISION,
  death_lng DOUBLE PRECISION,
  death_mgrs TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'frontline'
    CHECK (stage IN ('frontline', 'handover_point', 'in_transit', 'civil_received', 'unrecovered', 'temp_burial', 'closed')),
  -- 第一段：前線初處
  roster_verified BOOLEAN NOT NULL DEFAULT true,
  unidentified_code TEXT NOT NULL DEFAULT '',
  dogtag_left_on_body BOOLEAN NOT NULL DEFAULT false,
  dogtag_attached_form BOOLEAN NOT NULL DEFAULT false,
  photo_recorded BOOLEAN NOT NULL DEFAULT false,
  photo_ref TEXT NOT NULL DEFAULT '',
  photo_data_url TEXT,
  body_condition TEXT NOT NULL DEFAULT 'intact' CHECK (body_condition IN ('intact', 'partial')),
  body_condition_notes TEXT NOT NULL DEFAULT '',
  medic_confirmed BOOLEAN NOT NULL DEFAULT false,
  medic_name TEXT NOT NULL DEFAULT '',
  belongings_bag_no TEXT NOT NULL DEFAULT '',
  belongings_tag_matched BOOLEAN NOT NULL DEFAULT false,
  belongings_data JSONB NOT NULL DEFAULT '{
    "cash_twd": "",
    "cash_other": "",
    "has_military_id": false,
    "has_national_id": false,
    "has_health_card": false,
    "bank_card_count": 0,
    "phone_desc": "",
    "watch_desc": "",
    "personal_items": "",
    "no_belongings": false
  }'::jsonb,
  -- 例外：孤立緊急臨時埋葬
  burial_approved_by TEXT NOT NULL DEFAULT '',
  burial_approved_at TIMESTAMPTZ,
  burial_lat DOUBLE PRECISION,
  burial_lng DOUBLE PRECISION,
  burial_mgrs TEXT NOT NULL DEFAULT '',
  burial_map_notes TEXT NOT NULL DEFAULT '',
  -- 第二段：旅交接點與冷鏈載具
  handover_point_id UUID,
  handover_point_label TEXT NOT NULL DEFAULT '',
  handover_time TIMESTAMPTZ,
  body_bag_sealed BOOLEAN NOT NULL DEFAULT false,
  external_tag_secured BOOLEAN NOT NULL DEFAULT false,
  external_disinfected BOOLEAN NOT NULL DEFAULT false,
  carrier_plate TEXT NOT NULL DEFAULT '',
  carrier_driver TEXT NOT NULL DEFAULT '',
  carrier_phone TEXT NOT NULL DEFAULT '',
  cabin_temp_c DOUBLE PRECISION,
  generator_ok BOOLEAN NOT NULL DEFAULT false,
  no_food_med_mixing BOOLEAN NOT NULL DEFAULT false,
  destination_facility_id UUID,
  destination_facility_name TEXT NOT NULL DEFAULT '',
  -- 第三段：三方點交簽收
  handover_officer_unit TEXT NOT NULL DEFAULT '',
  handover_officer_name TEXT NOT NULL DEFAULT '',
  handover_signed_at TIMESTAMPTZ,
  carrier_unit_name TEXT NOT NULL DEFAULT '',
  carrier_signer_name TEXT NOT NULL DEFAULT '',
  carrier_signed_at TIMESTAMPTZ,
  receiver_org_name TEXT NOT NULL DEFAULT '',
  receiver_signer_name TEXT NOT NULL DEFAULT '',
  receiver_signed_at TIMESTAMPTZ,
  -- 第四段：戰後結案與心輔
  exhumation_completed BOOLEAN NOT NULL DEFAULT false,
  belongings_returned BOOLEAN NOT NULL DEFAULT false,
  pension_settled BOOLEAN NOT NULL DEFAULT false,
  counseling_needed BOOLEAN NOT NULL DEFAULT false,
  counseling_notes TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mortuary_facilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  axis TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL DEFAULT 'A' CHECK (tier IN ('A', 'B1', 'B2', 'NONE')),
  has_crematorium BOOLEAN NOT NULL DEFAULT false,
  has_cold_storage BOOLEAN NOT NULL DEFAULT false,
  freezer_capacity INTEGER NOT NULL DEFAULT 0,
  freezer_occupied INTEGER NOT NULL DEFAULT 0,
  cremator_count INTEGER NOT NULL DEFAULT 0,
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  allow_cold_chain_dropoff BOOLEAN NOT NULL DEFAULT true,
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 100
);

CREATE TABLE IF NOT EXISTS public.mortuary_cold_chain (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  axis TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  vendor_name TEXT NOT NULL,
  asset_type TEXT NOT NULL DEFAULT 'mobile_fleet'
    CHECK (asset_type IN ('cold_storage_fleet', 'fixed_cold_storage', 'mobile_fleet', 'mega_backup')),
  temp_range TEXT NOT NULL DEFAULT '-18°C ~ -22°C',
  has_independent_generator BOOLEAN NOT NULL DEFAULT true,
  truck_count INTEGER NOT NULL DEFAULT 0,
  pallet_capacity INTEGER NOT NULL DEFAULT 0,
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  surveyed BOOLEAN NOT NULL DEFAULT false,
  survey_notes TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.mortuary_handover_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  axis TEXT NOT NULL DEFAULT '',
  location_desc TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  mgrs TEXT NOT NULL DEFAULT '',
  sight_isolated BOOLEAN NOT NULL DEFAULT true,
  one_way_lane BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'active', 'relocated')),
  notes TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.mortuary_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_name TEXT NOT NULL,
  role_desc TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT ''
);

-- 補齊既有 mortuary_cases 可能缺少的 photo_data_url 欄位
ALTER TABLE public.mortuary_cases
  ADD COLUMN IF NOT EXISTS photo_data_url TEXT;

-- 3. 索引與 updated_at Trigger
CREATE INDEX IF NOT EXISTS idx_mortuary_cases_unit_id ON public.mortuary_cases(unit_id);
CREATE INDEX IF NOT EXISTS idx_mortuary_cases_stage ON public.mortuary_cases(stage);
CREATE INDEX IF NOT EXISTS idx_mortuary_cases_death_time ON public.mortuary_cases(death_time DESC);
CREATE INDEX IF NOT EXISTS idx_mortuary_cases_roster_id ON public.mortuary_cases(roster_id);

DROP TRIGGER IF EXISTS trg_mortuary_cases_updated_at ON public.mortuary_cases;
CREATE TRIGGER trg_mortuary_cases_updated_at
  BEFORE UPDATE ON public.mortuary_cases
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. 人員名冊標記「死亡」時自動建立軍墓點交案件 Trigger
CREATE OR REPLACE FUNCTION public.auto_create_mortuary_case_on_death()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_roc_date TEXT;
  v_seq INTEGER;
  v_case_no TEXT;
BEGIN
  IF NEW.status = 'deceased' AND (TG_OP = 'INSERT' OR COALESCE(OLD.status, '') <> 'deceased') THEN
    IF NOT EXISTS (SELECT 1 FROM public.mortuary_cases WHERE roster_id = NEW.id) THEN
      v_roc_date := (EXTRACT(YEAR FROM COALESCE(NEW.status_changed_at, now()))::INTEGER - 1911)::TEXT
        || TO_CHAR(COALESCE(NEW.status_changed_at, now()), 'MMDD');

      SELECT COUNT(*) + 1 INTO v_seq
      FROM public.mortuary_cases
      WHERE case_no LIKE (v_roc_date || '-BDE-%');

      v_case_no := v_roc_date || '-BDE-' || LPAD(v_seq::TEXT, 3, '0');

      INSERT INTO public.mortuary_cases (
        case_no,
        roster_id,
        unit_id,
        person_name,
        rank,
        duty_title,
        service_no,
        blood_type,
        death_time,
        death_location,
        death_lat,
        death_lng,
        death_mgrs,
        stage,
        notes,
        updated_by
      ) VALUES (
        v_case_no,
        NEW.id,
        NEW.unit_id,
        NEW.full_name,
        NEW.rank,
        NEW.duty_title,
        NEW.service_no,
        NEW.blood_type,
        COALESCE(NEW.status_changed_at, now()),
        NEW.location_name,
        NEW.latitude,
        NEW.longitude,
        NEW.mgrs,
        'frontline',
        NEW.status_notes,
        NEW.updated_by
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_roster_auto_mortuary_case ON public.personnel_roster;
CREATE TRIGGER trg_roster_auto_mortuary_case
  AFTER INSERT OR UPDATE OF status ON public.personnel_roster
  FOR EACH ROW EXECUTE FUNCTION public.auto_create_mortuary_case_on_death();

-- 5. Row-Level Security (RLS) 權限規則
ALTER TABLE public.mortuary_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mortuary_facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mortuary_cold_chain ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mortuary_handover_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mortuary_contacts ENABLE ROW LEVEL SECURITY;

-- mortuary_cases：須啟用且具軍墓檢視／編輯權限並有該單位存取權
DROP POLICY IF EXISTS "mortuary_cases_select" ON public.mortuary_cases;
CREATE POLICY "mortuary_cases_select" ON public.mortuary_cases
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_view_mortuary = true OR up.can_edit_mortuary = true)
    )
    AND public.can_access_unit_fn(unit_id)
  );

DROP POLICY IF EXISTS "mortuary_cases_write" ON public.mortuary_cases;
CREATE POLICY "mortuary_cases_write" ON public.mortuary_cases
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_edit_mortuary = true)
    )
    AND public.can_access_unit_fn(unit_id)
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_edit_mortuary = true)
    )
    AND public.can_access_unit_fn(unit_id)
  );

-- 其餘 4 張參考／量能資料表：具軍墓權限即可讀取，具編輯權限可更新
DROP POLICY IF EXISTS "mortuary_facilities_select" ON public.mortuary_facilities;
CREATE POLICY "mortuary_facilities_select" ON public.mortuary_facilities
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_view_mortuary = true OR up.can_edit_mortuary = true)
    )
  );

DROP POLICY IF EXISTS "mortuary_facilities_update" ON public.mortuary_facilities;
CREATE POLICY "mortuary_facilities_update" ON public.mortuary_facilities
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_edit_mortuary = true)
    )
  );

DROP POLICY IF EXISTS "mortuary_cold_chain_select" ON public.mortuary_cold_chain;
CREATE POLICY "mortuary_cold_chain_select" ON public.mortuary_cold_chain
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_view_mortuary = true OR up.can_edit_mortuary = true)
    )
  );

DROP POLICY IF EXISTS "mortuary_cold_chain_update" ON public.mortuary_cold_chain;
CREATE POLICY "mortuary_cold_chain_update" ON public.mortuary_cold_chain
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_edit_mortuary = true)
    )
  );

DROP POLICY IF EXISTS "mortuary_handover_points_select" ON public.mortuary_handover_points;
CREATE POLICY "mortuary_handover_points_select" ON public.mortuary_handover_points
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_view_mortuary = true OR up.can_edit_mortuary = true)
    )
  );

DROP POLICY IF EXISTS "mortuary_handover_points_update" ON public.mortuary_handover_points;
CREATE POLICY "mortuary_handover_points_update" ON public.mortuary_handover_points
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_edit_mortuary = true)
    )
  );

DROP POLICY IF EXISTS "mortuary_contacts_select" ON public.mortuary_contacts;
CREATE POLICY "mortuary_contacts_select" ON public.mortuary_contacts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND (up.role = 'admin' OR up.can_view_mortuary = true OR up.can_edit_mortuary = true)
    )
  );

-- 6. 開啟 Supabase Realtime（支援指揮所畫面即時跳出死亡警示）
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.mortuary_cases;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.personnel_roster;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
