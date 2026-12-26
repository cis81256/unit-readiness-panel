export type ReleaseCategory = 'major' | 'minor' | 'patch';

export interface ChangelogEntry {
  version: string;
  date: string;
  category: ReleaseCategory;
  title: string;
  highlights: string[];
}

/** 系統目前正式版本號（採用語意化版本 vMAJOR.MINOR.PATCH） */
export const APP_VERSION = 'v2.7.3';
export const APP_RELEASE_DATE = '2026-12-26';

export const VERSIONING_POLICY =
  '本系統採語意化版本控制（vMAJOR.MINOR.PATCH）：主版號（MAJOR）代表核心架構或系統定位重大演進；次版號（MINOR）代表新增業務模組或功能擴充；修訂號（PATCH）代表錯誤修復、介面微調或資安修補。';

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: 'v2.7.3',
    date: '2026-12-26',
    category: 'patch',
    title: '升級尺度無關自相關倍率估測（支援 iPhone 放大顯示 3.16x 與任意縮放倍率）',
    highlights: [
      '修正 iPhone 放大顯示或瀏覽器縮放（非整數倍率如 3.16x、1.1x）導致固定倍率假設漂移之問題。',
      '新增 O(N) 自相關週期估測器（含 2x/3x 諧波次像素精調），自動量測截圖精確倍率後再進行多區塊疊加解碼。',
    ],
  },
  {
    version: 'v2.7.2',
    date: '2026-12-26',
    category: 'patch',
    title: '升級 (G-R) 高通差分與多區塊疊加解碼（實測 3x iPhone 截圖 0 位元錯誤）',
    highlights: [
      '改採 192×96 緊湊微點陣搭配 (G-R) 7×7 局部高通殘差與多區塊修剪均值疊加，完全消除彩條、卡片邊框與文字干擾。',
      '實機模擬 1206×2622（iPhone 3x Retina）截圖驗證 288/288 位元 100% 無誤差自動解碼外流者帳號與時間。',
    ],
  },
  {
    version: 'v2.7.1',
    date: '2026-12-26',
    category: 'patch',
    title: '調淡浮水印不影響閱讀、支援 iPhone 3x Retina 自動解碼並消除誤報',
    highlights: [
      '大幅調淡可視與不可視浮水印透明度（OLED 手機螢幕清晰判讀無干擾）。',
      '鑑識引擎新增 3x / 2x / 1.5x / 1x Retina 多倍率自動對齊並排除瀏覽器網址列，精準還原 iPhone 截圖來源。',
      '修正 iOS 原生截圖誤報 Photoshop 痕跡問題。',
    ],
  },
  {
    version: 'v2.7.0',
    date: '2026-12-26',
    category: 'minor',
    title: '保防截圖自動辨識外流者與修圖變造偵測引擎',
    highlights: [
      '升級不可視浮水印為 256×128 抗裁切結構化位元點陣（內嵌操作者帳號／時間與 CRC-16 校驗碼）。',
      '上傳疑似外流截圖即可自動辨識外流帳號、截圖時間、來源區段與 Session 簽章。',
      '自動偵測修圖軟體標頭痕跡與局部區塊 CRC-16 破壞，於顯影圖以紅框標示疑似塗改／遮蔽區域。',
    ],
  },
  {
    version: 'v2.6.1',
    date: '2026-12-26',
    category: 'patch',
    title: '修復全站複製文字自動嵌入零寬字元隱寫追蹤',
    highlights: [
      '新增全站 copy 事件自動攔截，複製頁面任意文字即自動夾帶不可見零寬字元操作者標記（自動跳過輸入框與加密密文）。',
      '強化零寬隱寫解碼器，貼上整頁或多段文字皆可精準掃描還原追蹤資訊。',
    ],
  },
  {
    version: 'v2.6.0',
    date: '2026-12-26',
    category: 'minor',
    title: '全站雙層防截圖外流浮水印引擎與保防鑑識還原工具',
    highlights: [
      '全站整合雙層浮水印：可視斜向淡浮水印（含 MutationObserver 防 F12 刪除自動重建）併行不可視 AI-WM 保防微點陣隱寫圖層。',
      '依帳號角色自動標註區段（勤務支援機敏／野戰檢傷機敏／冷鏈隔離視圖）與操作者帳號、時間戳及 SessionID。',
      '管理員側邊欄新增「保防浮水印鑑識工具」彈窗，上傳疑似外流截圖即可增強顯影還原 AI-WM 簽章與零寬字元隱寫。',
    ],
  },
  {
    version: 'v2.5.0',
    date: '2026-12-16',
    category: 'minor',
    title: '殯葬園區火化能量基準與一鍵視訊通話介面',
    highlights: [
      '於軍墓園區即時監控卡片與獨立戰情頁新增「火化爐座數與預估日火化量能」顯示（桃園館 12 座／日約 48 具、中壢館 10 座／日約 40 具）。',
      '新增「一鍵視訊通話」嵌入式彈窗與總機撥號按鈕，通話畫面同步顯示園區即時空櫃與火化量能。',
      '支援一鍵複製連結給派駐園區之軍墓聯絡小組手機加入，並可自訂 Jitsi / Google Meet / Teams 視訊網址。',
    ],
  },
  {
    version: 'v2.4.0',
    date: '2026-12-15',
    category: 'minor',
    title: '年籍冊一鍵匯入／匯出、詞綴檢核與版本管理體系',
    highlights: [
      '新增 28 欄標準年籍冊一鍵匯入／匯出（.xlsx / .csv），匯入時保留既有血型、緊急聯絡人、傷亡狀態與座標。',
      '新增 15 欄 [代碼]名稱 詞綴與 4 欄民國年日期格式自動檢核，並支援現有資料庫詞綴巡檢。',
      '建立專案語意化版本號體系（v2.4.0）、CHANGELOG.md 與系統內建版本更新紀錄檢視視窗。',
    ],
  },
  {
    version: 'v2.3.0',
    date: '2026-12-14',
    category: 'minor',
    title: '留守業務預警與離線軍用方格座標轉換器',
    highlights: [
      '擴充留守業務模組：紀錄家屬通知歷程並提供保險／撫卹核發時程自動預警提醒。',
      '新增純前端離線方格座標轉換器，支援 1:50,000（UTM 6 碼）、1:25,000（8 碼）、10 碼及 MGRS 與經緯度雙向換算。',
    ],
  },
  {
    version: 'v2.2.0',
    date: '2026-12-14',
    category: 'minor',
    title: '四大戰時 S1 人事教範勤務模組',
    highlights: [
      '新增戰場散兵收容、查核與歸建管制。',
      '新增戰俘俘獲清查與「4 小時內」後送倒數警示管制。',
      '新增被難（被俘）歸來人員處置與歸隊管制、聯兵旅人事判斷與計畫作為。',
    ],
  },
  {
    version: 'v2.1.0',
    date: '2026-12-14',
    category: 'minor',
    title: '殯儀館冷凍櫃即時量能監控模組',
    highlights: [
      '整合桃園館（246 櫃）與中壢館（110 櫃）即時空櫃量能，每 30 分鐘自動排程更新。',
      '實作三色飽和度燈號與來源異常容錯保護，嚴格去識別化不儲存任何個資，並提供獨立戰情頁。',
    ],
  },
  {
    version: 'v2.0.0',
    date: '2026-12-14',
    category: 'major',
    title: '更名「勤務支援管理系統」與全站體檢升級',
    highlights: [
      '系統正式由「戰力編現面板」更名為「勤務支援管理系統」。',
      '全站響應式放大字體比例，提升桌機與指揮所大螢幕判讀清晰度。',
      '完成全站體檢修復：總覽補齊被俘人數統計、強化角色權限隔離與輪詢穩定性。',
    ],
  },
  {
    version: 'v1.3.0',
    date: '2026-12-10',
    category: 'minor',
    title: '人事報表作業、野戰檢傷分類與大量傷亡批次處理',
    highlights: [
      '新增戰鬥人員日報表、兵員補充申請與獨立人事作業權限控管。',
      '新增醫護專用野戰檢傷工作台、大量傷亡批次標記與現場存證拍照上傳。',
    ],
  },
  {
    version: 'v1.2.0',
    date: '2026-12-08',
    category: 'minor',
    title: '旅級軍墓勤務與冷鏈管制模組',
    highlights: [
      '新增死亡自動立案與指揮所即時警示、24 小時離場倒數與三段式遺體點交管制。',
      '建立冷鏈車隊、交接點與民間承運商隔離帳號視圖。',
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026-12-03',
    category: 'major',
    title: '初版系統上線',
    highlights: [
      '建立旅／營／連多階層戰力總覽、單位編現、現員狀態、主戰裝備（含無人機）與單位人員名冊。',
      '整合 Google Maps／ATAK CoT 定位、細粒度使用者權限管理與系統異動稽核紀錄。',
    ],
  },
];
