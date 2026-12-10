-- ============================================================================
-- 實體示範演練：三組角色帳號一鍵權限設定腳本
-- 使用方式：
--   1. 先於網站「申請帳號」頁籤（或 Supabase Authentication -> Users -> Add user）
--      註冊以下三組 Email（建議統一密碼：Drill2026!，方便現場手機登入）：
--        (1) squad@drill.local    -> 手機 A：班長（第一線・戰車一連）
--        (2) s1@drill.local       -> 筆電大螢幕：旅人事官（旅指揮所）
--        (3) carrier@drill.local  -> 手機 B：民間冷鏈司機（軍民隔離視圖）
--   2. 再將本腳本貼入 Supabase SQL Editor 執行一次，即可自動啟用並套用精準權限。
-- ============================================================================

DO $$
DECLARE
  v_tk1_id UUID;
BEGIN
  -- 優先抓取「聯兵一營 戰車一連 (CAB1-TK1)」，若無則退回第一個連級單位
  SELECT id INTO v_tk1_id
  FROM public.units
  WHERE code = 'CAB1-TK1'
  LIMIT 1;

  IF v_tk1_id IS NULL THEN
    SELECT id INTO v_tk1_id
    FROM public.units
    WHERE level = 'company'
    ORDER BY sort_order
    LIMIT 1;
  END IF;

  -- 1. 手機 A：班長（第一線・僅限本連名冊與狀態標記）
  UPDATE public.user_profiles
  SET
    display_name       = '周柏宇',
    title              = '聯兵一營 戰車一連 班長',
    role               = 'member',
    is_active          = true,
    is_civil_carrier   = false,
    all_units          = false,
    allowed_unit_ids   = CASE WHEN v_tk1_id IS NOT NULL THEN ARRAY[v_tk1_id] ELSE '{}'::UUID[] END,
    can_view_roster    = true,
    can_edit_roster    = true,
    can_view_personnel = true,
    can_edit_personnel = true,
    can_view_manning   = true,
    can_edit_manning   = false,
    can_view_equipment = false,
    can_edit_equipment = false,
    can_view_mortuary  = true,
    can_edit_mortuary  = false,
    can_view_s1_ops    = true,
    can_edit_s1_ops    = true,
    can_manage_units   = false,
    can_manage_users   = false
  WHERE lower(email) = 'squad@drill.local';

  -- 2. 筆電大螢幕：旅人事官（旅指揮所・全旅彙總＋軍墓即時通報與管制）
  UPDATE public.user_profiles
  SET
    display_name       = '陳志豪',
    title              = '模擬聯兵旅 旅人事官（旅參一）',
    role               = 'member',
    is_active          = true,
    is_civil_carrier   = false,
    all_units          = true,
    allowed_unit_ids   = '{}'::UUID[],
    can_view_roster    = true,
    can_edit_roster    = true,
    can_view_personnel = true,
    can_edit_personnel = true,
    can_view_manning   = true,
    can_edit_manning   = true,
    can_view_equipment = true,
    can_edit_equipment = false,
    can_view_mortuary  = true,
    can_edit_mortuary  = true,
    can_view_s1_ops    = true,
    can_edit_s1_ops    = true,
    can_manage_units   = false,
    can_manage_users   = false
  WHERE lower(email) = 's1@drill.local';

  -- 3. 手機 B：民間冷鏈司機（軍民資訊隔離精簡視圖・僅見交接點與簽收）
  UPDATE public.user_profiles
  SET
    display_name       = '王大明',
    title              = '民間物動冷鏈車駕駛（承運商）',
    role               = 'member',
    is_active          = true,
    is_civil_carrier   = true,
    all_units          = true,
    allowed_unit_ids   = '{}'::UUID[],
    can_view_roster    = false,
    can_edit_roster    = false,
    can_view_personnel = false,
    can_edit_personnel = false,
    can_view_manning   = false,
    can_edit_manning   = false,
    can_view_equipment = false,
    can_edit_equipment = false,
    can_view_mortuary  = true,
    can_edit_mortuary  = true,
    can_view_s1_ops    = false,
    can_edit_s1_ops    = false,
    can_manage_units   = false,
    can_manage_users   = false
  WHERE lower(email) = 'carrier@drill.local';
END $$;

-- 驗證輸出：確認三組帳號均已啟用且權限正確
SELECT
  email,
  display_name,
  title,
  is_active,
  is_civil_carrier,
  all_units,
  array_length(allowed_unit_ids, 1) AS scoped_unit_count,
  can_view_roster,
  can_edit_roster,
  can_view_mortuary,
  can_edit_mortuary
FROM public.user_profiles
WHERE lower(email) IN ('squad@drill.local', 's1@drill.local', 'carrier@drill.local')
ORDER BY email;
