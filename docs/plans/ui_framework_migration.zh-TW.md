# 介面框架遷移計畫：shadcn/ui ＋ antd

Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

需求日期：2026-11-02。狀態：第一階段基礎完成並驗證；其餘元件逐步遷移中。

## 原則

- React＋TypeScript 下同時實際使用 **shadcn/ui** 與 **antd**，逐功能擇一，不重複實作同一控件，不無效載入。
- antd 負責資料密集／疊層控件（表單、選單、日期、分頁、對話框、通知、表格）；shadcn/ui（Radix＋Tailwind v4，倉庫內自有）負責外殼與輕量控件與主題。
- 使用者體驗為最高優先，特別是中高齡使用者的可讀性、觸控目標與慢速網路載入。套件大小是持續監看的權衡。
- 臨床不變量 13（凍結日期欄比較表）、14（200% 縮放與字體）、原生 SVG 趨勢圖（不另加圖表執行階段）在遷移到框架時必須逐項重新驗收，不得以外觀相似替代資料正確性。

## 控件盤點（2026-11-02）

28 個元件、約 7,885 行。控件分布：`<input>` 18 檔、`<select>` 12 檔、`<details>` 11 檔、`button className` 10 檔、`<Modal>` 4 檔、`Alert` 6 檔、`Loading` 3 檔、`<table>` 3 檔。

| 共用基礎（web/src/ui.tsx） | 現況 | 遷移目標 | 槓桿 |
| --- | --- | --- | --- |
| `Modal`（原生 `<dialog>`） | 自製，焦點管理 | antd `Modal`（已於 PrivacyNotice 示範） | 高，4+ 檔共用 |
| `Alert` | 自製 notice | antd `Alert`（tone→type） | 中，6 檔 |
| `Loading` | 自製 spinner | antd `Spin` | 中，3 檔 |
| `Icon`（30 個自製 SVG） | 自製、輕量 | 保留自製；不另載 lucide/antd icons 以免重複與膨脹 | — |
| `LevelBadge`／`Legend` | 臨床分級顯示 | 保留自製（語意），可用 shadcn 外框 | — |

| 元件 | 主要控件 | 指派 | 不變量風險 |
| --- | --- | --- | --- |
| App.tsx（外殼、導覽、面板） | 導覽、分頁、面板 | shadcn 外殼＋antd 導覽/分頁 | 無障礙焦點、鍵盤 |
| Dialogs.tsx（登入、匯入、設定等） | Modal、input、select | antd Modal＋Form＋Input＋Select | 登入流程、CSRF 不受影響 |
| ComparisonTable.tsx | `<table>` 凍結日期欄 | **最後遷移**；保留自製或嚴格驗證 antd Table sticky | 不變量 13/14（最高風險） |
| TrendChart.tsx | 原生 SVG | 預設保留 SVG；外框可 shadcn | 不另加圖表執行階段 |
| FullAcquisition / AcquisitionBatches / CollectionTools / WorkspaceRefresh | 進度、按鈕、清單 | antd（Steps/Progress/List/Button） | 取得生命週期、取消 |
| SupplementaryData / MedicineTimeline / PersonalRecords | details、input、表列 | antd（Collapse/Descriptions/Table） | 重複筆保留、日期語意 |
| Research*（Snapshot/Notebook/Evidence/LocalRun） | details、input、檔案 | antd（Upload/Input/Collapse）＋shadcn Button | 固定快照、引用 |
| AnalysisTools / AnalysisContext / ClinicalComparison / GradingContextNotes | select、input | antd Form 控件 | 判讀設定隔離 |
| DatasetTools / DatasetComparison / DeviceHealthCache / DifferenceSummary | 按鈕、提示 | shadcn Button＋antd Alert | 快取同意、版本 |
| PrintReport / NativePrintReport | 列印專用文件 | 保留（列印用獨立逃逸文件，非畫面） | 不變量 22 |

## 階段

1. **基礎（已完成並驗證）**：安裝釘選套件、Tailwind v4 建置、UiProvider（zh_TW）、shadcn Button、PrivacyNotice 示範。tsc／lint／build／--verify／203 測試全綠。證據見 docs/verification.zh-TW.md 2026-11-02 條目。
2. **共用基礎遷移**：ui.tsx 的 Modal／Alert／Loading 改 antd，一次覆蓋多處；逐檔確認焦點、角色與既有 CSS 不衝突。
3. **表單密集元件**：Dialogs、Research*、Analysis*、Supplementary 等改 antd Form／Input／Select／Collapse／Upload。
4. **取得與進度**：FullAcquisition 等改 antd Steps／Progress／List，保留取消與部分成功語意。
5. **瀏覽器渲染與 CSP 執行階段驗收**：每階段以 browser-acceptance 對編譯後執行檔跑三引擎，確認 antd cssinjs 在 `style-src 'unsafe-inline'` 下正常、版面與焦點正確、截圖目視。**（2026-11-02 已可在本機執行：Chromium 17 項、Firefox 8 項通過，WebKit 因 Ubuntu 24.04 函式庫需求留給 CI；並據此修正 9 項遷移造成的問題，詳見 docs/verification.zh-TW.md。）**
6. **圖表與凍結日期欄比較表（最後）**：若改框架，須以合成資料重新驗收不變量 13（手機凍結欄、同日多筆、列印矩陣）與 14（200% 縮放），並量測套件大小對載入的影響；不達標則保留自製。**（2026-11-02 決定：兩者保留自製呈現引擎，互動控件已全面改為框架元件。實測 antd `Table` 邊際成本 gzip +80,107 bytes、約使 app.js +21%，且無此頁需要的增益；圖表的鍵盤模型與 SVG 匯出已有驗收，Recharts／@ant-design/charts 皆非現有相依。如營運者仍要求改用框架引擎，可再評估。）**

## 風險與待決

- **套件大小 vs 慢網 UX**：第一個 antd 元件使 app.js 由 771KB→1.0MB；全面遷移會再增。監看每階段大小，重元件優先用 antd 子模組與 tree-shaking，必要時以 shadcn 輕量版替代。
- **兩套 CSS reset**：Tailwind v4 preflight 與 antd reset 共存需確認層級（@layer）順序，避免互相覆蓋既有設計系統。**（2026-11-02 已於瀏覽器渲染驗收中確認並修正，見下節。）**
- **lucide-react**：目前未實際使用（專案有自製 Icon）；若不採用應移除以符合「不無效載入」。
- **skipLibCheck**：為容納 antd/@rc-component 宣告檔由 false 改 true，僅略過第三方宣告，第一方仍全檢（README_AI.md 已記錄）。

## 瀏覽器渲染驗收（2026-11-02）

以 Orca 內嵌瀏覽器（真實 Chromium）對編譯後 Linux 執行檔（`127.0.0.1:18799`，臨時資料夾）做實機渲染，逐頁與逐控件檢查、截圖目視，並以 `getComputedStyle` 量測佐證。發現並修正三個造成「大量控件排版問題」的系統性成因，修正後於真實瀏覽器在深色與淺色主題下橫跨 Input／Modal／Select／Checkbox／Alert／Button 皆正確，且 lint／build／--verify／203 測試維持全綠。

1. **antd 在深色介面卻跑淺色演算法**：`UiProvider` 原寫死 `defaultAlgorithm`，使具 affix 包裝的輸入框（搜尋／allowClear）、Select 浮層、Modal 外框露出 antd 預設白底（僅裸 `.ant-input` 被專案全域 `input{}` 染深）。量測：`.ant-input-affix-wrapper` 背景 `rgb(255,255,255)`。**修正**：`web/src/components/UiProvider.tsx` 改為讀取 `document.documentElement.dataset.theme` 並以 `MutationObserver`（`data-theme`）隨 App 切換 antd `darkAlgorithm`／`defaultAlgorithm`，且對應 styles.css 調色盤設定 token（深色 colorBgContainer `#17282f`、colorBgElevated `#1c3037`、colorPrimary `#83d6bd`、colorBorder `#30454b`、colorText `#e7f0ef`；淺色 `#ffffff`／`#176d61`／`#dce5e2`／`#192f34`）。修正後包裝背景轉為 `rgb(23,40,47)`，與內框一致。

2. **Tailwind v4 preflight 清掉所有 antd 內距**：cssinjs 於執行階段把 `@layer antd` 注入 `<head>`，而 Tailwind／app 樣式由 `<body>` 末端載入，使 `@layer base`（內含 `*{margin:0;padding:0}` preflight）宣告在 antd 之後而勝出，歸零每個 antd 元件的內距（Modal 內文貼邊等）。量測：`.ant-modal-container` padding `0px`。**修正**：`scripts/build-web.mjs` 於 `<head>` 第一個子節點注入原始 `<style data-healthbank-layer-order>@layer theme, base, antd, components, utilities;</style>`，釘選層級順序讓 antd 勝過 base、同時仍可被專案 component 層刻意覆蓋。必須為原始 `<style>`——Tailwind CLI 會改寫其來源中的 `@layer` 敘述。修正後 `.ant-modal-container` padding 恢復為 `20px 24px`。（附註：antd v6 已將 `.ant-modal-content` 更名為 `.ant-modal-container`。）

3. **shadcn token 為固定淺色值**：`web/src/styles/tailwind.css` 的 `@theme` 寫死淺色，使 shadcn Button 在深色介面呈白色方塊（Modal「關閉」、頁尾「隱私與資料處理」）。**修正**：改為引用 styles.css 調色盤變數，淺色值不變、深色隨主題；僅 `components/ui/button.tsx` 使用。已於正式站驗證。

- **主題切換**：於個人設定點「淺色／深色／跟隨系統」可即時切換，`UiProvider` 的 MutationObserver 觸發 antd 連動（已目視驗證深↔淺）。
- **登入驗證碼可讀性**（僅呈現層，不讀取或自動填入，符合 README 人工輸入規定）：圖片獨立一列約 2.4 倍、點圖約 4.3 倍、加大輸入字級並關閉行動裝置自動修正、「換一張」文字按鈕與提示；已部署正式站並量測。官方字元集未證實前不設數字鍵盤。
- **正式站部署**：上述修正與 App 殼工具列已於 2026-11-02 部署到使用者正式站並以真實瀏覽器驗收，證據見 docs/verification.zh-TW.md 同日條目。
- **已知待補**：基準／SupplementaryData 區仍有一個原生 `<select>`（「全部類別」）未改 antd，屬一致性缺口非破壞。圖表與凍結日期欄比較表仍待含資料的渲染＋臨床驗收階段。

4. **antd 動態效果未遵循「減少動態效果」**（第四個系統性成因，2026-11-02 由 WebKit 驗收追出）：`styles.css` 在 `prefers-reduced-motion: reduce` 下縮短所有 CSS 動畫，但 antd 浮層由 JS 動態階段（prepare、暫停的第一關鍵影格、active、animationend）驅動，Modal 仍先在點擊位置縮小掛載再放大，控件會在指標下移動；較慢的引擎中自動化點擊因此落空（`pointerdown` 在關閉圖示、`click` 落到 `.ant-modal-container`）。**修正**：`UiProvider` 即時追蹤此偏好並設定 antd `token.motion`，偏好減少動態效果時浮層直接以最終幾何出現；瀏覽器驗收以 `reducedMotion: 'reduce'` 執行並斷言對話框無 antd 動態類別。規則：日後新增的 antd 浮層一律經 `UiProvider`，不得自帶繞過 `motion` token 的動畫。

5. **antd 控件不跟隨使用者字級**（第五個系統性成因，2026-11-02 由 200% 驗收截圖發現）：應用以根字級 `calc(112.5% * var(--font-scale))` 放大文字，但 antd cssinjs 以 px token 定尺寸（14px 字、32px 控件），完全看不到此設定；在 200% 時「顯示參考區間」「對數刻度」核取方塊與「實際日期距離」選單仍約 14px，四周文字已放大一倍。即使 100%，antd 的 14px 也小於原生控件的 18px，等於遷移讓控件文字變小。**修正**：`UiProvider` 讀取 `<html>` 實際字級（一併監看 `style` 屬性，與 `data-theme` 同一個 MutationObserver），推導 `fontSize = 根字級 × 8/9`（100% 為 16px，與 `.button` 的 0.9rem 相同）與 `controlHeight = max(48, 根字級 × 8/3)`（與原生控件 `max(48px, 2.67rem)` 相同）；核取方塊（`controlHeight / 2`）、選單選項列等由 antd 自行推導。工具列大型 Select 維持與原生控件同高。瀏覽器驗收在 200% 五個畫面、四種尺寸斷言可見 antd 控件字級／根字級 ≥ 0.85。
6. **原生欄位外框樣式外溢到 antd 內部輸入框**：`styles.css` 基礎層的 `input { min-height: max(48px, 2.67rem); padding; border; … }` 也套到 antd 選單與搜尋框的內部 `<input>`；antd 只重設 padding、border、margin，48px 的內部輸入框塞進 22px 的單行內容框，聚焦時內容框捲動（`scrollTop` 13）把已選值捲出畫面，200% 搜尋框也被撐到約 150px。**修正**：基礎欄位外框只套用原生欄位（`:not([class*='ant-'])`）；antd 選單與搜尋框的可見外框補上應用的 3px 鍵盤焦點外框（內部輸入框的外框會被 antd 內容框裁切）。規則：基礎層的元素選擇器不得假設所有 `input` 都是原生欄位。
7. **總覽卡片欄數只看視窗寬度**：`.summary-grid` 以 px 媒體查詢切換 4／2 欄，看不到字級，200% 時 390px 手機仍兩欄，日期被拆成「2016/05」「/14」、標題剩單字一行。**修正**：外包 `.summary-region` 作為容器，改用 rem 容器查詢（容器查詢中的 rem 依實際根字級計算，含使用者設定）：寬度 ≤ 43rem 兩欄、≤ 17rem 一欄，仍只會是 4、2、1 欄；列印層維持固定四欄。
