-- ============================================================================
-- 增量升級腳本 (v1 -> v2)：新增「單位個人名冊」、「狀態歷程」、「自動同步 Trigger」
-- 與「階層式權限繼承 RLS」。
-- 適用：已經在 Supabase 跑過舊版 schema.sql 的專案（不會清除既有使用者帳號！）
-- ============================================================================

-- 1. 補齊既有資料表的新欄位
ALTER TABLE public.units
  ADD COLUMN IF NOT EXISTS level TEXT NOT NULL DEFAULT 'company'
  CHECK (level IN ('brigade', 'battalion', 'company', 'platoon'));

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS can_view_roster BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_edit_roster BOOLEAN NOT NULL DEFAULT false;

-- 既有管理員自動補齊名冊權限
UPDATE public.user_profiles
SET can_view_roster = true, can_edit_roster = true
WHERE role = 'admin';

-- 2. 建立個人名冊與狀態歷程資料表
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

CREATE INDEX IF NOT EXISTS idx_units_parent_id ON public.units(parent_id);
CREATE INDEX IF NOT EXISTS idx_roster_unit_id ON public.personnel_roster(unit_id);
CREATE INDEX IF NOT EXISTS idx_roster_status ON public.personnel_roster(status);
CREATE INDEX IF NOT EXISTS idx_status_events_unit_time ON public.personnel_status_events(unit_id, event_time DESC);

DROP TRIGGER IF EXISTS trg_roster_updated_at ON public.personnel_roster;
CREATE TRIGGER trg_roster_updated_at
  BEFORE UPDATE ON public.personnel_roster
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. 名冊變動自動同步 Trigger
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
  IF p_unit_id IS NULL THEN RETURN; END IF;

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
    SET current_count = v_total, updated_at = now()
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

-- 4. 升級為階層式遞迴權限檢查函式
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
  IF NOT FOUND OR p.is_active = false THEN RETURN false; END IF;
  IF p.role = 'admin' THEN RETURN true; END IF;
  IF NOT public.can_access_unit_fn(p_unit_id) THEN RETURN false; END IF;

  IF p_module = 'manning' THEN
    RETURN CASE WHEN p_action = 'edit' THEN p.can_edit_manning ELSE (p.can_view_manning OR p.can_edit_manning) END;
  ELSIF p_module = 'personnel' THEN
    RETURN CASE WHEN p_action = 'edit' THEN p.can_edit_personnel ELSE (p.can_view_personnel OR p.can_edit_personnel) END;
  ELSIF p_module = 'equipment' THEN
    RETURN CASE WHEN p_action = 'edit' THEN p.can_edit_equipment ELSE (p.can_view_equipment OR p.can_edit_equipment) END;
  ELSIF p_module = 'roster' THEN
    IF p_action = 'edit_profile' THEN RETURN p.can_edit_roster;
    ELSIF p_action = 'mark_status' THEN RETURN (p.can_edit_roster OR p.can_edit_personnel);
    ELSE RETURN (p.can_view_roster OR p.can_edit_roster OR p.can_view_personnel OR p.can_edit_personnel);
    END IF;
  END IF;
  RETURN false;
END;
$$;

ALTER TABLE public.personnel_roster ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personnel_status_events ENABLE ROW LEVEL SECURITY;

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

DROP POLICY IF EXISTS "status_events_select" ON public.personnel_status_events;
CREATE POLICY "status_events_select" ON public.personnel_status_events FOR SELECT TO authenticated
  USING (public.has_module_perm_fn('roster', 'view', unit_id));

DROP POLICY IF EXISTS "status_events_insert" ON public.personnel_status_events;
CREATE POLICY "status_events_insert" ON public.personnel_status_events FOR INSERT TO authenticated
  WITH CHECK (public.has_module_perm_fn('roster', 'mark_status', unit_id));

-- 提示：若您想把既有測試單位整批替換成新版「模擬聯兵旅 41 個四層級單位」與範例名冊，
-- 可先執行：DELETE FROM public.units;
-- 接著再執行 schema.sql 第 5 節（DO $$ ... END $$;）即可一鍵重建！
