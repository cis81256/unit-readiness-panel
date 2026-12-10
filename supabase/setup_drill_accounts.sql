-- ============================================================================
-- 實體示範演練：六組角色帳號一鍵權限設定腳本（含醫務官、營人事官、旅長唯讀）
-- 使用方式：
--   1. 先於 Supabase Authentication -> Users -> Add user（勾選 Auto Confirm User）
--      建立以下 Email（建議統一密碼：Drill2026!）：
--        (1) squad@drill.local      -> 手機 A：班長（第一線・戰車一連）
--        (2) s1@drill.local         -> 筆電大螢幕：旅人事官（全旅＋日報／補兵／軍墓）
--        (3) carrier@drill.local    -> 手機 B：民間冷鏈司機（軍民隔離精簡視圖）
--        (4) medic@drill.local      -> 平板／手機 C：野戰醫務官（全旅極速檢傷與死亡判定）
--        (5) battalion@drill.local  -> 營人事官（聯兵一營階層授權）
--        (6) commander@drill.local  -> 旅長／督導長官（全旅唯讀）
--   2. 將本腳本貼入 Supabase SQL Editor 執行一次，即可自動啟用並套用精準權限。
-- ============================================================================

DO $$
DECLARE
  v_tk1_id UUID;
  v_cab1_id UUID;
BEGIN
  SELECT id INTO v_tk1_id FROM public.units WHERE code = 'CAB1-TK1' LIMIT 1;
  IF v_tk1_id IS NULL THEN
    SELECT id INTO v_tk1_id FROM public.units WHERE level = 'company' ORDER BY sort_order LIMIT 1;
  END IF;

  SELECT id INTO v_cab1_id FROM public.units WHERE code = 'CAB1' LIMIT 1;
  IF v_cab1_id IS NULL THEN
    SELECT id INTO v_cab1_id FROM public.units WHERE level = 'battalion' ORDER BY sort_order LIMIT 1;
  END IF;

  -- 1. 手機 A：班長（戰車一連）
  UPDATE public.user_profiles SET
    display_name = '周柏宇', title = '聯兵一營 戰車一連 班長',
    role = 'member', is_active = true, is_civil_carrier = false, is_medic = false,
    all_units = false, allowed_unit_ids = CASE WHEN v_tk1_id IS NOT NULL THEN ARRAY[v_tk1_id] ELSE '{}'::UUID[] END,
    can_view_roster = true, can_edit_roster = true,
    can_view_personnel = true, can_edit_personnel = true,
    can_view_manning = true, can_edit_manning = false,
    can_view_equipment = false, can_edit_equipment = false,
    can_view_mortuary = true, can_edit_mortuary = false,
    can_view_s1_ops = true, can_edit_s1_ops = true,
    can_manage_units = false, can_manage_users = false
  WHERE lower(email) = 'squad@drill.local';

  -- 2. 筆電大螢幕：旅人事官（全旅）
  UPDATE public.user_profiles SET
    display_name = '陳志豪', title = '模擬聯兵旅 旅人事官（旅參一）',
    role = 'member', is_active = true, is_civil_carrier = false, is_medic = false,
    all_units = true, allowed_unit_ids = '{}'::UUID[],
    can_view_roster = true, can_edit_roster = true,
    can_view_personnel = true, can_edit_personnel = true,
    can_view_manning = true, can_edit_manning = true,
    can_view_equipment = true, can_edit_equipment = false,
    can_view_mortuary = true, can_edit_mortuary = true,
    can_view_s1_ops = true, can_edit_s1_ops = true,
    can_manage_units = false, can_manage_users = false
  WHERE lower(email) = 's1@drill.local';

  -- 3. 手機 B：民間冷鏈司機（軍民隔離視圖）
  UPDATE public.user_profiles SET
    display_name = '王大明', title = '民間物動冷鏈車駕駛（承運商）',
    role = 'member', is_active = true, is_civil_carrier = true, is_medic = false,
    all_units = true, allowed_unit_ids = '{}'::UUID[],
    can_view_roster = false, can_edit_roster = false,
    can_view_personnel = false, can_edit_personnel = false,
    can_view_manning = false, can_edit_manning = false,
    can_view_equipment = false, can_edit_equipment = false,
    can_view_mortuary = true, can_edit_mortuary = true,
    can_view_s1_ops = false, can_edit_s1_ops = false,
    can_manage_units = false, can_manage_users = false
  WHERE lower(email) = 'carrier@drill.local';

  -- 4. 平板／手機 C：野戰醫務官（全旅極速檢傷與死亡判定）
  UPDATE public.user_profiles SET
    display_name = '陳怡君', title = '衛生連 軍醫官（野戰救護站）',
    role = 'member', is_active = true, is_civil_carrier = false, is_medic = true,
    all_units = true, allowed_unit_ids = '{}'::UUID[],
    can_view_roster = true, can_edit_roster = false,
    can_view_personnel = true, can_edit_personnel = true,
    can_view_manning = false, can_edit_manning = false,
    can_view_equipment = false, can_edit_equipment = false,
    can_view_mortuary = true, can_edit_mortuary = true,
    can_view_s1_ops = false, can_edit_s1_ops = false,
    can_manage_units = false, can_manage_users = false
  WHERE lower(email) = 'medic@drill.local';

  -- 5. 營人事官（聯兵一營階層授權）
  UPDATE public.user_profiles SET
    display_name = '林佳穎', title = '聯兵一營 人事官（營參一）',
    role = 'member', is_active = true, is_civil_carrier = false, is_medic = false,
    all_units = false, allowed_unit_ids = CASE WHEN v_cab1_id IS NOT NULL THEN ARRAY[v_cab1_id] ELSE '{}'::UUID[] END,
    can_view_roster = true, can_edit_roster = true,
    can_view_personnel = true, can_edit_personnel = true,
    can_view_manning = true, can_edit_manning = true,
    can_view_equipment = true, can_edit_equipment = false,
    can_view_mortuary = true, can_edit_mortuary = true,
    can_view_s1_ops = true, can_edit_s1_ops = true,
    can_manage_units = false, can_manage_users = false
  WHERE lower(email) = 'battalion@drill.local';

  -- 6. 旅長／督導長官（全旅唯讀）
  UPDATE public.user_profiles SET
    display_name = '劉建國', title = '模擬聯兵旅 旅長（唯讀督導）',
    role = 'member', is_active = true, is_civil_carrier = false, is_medic = false,
    all_units = true, allowed_unit_ids = '{}'::UUID[],
    can_view_roster = true, can_edit_roster = false,
    can_view_personnel = true, can_edit_personnel = false,
    can_view_manning = true, can_edit_manning = false,
    can_view_equipment = true, can_edit_equipment = false,
    can_view_mortuary = true, can_edit_mortuary = false,
    can_view_s1_ops = true, can_edit_s1_ops = false,
    can_manage_units = false, can_manage_users = false
  WHERE lower(email) = 'commander@drill.local';
END $$;

SELECT
  email, display_name, title, is_active, is_civil_carrier, is_medic,
  all_units, can_view_roster, can_edit_roster, can_view_mortuary, can_view_s1_ops
FROM public.user_profiles
WHERE lower(email) IN (
  'squad@drill.local', 's1@drill.local', 'carrier@drill.local',
  'medic@drill.local', 'battalion@drill.local', 'commander@drill.local'
)
ORDER BY email;
