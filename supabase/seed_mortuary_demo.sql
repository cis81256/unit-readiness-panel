-- ============================================================================
-- 軍墓勤務管制模組範例基礎資料（葬務場地、冷鏈車隊、旅級交接點、聯絡窗口）
-- 適用：已執行 migration_v3_mortuary.sql 之 Supabase 專案
-- 特性：完全冪等（可重複執行不會產生重複資料）
-- ============================================================================

-- 1. 葬務場地（含甲類、乙-1 類，以及供防呆展示用之乙-2 類僅納骨禁送場地）
INSERT INTO public.mortuary_facilities (
  code, name, axis, district, tier,
  has_crematorium, has_cold_storage, freezer_capacity, freezer_occupied, cremator_count,
  address, phone, allow_cold_chain_dropoff, notes, sort_order
) VALUES
  ('FAC-A1', '北區市立殯葬園區（模擬甲類）', '中軸都會區', '北演訓區', 'A',
   true, true, 204, 18, 12,
   '模擬市北區民生大道 916 號', '(03) 300-1569', true,
   '主力一站式冰存與火化核心節點（第一、二火化場）', 1),
  ('FAC-A2', '南區市立殯葬園區（模擬甲類）', '濱海西軸區', '南演訓區', 'A',
   true, true, 110, 12, 18,
   '模擬市南區忠義路 289 號', '(03) 400-2944', true,
   '西軸濱海與南區最大火化與接管中樞（含新建 12 座環保爐）', 2),
  ('FAC-A3', '東區市立火化園區（模擬甲類）', '東北丘陵軸', '東演訓區', 'A',
   true, true, 60, 8, 12,
   '模擬市東區山林路三段 260 號', '(02) 8600-5555', true,
   '東北軸最近火化樞紐，大批量冰存可銜接跨區備援館', 3),
  ('FAC-B1-1', '南區民營紀念會館（模擬乙-1類）', '濱海西軸區', '南演訓區', 'B1',
   false, true, 80, 6, 0,
   '模擬市南區忠義路 310 號', '(03) 400-7072', true,
   '無火化場，但具專屬遺體冷凍庫，列為南區公立館滿載第一順位擴充點', 4),
  ('FAC-B1-2', '跨區備援市立殯儀館（模擬乙-1類）', '東北丘陵軸', '跨區備援區', 'B1',
   false, true, 600, 42, 0,
   '模擬市跨區環河路 560 號', '(02) 2200-1207', true,
   '無火化場，但具備 40 呎移動式冷凍貨櫃（單櫃 36 屜）緊急加裝能量', 5),
  ('FAC-B2-1', '西區示範公墓暨納骨塔（模擬乙-2類）', '中軸都會區', '西演訓區', 'B2',
   false, false, 0, 0, 0,
   '模擬市西區崇德路 81 號', '(03) 400-2000', false,
   '嚴禁列為冷鏈車卸載點！僅具納骨塔機能，無火化場與遺體冰櫃', 6)
ON CONFLICT (code) DO NOTHING;

-- 2. 旅級軍民交接點（含經緯度與 MGRS 座標，供 Google Maps 導航與 ATAK 匯出）
INSERT INTO public.mortuary_handover_points (
  code, name, axis, location_desc, latitude, longitude, mgrs,
  sight_isolated, one_way_lane, status, notes
) VALUES
  ('HP-WEST-01', '旅級一號軍民交接點（西軸支援區外緣）', '濱海西軸區',
   '旅支援區北側獨立空地（距野戰救護站 800m 以上）',
   24.8834, 121.0298, '51RUQ 00980 52810',
   true, true, 'active',
   '已架設偽裝網與實體遮蔽屏風，單向進出車道不與彈藥糧秣動線交織'),
  ('HP-MID-02', '旅級二號軍民交接點（中軸預備點）', '中軸都會區',
   '工業區外緣貨運聯絡道旁空廠房',
   24.8912, 121.0415, '51RUQ 02175 53680',
   true, true, 'planned',
   '已完成預勘，具備大型冷凍車迴轉與臨時發電機接點'),
  ('HP-EAST-03', '旅級三號軍民交接點（東北軸預備點）', '東北丘陵軸',
   '交流道外圍備用轉運場',
   24.9065, 121.0582, '51RUQ 03870 55365',
   true, true, 'planned',
   '銜接東北軸甲類園區與跨區備援館')
ON CONFLICT (code) DO NOTHING;

-- 3. 民間物動冷鏈車隊與冷庫資產
INSERT INTO public.mortuary_cold_chain (
  axis, district, vendor_name, asset_type, temp_range,
  has_independent_generator, truck_count, pallet_capacity,
  address, phone, surveyed, survey_notes, notes
)
SELECT * FROM (VALUES
  ('濱海西軸區', '西濱演訓區', '模擬低溫物流 A 廠（濱海）', 'cold_storage_fleet', '-18°C～-25°C',
   true, 12, 3200, '模擬市西濱工業區一路 815 號', '(03) 400-8800',
   true, '已完成獨立柴油發電機實勘，24h 內可調度 8 輛冷凍車', '濱海防線優先徵用目標，具多溫層倉儲與自有低溫車隊'),
  ('濱海西軸區', '航空演訓區', '模擬國際食品冷凍倉儲 B 廠', 'fixed_cold_storage', '-18°C～-25°C',
   true, 2, 7000, '模擬市航空園區路一段 17 號', '(03) 300-8868',
   true, '具備自動切換備援發電機（滿載續航 48 小時）', '大型固定冷庫，預劃獨立區隔儲區作戰時暫存'),
  ('中軸都會區', '南演訓區', '模擬鮮食低溫物流 C 中心', 'cold_storage_fleet', '-20°C／2～8°C',
   true, 18, 4500, '模擬市工業園區自強路 111 號', '(03) 200-3588',
   true, '高密度獨立冷機車隊，鄰近南區甲類園區', '主力支援中軸都會與南區分流後送'),
  ('中軸都會區', '北演訓區', '模擬市公營農產冷庫 D 站', 'fixed_cold_storage', '0°C～-18°C',
   true, 0, 1800, '模擬市北區中正路 403 號', '(03) 300-6084',
   false, '待會同後備指揮部現勘實體區隔動線', '公營體系動員協調門檻低，須嚴格與民生物資實體隔離'),
  ('東北丘陵軸', '東演訓區', '模擬智慧低溫物流 E 廠', 'cold_storage_fleet', '-22°C 三溫層',
   true, 10, 2600, '模擬市東區自由街 15 號', '(02) 2200-6321',
   true, '距東北軸甲類火化場車程 15 分鐘內', '東北丘陵軸核心冷鏈車隊支援點'),
  ('跨區超大型備援', '跨區備援區', '模擬超大型自動化冷庫 F 園區', 'mega_backup', '8°C 至 -40°C',
   true, 6, 25000, '模擬市跨區長安路二段 109 號', '(03) 200-0888',
   false, '列為重大戰損情境跨區啟動備援', '超大型自動化倉儲，具高規格電力備援與多碼頭')
) AS v(axis, district, vendor_name, asset_type, temp_range, has_independent_generator, truck_count, pallet_capacity, address, phone, surveyed, survey_notes, notes)
WHERE NOT EXISTS (
  SELECT 1 FROM public.mortuary_cold_chain c WHERE c.vendor_name = v.vendor_name
);

-- 4. 軍民協調聯絡窗口
INSERT INTO public.mortuary_contacts (org_name, role_desc, city, address, phone, notes)
SELECT * FROM (VALUES
  ('模擬市後備指揮部（物動對口）', '統籌轄內冷凍物流車、大型冷庫物力徵用清冊與報到通聯',
   '模擬一市', '模擬市後備大道 100 號', '(03) 300-9100', '動員會報提案單收件窗口（開會前 14 日函送）'),
  ('模擬市政府殯葬管理所', '統籌公立冰櫃（314 櫃）、火化場調度與戰時收容接管',
   '模擬一市', '模擬市北區民生大道 916 號', '(03) 300-1569', '戰時 24 小時應變中心單一對口'),
  ('模擬市葬儀商業同業公會', '協調禮儀師與專業搬運人員納編戰時「軍墓支援組」',
   '模擬一市', '模擬市南區忠義路 266 號 2 樓', '(03) 400-2388', '已規劃開口契約與協勤心輔銜接'),
  ('鄰近直轄市殯葬管理處（跨區）', '統籌東北軸火化場與 40 呎移動式冷凍貨櫃緊急調度',
   '模擬二市', '模擬二市環河路五段 502 號', '(02) 2200-1207', '跨市雙會報備援窗口')
) AS v(org_name, role_desc, city, address, phone, notes)
WHERE NOT EXISTS (
  SELECT 1 FROM public.mortuary_contacts m WHERE m.org_name = v.org_name
);
