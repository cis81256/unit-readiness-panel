# 單位戰力與編現管理面板（GitHub Pages + Supabase）

一套專為多單位編現、現員狀態與主戰裝備妥善管理設計的網頁系統。前端採用 **React + Vite + Tailwind CSS** 部署於 **GitHub Pages**，後端透過 **Supabase（Auth + PostgreSQL + RLS）** 實現真正的帳號驗證、細粒度權限控管與多人即時同步。

> 若尚未設定 Supabase 金鑰，網站會自動進入**「離線展示模式」**，內建 4 種測試角色（系統管理員、人事承辦、裝備承辦、唯讀長官），方便直接體驗所有權限與編輯介面。

---

## 核心功能一覽

1. **去機敏化四層級部隊架構（旅 → 營 → 連 → 排／組）**
   - 內建「模擬聯兵旅」共 **41 個階層單位節點**：旅直屬五連（旅部、通信、修護、工兵、無人機連）、聯兵一／二／三營（各含支援連、火力連〔監偵組／UAV組／狙擊組／迫砲排〕、戰車一／二連、機步連）與砲兵營（營部連、砲兵一／二／三連），參酌國軍與美軍準則賦予虛構編制數。
   - 頂部階層單位篩選器選取上級單位（如「聯兵一營」或「火力連」）時，自動遞迴彙總所有下級子單位數據。
2. **單位人員名冊與個人狀態標記（自動同步數據＋地圖／ATAK 定位）**
   - 後台名冊完整維護：**單位、階級、職務、姓名、編制專長、血型、生日、兵籍代號、緊急聯絡人與預留擴充 JSON 欄位**，支援 UTF-8 CSV 匯出。
   - 直接針對個人標記最新狀態（如「王寶強 → 死亡」），記錄**時間、地點名稱、經緯度（支援 GPS 抓取）／MGRS 座標與附記**，送出後由資料庫 Trigger **自動即時同步**更新所屬單位的「現員狀態」與「現員數」，同時留存完整異動歷程。
   - **地圖與 ATAK 整合**：支援頁面內嵌 Google Maps 預覽、外開 Google Maps 釘選座標，以及一鍵下載標準 **ATAK `.cot` XML 標記檔**（含姓名、階級、血型、狀態與附記，可直接匯入平板 CivTAK 顯示位置）。
3. **階層式權限控管與審核機制**
   - 授權上級單位（如「聯兵一營」）會於前端與 Supabase RLS **自動向下繼承**所屬全部連／排／組名冊與戰力資料；連級帳號則僅能存取本連資料。
   - 後台可針對每位使用者獨立設定：**人員名冊、單位編現、現員狀態、主戰裝備現況** 四大模組各自之檢視／編輯權限。
4. **四大業務與後台管理中心**
   - 單位編現（編制／現員／編現比）、現員狀態（五項狀態＋名冊同步提示）、主戰裝備現況（戰車／甲車／砲車／輪車妥善率）、使用者權限矩陣、四層單位架構維護與系統異動稽核紀錄。

---

## 專案目錄架構

```text
.
├── .github/workflows/deploy.yml   # GitHub Actions 自動建置並部署至 GitHub Pages
├── supabase/schema.sql            # Supabase 資料表、Trigger、RLS 權限規則與範例資料
├── public/favicon.svg             # 網站圖示
├── src/
│   ├── components/
│   │   ├── Layout.tsx             # 側邊欄導覽、單位篩選與登出
│   │   ├── LoginPage.tsx          # 登入／註冊介面（含展示模式快速切換）
│   │   ├── PendingApproval.tsx    # 待管理員開通權限提示頁
│   │   ├── OverviewDashboard.tsx  # 綜合戰力總覽儀表板
│   │   ├── ManningModule.tsx      # 單位編現獨立管理頁
│   │   ├── PersonnelModule.tsx    # 現員狀態獨立管理頁
│   │   ├── EquipmentModule.tsx    # 主戰裝備現況獨立管理頁
│   │   ├── AdminUsersPanel.tsx    # 後台：使用者權限矩陣管理
│   │   ├── AdminUnitsPanel.tsx    # 後台：單位架構管理
│   │   └── AuditLogPanel.tsx      # 後台：系統異動稽核紀錄
│   ├── context/AuthContext.tsx    # 認證與個人權限狀態管理
│   ├── lib/
│   │   ├── supabase.ts            # Supabase Client 初始化
│   │   ├── dataService.ts         # 統一資料存取層（自動切換雲端／展示模式）
│   │   ├── demoData.ts            # 離線展示模式初始資料與角色範本
│   │   └── format.ts              # 比率計算、狀態色調與權限檢查工具
│   └── types/index.ts             # TypeScript 型別定義
└── vite.config.ts                 # GitHub Pages 相對路徑建置設定
```

---

## 部署步驟（免費上架 GitHub Pages + Supabase）

### 步驟一：建立或升級 Supabase 資料庫
- **全新建置**：進入 Supabase **SQL Editor**，貼上並執行 [supabase/schema.sql](./supabase/schema.sql)（一次建立全部資料表、階層 RLS、名冊自動同步 Trigger 與 41 個模擬聯兵旅單位＋範例名冊）。
- **已部署過舊版 v1 的專案（保留既有帳號）**：先執行 [supabase/migration_v2_roster.sql](./supabase/migration_v2_roster.sql) 補齊名冊與階層 RLS；若想一併將舊測試單位換成 41 個模擬聯兵旅單位，請依檔案底部註解執行重建區段。
- 前往 **Authentication → Providers → Email**：開發初期可先關閉 **Confirm email**（統一由後台管理員審核啟用）。
- 前往 **Project Settings → API**，記下 **Project URL**（`VITE_SUPABASE_URL`）與 **anon public key**（`VITE_SUPABASE_ANON_KEY`）。

### 步驟二：上傳程式碼到 GitHub 並啟用 GitHub Pages
1. 在 GitHub 建立一個新的 Repository（例如 `unit-readiness-panel`），將本資料夾所有檔案上傳到 `main` 分支。
2. 進入該 Repository 的 **Settings → Secrets and variables → Actions**，在 **Repository secrets** 新增兩組金鑰：
   - `VITE_SUPABASE_URL`：貼上你的 Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY`：貼上你的 Supabase anon public key
   > 若想先以「離線展示模式」試玩，這兩個 Secret 可以先留空不設。
3. 進入 **Settings → Pages**：
   - 在 **Build and deployment → Source** 選擇 **GitHub Actions**。
4. 進入 **Actions** 分頁，點選 **Deploy to GitHub Pages → Run workflow**（或推送一次 commit 至 `main`），等待約 1 分鐘部署完成即可透過顯示的 GitHub Pages 網址開啟網站。

### 步驟三：建立第一位系統管理員
1. 開啟部署好的網站，切換至「**申請帳號**」頁籤並註冊第一組 Email／密碼。
2. 資料庫 Trigger 會偵測到這是首位使用者，**自動賦予「系統管理員」身分並立即啟用**。
3. 之後其他承辦人註冊後，管理員即可登入並在左側「**系統管理後台 → 使用者權限管理**」中開通帳號，並為每人獨立勾選可存取的單位與各模組的檢視／編輯權限。

---

## 本機開發（選用）

若要在個人電腦上本機預覽或二次開發（需安裝 Node.js 20+）：

```bash
# 1. 安裝相依套件
npm install

# 2. （選用）複製環境變數檔並填入 Supabase 金鑰；不填則以展示模式啟動
cp .env.example .env.local

# 3. 啟動本機開發伺服器
npm run dev

# 4. 進行型別檢查與正式建置
npm run build
```
