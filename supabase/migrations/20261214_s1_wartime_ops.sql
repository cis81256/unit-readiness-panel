-- 戰時人事勤務擴充（陸軍人事教範 第七、八、十四章與附件四、六）
-- 1. straggler_cases：戰場散兵收容、查核與歸建管制
-- 2. pow_records：戰俘俘獲清查與 4 小時內後送管制
-- 3. returnee_cases：被難（被俘）歸來人員處置與歸隊
-- 4. brigade_s1_plans：聯兵旅人事判斷（附件四）與人事計畫（附件六）

CREATE TABLE IF NOT EXISTS public.straggler_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_no text NOT NULL,
  roster_id uuid NULL,
  unit_id uuid NULL,
  unit_name text NOT NULL DEFAULT '',
  rank text NOT NULL DEFAULT '',
  person_name text NOT NULL,
  service_no text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'lost_direction',
  stage text NOT NULL DEFAULT 'collected',
  collection_point text NOT NULL DEFAULT '',
  found_time timestamptz NOT NULL DEFAULT now(),
  found_location text NOT NULL DEFAULT '',
  mgrs text NOT NULL DEFAULT '',
  temp_pass_no text NOT NULL DEFAULT '',
  handling_action text NOT NULL DEFAULT '',
  returned_at timestamptz NULL,
  escort_officer text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  recorded_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_straggler_cases_unit_id ON public.straggler_cases(unit_id);
CREATE INDEX IF NOT EXISTS idx_straggler_cases_found_time ON public.straggler_cases(found_time DESC);

CREATE TABLE IF NOT EXISTS public.pow_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pow_no text NOT NULL,
  capturing_unit_id uuid NULL,
  capturing_unit_name text NOT NULL DEFAULT '',
  captured_at timestamptz NOT NULL DEFAULT now(),
  capture_location text NOT NULL DEFAULT '',
  mgrs text NOT NULL DEFAULT '',
  pow_grade text NOT NULL DEFAULT 'D',
  is_female boolean NOT NULL DEFAULT false,
  is_aircrew boolean NOT NULL DEFAULT false,
  enemy_unit text NOT NULL DEFAULT '',
  enemy_rank_name text NOT NULL DEFAULT '',
  health_status text NOT NULL DEFAULT 'intact',
  disarmed boolean NOT NULL DEFAULT true,
  searched boolean NOT NULL DEFAULT true,
  isolated boolean NOT NULL DEFAULT true,
  briefly_interrogated boolean NOT NULL DEFAULT false,
  confiscated_items text NOT NULL DEFAULT '',
  stage text NOT NULL DEFAULT 'company',
  evac_method text NOT NULL DEFAULT 'vehicle',
  escort_unit text NOT NULL DEFAULT '',
  holding_facility text NOT NULL DEFAULT '',
  evacuated_at timestamptz NULL,
  mp_signer_name text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  recorded_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pow_records_unit_id ON public.pow_records(capturing_unit_id);
CREATE INDEX IF NOT EXISTS idx_pow_records_captured_at ON public.pow_records(captured_at DESC);

CREATE TABLE IF NOT EXISTS public.returnee_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_no text NOT NULL,
  roster_id uuid NULL,
  unit_id uuid NULL,
  unit_name text NOT NULL DEFAULT '',
  rank text NOT NULL DEFAULT '',
  person_name text NOT NULL,
  service_no text NOT NULL DEFAULT '',
  return_type text NOT NULL DEFAULT 'self_returned',
  returned_at timestamptz NOT NULL DEFAULT now(),
  return_location text NOT NULL DEFAULT '',
  stage text NOT NULL DEFAULT 'received',
  medical_checked boolean NOT NULL DEFAULT false,
  intel_debriefed boolean NOT NULL DEFAULT false,
  security_cleared boolean NOT NULL DEFAULT false,
  psych_counseled boolean NOT NULL DEFAULT false,
  reassigned_unit text NOT NULL DEFAULT '',
  approved_by_name text NOT NULL DEFAULT '',
  approved_at timestamptz NULL,
  notes text NOT NULL DEFAULT '',
  recorded_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_returnee_cases_unit_id ON public.returnee_cases(unit_id);
CREATE INDEX IF NOT EXISTS idx_returnee_cases_returned_at ON public.returnee_cases(returned_at DESC);

CREATE TABLE IF NOT EXISTS public.brigade_s1_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_no text NOT NULL,
  doc_kind text NOT NULL DEFAULT 'estimate',
  unit_id uuid NULL,
  unit_name text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT '',
  classification text NOT NULL DEFAULT '演訓模擬',
  location text NOT NULL DEFAULT '',
  doc_time text NOT NULL DEFAULT '',
  mission_text text NOT NULL DEFAULT '',
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft',
  prepared_by_name text NOT NULL DEFAULT '',
  reviewed_by_name text NOT NULL DEFAULT '',
  reviewed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_brigade_s1_plans_unit_id ON public.brigade_s1_plans(unit_id);
CREATE INDEX IF NOT EXISTS idx_brigade_s1_plans_created_at ON public.brigade_s1_plans(created_at DESC);

ALTER TABLE public.straggler_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pow_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.returnee_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brigade_s1_plans ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['straggler_cases','pow_records','returnee_cases','brigade_s1_plans'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_select_s1'
    ) THEN
      EXECUTE format(
        'CREATE POLICY "%s_select_s1" ON public.%I FOR SELECT TO authenticated USING (
          EXISTS (
            SELECT 1 FROM public.user_profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.is_active = true
              AND (p.role = ''admin'' OR p.can_view_s1_ops = true)
          )
        )', tbl, tbl
      );
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_write_s1'
    ) THEN
      EXECUTE format(
        'CREATE POLICY "%s_write_s1" ON public.%I FOR ALL TO authenticated USING (
          EXISTS (
            SELECT 1 FROM public.user_profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.is_active = true
              AND (p.role = ''admin'' OR p.can_edit_s1_ops = true)
          )
        ) WITH CHECK (
          EXISTS (
            SELECT 1 FROM public.user_profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.is_active = true
              AND (p.role = ''admin'' OR p.can_edit_s1_ops = true)
          )
        )', tbl, tbl
      );
    END IF;
  END LOOP;
END $$;
