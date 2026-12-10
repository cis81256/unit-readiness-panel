-- ============================================================================
-- 增量升級腳本 (v4 -> v5)：醫務人員檢傷判定角色 (is_medic) 與大量傷亡批次處理支援
-- 適用：已執行過 migration_v4_s1_ops.sql 之 Supabase 專案（冪等可重複執行）
-- ============================================================================

-- 1. user_profiles 加入 is_medic（醫務人員／軍醫檢傷與死亡判定身分）
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS is_medic BOOLEAN NOT NULL DEFAULT false;

-- 2. 確保醫務人員（is_medic = true）可讀取全旅名冊並修正醫療狀態，以及更新軍墓死亡判定人欄位
DROP POLICY IF EXISTS "medic_roster_update_status" ON public.personnel_roster;
CREATE POLICY "medic_roster_update_status" ON public.personnel_roster
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_medic, false) = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_medic, false) = true
    )
  );

DROP POLICY IF EXISTS "medic_status_events_insert" ON public.personnel_status_events;
CREATE POLICY "medic_status_events_insert" ON public.personnel_status_events
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_medic, false) = true
    )
  );

-- 3. 允許具備軍墓編輯權限或醫務人員於大量傷亡時新增／批次更新軍墓案件（確保自動補建與批次派車）
DROP POLICY IF EXISTS "mortuary_cases_medic_write" ON public.mortuary_cases;
CREATE POLICY "mortuary_cases_medic_write" ON public.mortuary_cases
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_medic, false) = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = (SELECT auth.uid())
        AND up.is_active = true
        AND COALESCE(up.is_medic, false) = true
    )
  );
