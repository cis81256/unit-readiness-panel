-- ============================================================================
-- 增量升級腳本 (v3 -> v4)：人事官作業機制（戰鬥人員日報表、兵員補充申請附件八／九）
-- 與「被俘 (captured)」狀態、三大損耗類別（作戰／非作戰／行政）、重要人員傷亡註記
-- 依據：《陸軍人事教範》（民國113年12月25日頒行）第六章、附件二、七、八、九
-- 特性：冪等可重複執行，不影響既有資料與帳號
-- ============================================================================

-- 0. 補齊 user_profiles 人事官作業獨立權限欄位（can_view_s1_ops / can_edit_s1_ops）
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS can_view_s1_ops BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_edit_s1_ops BOOLEAN NOT NULL DEFAULT false;

-- 既有管理員與具人事／名冊編輯權限之非民間帳號自動補齊人事官作業權限
UPDATE public.user_profiles
SET can_view_s1_ops = true, can_edit_s1_ops = true
WHERE role = 'admin'
   OR (COALESCE(is_civil_carrier, false) = false AND (can_edit_personnel = true OR can_edit_roster = true));

-- 1. 擴充 personnel_status：加入 captured_count（被俘人數）
ALTER TABLE public.personnel_status
  ADD COLUMN IF NOT EXISTS captured_count INTEGER NOT NULL DEFAULT 0;

-- 2. 擴充 personnel_roster 與 personnel_status_events：加入被俘狀態、損耗類別與重要人員傷亡註記
ALTER TABLE public.personnel_roster
  ADD COLUMN IF NOT EXISTS loss_category TEXT DEFAULT 'combat'
    CHECK (loss_category IN ('combat', 'non_combat', 'admin')),
  ADD COLUMN IF NOT EXISTS is_key_personnel BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.personnel_status_events
  ADD COLUMN IF NOT EXISTS loss_category TEXT DEFAULT 'combat'
    CHECK (loss_category IN ('combat', 'non_combat', 'admin')),
  ADD COLUMN IF NOT EXISTS is_key_personnel BOOLEAN NOT NULL DEFAULT false;

-- 更新 personnel_roster.status 之 CHECK 約束以允許 'captured'（被俘）
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  SELECT conname INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.personnel_roster'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%status%'
    AND pg_get_constraintdef(oid) LIKE '%missing%';

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.personnel_roster DROP CONSTRAINT %I', v_conname);
  END IF;
END $$;

ALTER TABLE public.personnel_roster
  ADD CONSTRAINT personnel_roster_status_check
  CHECK (status IN ('alive', 'minor_injury', 'severe_injury', 'deceased', 'missing', 'captured'));

-- 3. 更新名冊自動同步 Trigger（納入 captured_count）
CREATE OR REPLACE FUNCTION public.recalc_unit_from_roster(p_unit_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_total INTEGER;
  v_alive INTEGER;
  v_minor INTEGER;
  v_severe INTEGER;
  v_deceased INTEGER;
  v_missing INTEGER;
  v_captured INTEGER;
BEGIN
  IF p_unit_id IS NULL THEN RETURN; END IF;

  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE status = 'alive'),
    COUNT(*) FILTER (WHERE status = 'minor_injury'),
    COUNT(*) FILTER (WHERE status = 'severe_injury'),
    COUNT(*) FILTER (WHERE status = 'deceased'),
    COUNT(*) FILTER (WHERE status = 'missing'),
    COUNT(*) FILTER (WHERE status = 'captured')
  INTO v_total, v_alive, v_minor, v_severe, v_deceased, v_missing, v_captured
  FROM public.personnel_roster
  WHERE unit_id = p_unit_id;

  IF v_total > 0 THEN
    INSERT INTO public.personnel_status (
      unit_id, alive_count, minor_injury_count, severe_injury_count,
      deceased_count, missing_count, captured_count, notes
    )
    VALUES (
      p_unit_id, v_alive, v_minor, v_severe,
      v_deceased, v_missing, v_captured,
      '由單位名冊自動即時同步（共 ' || v_total || ' 員）'
    )
    ON CONFLICT (unit_id) DO UPDATE SET
      alive_count = EXCLUDED.alive_count,
      minor_injury_count = EXCLUDED.minor_injury_count,
      severe_injury_count = EXCLUDED.severe_injury_count,
      deceased_count = EXCLUDED.deceased_count,
      missing_count = EXCLUDED.missing_count,
      captured_count = EXCLUDED.captured_count,
      notes = EXCLUDED.notes,
      updated_at = now();

    UPDATE public.unit_manning
    SET current_count = v_total, updated_at = now()
    WHERE unit_id = p_unit_id;
  END IF;
END;
$$;

-- 4. 建立《戰鬥人員日報表》資料表（前日 1800 ～ 當日 1800 統計快照）
CREATE TABLE IF NOT EXISTS public.daily_combat_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_no TEXT NOT NULL UNIQUE,
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  unit_name TEXT NOT NULL DEFAULT '',
  classification TEXT NOT NULL DEFAULT '密（演訓去機敏化）',
  recipient TEXT NOT NULL DEFAULT '作戰區聯合作戰指揮中心（副知司令部綜合協調中心）',
  sender TEXT NOT NULL DEFAULT '',
  doc_number TEXT NOT NULL DEFAULT '',
  station_location TEXT NOT NULL DEFAULT '',
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  key_casualties JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'reviewed')),
  prepared_by_name TEXT NOT NULL DEFAULT '',
  reviewed_by_name TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. 建立《兵員補充申請》資料表（整合附件八：兵員判斷申請表 ＋ 附件九：官士兵人員申請回覆表）
CREATE TABLE IF NOT EXISTS public.replacement_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_no TEXT NOT NULL UNIQUE,
  unit_id UUID NOT NULL REFERENCES public.units(id) ON DELETE CASCADE,
  unit_name TEXT NOT NULL DEFAULT '',
  request_type TEXT NOT NULL DEFAULT 'replenishment'
    CHECK (request_type IN ('estimate', 'replenishment', 'emergency')),
  replacement_mode TEXT NOT NULL DEFAULT 'individual'
    CHECK (replacement_mode IN ('individual', 'unit')),
  classification TEXT NOT NULL DEFAULT '密（演訓去機敏化）',
  recipient TEXT NOT NULL DEFAULT '作戰區人事中心（兵員補充機構）',
  sender TEXT NOT NULL DEFAULT '',
  doc_number TEXT NOT NULL DEFAULT '',
  station_location TEXT NOT NULL DEFAULT '',
  request_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  copy_to TEXT NOT NULL DEFAULT '旅指揮所參三、參四',
  review_recipient TEXT NOT NULL DEFAULT '',
  reviewer_unit TEXT NOT NULL DEFAULT '模擬聯兵旅 旅部人事科',
  review_doc_number TEXT NOT NULL DEFAULT '',
  review_station TEXT NOT NULL DEFAULT '',
  review_time TIMESTAMPTZ,
  review_opinion TEXT NOT NULL DEFAULT '',
  annex8_matrix JSONB NOT NULL DEFAULT '{}'::jsonb,
  annex8_notes TEXT NOT NULL DEFAULT '科別依填報單位實際需求自行調整',
  annex9_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'reviewed')),
  prepared_by_name TEXT NOT NULL DEFAULT '',
  reviewed_by_name TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_daily_combat_reports_unit_time
  ON public.daily_combat_reports(unit_id, period_end DESC);
CREATE INDEX IF NOT EXISTS idx_replacement_requests_unit_time
  ON public.replacement_requests(unit_id, request_time DESC);

DROP TRIGGER IF EXISTS trg_daily_combat_reports_updated_at ON public.daily_combat_reports;
CREATE TRIGGER trg_daily_combat_reports_updated_at
  BEFORE UPDATE ON public.daily_combat_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_replacement_requests_updated_at ON public.replacement_requests;
CREATE TRIGGER trg_replacement_requests_updated_at
  BEFORE UPDATE ON public.replacement_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. RLS 權限規則（民間冷鏈隔離帳號強制排除，僅軍方人事／名冊權限帳號可存取）
ALTER TABLE public.daily_combat_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.replacement_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_combat_reports_select" ON public.daily_combat_reports;
CREATE POLICY "daily_combat_reports_select" ON public.daily_combat_reports
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_civil_carrier, false) = false
        AND (
          up.role = 'admin'
          OR up.can_view_s1_ops = true
          OR up.can_edit_s1_ops = true
        )
    )
    AND public.can_access_unit_fn(unit_id)
  );

DROP POLICY IF EXISTS "daily_combat_reports_write" ON public.daily_combat_reports;
CREATE POLICY "daily_combat_reports_write" ON public.daily_combat_reports
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_civil_carrier, false) = false
        AND (
          up.role = 'admin'
          OR up.can_edit_s1_ops = true
        )
    )
    AND public.can_access_unit_fn(unit_id)
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_civil_carrier, false) = false
        AND (
          up.role = 'admin'
          OR up.can_edit_s1_ops = true
        )
    )
    AND public.can_access_unit_fn(unit_id)
  );

DROP POLICY IF EXISTS "replacement_requests_select" ON public.replacement_requests;
CREATE POLICY "replacement_requests_select" ON public.replacement_requests
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_civil_carrier, false) = false
        AND (
          up.role = 'admin'
          OR up.can_view_s1_ops = true
          OR up.can_edit_s1_ops = true
        )
    )
    AND public.can_access_unit_fn(unit_id)
  );

DROP POLICY IF EXISTS "replacement_requests_write" ON public.replacement_requests;
CREATE POLICY "replacement_requests_write" ON public.replacement_requests
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_civil_carrier, false) = false
        AND (
          up.role = 'admin'
          OR up.can_edit_s1_ops = true
        )
    )
    AND public.can_access_unit_fn(unit_id)
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_civil_carrier, false) = false
        AND (
          up.role = 'admin'
          OR up.can_edit_s1_ops = true
        )
    )
    AND public.can_access_unit_fn(unit_id)
  );
