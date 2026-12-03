# 單位戰力與編現管理面板（GitHub Pages + Supabase）

一套專為多單位編現、現員狀態與主戰裝備妥善管理設計的網頁系統。前端採用 **React + Vite + Tailwind CSS** 部署於 **GitHub Pages**，後端透過 **Supabase（Auth + PostgreSQL + RLS）** 實現真正的帳號驗證、細粒度權限控管與多人即時同步。

> 若尚未設定 Supabase 金鑰，網站會自動進入**「離線展示模式」**，內建 4 種測試角色（系統管理員、人事承辦、裝備承辦、唯讀長官），方便直接體驗所有權限與編輯介面。

---

## 核心功能一覽

1. **強制登入與審核機制**
   - 未登入無法存取任何面板資料。
   - 系統**第一位註冊的使用者**會自動成為「系統管理員」並立即啟用；後續註冊者預設為「待審核」狀態，須由管理員於後台開通並指派權限。
2. **多單位管理與彙總總覽**
   - 支援建立多個單位與上下級隸屬關係。
   - 頂部單位篩選器可切換「全部授權單位（自動彙總）」或單一單位。
3. **三大獨立業務模組（可分別授權檢視／編輯）**
   - **單位編現**：編制數、現員數、自動計算**編現比（現員 ÷ 編制）**與備註。
   - **現員狀態**：存活、輕傷、重傷、死亡、失蹤五項人數、組成比例條，並自動與編現之現員數比對提醒落差。
   - **主戰裝備現況**：戰車、甲車、砲車、輪車四大類別，各自管理現有數、妥善數與自動計算**妥善率（妥善數 ÷ 現有數）**。
4. **後台管理中心**
   - **使用者權限管理**：控管帳號啟用／停用、角色（管理員／一般人員）、可存取的單位範圍（全部或複選指定單位）、三大模組各自的「可檢視／可編輯」權限，並提供快速權限範本。
   - **單位架構管理**：新增、修改、排序與刪除單位（新建單位自動初始化編現、現員與四類裝備資料列）。
   - **系統異動紀錄**：留存最近 100 筆資料與權限異動稽核紀錄。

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

### 步驟一：建立 Supabase 專案與資料庫
1. 前往 [Supabase](https://supabase.com/) 建立免費帳號並新增一個專案（Region 可選 Northeast Asia / Tokyo 或 Singapore）。
2. 進入左側 **SQL Editor**，將本專案 [supabase/schema.sql](./supabase/schema.sql) 全部內容貼上並點選 **Run**。
   - 這會自動建立 6 張資料表、資料列層級權限規則（RLS）、自動化 Trigger 與 4 個範例單位。
3. 前往 **Authentication → Providers → Email**：
   - 建議開發初期可先關閉 **Confirm email**（讓新註冊人員免收驗證信即可完成註冊，並統一交由系統管理員於後台審核啟用）。
4. 前往 **Project Settings → API**，記下兩個值：
   - **Project URL**（對應 `VITE_SUPABASE_URL`）
   - **anon public key**（對應 `VITE_SUPABASE_ANON_KEY`）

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
