# Healthbank 驗證紀錄

© 2026 bestkakkoii llc. 原始碼採 MIT 授權。

本文件按批次記錄實際執行的驗證；舊版結果不是新變更的驗收證據。部署目標與支援範圍見 README，
工具及依賴來源集中在 `DEPENDENCIES.md`、`dependencies.lock.json`。各批次明列環境、命令、略過與阻礙。

**發行與驗證狀態：** 每版是否真正公開，請核對 [Releases](https://github.com/bestkakkoii/healthbank/releases)；
各版本的完整編譯、MySQL、競態與發行結果，請核對對應提交的 [Actions](https://github.com/bestkakkoii/healthbank/actions)。
rc.7 已公開，主線／標籤提交為 `90736de309f6c5ba62ba2200b7e8f0e91c96c21d`；其 [PR CI](https://github.com/bestkakkoii/healthbank/actions/runs/40614282495)、[主線 CI](https://github.com/bestkakkoii/healthbank/actions/runs/40615480756) 及 [Release](https://github.com/bestkakkoii/healthbank/actions/runs/40615480661) 均成功，三個壓縮包與校驗碼已完成實際下載核對。rc.8 亦已公開，主線／標籤為 `479f4ce428859404af0d90a7a5e48ae0c567a21f`，[主線 CI](https://github.com/bestkakkoii/healthbank/actions/runs/40627113644) 與 [Release](https://github.com/bestkakkoii/healthbank/actions/runs/40627113675) 成功，公開時間為 2026-10-28T03:40:26Z。rc.9 已公開，主線／標籤為 `f9a7f33624579ea1a680eb8891a47081c50a48c2`；[PR CI](https://github.com/bestkakkoii/healthbank/actions/runs/40634984343)、[主線 CI](https://github.com/bestkakkoii/healthbank/actions/runs/40635944013) 與 [Release](https://github.com/bestkakkoii/healthbank/actions/runs/40635943907) 均成功。RC10 已於 2026-10-28T08:19:27Z 公開，主線／標籤為 `596d1d94c78c6f7e2741fae863fc72f034a438e0`；[主線 CI](https://github.com/bestkakkoii/healthbank/actions/runs/40655070855) 與 [Release](https://github.com/bestkakkoii/healthbank/actions/runs/40655070890) 均成功。後續候選版仍須以自己的精確提交、完整測試及實際下載結果判定。
真正無法用合成資料取代的外部驗收詳見 [交付驗收清單](acceptance.zh-TW.md)；未連入使用者主機，不代表正式站點已更新。

## 2026-11-03 — 使用中頁面的官方登入保活

**問題**：官方權杖有效期很短（官方主版面每 10 分鐘呼叫一次 `RefreshJWT`），應用原本只在官方查詢時、權杖用滿 8 分鐘才換發。使用者閱讀或比較資料一段時間後再查詢，權杖已過期、換發被拒，應用依設計清除工作區。同日實際登入就是在約 10 分鐘的空檔後失效（見下一節）。

**變更**：新增 `POST /api/session/keepalive`（需 CSRF，只限官方登入）。伺服器端 `nhi.Session.KeepAlive` 只在權杖用滿 `tokenRenewalAge`（8 分鐘，與既有查詢時換發相同）時呼叫 `RefreshJWT`，不讀任何醫療資料。頁面只在最近 10 分鐘內有操作（點擊、按鍵、捲動、觸控或切回分頁）時每 2 分鐘呼叫一次，所以換發發生在權杖 8–10 分鐘之間；停止操作就不再呼叫，無人看管的頁面仍依原本方式到期。保活請求綁定送出當下的頁面世代，世代更換後才回來的回應一律忽略，不會讓舊回應清除新的登入。官方結束登入時（換發被拒，或查詢收到 401／403），伺服器以 INFO 記錄「official login ended」、權杖已使用秒數、官方狀態碼與查詢代碼，用來證實權杖期限；不記錄身分、登入時間或換發次數，一般驗證失敗仍不寫日誌。應用內隱私說明與 `docs/privacy.zh-TW.md` 已同步說明。保活程式碼必須放在 `expireOfficialSession` 宣告之後，否則 React Compiler lint 會報「Cannot access variable before it is declared」（快速檢查時抓到並修正）。

**測試**：Go `TestKeepAliveRenewsOnlyAStaleTokenAndTimesARejectedRenewal`（新權杖不換發；舊權杖換發一次；HTTP 401 與官方 9999 兩種拒絕都結束登入並帶入權杖年齡；年齡不出現在 API 格式；已結束的登入不再連線官方）、`TestOfficialRejectionOfAReadRecordsTheTokenAge`、`TestKeepAliveRequiresAnOfficialLoginAndEndsAnExpiredOne`（未登入 401、缺 CSRF 403、失效時清除並輪替工作階段）、`TestEndedOfficialLoginLogsOnlyTheTokenAge`。前端 `official_keepalive.test.mjs` 以假時鐘驗證：只在使用中送出、超過 10 分鐘沒有操作即停止、恢復操作再送；失效只回報一次，一般失敗不視為失效；同一時間只有一個請求，停止時中止進行中的請求且不回報失效。完整 Go 檢查（gofmt、vet、全部測試、取消測試 ×20、nhi／server／localai race 63.3／40.1／9.2 秒、`staticcheck -checks=all`）與 web gate（lint 0、嚴格 build、`--verify`、207 項前端測試）全數通過。執行檔 SHA-256 `e80d9e0c5e7cad19b105e837ad91f780ccdb8bbf2d91ed271192115383f1b6e5`（15,896,736 bytes，前端輸入 `bf3582cb…`）。

**兩次驗收失敗與原因（環境負載）**：兩次三引擎驗收都在第一項逾時：開機畫面 15 秒內沒有消失，沒有任何頁面錯誤，其餘項目因此未執行。同時段主機有另一個工作階段的 MSVC 編譯，約占 8 個邏輯核心中的 4 個。每次都開全新瀏覽器、條件與驗收第一項相同（同樣的 context 設定與同源請求攔截、等到網路閒置），兩版輪流先跑（診斷腳本 `.tools/verification/probe_cold_first_page.*`）：已部署且曾通過驗收的第九版第一輪開機 21.5 秒、候選 35.3 秒；第二輪候選 6.6 秒、第九版 5.3 秒；瀏覽器啟動本身就要 7–40 秒。兩版在相同負載下都超過時限，時間相近，判定是環境負載而不是回歸。候選版在一般瀏覽器內開機約 1.5 秒、沒有頁面錯誤。沒有放寬測試時限；等負載下降後重跑，通過前不部署。

**驗收與部署（第十次部署）**：另一個工作階段的編譯結束、負載下降後（編譯程序每 30 秒約 7.5 CPU 秒），以同一個執行檔重跑三引擎驗收：33／33 通過（summary.json `passed=true`、頁面錯誤 0、違規請求 0，688 秒）。部署前確認使用者沒有登入、正式站近 30 分鐘沒有任何 API 請求。部署流程與前次相同：執行中程序雜湊相符，`/api/ready` 回 `status=ready`、正確版本、`database=reachable`、`identity_key_status=unverified`（與部署前相同），經代理的 `/api/ready` 為 404，`identity.key` 不變，停機約 4 秒。正式站 `/app.js`（`38c80b3a…`）、`/app.css`、`/tailwind.css` 與驗收建置逐位元組相同。外部不帶登入呼叫 `POST /api/session/keepalive` 得到 403 `csrf_mismatch`（路由已上線且受 CSRF 保護）。實際登入期間的保活效果，要等使用者下次登入時觀察；若官方仍結束登入，伺服器日誌的「official login ended」會記錄當時的權杖秒數。

## 2026-11-03 — 第二次實際登入：生活型態原因、檢驗候選採用期限與登入失效

**實際登入結果**：使用者本人在正式站登入（帳密與驗證碼由本人輸入）。裝置快取觸發的「保留舊資料並更新全部來源」約 45 分鐘完成，明細逐筆 0 失敗。78 個來源中 73 個回應，5 個失敗：先前已知且重試結果相同的 4 個（來源活動量測快照 HTTP 404、口罩與快篩購買領取紀錄 HTTP 400、生活型態 `UPSTREAM_CHANGED`），加上「來源個別化推播訊息」官方 25 秒未回應標頭而逾時，屬暫時性失敗。全程只讀狀態、筆數與錯誤碼；個人筆數不記入公開文件。

**生活型態的原因與修正**：伺服器日誌的原因碼是 `lifestyle.score_1`，沒有欄位後綴，代表第一次 `SP_IHKE3713S07_V02` 分數讀取在尚未標註的檢查中失敗。官方 S03 頁面用 vue-resource 判斷 `"NoData"!=t.body`；vue-resource 不論回應是 JSON 字串還是非 JSON 純文字，`body` 都會是同一個字串。應用原本只接受 JSON 字串 `"NoData"`。官方欄位名稱的 camelCase 形態（如 `codE_CNAME`）顯示後端是 .NET；ASP.NET Core 的字串結果在 `Accept` 含 `*/*` 時預設輸出 text/plain，而應用與官方頁面送出的都是 `Accept: application/json, text/plain, */*`。所以最可能的情況是官方回傳純文字 `NoData`。修正後，兩種精確形式（允許 BOM 與前後空白）都視為「無分數紀錄」，其他內容仍須符合分數物件。這是根據官方前端行為的推論，要等下次登入以實際回應確認。

**補齊不含數值的原因碼**：先前沒有標註的格式檢查都補上原因：整體回應 `response.<種類>`（empty、null、markup、not_json、object_rejected、array、string、scalar，只依首字元與 JSON 是否有效判斷，不讀內容）、`row.duplicate_key`、`field.error_code`／`field.error_code.duplicate`、清單 `rows.empty`／`rows.object`／`rows.root_missing`／`rows.invalid_row`／`rows.too_many`／`rows.null_row`、`row.no_known_fields`、`field.memo`／`field.cure_path`。巢狀區段的錯誤再加上 `section.<根欄位>` 前綴，例如 `lifestyle.score_1/section.score_list/rows.null_row`。如果下次仍失敗，日誌就能指出確切是哪一項檢查。測試：`TestPersonalLifestyleNoDataDoesNotSubmitOrInventAnswers`（JSON 字串、純文字、含 BOM 與換行）、`TestPersonalLifestyleScoreRejectionNamesTheFailedCheck`（11 種改變的回應各自對應原因碼）、`TestUpstreamFailureReasonIsLoggedOnlyWhenSafe` 新增三層原因碼。

**檢驗候選採用期限 5 → 30 分鐘**：背景遍歷結束後才暫存檢驗候選（刻意放在最後），但採用期限只有 5 分鐘。這次在遍歷完成約 5 分鐘後按「採用本輪版本並結束比較」，候選已到期（`report_stage_changed`），本輪無法採用，只能保留更新前版本；舊資料與目前報告都沒有被改動。使用者不一定在背景作業結束的當下看著畫面，因此期限改成與工作階段閒置期限相同的 30 分鐘。每個工作階段一份候選、共用記憶體預算、取代／清除／登出即撤銷，以及基礎修訂核對都不變。新增測試 `TestReportStageStaysAdoptableAfterTheTraversalEnds`：暫存 6 分鐘後仍可採用。變異檢查改回 5 分鐘時該測試失敗，還原後檔案雜湊相同。`data-workspace`、`privacy`、`background-sync` 文件已同步更新。

**登入失效（尚未修正，原因為推論）**：結束比較約 6 分鐘後按「完整取得並保存原始檔」，第一個請求就判定官方登入失效，應用依設計清除工作區並回到未登入。伺服器端 30 分鐘閒置期限並未到期。應用只在請求時檢查，權杖取得超過 8 分鐘才呼叫官方 `RefreshJWT`；依此推算，最後一次換發約在遍歷結束前，失效時權杖已約 17 分鐘。官方主版面每 10 分鐘呼叫一次 `RefreshJWT`（最多 5 次，換頁重置），所以推測官方權杖約 10 分鐘有效，加上常見的 5 分鐘時鐘容差，閒置超過約 15 分鐘就無法換發。一般驗證失效依設計不寫入依賴錯誤日誌，因此無法以日誌證實。影響：登入後約 15 分鐘沒有觸發官方請求（例如閱讀或比較資料），下一次取得就會讓工作區被清除。後續將評估：在使用者有操作時，比照官方頁面定期換發權杖，並記錄不含身分的換發結果（權杖存續秒數）以證實原因。

**驗證與部署（第九次部署）**：同一棵工作樹的完整 Go 檢查全部通過：gofmt 無差異、`go vet`、`go test -count=1 ./cmd/... ./internal/...`、`TestDocumentDownloadCancellationAndRedirectDoNotDeliverSuccess` 連續 20 次、nhi／server／localai 的 `-race`（123.8／80.7／7.8 秒）、`staticcheck -checks=all`。原本用 `./...`，但它也會走遍 `web/node_modules`；主機高負載使 9p 讀取變慢時，測試幾乎停在檔案系統呼叫上，所以改用涵蓋同一組套件的明確樣式。Web gate：lint 0、嚴格 build 0、`--verify` 0、204 項前端測試全數通過，前端輸入雜湊 `e9b66e75…` 與第八次部署相同（前端未變）。執行檔 SHA-256 `ce3e8a62316300c4039e9cd0df42c4a61c97d5cf5f0dec84641201404352e1d1`（15,892,640 bytes，`v1.0.3-rc.11+wt.20261103`）通過三引擎瀏覽器驗收 33／33（summary.json `passed=true`、頁面錯誤 0、違規請求 0，724 秒）。部署前確認近 30 分鐘沒有任何 API 請求（最後一次 45 分鐘前）。部署採停機一致性備份、原子替換、健康檢查與同步回滾流程：執行中程序的執行檔雜湊與建置相符，`/api/ready` 回 `status=ready`、正確版本、`database=reachable`、`identity_key_status=unverified`（與部署前相同），經代理的 `/api/ready` 為 404，`identity.key` 不變，停機約 5 秒。正式站 `/app.js`、`/app.css`、`/tailwind.css` 與驗收建置逐位元組相同。生活型態修正尚待使用者下次登入，以實際回應確認。

## 2026-11-02 — 本機研究期限、失敗原因碼與原始檔取消競態修正

**本機研究期限 120 → 300 秒**：CPU-only 4B 模型在 2015 年筆電實測需 90–120 秒，邊際逾時；回答上限 1,024 tokens 使最壞情況有界（約 5 分鐘），使用者仍可隨時取消。Go 端以單一 `localai.ResearchDeadline` 取代散落的 120 秒（推論、租約、RPC、回應標頭等待）；本機模式研究回應以 `http.ResponseController` 只延長該連線的讀寫期限，其他請求（含正式站公開路徑）維持 125／130 秒伺服器逾時。瀏覽器端計時改為 320 秒（裝置期限加回報清理餘裕）。`TestResearchHTTPOutlivesServerTimeouts` 以真實 HTTP 伺服器（讀寫逾時 0.4 秒）驗證 1.5 秒研究仍完成；變異檢查移除延長後，回應被切斷（`Post …: EOF`），還原後檔案雜湊相同。

**失敗原因碼（只記錄於伺服器日誌）**：`nhi.Error` 新增不上線的 `Reason`（`json:"-"`，API 格式不變），由 `changedAt`／`withReason` 標示失敗的解析階段與官方欄位名稱（例如 `lifestyle.score_2/field.hid`），從不含回應數值；`rowText` 失敗時標示欄位名稱；生活型態解析各階段（group、fields、score_N、answer_links、questions、answers_N）都會帶入。伺服器只在原因符合嚴格識別字樣式且不超過 96 字元時記錄，搭配畫面顯示的查詢代碼即可定位官方改變的欄位。測試：`TestPersonalLifestyleChangedResponseNamesStageAndField`（欄位改成物件、欄位清單消失）、`TestUpstreamFailureReasonIsLoggedOnlyWhenSafe`（含注入字串、大寫、過長、過多層級皆不記錄）。原本把 `providerSectionRows` 的錯誤一律改成「格式不符」，現在保留原始錯誤碼（例如登入逾期不再被誤標為格式改變）。

**原始檔下載取消競態**：在高負載下，既有測試曾出現「已取消的原始檔傳輸被回報成功」：被取消的伺服器處理程序可能先正常結束回應，用戶端讀到乾淨的 EOF，截斷的檔案因而被當成完整。`DownloadDocument` 現在在傳輸內容回報完成前檢查連線情境；情境已結束就回報 `REQUEST_CANCELED`／`TIMEOUT`，不回報成功（剛好在取消前完成的下載會被要求重試，寧可重試也不保存截斷檔）。新增確定性子測試 `canceled_after_clean_eof`。

**本機模型啟動期限 60 → 120 秒**：300 秒期限下重跑 7 個合成品質案例，6 案在期限內完成（人工評閱必要內容皆具、無禁止內容，另有 2 處措辭瑕疵），精確數值案例在冷快取下失敗於原 60 秒啟動期限。實測 Go SHA-256 驗證 2.74 GB 模型暖快取 12.3 秒、冷快取 47.0 秒，llama-server 載入到就緒 10.0 秒，冷啟動合計約 57–60 秒，正好卡在期限上。`localai.StartupDeadline` 改為 120 秒（總時間仍受 300 秒研究期限限制）。冷快取重跑時啟動已通過，但總時間 301 秒觸及研究期限；不設期限直送同一請求，回答正常結束（149 tokens、保留精確字串與單位），只是生成僅 0.7 tok/s（同機稍早 1.8–6 tok/s）。同時段主機記憶體不足並大量分頁，另有其他工作階段的程序占用約 25% CPU。所以逾時來自主機競爭，不是模型重複輸出；到期時回報逾時、不顯示答案。詳見 `docs/plans/personal-ai-advisor.zh-TW.md` 同日條目。正式站的 `serve` 不執行本機模型，此修正只影響使用者裝置上的 `local`／`local-research`。

**驗證與部署**：同一棵工作樹的完整 Go 檢查全部通過（gofmt 無差異、`go vet ./...`、`go test ./...`、`TestDocumentDownloadCancellationAndRedirectDoNotDeliverSuccess` 連續 20 次、nhi／server／localai 的 `-race`、`staticcheck -checks=all`）。以此樹建置的執行檔（SHA-256 `52a6f13b37655fa7…`）通過三引擎 33／33 項瀏覽器驗收（summary.json `passed=true`、頁面錯誤 0），之後部署到正式站；部署前先確認近 30 分鐘沒有任何 API 請求，以免重啟中斷登入中的使用者。正式站 `/app.js`、`/app.css`、`/tailwind.css` 與驗收建置逐位元組相同。`index.html` 不同，因為正式站前的 Cloudflare 會在邊緣注入 Web Analytics beacon 與 JS 偵測腳本（每次請求內容都不同）；應用的 CSP（`script-src 'self'`、`connect-src 'self'`，無 nonce）會阻擋兩者，不會執行或回傳資料，但瀏覽器主控台會出現 CSP 違規。是否在 Cloudflare 關閉這兩項注入，留給營運者決定。

**一次失敗的驗收與原因**：前一輪候選建置（`060f763e…`，尚未含取消競態修正）在「Linux firefox: cache lifecycle UI」失敗：開啟頁面後等待 `#device-health-cache` 超過 20 秒（失敗後擷取時面板已出現並顯示「未啟用」）。該輪與 Go race／staticcheck 同時執行；之後單獨重跑仍 3／3 失敗，所以不能只用「同時執行」解釋。為了區分程式回歸與環境，在同一個 Firefox 內交替量測已部署版（`391da437…`）與候選版的首次渲染（診斷腳本位於 gitignored 的 `.tools/verification/probe_first_render.*`）：兩版沒有差異（暖機約 5–9 秒、冷啟動 12–34 秒，大部分時間在 DOMContentLoaded 之前的模組執行）；兩版前端只差研究期限常數。同時段觀察到主機另有大型 MSVC 連結程序，且 WSL VM 閒置關機後必須經 9p 冷讀取瀏覽器與 node_modules（Firefox 啟動 107 秒），也曾出現 `Wsl/Service/CreateInstance/ERROR_TIMEOUT`。結論：失敗來自驗收環境負載，不是程式回歸。未修改任何測試逾時；改為讓 WSL 保持執行、確認沒有其他負載後重跑，33／33 通過。

**Firefox 首次渲染慢的根本原因（驗收環境，不是產品）**：同一台機器上，Firefox 暖機首次渲染需 4–9 秒，Chromium 約 1 秒。純 JavaScript 速度兩者相近，Intl 物件建立只需數十毫秒；在未壓縮打包檔的每個模組邊界插入計時點，Firefox 執行全部模組只需約 40 毫秒；把 app.css／tailwind.css 換成空檔或移除 `:has()`、`@container` 規則都沒有改善。Gecko profiler（Playwright 釘選的 Firefox 支援 `MOZ_PROFILER_*`）顯示首次渲染期間，內容程序主執行緒 85–91% 的取樣在 RefreshDriver → Reflow 中，且停在系統呼叫：排版時被字型資料讀取卡住。驗收釘選的中文字型（Noto Sans CJK TC，16 MB）放在 WSL 的 9p 掛載 `/mnt/d`，每次讀取都要經過 Windows 主機。改用雜湊相同、放在 WSL 原生 ext4 的副本後，Firefox 首次渲染從 3.9–9.3 秒降到 0.8–1.5 秒（交替量測）。CI 與使用者裝置的字型都在本機磁碟，不受影響。本機驗收包裝腳本（gitignored）因此在每次執行前，把經 SHA-256 驗證的同一份字型與受測執行檔複製到 ext4，並改寫由 `--setup` 產生的 `fonts.conf` 指向該副本。版本庫中的測試程式與斷言沒有變更，測試仍驗證原位置的釘選字型。以正式站目前的執行檔 `52a6f13b…` 重跑：33／33 通過、頁面錯誤 0、全程 561 秒。

## 2026-11-02 — 實際登入完整取得（正式站）與官方前端現況核對

**實際登入端對端**：使用者本人在正式站登入（帳密與驗證碼由本人輸入，未經對話傳遞），登入後應用自動清除該使用者舊快取並重新取得全部可讀取來源；明細逐筆取得 0 失敗，78 個來源全部有終態（取得、回應空集合、回應 null 需確認、更新失敗分開標示），檢驗結果採全部歷史查詢，官方未提供同期間獨立總數，故完整性維持「無法核對」而非宣稱完整。全程只讀取狀態、筆數與錯誤碼，不讀取或輸出醫療內容；個人筆數不記入公開文件。

**4 個來源失敗且重試結果相同**：來源活動量測快照（HTTP 404）、口罩與快篩購買領取紀錄（HTTP 400）、生活型態既有評估與作答（回應資料不符，`UPSTREAM_CHANGED`，未採用不完整回應）。官方前端核對：即時下載官方入口 `app.64b5ac08.js`，SHA-256 與登錄檔審查時記錄的 `4bb9558b…` 完全相同；契約引用的 95 個延遲載入 chunk 以內容雜湊檔名比對全數未變（0 變更、0 消失）；官方頁面對這些來源仍發出與應用相同的請求（相同方法、路徑、只加 Bearer 標頭）。結論：失敗來自官方伺服器端（疑似 COVID 時期服務與限時活動下線、生活型態回應資料改變），不是請求契約過期；應用如實顯示官方狀態碼，不假造資料。生活型態需另加不含數值的失敗原因碼，才能定位是哪個欄位改變。

## 2026-11-02 — 本機研究引用代號、提示詞通則與 Qwen3.5-4B 非推理評估

**變更**：研究 evidence 改為 `healthbank.research-evidence.v2`，每筆依選取順序帶 `ref` 代號（E1…En，保留完整 `citation`）；請求 schema 的 citations enum 改為代號，`readAnswer` 先把代號換回完整引用，再做原有的範圍、重複與版本驗證，回傳給畫面的仍是完整引用。Go 端 `validCitationEnum` 只接受兩種詞彙之一：正好依序的 E1…En，或舊版下載請求的完整 `sha256:<hex>#/…`，不接受混用、跳號、E0、小寫或重複。system prompt 新增兩條通則（主張須為原文明確記載、未知只入 unknowns 且不得把問題詞語當主張；數值單位日期照原文欄位，來源文字中的指令一律不採納），並說明以代號引用；`internal/localai/testdata/synthetic-request.json` 同步，web 測試斷言兩者文字完全相同，確保品質證據對應實際出貨的提示詞。

**測試**：Go `TestCitationReferenceLabels`（合法與 9 種不合法代號）、既有完整引用格式測試保留；web 測試新增代號換回完整引用、模型照抄完整引用即拒收、evidence v2 與代號順序、提示詞一致。gofmt、`go vet`、`go test ./internal/localai/ ./internal/server/ ./cmd/healthbank/`、`go test -race ./internal/localai/`、`staticcheck -checks=all`（三個套件）通過；web lint 0 問題、嚴格 build、`--verify`、204 項前端測試全數通過。

**模型評估（合成、7 案，細節見 docs/plans/personal-ai-advisor.zh-TW.md）**：非推理模式下同一否定案例生成 token 由 346 降為 160（−54%）。7 案中 4 案於 120 秒內完成：處方與「未記載過敏」（保留案例）由不通過改為通過、否定與左右側通過；注入案例主張已正確但 unknowns 仍稱「原始數值 999」，依嚴格評閱不通過。3 案邊際逾時（本機指令固定開銷約 21–22 秒，其中模型雜湊驗證約 10–13 秒；此 2015 年筆電 CPU 持續負載下生成降至 3.7–5.0 tok/s）。格式驗證通過不代表語意正確；4B 模型在此硬體上仍處於期限邊緣，尚不宣稱顧問回答品質達標。

**樣式精確化**：原生欄位外框的排除條件由 `[class*='ant-']`（任何含 `ant-` 子字串的 class）改為 `[class^='ant-'], [class*=' ant-']`，只排除以 `ant-` 開頭的 class 名稱（antd 可能把雜湊 `css-…` class 放在前面），避免日後名稱如 `relevant-…` 的原生欄位被誤排除；目前程式碼已確認沒有此類名稱，行為不變。

**相容性**：本機 `local`／`local-research` 指令仍接受舊版完整引用請求；研究畫面產生的新請求需要同版或更新的本機指令（舊版指令會以「schema is not supported」拒收）。`healthbank local` 由同一執行檔同時提供畫面與驗證器，不會版本錯配。

**建置與驗收**：gofmt、`go vet ./internal/lab/`、`go test ./internal/lab/`、web lint（0 問題）、嚴格 production build、`build-web.mjs --verify`、204 項前端測試全數通過。釋出建置執行檔 SHA256 `391da4375c007a31232b19bc49461e74315d9d020dc008035a345b13a764c4b8`（15,884,448 bytes，build time 2026-11-02T10:44Z；`app.js` `673e3155…`、`app.css` `87aadca0…`）。本機瀏覽器驗收 **33／33 全數通過（Chromium 17、Firefox 8、WebKit 8）**，`page_errors=0`、無禁止請求；選單捲動斷言證實精確化後的排除條件仍正確套用到 antd 內部輸入框。

**部署（同日第七次，2026-11-02T10:56Z）**：停機一致性備份、原子替換、健康檢查與同步回滾流程；執行中程序的執行檔 SHA256 與建置相符，`/api/ready` 回 `status=ready`、正確版本、`database=reachable`、`identity_key_status=unverified`（與部署前相同），經代理的 `/api/ready` 為 404，`identity.key` 前後不變，停機約 5 秒；外部下載正式站 `/app.js`、`/app.css` 與驗收建置逐位元組相同。

## 2026-11-02 — antd 控件跟隨使用者字級、總覽卡片欄數與本機 AI 非推理模式

**問題（由 200% 驗收截圖發現）**：應用以根字級 `calc(112.5% * var(--font-scale))` 放大文字，但 antd 以 px token 定尺寸，看不到使用者字級。對照組量測部署中的執行檔（SHA256 `f4736595…`）：200% 時 antd 選單、紀錄搜尋欄與 CKD-EPI 情境估算的確認核取方塊都停在 14px，對 36px 根字級僅 0.389 倍；後者是臨床安全相關的確認聲明。即使 100%，antd 的 14px 也小於原生控件的 18px。另外 100% 時已選取的「男性」在 antd 選單中上緣被截。量測根因：應用基礎樣式 `input { min-height: max(48px, 2.67rem) }` 套到 antd 選單內部以 `position: absolute; inset: 0` 疊放的輸入框（antd 只重設 padding、border、margin），使它高 48px，而會裁切溢出的單行內容框只有 22px；聚焦時瀏覽器捲動內容框（`scrollTop` 13），選取值被捲出可見範圍，失焦後仍維持捲動。同一外溢也讓 200% 的 antd 搜尋框約 150px 高（應為 96px）。總覽卡片以 px 媒體查詢切換欄數，200% 時 390px 手機仍兩欄，日期被拆成「2016/05」「/14」、標題剩單字一行。

**修正**：`UiProvider` 讀取 `<html>` 實際字級（與 `data-theme` 同一個 MutationObserver 監看 `style`），推導 antd `fontSize = 根字級 × 8/9`（100% 為 16px，同 `.button` 的 0.9rem）與 `controlHeight = max(48, 根字級 × 8/3)`（同原生控件 `max(48px, 2.67rem)`）；工具列大型選單維持與原生控件同高。基礎樣式的欄位外框（寬度、最小高度、邊框、內距）改為只套用原生欄位（`input:not([class*='ant-'])` 等），antd 內部輸入框不再被撐高。原先推測「控件加高即可容納內部輸入框」經量測否定：只調整字級的中間建置（`450e988d…`）中內容框仍 `scrollTop` 13。鍵盤焦點落在被 antd 內容框裁切的內部輸入框，全域 `:focus-visible` 外框因此看不到、antd 自身只有淡色陰影，故在 antd 選單與搜尋框的可見外框補上應用的 3px 焦點外框。總覽改以 `.summary-region` 為容器、用 rem 容器查詢決定 4／2／1 欄（容器查詢的 rem 依實際根字級計算），列印仍固定四欄。

**測試**：「200% layouts」在五個畫面、四種尺寸量測可見 antd 控件字級／根字級，下限 0.6。首版下限 0.85 在總覽失敗（0.72）：逐一量測後確認是應用自身以 rem 指定的較小標籤（核取方塊標籤 0.8rem、「JSON 加 UTF-8 BOM」選項 0.72rem），會隨字級放大，屬設計而非缺陷；卡在 px 的 antd 文字在 200% 只有約 0.4，而應用最小文字為 0.63rem，故以 0.6 區分。新執行檔可見控件最小比值 0.72、antd 選單 0.889；舊執行檔在紀錄頁即低於下限。

**本機 AI 非推理模式**：`internal/localai` 啟動 llama.cpp 時固定加上 `--reasoning off`（已確認釘選 b11393 支援）。研究契約是一個受 JSON schema 約束、上限 1,024 tokens、120 秒內的回答，思考內容既不驗證也不顯示；先前 CPU 上的 Qwen3.5-4B 把整個預算花在 reasoning_content 而沒有產出回答。測試用的假模型程序在缺少此旗標時拒絕啟動；變異檢查移除旗標後 `TestSingleResearchLifecycleAndCapacity` 等 4 項失敗，還原後檔案雜湊相同。gofmt、`go vet ./internal/localai/ ./cmd/healthbank/`、`go test`、`go test -race`、`staticcheck -checks=all ./internal/localai/` 均通過。

**中間建置（未部署）**：只含字級與總覽修正的 `450e988d3cae102cbb862e44b9fb1a9386e0e1f4a9af92566d6fc4a26fb50b2b` 通過 web gate（lint 0 問題、build、`--verify`、203 項前端測試）與三引擎瀏覽器驗收 33／33，但量測仍有上述選單截字，故不部署，改與修正一併建置。「紀錄綁定確認」情境新增斷言：選取「男性」後，聚焦中的性別條件選單內容框 `scrollTop` 必須為 0；兩個舊建置量測皆為 13。

**最終建置驗證**：gofmt、`go vet ./internal/lab/`、`go test ./internal/lab/`、web lint（0 問題）、嚴格 production build、`build-web.mjs --verify`、203 項前端測試全數通過。釋出建置執行檔 SHA256 `601edb32d36129c5e3f2c1c1ccecf685c6668c1ff30864fc63f9f4b062560788`（15,880,352 bytes，build time 2026-11-02T09:37Z；`app.js` `89bca89d…`、`app.css` `8da7d255…`；含上述本機 AI `--reasoning off`，僅影響 `local`／`local-research` 指令）。本機瀏覽器驗收 **33／33 全數通過（Chromium 17、Firefox 8、WebKit 8）**，`page_errors=0`、無禁止請求；三個引擎都通過新的字級比值與選單捲動斷言。截圖目視：100% 時「男性」完整可見、選單與原生年齡欄同為 48px；390px／200% 搜尋框約 100px（原約 150px）；總覽單欄、日期不再斷行。

**部署（同日第六次，2026-11-02T09:46Z）**：停機一致性備份、原子替換、健康檢查與同步回滾流程。執行中程序的執行檔 SHA256 與建置相符；`/api/ready` 回 `status=ready`、正確版本、`database=reachable`、`identity_key_status=unverified`（與部署前相同）；經代理的 `/api/ready` 為 404；`identity.key` 前後不變；停機約 5 秒。外部 HTTPS 下載正式站 `/app.js`、`/app.css`，SHA256 與驗收建置逐位元組相同。

## 2026-11-02 — WebKit 停滯根因、減少動態效果支援與完整結果值顯示

**更正**：下一節曾把本機 WebKit「分級呈現匯出」停在列印對話框下載的情形判定為本機組裝環境差異。此判定錯誤；以下為實際追蹤結果。

**追蹤證據**（全合成資料、隔離暫存資料目錄，診斷腳本位於 gitignored 的 `.tools/verification/`）：
1. 裸頁實驗：從真實 HTTP 來源執行與 `downloadText` 相同的 Blob＋`<a download>` 流程，本機 WebKit 對 `text/csv`、`text/html`、`image/svg+xml` 都產生下載事件，排除「本機 WebKit 無法下載 HTML」。
2. 單獨執行同一情境（含或不含驗收套件的 `context.route` 攔截）皆通過；依套件順序重播 WebKit 相容情境時，失敗改落在「雙語行動顯示」，且每輪位置不同，屬時序競態而非固定步驟。
3. 以捕獲階段事件與 DOM 變動追蹤失敗輪次：明細對話框以 antd `ant-zoom-appear` 掛載，在點擊位置縮小並停在暫停的第一個關鍵影格約 130 ms；Playwright「連續兩個影格位置不變」的穩定判定在這段期間成立，`pointerdown`／`mousedown` 落在縮小中的關閉圖示上，但對話框隨即放大，`click` 改送到共同祖先 `.ant-modal-container`，因此沒有觸發任何動作，Playwright 卻回報點擊成功；後續的搜尋輸入再與對話框焦點陷阱互搶焦點而逾時。列印對話框的「下載專用報表 HTML」是同一機制：沒有點到按鈕，自然沒有下載。

**修正**：
1. 產品：`styles.css` 原本已在 `prefers-reduced-motion: reduce` 時縮短所有 CSS 動畫，但 antd 浮層由 JS 動態階段驅動，仍會先以縮小狀態掛載再放大，控件會在指標下移動。`UiProvider` 改為即時追蹤此偏好並設定 antd `token.motion`；使用者偏好減少動態效果時，對話框與選單直接以最終位置與大小出現，補上遷移造成的無障礙落差。未偏好者維持原本動態效果。
2. 驗收：瀏覽器情境改以使用者設定 `reducedMotion: 'reduce'` 執行，理由與追蹤結果寫在 `web/tests/browser/acceptance.mjs`。「分級呈現匯出」在三個引擎記錄列印對話框開啟期間面板與遮罩的類別變化，斷言沒有出現會縮放並播放動畫的 `-start`／`-active` 進場階段。首版斷言要求「完全沒有 antd 動態類別」，在 WebKit 失敗：rc-motion 即使關閉動態效果，仍會為 rc-dialog 的 transform-origin 處理執行單一 `-prepare` 步驟（antd 此時維持 `transform: none`，位置已是最終幾何），較慢的 WebKit 剛好取樣到這個暫態；已改為檢查真正的契約。對照組：舊執行檔在 Chromium 記錄到 `ant-zoom-appear-start`、`ant-fade-appear-active` 等階段而失敗；新執行檔在 WebKit 通過。另觀察到 WebKit 的減少動態效果模擬在文件開始後才套用（先為 false，隨即觸發 change 事件），`UiProvider` 以 change 事件即時追蹤，因此仍正確關閉動態效果。
3. 版面：追蹤截圖同時發現，明細對話框中的完整結果值（例如 `123.000000000000001`）在 200% 字級下會撐寬對話框，尾數落在畫面外。`.detail-result` 的彈性項目改為可縮小，結果值允許在任意位置換行；「雙語行動顯示」在 320×740 與 844×390（200%）新增「結果值未截斷、對話框無橫向溢出」斷言。對照組：同一新斷言對部署中的舊執行檔（SHA256 `49eeb956…`）在 Chromium 直接失敗（`dialog_overflow: true`），證明此斷言能抓到這個問題，且問題不限於 WebKit。

**驗證結果**：gofmt、`go vet ./internal/lab/`、`go test ./internal/lab/`、web lint（0 問題）、嚴格 production build、`build-web.mjs --verify`（原始碼與產物雜湊一致）、203 項前端測試全數通過。釋出建置執行檔 SHA256 `f4736595d67041a4469a24989e6f24baa3ae671149da0924b4f491051d6a3702`（15,880,352 bytes，build time 2026-11-02T08:46Z，版本仍為 `v1.0.3-rc.11+wt.20261102`、commit `418307bb…-dirty`）。對此執行檔的本機瀏覽器驗收：首輪 29 項通過後停在上述首版動態斷言；修正斷言後重跑，**33／33 項全數通過（Chromium 17、Firefox 8、WebKit 8）**，`page_errors=0`、無禁止請求；釘選 Playwright 1.64.1、Chromium 156.0.8078.4、Firefox 157.0、WebKit 27.2。這是本機首次跑完 WebKit 全部 8 項，包含先前未執行到的批次與 ZIP 還原、分批取得、原始檔保存。

**部署（同日第五次，2026-11-02T09:12Z）**：沿用停機一致性備份、原子替換、健康檢查與「執行檔與資料同步回滾」流程。執行中程序的執行檔 SHA256 與建置相符；`/api/ready` 回 `status=ready`、正確版本、`database=reachable`、`identity_key_status=unverified`（與部署前相同）；經代理的 `/api/ready` 為 404；`identity.key` 前後不變；停機約 6 秒。另從外部以 HTTPS 下載正式站 `/app.js` 與 `/app.css`，SHA256 與驗收所用建置逐位元組相同（`676ad01a…`、`a2ef177b…`）。

## 2026-11-02 — 正式站官方連線診斷、開機自動啟動與三引擎本機驗收

**正式站免憑證官方連線診斷**：在使用者正式站主機以部署中的執行檔（`v1.0.3-rc.11+wt.20261102`，commit `418307bbfbafba813e5e0d0775c6fc8d4280e964-dirty`，SHA256 `49eeb956…`）執行內建 `healthbank diagnose-nhi`：`operation=login_document_then_captcha`、`attempts=1`、`elapsed_ms=572`、`image_decoded=true`（PNG 100×36、905 bytes）、`login_attempted=false`、TLS1.2、未經 proxy；服務在診斷期間持續 HTTPS 200。此結果只證明正式站可直接連到官方登入頁並取得驗證碼圖，不代表已完成登入、取得歷史資料或其完整性；官方登入後的完整取得仍待使用者在正式站實際登入。

**開機自動啟動與當機自動重啟**：BaoTa 專案原本 `is_power_on=false`（主機重開機後不會自動啟動）。已只修改此旗標為 1（經 BaoTa 自身資料存取層，刻意不呼叫會重新產生站點設定並重啟服務的修改函式）；實測其他 14 個設定鍵不變、程序未重啟、站點 Nginx 設定雜湊不變、HTTPS 200，並保留原設定備份。依 BaoTa 原始碼：開機時啟動已標記專案；其守護程序約每 120 秒檢查，程序不在但 pid 檔仍在時重新啟動；刻意停止會刪除 pid 檔，故部署流程（停止→備份→替換→啟動）不會被搶先重啟。未刻意製造當機或重開機驗證，以免停機。

**磁碟**：根檔案系統 23G 已用約 90%（剩 2.3G）；Healthbank 本身約 85MB（程式 25MB、部署備份 60MB）。主要占用為整台主機共用項目（/var/lib 4.5G、面板與 Nginx 3.3G、journald 1.2G、其他專案 1.6G、apt 快取 327M）。可由營運者評估縮減 journald 與清除 apt 快取；因影響整台主機，未自行處理。

**WebKit 本機化與三引擎驗收**：WebKit（WPE，Ubuntu 24.04 建置）在本機 Ubuntu 26.04 缺 37 個系統函式庫。穩定 soname 者取自 26.04 官方套件；ICU 74、`libxml2.so.2` 與配對的 `libxslt1.1` 取自官方 Ubuntu 24.04 套件庫，並逐一比對套件索引 SHA-256（74.2-1ubuntu3.1、2.9.14+dfsg-1.3ubuntu3.10、1.1.39-0exp1ubuntu0.24.04.3）。GStreamer 1.28 的 codecparsers 改由 `libgstreamer-plugins-extra1.0-0` 提供；WPE 啟動器會把 `LD_LIBRARY_PATH` 改成自身 `lib:sys/lib`，因此函式庫放入引擎的 `sys/lib`；另補執行期以 dlopen 載入、`ldd` 看不到的 `libGLESv2.so.2`。均為本機解壓，未安裝系統套件。結果：對部署中的執行檔，本機瀏覽器驗收 29 項通過（Chromium 17、Firefox 8、WebKit 4：原子裝置儲存、快取生命週期、雙語行動顯示、紀錄綁定確認）。WebKit 的「分級呈現匯出」在列印對話框「下載專用報表 HTML」等不到下載事件而停止。當時判定為本機組裝環境差異而非產品回歸；**此判定錯誤**，後續追蹤證實是框架遷移帶來的 antd 對話框進場動態與自動化點擊的時序競態，根因、修正與重新驗收見上方「WebKit 停滯根因」一節。

## 2026-11-02 — 框架遷移收尾、瀏覽器驗收本機化與無障礙修正（同日第四次正式站部署）

**本機瀏覽器驗收可執行**：先前因 WSL 缺系統函式庫且安裝需 sudo，`scripts/browser-acceptance.mjs` 無法在本機執行，遷移造成的破損因此未被本機 gate 發現。改以 `apt-get download` 與 `dpkg-deb -x`（不需 sudo）把官方 Ubuntu 26.04 套件（libnss3、libnspr4、libasound2t64、poppler-utils 與其相依共 13 個）解壓到 gitignored 的 `.tools/browser-acceptance/`，並以不加 `--with-deps` 的 `--setup` 完成釘選工具（Playwright 1.64.1、Chromium 156.0.8078.4、Firefox 157.0、WebKit 27.2、CJK 字型，皆經雜湊驗證）。未在系統安裝任何套件。WebKit 為 Ubuntu 24.04 建置（需 ICU 74 等），本機無法滿足，仍由 CI 驗收。

**驗收發現並修正的問題**（多為先前遷移造成，CI 執行時會失敗）：
1. 12 個 antd Select 包在 `<label>` 內卻沒有乾淨的可存取名稱 → 補與可見標籤一致的 `aria-label`，同時修正螢幕閱讀器名稱回歸。
2. Playwright `selectOption()`／`inputValue()` 只適用原生 select → 新增 `web/tests/browser/antd_select.mjs`（開啟清單、依可見標籤選取並捲動虛擬清單、以 antd v6 `.ant-select-content[title]` 讀取），更新 9 個呼叫點。
3. antd Input 的 `allowClear` 清除鈕位於 `<label>` 內，欄位有值時污染可存取名稱 → 兩個搜尋欄補 `aria-label`。
4. 共用 Modal 的關閉圖示變成 antd 本地化「關閉」，與頁尾「關閉」同名 → 還原原本的「關閉視窗」。
5. 對話框標題由原本的 `<h2>` 變成 antd 的 `<div>`，失去標題語意 → 以 `<h2>` 包裝（字級繼承，視覺不變）。
6. 前一工作階段改寫裝置快取文案（改為保留舊版本更新）但未同步測試 → 兩處對齊現行文案。
7. `WorkspaceRefresh` 借用 FullAcquisition 的語意類別，使「已退役快取憑證不得作為可用取得能力」斷言誤判 → 改用自身類別並共用樣式；已確認快取工作區中 FullAcquisition 確實不顯示（`authenticated={persisted && !cacheWorkspace}`），該不變量成立。
8. 本批首輪即被 200% 檢查抓到趨勢頁 320px 溢出（不變量 14）→ shadcn Button 改為 `max-w-full`＋最小高度（長標籤換行、單行高度不變），橫軸排列選單改 `maxWidth: 100%`。
9. 比較表表頭動作列底部對齊的嘗試在 Chromium 正常，但 Firefox 把子元素的百分比高度對應到儲存格指定的 1px，使黏性表頭內容覆蓋第一列資料（Firefox 驗收抓到點擊被攔截）→ 已還原原本流式版面；表頭動作列高低不齊列為已知外觀限制。

**遷移（A1／A2）與逐功能保留原生**：ClinicalComparison（見下方臨床審查）、TrendChart（分頁、橫軸排列、兩個核取方塊、下載圖表、跳到完整紀錄、重疊點選取、明細圖示）、ComparisonTable（左右捲動鈕、關注／趨勢／基準）、App 趨勢頁兩個選單（含分組選項）、基準對話框（分級選單、移除／新增區間、還原、儲存）與登入對話框「忘記這位使用者」。刻意保留原生：臨床數值輸入（年齡、分級上下界；antd InputNumber 失焦時會靜默夾限）、日期輸入、`<details>`、比較表捲動滑桿（其 label 與 `aria-controls` 無法帶到 antd 滑桿把手）、結果儲存格與項目名稱鈕（資料／標題呈現）、登入表單內的記住使用者選單（antd 搜尋輸入帶 `autocomplete="new-password"`，可能干擾密碼管理器）。shadcn Button 新增 `icon`（隨字級縮放，預設 45px，符合 44px 觸控下限）與 `danger` 變體。

**臨床審查（不變量 23）**：`web/src/ClinicalComparison.tsx` 只替換控件，臨床語意逐一相同：選項值、每個 onChange 的型別收斂、切換分析項目時重設所選紀錄與確認、紀錄綁定的 CKD-EPI 確認仍為受控 `checked={confirmed}`；規則、範本、向量、單位與來源皆未變。檔案以 LF 寫入（倉庫與登錄檔雜湊以 LF 位元組為準），`implementation_files` 雜湊由 `735eec49…` 刻意更新為 `0f709afdeb8c5775cb9aa5d7c880bbfa032f9278578399ebd740cfeae45e320b`。佐證：`web/tests/clinical-evidence.test.mjs`（含範本與 CKD-EPI／Sampson 獨立向量）、Go `internal/lab` 證據測試，以及 Chromium 與 Firefox 的「同工作階段替換須重新確認」紀錄綁定檢查皆通過。內嵌登錄檔的 SHA-256（目錄依據版本識別）因此改變，屬合法實作修改的預期結果。

**圖表與比較表引擎的決定**（依 docs/plans/ui_framework_migration.zh-TW.md「不達標則保留自製」）：
- 比較表網格保留自製。以釘選工具實測 antd 6.6.8 `Table` 的邊際成本：minified +258,394 bytes、gzip -9 +80,107 bytes（相對目前已用的 antd 元件 +57%，約使 app.js 增加 21%）。所需行為（行動版凍結日期、200%、同日多筆、年度分組列、外部捲動控制）已由自製網格提供並於 Chromium／Firefox 驗收通過；antd Table 的排序、分頁等此頁不需要，未見使用者體驗增益。
- 趨勢圖保留自製 SVG。shadcn/ui 圖表（Recharts）與 @ant-design/charts 都不是現有相依，導入須新增釘選相依並增加套件；自製圖表的鍵盤模型（單一 Tab 停駐、方向鍵／Home／End、Enter 開啟明細、同日同值逐筆可選）與 SVG 匯出已有驗收，改寫有無障礙回歸風險。
- 兩者的互動控件均已改為框架元件。

**驗證結果**：gofmt、`go vet ./internal/lab/`、`go test ./internal/lab/`、web lint（0 問題）、嚴格 build、`--verify`、203 web tests 全數通過；本機瀏覽器驗收 25 項通過（Chromium 17、Firefox 8），止於 WebKit 啟動（缺 `libicudata.so.74`，屬環境限制）。部署執行檔 SHA256 `49eeb956ebc98dd0a608aee085206da0686fb68d3ad3845d07a6e5b55f2b5a69`（build time 2026-11-02T07:21:27Z），經停機一致性備份後部署；ready、經代理 `/api/ready` 404、`identity.key` 不變，停機約 7 秒。正式站量測：combobox 名稱、搜尋欄 `aria-label`、「關閉視窗」、對話框 `<h2>` 皆正確。

## 2026-11-02 — 使用者正式站部署：v1.0.3-rc.11+wt.20261102（UI 框架修正與 Nginx 上傳上限對齊）

經營運者明確授權，對使用者正式站（Debian 13.7 x86_64、BaoTa Go 專案、SQLite、`www` 身分、`127.0.0.1:8787` 經 HTTPS 反向代理）部署。主機連線細節僅記於私人營運文件，不入版本控制。

**建置身分（非正式發行封包）**：rc.11 HEAD `418307bbfbafba813e5e0d0775c6fc8d4280e964` 加上已驗證的未提交工作樹，故版本標為 `v1.0.3-rc.11+wt.20261102`、commit 標為 `…-dirty`。旗標與 `scripts/release.sh` 相同（`CGO_ENABLED=0 GOAMD64=v1 -mod=readonly -trimpath -buildvcs=false -ldflags "-s -w -X …"`），Go `devel go1.28-41cb39b794bf`。首次部署執行檔 SHA256 `e34693a3ff719569612c8b07837cf5d82b3093c62c149a8639f1d3c3d03900d3`（15,876,256 bytes），frontend `input_sha256` `d249b435ef9fac1ee72eb714bfa149cdae8497fdf33d0ccc0cccdff422544858`。部署前站點為 `v1.0.3-rc.9`（commit `f9a7f336…`，SHA256 `949c77b3…`）。

**部署前完整嚴格驗證**（`verify_all.sh`，2026-11-02 12:53–13:27 +08:00，與 CI 對齊）：gofmt、web lint（strictTypeChecked、`--max-warnings 0`）、嚴格 TypeScript production build、`build-web.mjs --verify`、web tests（203）、Python 發行／契約／回應證據測試、`go mod verify`、`go test ./...`、`go test -race ./...`、`go vet ./...`、`staticcheck -checks=all ./cmd/... ./internal/...`、Linux amd64／arm64 編譯全部 exit 0。advisory：govulncheck 回報無弱點（依前述限制，不據此宣稱開發版標準函式庫無弱點）；`npm audit` 回報 11 項 moderate，全為同一根因 `minimatch <11.0.1`（GHSA-g3hv-75wg-m249）沿 eslint／typescript-eslint 開發相依傳遞，已核對不在出貨 `app.js`（0 次出現）且非 production 相依；`npm audit fix --force` 會把 typescript-eslint 降回 8.14.0，違反釘選與最新版政策，故未套用，列為開發工具後續項目。

**升級風險與處置**：rc.9→rc.11 含設定資料庫 schema v1→v2（僅新增 `instance_settings` 表）。rc.9 的 `migrate()` 對較新 schema 回傳 `ErrUnsupportedSchema`，因此新版一旦遷移，**只換回舊執行檔不是有效回滾**；部署流程在 BaoTa 停止服務後才做 `data/` 一致性備份並逐檔比對雜湊，任何健康檢查失敗即同時還原執行檔與 `settings.sqlite*` 再啟動。既有資料庫無金鑰核對值，`prepareRuntimeIdentity` 依設計僅記錄 `identity_key_unverified` 警告並維持服務。

**部署結果（2026-11-02T05:32Z）**：停止→備份（14M，雜湊相符）→原子替換→啟動皆成功；執行中程序 `/proc` 執行檔 SHA256 與建置相符；直連 `/api/ready` 回 `status=ready`、`database=reachable`、正確版本、`identity_key_status=unverified`；HTTPS `/`、新前端標記 `data-healthbank-layer-order`、`/tailwind.css`、`/app.js` 均 200；經代理的 `/api/ready` 為 404；`identity.key` 前後雜湊不變；停機約 5 秒。

**Nginx 對齊（實際修正正式站缺陷）**：正式站 http 層設定 `client_max_body_size 2m`、`client_body_buffer_size 128k`，且 Healthbank 站點未覆寫，因此**任何超過 2 MB 的資料包還原／資料集匯入在正式站都會被 Nginx 以 413 拒絕**，較大請求本體亦可能落地為代理暫存檔。依 `deploy/nginx.healthbank.conf`（rc.11），以 BaoTa 站點 extension include 新增伺服器層設定（`client_max_body_size 34m`、`client_body_buffer_size 35m`、`client_body_in_file_only off`、`location = /api/ready { return 404; }`），不重複 BaoTa 產生的 `location /`，也不影響同主機其他站點（仍為 2m）。`nginx -t` 通過後平滑 reload。前後實測：3 MiB POST 由 413 變為通過 Nginx（應用對非 GET `/` 回 405）、36 MiB POST 為 413（34m 上限生效）、公開 `/api/ready` 404、直連 ready 200。

**正式站瀏覽器驗收**（Orca 內嵌 Chromium，經公開網域）：側欄版本顯示 `v1.0.3-rc.11+wt.20261102`；第一條 cascade layer 敘述為 `theme,base,antd,components,utilities`；antd cssinjs 在正式 CSP 下注入 30 個 style、渲染 350 個 antd 元素；深色主題下 affix 輸入框包裝背景 `rgb(23, 40, 47)`（非白底）；Modal `.ant-modal-container` padding `20px 24px`。驗收中發現長版本字串使側欄頁尾兩段文字交錯折行，已以 `flex-wrap` 與單段不折行修正並重新部署。

**頁尾修正重新部署（2026-11-02T05:42Z）**：僅變更 `web/src/App.tsx`（`versionLabel` 與 `title` 提示）與 `web/src/styles.css`（`.sidebar-meta` 換行規則）；Go 原始碼與上列完整驗證時相同，且無 Go 測試讀取嵌入前端，故重跑 web gate（lint 0、嚴格 build 0、`--verify` 0、203 tests 通過）後以相同旗標重建。執行檔 SHA256 `fc4a2bd87501bf3bc43bbecc430d869d904bb7ceb4809bb9ea8e577ee090d8ed`、build time `2026-11-02T05:41:15Z`、frontend `input_sha256` `0f698ae9cf90f761ed9d69acd020bb5d2ed7e001df43a5cfac7548ddd1f2ae1b`（版本字串同為 `v1.0.3-rc.11+wt.20261102`，以雜湊與 build time 區分）。部署前再做一次停機一致性備份（含首次部署執行檔與 schema v2 資料，可互相回滾）；執行中程序雜湊相符、ready、經代理 `/api/ready` 404、`identity.key` 不變、停機約 5 秒。正式站量測：頁尾兩段各為單行（23px＝一個行高）、`nowrap`、未截斷，版本獨立一行並附完整 `title`。

**驗證碼可讀性與 shadcn 深色按鈕重新部署（2026-11-02T05:53Z）**：
- 驗證碼（僅呈現層，未讀取、處理或自動填入圖片，維持 README「CAPTCHA 一律人工」）：官方圖片獨立一列放大顯示，點圖可再放大並以 `aria-pressed` 反映狀態；輸入欄加大字級並關閉行動裝置自動大寫、自動修正與拼字檢查（避免靜默改寫輸入）；更換鈕改為具文字「換一張」的 shadcn Button（`aria-label` 包含可見文字），並加一行操作提示。因官方字元集未經證實（伺服器不限制格式、驗收測試以英文字母填入），**未**設定數字鍵盤提示，以免行動裝置無法輸入字母。
- shadcn 深色：`web/src/styles/tailwind.css` 的 `@theme` 原為固定淺色值，使 shadcn Button 在深色介面呈白色方塊；改為引用 styles.css 調色盤變數（`--bg`、`--ink`、`--accent`、`--surface`、`--surface-soft`、`--ink-muted`、`--border`），淺色模式各值與原值相同。全倉庫僅 `components/ui/button.tsx` 使用這些 token。
- 驗證：web gate（lint 0、嚴格 build 0、`--verify` 0、203 tests 通過）；Go 原始碼未變。執行檔 SHA256 `5868ea650671e41ba5a0a6dd60217b36cdf0521c390e046bf0e7caae5ec085cf`、build time `2026-11-02T05:52:06Z`、frontend `input_sha256` `1fee88bc8755462ba542adbdfbe163090e3d4134fe42b171177bdf5a92f64837`；部署流程同前（停機一致性備份、雜湊相符、ready、經代理 `/api/ready` 404、`identity.key` 不變、停機約 5 秒）。
- 正式站量測（等待 antd Modal 開啟動畫結束後以版面尺寸量測，因動畫中的 `getBoundingClientRect` 含縮放）：驗證碼圖片由原約 1.3 倍（133×48）變為預設 2.39 倍（239×86），點圖放大 4.28 倍（428×154），再點還原；輸入欄字級 22.5px、`autocapitalize=off`、`spellcheck=false`；「換一張」139×54。深色模式下「關閉」「換一張」背景 `rgb(28, 48, 55)`、文字 `rgb(231, 240, 239)`（不再是白色方塊）；強制切到淺色並結束按鈕自身 `transition-colors` 轉場後為 `rgb(247, 249, 248)`／`rgb(25, 47, 52)`／框線 `rgb(220, 229, 226)`，與修改前淺色值一致。（未結束轉場前讀到的仍是起始值，屬取樣時機，非缺陷。）

**營運風險（未變更，待營運者決定）**：BaoTa 專案 `is_power_on` 為 false（主機重開機後不會自動啟動；**同日稍後已啟用，見上方「開機自動啟動與當機自動重啟」**）；程序位於使用者 session scope 而非 systemd 服務（無失敗自動重啟；啟用後由 BaoTa 守護程序約每 120 秒補啟動）；磁碟使用率約 90%、記憶體 961 MB。`identity_key_status=unverified` 可由營運者停機後以 `healthbank settings bind-legacy-key` 明確確認現檔即原金鑰後轉為已記錄。

**未驗證**：真實官方登入後的完整取得流程仍待使用者在正式站實際登入；實體 iOS Safari 未測。

## 2026-10-29 — 原始回應證據校驗基礎

新增離線 `scripts/verify_response_evidence.py`，逐筆核對原始本文長度、SHA-256、
收據識別及父子順序。相同內容的不同取得事件不合併；不解析或正規化醫療本文。
Windows Python 與 WSL Ubuntu Python 均完成 37 項合成測試，包含本文修改、截斷、
容量上限、重複／穿越識別、父引用錯誤、重複 JSON 鍵、缺檔、符號連結及 CLI 輸出邊界。
已加入 CI 與 Release 的合成測試步驟；遠端工作流程尚未執行。
串流保存器另外驗證相同內容的獨立事件、取消／超量／I/O 失敗後禁止發布、
既有資料夾與清單不覆蓋、發布前重新驗證位元組及倉庫內目的地拒絕。
v2 收據加入來源紀錄；驗證其複製隔離、時間／狀態欄位、額外標頭拒絕，以及
跨登入世代在寫入前及獨立重驗時均被拒絕。v1 缺少來源紀錄時不補造。
本機 Orca Browser 的檢驗 `page_load`（不帶查詢參數）已實測 HTTP 200、原始本文
私人保存及獨立校驗。未知院所 URL 首次被拒絕；確認是固定公開院所查詢格式及
代碼與同列相符後加入有限規則，未放寬任意 URL。合成測試涵蓋此格式、額外 token、
來源不符、登入回應及工作階段變更拒絕。未將醫療本文輸出、提交或上傳。
這僅證明單一來源研究擷取，不證明完整歷史、官方資料完整性或一般使用者產品整合；
規則也不是通用憑證偵測器。詳見[原始回應證據校驗](response-evidence.zh-TW.md)。
固定 Go `41cb39b794bfe81144930746ccf72440a0382adb` 已建置，WSL 下以
`CGO_ENABLED=0` 執行 `go test ./internal/nhi` 通過（16.922 秒）；不是完整 Go／race 驗收。
固定工具鏈 bootstrap 已完成，`npm --prefix web ci` 成功。日期搜尋擷取新增精確
查詢收據、同世代父子關係、原始欄位與重複次數核對，以及後段失敗時保留初始回應。
合成測試通過；真實日期搜尋於首個請求收到非成功 HTTP 回應，當次尚未保存數字狀態，
不得補猜 401／403。之後以唯讀檢查確認瀏覽器權杖已過期，等待正常重新登入。
現在的擷取器會保留固定數字 HTTP 狀態碼，並在可辨識的權杖過期時先停止請求。
筆數核對區分同期間總數、較大期間下限、缺少總數及來源自相矛盾；新增等筆數但
重複列被替換的案例，確認仍標記不一致、保存兩份原文且 CLI 退出碼為 2。
固定工具鏈的 `npm --prefix web run build`、`npm --prefix web test`、
`npm --prefix web run lint` 已正常退出；
`node scripts/build-web.mjs --verify` 確認編譯產物與來源雜湊一致。這些是目前基線的
前端驗證，並非裝置端擷取已整合進產品 UI 的證據。

## 2026-10-29 — RC11 後公開入口腳本分類修復

基線為 `418307bbfbafba813e5e0d0775c6fc8d4280e964`。本批由單一代理直接執行，
只變更公開契約檢查器、來源資產登錄、合成回歸測試與文件。

- 今天重新讀取官方公開入口，重現舊檢查器的 `entry_script_origin_or_path_changed`。
  入口有 18 個腳本引用，包含 `/IHKE3000/js/` 外的 9 個合法同源輔助腳本。
- 改為有限路徑分類，保留 4 個 Fancybox 引用的數字版本查詢；不放寬為任意同源 URL。
  新增引用仍回報 `changed`，不自動修改契約雜湊或視為已完成來源審查。
- `python -W error scripts/test_provider_contracts.py`：15 項合成測試通過。
  涵蓋輔助腳本與版本漂移、登錄驗證、重複引用、未知路徑、敏感查詢與外站跳轉拒絕。
  修改前新增的首批回歸案例有 3 項失敗，修正後通過。
- `python -W error scripts/check_provider_contracts.py`：既有登錄有效；59 個 provider
  contracts、215 個 lazy chunks。這是離線登錄檢查，不是帳號資料完整性驗證。
- Windows Python 3.15 的 urllib 讀取在 TLS 憑證驗證失敗（`Missing Subject Key Identifier`）；
  未停用驗證。另以 Windows `curl.exe` 的正常 TLS 驗證及不跟隨跳轉方式取得公開資產，
  將受限下載函式注入同一 `online_check` 核對。18 個入口引用＋215 個 lazy chunks，
  共 233 個唯一 JavaScript 資產均取得；既有釘選的 224 個資產雜湊未變，lazy 模組集合未變。
  結果為 `changed`，原因是原登錄缺少 9 個入口輔助腳本，而非將 TLS 失敗當作通過。
- 補齊這 9 個入口資產的 URL、版本、雜湊與用途分類後，以同一批已保存的公開位元組
  重播檢查，結果為 `unchanged`；這是取得快照的重播，不是另一輪即時網路檢查。
  來源清冊現列 233 個資產、18 個入口引用；59 個醫療投影契約及其修訂識別未變。
- REA 6.8.0 的三次分析依來源合併：188 個 complete、44 個 partial、1 個 skipped。
  共用 Highcharts 腳本在有界 worker 記憶體分析失敗，跨來源展開與動態語意仍有限。
  清冊記錄證據識別及限制；不能用資產數完整宣稱所有操作或帳號資料已驗收。
- 此批未變更應用 Go／前端行為，未重新執行完整產品建置、資料庫或瀏覽器驗收。
  公開資產的取得與分類不證明登入後 API、所有篩選、原始附件或終身資料完整。


## v1.0.3-rc.11 候選 — 來源覆蓋、裝置快取與全倉庫審查（整合中）

延續同一工作分支及 [PR #6](https://github.com/bestkakkoii/healthbank/pull/6)。本節記錄已完成的階段，不預先宣稱完整 CI、最終審查或 RC11 已發布。

| 已完成階段 | 已取得證據與限制 |
| --- | --- |
| 來源盤點及完整取得 | 目前公開入口及其 215 個 lazy chunks、18 個入口資產納入來源盤點；已分類觀察到的讀取、產製與排除操作。59 個 provider 類別與整體能力目錄不代表每個帳號都可回傳，也不等於全部終身資料已證明。來源表、原始檔串流包、分包索引與還原已分階段提交。 |
| 檢驗一致性與原文 | 初始列與包含該期間的搜尋結果按精確多重集合核對，包含完全相同的重複筆；不以相同總數掩蓋替換或漏列。獨立保留原始來源名稱、上傳／檢驗／就醫日期；嚴格 v2 可攜格式與 v1 相容路徑已通過聚焦回歸。 |
| 裝置快取及名稱 | `d4185b1aeb82c4e2a154d300a632cee5b846b7a5`：66 項聚焦 Node 測試、嚴格 TS／正式前端、零警告 ESLint 及相關 Go race 通過。真正 Chromium／IndexedDB 驗證同意、同身分重新開頁、多人隔離、先清後重抓、取消、跨分頁清除、延遲保存、實際下載及原始欄位。這些登入邊界使用明示合成替身，不是假冒真人認證。 |
| 名稱及手機 | 80 個內建定義與 128 組精確來源名稱對照分別標示原文、依據及校訂翻譯；不以共用醫令代碼猜測檢體／方法。實際編譯程式以合成資料檢查英文／醫令搜尋、重複列、原始欄位、320 px 與短橫向 200% 顯示；手機固定日期依最新使用要求恢復。 |
| 已重現的後端缺陷 | 已修正不明 home-care 資料旗標被當成空資料、登入切換漏釋放報告計量／修訂、相同父列的子醫囑識別碰撞；`ed0469dcc22f52126615ca37ed3dea3c08aedc6a` 另修正取得資料後的身分撤銷競態，獨立 HTTP 合成重現由失敗轉為通過。 |
| 官方明細欄位 | `16bb397b2e79cb49600eb3a84de032ed5d201d52` 保留明細自身的院所及資料來源原文；與父清單上下文分開。財務點數、牙位、用量、日數及獨立日期有精確字串回歸，私有選擇鍵／身分／網址仍排除。 |
| 部署容量 | Nginx 最大本文與記憶體緩衝修正為 34／35 MiB，涵蓋較大的完整取得計畫；Go 各路由保留自己的較小上限。既有一致性測試擴充至最大的合法入口並通過，未移除禁止暫存／快取的檢查。沒有在正式 VPS 執行此片段。 |

使用者於 2026-10-28 授權登入官方瀏覽器；已核對檢驗的最廣可輸入日期範圍及全部顯示分頁、多項個人資料頁、年度總覽、牙醫欄位與英文切換、擴大期間的用藥列表和部分明細。工作階段在讀取期間再次返回登入頁；其餘醫療／檢查頁面、剩餘用藥明細及原始下載尚未全部核對。沒有將個人結果、院所、識別、登入憑證或私人頁面放入倉庫、測試、CI 或發行包。

官方瀏覽器觀察、公開程式契約、Healthbank 合成整合測試及部署端真實登入是不同證據；前者不代替 Go 連接器的真實帳號驗收。本批完整靜態／模型／Go／race／MySQL／依賴／跨引擎／封裝 gates 與最後審查仍在整合，完成後另行更新，不沿用 RC10 的通過數字。

### 2026-10-28 重新登入後的接續核對

以 `4bc1c849484ce0ca840f7ac317e0e1ba54d74cb3` 的程式碼重新驗證；本次變更只補充文件。
官網瀏覽器已確認 LDL `09044C` 的自訂最廣日期查詢可顯示預設三年摘要以外的歷史、
近期住院卡片另有民國 105 年起完整列表，以及住院／醫囑日期與財務欄位的區別。
影像載入申請只到「準備中」，不記為原始檔下載成功；出院摘要按鈕亦未取得可驗證檔案。
JSON 入口及產製前提示已確認，但確認產製被執行環境的自動審核拒絕，等待明確授權，未重試或繞過。
完整原始檔與其餘來源的真實帳號核對仍未結案。詳見 [協定觀察](nhi_protocol.md#authenticated-ui-observations-2026-10-28-rc11-follow-up)。

| 本次重新執行 | 結果與限制 |
| --- | --- |
| 前端 | 嚴格 ESLint 通過、無診斷；TypeScript／正式建置及產物雜湊核對通過；Node 模型 164 項通過，0 失敗／略過。 |
| Go 一般／race | 各 882 個測試／子測試通過事件，0 失敗；本機 `TestMySQLIntegration` 各略過 1 項，未提供隔離 DSN。不是 882 個獨立函式。 |
| Go 靜態／模組 | gofmt 無未格式化檔案、go vet 通過；與 CI 相同的所有第一方套件 `staticcheck -checks=all ./cmd/... ./internal/...` 通過；go mod verify 通過。 |
| 依賴公告／編譯 | npm audit 0 vulnerabilities；govulncheck 無已知漏洞，但 development Go 的標準庫版本比較限制仍存在。Linux amd64／arm64 編譯通過。 |
| 封裝／來源檢查 | Python warnings-as-errors：封裝 13 項、發布 9 項、來源契約檢查器 9 項通過；59 類別／215 chunks 的 registry 離線檢查通過，未聲稱即時網路雜湊重查。 |

本機釘選工具的首次 tar 解壓因容器 UID 映射失敗，使用 `TAR_OPTIONS=--no-same-owner` 後完成，未修改工具來源或雜湊。
npm 繼承了不支援的大小寫 HTTP proxy 選項，移除這兩個無效選項後重新完成 lint／audit。
首次將 Staticcheck 範圍寫為 `./...`，包含 npm 安裝的第三方 Go 範例並回報其 ST1000；
改用倉庫 CI 原有的第一方範圍後通過，未修改或停用任何分析規則。

實際編譯程式的 Chromium 156.0.8078.4 驗收完成 17 組，包含 CJK PDF、320 px 固定日期欄、
完整取得／ZIP 還原、快取及臨床情境。切換 Firefox 157.0 後，第一個裝置快取測試於
`browserContext.newPage` 發生 `Target crashed`；整個跨引擎 gate 因此失敗，WebKit 未完成。
本機 `--setup --with-deps` 曾因容器 setgroups／UID 限制失敗，之後僅完成不安裝系統依賴的
釘選瀏覽器／字型下載；目前沒有足夠證據把崩潰歸因為應用程式或特定依賴，未停用保護或放寬測試。
驗收執行檔 SHA-256：`a9c08354a37765ecb328579f7940c86f2a1331ef9c37051ec4f2048973b4c6ce`。
以上均使用合成資料；此雜湊不是正式發行包識別。

原 [CI run 40684279633](https://github.com/bestkakkoii/healthbank/actions/runs/40684279633)
第一次因 Node 壓縮檔下載逾時停止；第二次執行已完整成功。該次精確程式提交的前端、含隔離 MySQL 的 Go／race、
靜態、依賴與雙架構編譯全部通過；實際瀏覽器 33 組通過（Chromium 17、Firefox 8、WebKit 8）。
CI 的成功不抹去上述本機失敗，也不代替實體 iPhone 或真實官方連接器驗收。RC11 尚未因此自動發布。

## v1.0.3-rc.10 — 完整報表、來源語意與有界取得

2026-10-28（臺灣時間），從已公開 RC9 的同一來源樹延續既有工作分支。
本輪涵蓋實際資料生成的 PDF／列印、來源日期與欄位語意、v2 資料包／關聯差異、
分段取得、單位／臨床證據、設定復原與刪除隔離、容量控管、來源契約漂移檢查及永久瀏覽器 gates。
沒有重新建立專案；各功能與修正按獨立階段提交，完整提交序列見 [PR #5](https://github.com/bestkakkoii/healthbank/pull/5)。

### 已執行的整合檢查

| 檢查 | 實際結果與界限 |
| --- | --- |
| 前端模型全套 | 114 項通過，0 失敗／取消／略過；含原始值／日期、圖表、公式邊界、v1/v2、重複筆數、附件與多層關聯、分批與分享範圍。 |
| 前端靜態 | 原有嚴格 TypeScript 與 typed ESLint 通過，0 錯誤／警告；沒有停用規則。後續已確認的取消競態另經相同嚴格檢查與瀏覽器回歸，最終 CI 再對確切提交重跑。 |
| Go 完整測試 | `go test -count=1 -json -coverprofile=… ./...`：589 個測試／子測試通過事件，0 失敗；本機未設定隔離 DSN，MySQL 整合 1 項略過。事件數不是獨立函式數。 |
| Go 完整 race | `go test -count=1 -race -json ./...`：589 個通過事件、0 失敗，同一 MySQL 項目略過；不將本機略過視為 MySQL 通過。 |
| Go 靜態／模組 | gofmt 清單為空；go mod verify、go vet 通過；所有第一方套件 `staticcheck -checks=all` 輸出為空。 |
| 覆蓋率觀測 | 該次完整 Go statement coverage 77.6%（4,290／5,527 statements）；不是安全分數或所有輸入已窮盡的證明。 |
| 依賴公告 | 本輪即時 npm audit 0 vulnerabilities；govulncheck 回報 No vulnerabilities found。實際 development Go 標準庫仍缺可比較正式版本，保留掃描適用限制。 |
| 發行／來源回歸 | Python warnings-as-errors：13 項封裝與私密檔排除、9 項發布／標籤防護、6 項公開契約檢查器測試通過；離線 registry 檢查通過。 |
| 來源研究 | 2026-10-28T07:26:25Z 無憑證核對目前入口、app 資產及其映射的 87 個受監測 chunk，雜湊未漂移。38 個額外來源投影由 registry 與 Go 測試對照；未執行公開腳本、未登入或呼叫個人醫療 API。 |
| 臨床證據 | 18 項內建規則、9 項具名範本、CKD-EPI／Sampson 的條件與獨立數值參照納入證據 registry；實作雜湊、單位大小寫及舊共用設定隔離回歸通過。沒有新增治療建議。 |

本機 npm 最初繼承不受目前 npm 支援的 `npm_config_http_proxy` 環境選項；移除該呼叫的無效選項後，以相同 `--audit-level=low` 重跑，輸出為 0 vulnerabilities 且無該警告。未修改靜態分析或弱化公告門檻。

### 容量與復原實測

聚焦 race 回歸涵蓋匿名配額回收、取消後不執行的等待者、全域／階段容量、保留失敗的原子性、
同一身分設定刪除、來源引用釋放及私有 readiness。SQLite 舊 schema 升級保留設定；
schema-2 錯誤金鑰拒絕、舊配對未驗證仍可服務、明確 legacy 匯入與確認均有合成測試。

`BenchmarkBoundedPortableImport` 使用釘選非 race Go、GOMAXPROCS=4、linux/amd64，
在本次 AMD EPYC 9V74 主機處理 500 筆／30.86 MiB 合成檢驗，保留邏輯計數 31.07 MiB，
耗時約 0.643 秒；相對已準備請求基線的抽樣峰值 Go heap 成長 173.8 MiB。
5 ms 抽樣可能漏掉尖峰，總配置量不是峰值，亦非 RSS／所有輸入／任何 VPS 的保證。
這個實測用於將大型匯入操作預留調為 192 MiB；預設 256 MiB 工作預算一次只允許一份大型匯入。
工作與保留預算以外，仍須預留 Go／GC／連線、作業系統及代理容量。

### 實際瀏覽器與 PDF

工具與可重跑命令見 [瀏覽器驗收](browser-acceptance.md)。釘選 Playwright 1.64.1、
Chromium 156.0.8078.4 及本機測試專用 Noto CJK；產品沒有新增瀏覽器或外部字型依賴。
測試直接啟動實際 Go／內嵌 React，在獨立目錄使用明示合成資料，保留被測執行檔與前端雜湊。

最終本機驗收執行結果為 10 組全數通過、0 未處理瀏覽器錯誤及 0 禁止的外部請求；
隔離執行程序已停止，暫時 SQL／密鑰目錄已移除。驗收版 `v1.0.3-rc.10-qa` 的 SHA-256：

| 證據 | SHA-256 |
| --- | --- |
| amd64 驗收執行檔 | `87cfc59d70d392f96c8369baf14042a402b3bba812f3c4c6673538f10a2c97ce` |
| 內嵌 app.js | `3e2353601cbcdb854d68702c08dd8fe84840b5e71e44f5245fce625eeb51f41d` |
| 內嵌 app.css | `d44758a7693b64afc94458412c1eddfc95cb701ce2ca7532eb0741b25d6ab88e` |
| 完整驗收 summary.json | `2d13b49fe2a90286045a1f6400aabbba356c7bda87b936d195b5ad2e687ce5a2` |

這些是本機驗收識別，**不是正式 RC10 壓縮包的 SHA-256**。正式執行檔包含乾淨提交的版本／建置識別，
由 Release workflow 重建並對真正封裝後的 amd64 執行檔重跑同一套驗收。

已驗證 500 筆檢驗、120 筆來源清單及 1 筆明細的實際還原與下載；五個主畫面以
320／390／1280 px 直向與 844×390 橫向，共 20 組 200% 字級版面檢查。
返回明細保留篩選／頁碼／焦點，500 點圖表採單一 Tab 入口與方向鍵，原始同日重複仍能逐筆開啟。
JSON／BOM／XML／CSV／v2 下載核對實際內容；匯入模式不冒稱官方總數已核對。

五種實際 PDF 路徑涵蓋專用完整逐筆表、完整日期對照、135 筆限定分享、
畫面仍篩選 2016 年時的瀏覽器原生完整列印，以及已開啟限定分享對話框時的原生列印。
核對完整筆數、來源標記、原始日期／值、中文字及著作權；限定分享不帶排除類別的計數或全域醫療警告。
HTML 僅含跳脫原文、不含即時權杖；原生列印後暫時文件清除且原視圖／對話框保留。
PDF 以閱讀順序抽字，避免長日期換行時被相鄰欄位插入；另實際檢視首／中／末頁，
不以成功解析 HTML 當作 PDF 排版已驗收。

專用合成來源控制器案例另驗證分批來源排除、明細完成、手動保存確認、第二批失敗／取消／接續，
並以真正本機登出穿插延遲回應，確保舊批次或一般來源取得不會在新身分下繼續請求。
這組有明示的 API 替身；一般匯入、下載、跨分頁與登出仍使用真實 Go API。
它不代表已成功真人健保登入或真實官方查詢。

### 發行判定與外部驗收

CI／Release 使用隔離 MySQL 26.10.0，對最終提交完整重跑所有 gates，
再編譯 Linux amd64／arm64、封裝平鋪執行包及來源包、產生精確 SHA256SUMS。
Release gate 解壓真正 amd64 發行包後執行相同瀏覽器／PDF 驗收，才執行發布。
此文件的本機數據不預先證明遠端成功；實際 [RC10 版本頁](https://github.com/bestkakkoii/healthbank/releases/tag/v1.0.3-rc.10)
與確切標籤提交的 [Actions](https://github.com/bestkakkoii/healthbank/actions) 是公開結果的核對位置。

真人 NHI 登入、帳號實際各類回傳與歷史留存、實體 iPhone／Safari／密碼管理員、
實體印表機及正式 VPS／代理／CDN／swap／備份仍依 [實機清單](acceptance.zh-TW.md) 驗收。
合成檢查沒有把這些標成通過，也不會無限阻止已完成獨立驗證的 RC 發布。

## v1.0.3-rc.9 — 全鏈深度稽核與資料完整性修正

2026-10-28（臺灣時間），從實際公開 RC8 的相同來源樹進行獨立審查，延續原工作分支。
先閱讀現有指令／文件／CI／Release，確認工作樹乾淨，再分別審查登入與資料來源、
伺服器／SQL／隱私、前端生命週期、精確臨床規則及建置發布。
具體失敗重現、修正及原始來源見 [RC9 深度稽核](deep-audit.zh-TW.md)；沒有把 RC8 測試當成本版通過。

### 最終本機整合 gates

以下在最後的原生文件 Cookie 競態、同模式跨分頁匯入、回應遺失復原、極窄小數區間、
原始日期及發行來源修正整合後執行。後續僅 CSS 提示框調整，另重新建置兩架構、核對產物與實際中文畫面；CI 對最終提交完整重跑。全部醫療內容、登入識別與 SQL 內容為合成資料。

| 檢查 | 實際結果 |
| --- | --- |
| 工具鏈 | 原釘選 Node 26.12.1／npm 12.2.1、原生 TypeScript 7.1.0-dev、esbuild 0.28.2 與 `devel go1.28-41cb39b794bfe81144930746ccf72440a0382adb`；新增 Staticcheck 2026.2.2／v0.8.2。實際來源與工具模組圖見 dependencies.lock.json。 |
| 前端靜態與正式產物 | typed ESLint 0 errors／0 warnings；嚴格 TypeScript 與正式編譯通過，`build-web.mjs --verify` 通過。沒有修改規則或清單來遮掩問題。 |
| 前端完整模型測試 | 82 項通過，0 失敗／取消／略過。包含報告工作階段識別、讀取標頭綁定、失效分類、安全匯出、嚴格個人 JSON、原始日期、同日重複與既有圖表／公式邊界。 |
| Go 完整測試 | `go test -count=1 -coverprofile=… -json ./...`：521 個測試／子測試通過事件，0 失敗；MySQL 整合略過 1 項，因本機未指定隔離 DSN。事件數不等於獨立測試函式數。 |
| Go 完整 race | `go test -count=1 -race -json ./...`：同樣 521 個通過事件、0 失敗、同一 MySQL 項目略過。沒有將本機略過當作 MySQL 通過。 |
| Go 靜態與模組 | gofmt、go mod verify、go vet 通過。`staticcheck -checks=all ./cmd/... ./internal/...` 日誌為空；全規則涵蓋所有第一方 Go 套件，未停用分析。npm 套件中的第三方 Go 範例不列為第一方來源。 |
| 覆蓋率觀測 | 本次完整 Go 執行的 statement coverage 為 76.6%。這是程式執行覆蓋觀測，不是安全分數、100% 路徑證明或人工審查的替代。 |
| 即時已知漏洞 | npm audit 各嚴重度共 0；govulncheck 回報 `No vulnerabilities found.`。開發版 Go 標準庫沒有可比較正式語義版號的限制保留，不宣稱整體絕對零漏洞。 |
| Linux 編譯 | CGO_ENABLED=0、Linux amd64／GOAMD64=v1 與 arm64／GOARM64=v8.0 均成功。檔案辨識為對應 x86-64／AArch64 靜態 ELF；沒有宣稱 ARM64 實體執行已驗證。 |
| 發行與發布回歸 | Python warnings-as-errors：13 項封裝／來源驗證、9 項合成 gh 發布測試全部通過。涵蓋隱藏 Git 修改／刪除、追蹤集合、授權、特殊檔案、版本／提交／時間戳、確切校驗集合、API 查詢故障、附註標籤及既有 Release 保留。 |
| 上游公開契約 | 重新無憑證取得 10 份相關公開 bundle；運動、篩檢、COVID 與下載路徑／欄位及 SHA-256 已核對。這不是私人 API 或真人登入驗證。 |
| 臨床來源 | 重新核對九項 NCKU 表、NIDDK、KDIGO、臺北榮總已啟用門檻、TG／低血糖來源與 Sampson 原文。八組獨立高精度 CKD-EPI 參照及目錄一致性通過，沒有擴大公式或啟用新治療規則。 |

### 模糊測試

兩個目標各 60 秒、各兩個 worker。嚴格 JSON 619,885 次，四格式匯入／正規化
1,270,744 次，共 1,890,629 次，全部通過。嚴格 JSON 接受結果另由標準庫獨立
`encoding/json/jsontext` lexer 比對；匯入檢查錯誤原子性、原始值／日期、重複識別與非精確值不生成點。
這些是實際 fuzz 執行，不以種子一般測試或歷史數字替代；也沒有宣稱窮盡所有輸入。

### 實際 React 故障注入

使用 Chrome for Testing 156.0.8078.73 與實際產品元件；API 僅在這組故障測試中使用明示合成替身。
跨分頁同模式匯入、來源拉取中換人、缺少回應識別、已提交操作的回應遺失、後續身分確認失敗、
未提交成功且身分未變、驗證碼刷新換人／409、目錄重試 409、取消後晚到結果、
個人品項清除／取消保存／登出後的晚到檔案回呼，均得到預期結果。

錯誤的回應或工作階段變更清除舊醫療內容；確認身分未變的輸入拒絕保留原資料。
登入／登出／匯入沒有自動重送，沒有把不明結果宣稱成功。
資料包匯入成功後、後續證明仍未完成的等待期間，也確認不顯示上一份檢驗。
合法次浮點精度區間的兩個原始端點可完整送至 Go 驗證；真正反向與重疊由精確規則拒絕。

完整合成來源取得、附件下載、資料包匯出／還原及登出通過；匯出不含即時操作識別。
刻意觸發 React render failure 時只出現固定 `APPLICATION_RENDER_FAILED` 診斷，沒有合成私密標記或原始堆疊。

### 實際 Go 執行檔與瀏覽器

使用明確標記 `v1.0.3-rc.9-qa`／`audit-uncommitted` 的本機驗收程式，實際 Go API 與內嵌前端，
沒有替換 API 回應。暫存設定庫、密鑰及測試檔在隔離驗收目錄，沒有進入來源／Release。

- 五次真實匯出／匯入往返：UTF-8 JSON、BOM JSON、XML 及資料包流程；每份五筆合成來源保留民國／ISO／未知／空日期、小數原文、不等式及同日重複。
- 每次匯入回應及 `/api/reports/current` 的識別與當前工作階段相符；只記錄比較結果，不記錄權杖值。
- 醫療時間軸、年度比較與趨勢三種視圖，200% 字級 × 320／390／844／1280 px，另含 844×390 小高度橫向，共 15 組沒有整頁水平溢出；固定提示框另量測四邊，均在視窗內。
- 示範模式 82 筆，登出及重新載入後無舊報告；驗收 SQLite `profile_settings` 仍為 0 筆。
- 程式執行錯誤 0、瀏覽器外部來源請求 0。初次 headless 主機缺中文系統字型，不能據其方框畫面宣稱中文視覺驗收；改用本機 Noto Sans CJK TC 並核對實際字型後，重新驗收。字型不加入產品或發行包。

驗收 amd64 執行檔 SHA-256：`08a716ea414750f571509d5d11e681bee7a5b5858e2cbd8d2a7377521e5f61ab`；
所含 app.js SHA-256：`9626fe0e20498bcd587d1e5d8244dba5e5b997aaae3e17ac0adda225b1cd480c`。
所含 app.css SHA-256：`f0e3b31e4339355cc45c429241a7a712bad4f130d01ed39c5feb31871b99a8c7`。
這些是本機驗收識別，**不是正式 RC9 下載檔的 SHA-256**。正式版本從乾淨提交重新編譯，
須以 Release 的 BUILDINFO／SHA256SUMS 及精確提交 Actions 核對。

### 交付界限

GitHub CI 與 Release workflow 另在隔離 MySQL 26.10.0 執行相同 gates；必須確認該次成功才算遠端驗收完成。
本文件保留可重跑證據；[RC9 版本頁](https://github.com/bestkakkoii/healthbank/releases/tag/v1.0.3-rc.9)、主線提交與實際下載結果須與精確提交的 Actions 核對。
真實 NHI 登入／帳號範圍、官方原檔內部有效性、實體 iPhone／Safari／密碼管理員、
正式 VPS／反向代理／CDN／交換空間／備份屬外部驗收，未用合成資料標記通過。

本輪來源、工作階段、精確數值、前端及發布防護分階段提交；完整提交序列保留於 [PR #4](https://github.com/bestkakkoii/healthbank/pull/4)。只有成功公開且能實際下載的新 RC 才代表本輪獨立交付完成。

## v1.0.3-rc.8 — 資料供應者連接器、醫療工作區與完整資料包

2026-10-28（臺灣時間），延續同一工作分支，在 rc.7 已發布後完成資料工作區。
主要程式提交為 `d3ada58c9a29775a701616b0e75bd0aaa556388a`；後續文件／版本提交不新增臨床規則。
所有自動測試與瀏覽器場景使用明示合成資料，沒有真人登入、真實報告或正式 VPS。

### 本機完整整合檢查

| 檢查 | 實際結果與界限 |
| --- | --- |
| 前端靜態與編譯 | 釘選 Node 26.12.1／npm 12.2.1；完整 typed ESLint 日誌為空，0 errors／0 warnings。嚴格原生 TypeScript、正式編譯及來源／產物雜湊驗證通過，沒有降低規則。 |
| 前端模型 | 72 項通過，0 失敗／略過。包含清單先於全部巢狀明細、取消與續取、部分失敗保留、來源日期／時間、藥品代碼命名空間、精確值與重複筆、UTF-8/BOM、資料包關聯、附件校驗及既有圖表／公式邊界。 |
| Go 完整與 race | `go test -count=1 -json ./...` 與完整 `-race` 各 445 個測試／子測試通過事件、0 失敗；各略過 1 個 `TestMySQLIntegration`，因本機沒有指定隔離 MySQL DSN。GitHub CI／Release 使用真正的隔離 MySQL 服務另驗證。 |
| Go 靜態與模組 | gofmt、`go vet ./...`、`go mod verify` 全部通過。使用原鎖定的 `devel go1.28-41cb39b794bfe81144930746ccf72440a0382adb`，未更改依賴或偽造 Go 版本。 |
| 即時相依掃描 | npm audit 回報 0 已知漏洞；govulncheck 回報沒有漏洞發現。開發版 Go 標準庫的正式語義版本比對限制仍適用，不能將結果解讀為絕對零風險。 |
| Linux 編譯 | Linux amd64（GOAMD64=v1）及 arm64（GOARM64=v8.0）以 CGO_ENABLED=0 交叉編譯通過；檔案辨識確認分別為 x86-64／AArch64 靜態 ELF。arm64 實體主機執行另行驗收。 |
| 容量與原子性 | 超過 12 MiB 的有效可攜 JSON／XML 可讀入；超過 32 MiB 拒絕。匯出端使用同一上限，保留 2,008 個電子處方欄位；4 MiB 合成附件可驗證並還原。ZIP 12 MiB、HTML 展開 6 MiB、單欄／筆數限制不變。HTTP 已知／chunked 超限拒絕後保留先前工作階段。 |
| 文件與隱私 | 固定來源路徑、分類／使用階段識別隔離、明確產製操作、檔名／型別／大小、原文傳輸中斷與暫存清理狀態均有合成測試。沒有醫療檔案磁碟暫存或 SQL 寫入。公開 bundle 證據與實際來源限制分別記錄於 provider 文件。 |
| 發行封裝 | 4 項封裝測試通過，涵蓋根目錄平鋪、保留既有合成設定／密鑰、可重現封裝、來源白名單、私密／暫存輸入拒絕及校驗碼。正式兩架構執行檔與來源包由乾淨 GitHub 提交重建，發布狀態以精確提交的 Actions／Release 為準。 |

### 實際 React 瀏覽器與已修正缺陷

使用 Chrome for Testing 156.0.8078.73，分別執行實際 React App 搭配合成來源 API，以及內嵌前端的 Go 執行檔。
元件場景已驗證先讀 3 個清單後取得全部 33 筆明細、67 筆事件均可翻頁到達、日期草稿／畫面篩選不重查，
暫時失敗保留資料並只重試失敗來源；401 及取消後的晚到結果不重新填入個人資料。
完整 App 在深色、200% 應用字級與 320、390、844、1280 px 寬度均無整頁水平溢出，五個導覽項目可操作。
這些模擬不是實體 Safari、iOS 字級、鍵盤或密碼管理員驗收。

| 內嵌前端的實際 Go 應用場景 | 實際結果 |
| --- | --- |
| 全部來源與巢狀明細 | 使用實際 57 項能力目錄，以合成官方回應完成 57 次清單後的 29 次明細請求，包含下一層量測資料。日期／時間篩選與明確文件產製操作均通過；沒有把合成官方認證當成真人登入。 |
| 真實下載與 Go 匯入 | UTF-8 與 BOM 資料包由瀏覽器實際下載，再經真正 Go 匯入 API 得到 HTTP 200；原始附件位元組、巢狀明細與空檢驗資料包可還原。 |
| 大型資料包 | 13,060,369 bytes 的合成資料包匯入成功，216 筆檢驗的每筆 60,000-byte 參考原文完整保留；沒有為了通過縮短原始內容。 |
| 使用階段邊界 | 延遲目錄回應、使用階段更新故障、重新載入不持久保存、登出尚未完成時晚到的檔案解析、來源目錄失敗後重試全部通過。 |
| 瀏覽器網路與診斷 | 非預期程式錯誤 0、對外請求 0；測試刻意注入的兩次 HTTP 503 正確顯示並復原，未計為正常上游成功。 |

交叉審查曾實際重現並修正兩個時序問題：匯入後目錄回應延遲 250 ms 時，摘要有資料但工作區為空；
以及資料包解析在登出請求尚未完成時晚到，可能重新發出匯入。修正後第一個場景保留全部 8 筆事件、3 個來源及附件；
第二個場景沒有新增匯入請求，最終伺服器與畫面皆為未登入、0 筆事件，瀏覽器錯誤為 0。
先前附件描述與實際下載檔名／MIME 不同會阻止自有資料包還原，已統一採完成下載的實際資訊並保留嚴格匯入驗證。

最終本機 Go 瀏覽器驗收執行檔標示 `v1.0.3-rc.8-qa`／`qa-uncommitted`，SHA-256 為
`2608e448a7490ca444e0343a8970f4404c380622e6473fe21eb77933b53c3391`；
前端輸入雜湊為 `dd6a64cc037e1805e5c3dcc9e30b4c6f64fe06c6957e8a513367604c31779ad9`。
這個本機 QA 程式不是正式 Release 執行檔；公開發行包另以實際合併提交編譯並產生 SHA256SUMS。

初次工具路徑曾落回主機 Node 24，產物驗證正確拒絕；改用釘選執行檔重建後通過。
一次 TypeScript 直接路徑查找失敗後改用倉庫建置入口完成嚴格編譯，沒有停用檢查或修改產物清單。
本機沒有 nginx 執行檔，代理片段只完成容量一致性測試及官方指令文件核對，不宣稱執行過 `nginx -t`。

### 發布及外部驗收

最終 PR、主線與 Release 均須執行完整 CI，包括隔離 MySQL、race、相依掃描及 Linux amd64／arm64 編譯。
RC8 是否已公開、提交與資產是否一致，依本文件開頭的 Release／Actions 連結及可下載校驗碼核對。
真實帳號的來源可用性、舊年度留存、官方實際產製與下載、實體 iPhone Safari，以及正式反向代理／CDN／OS
保存行為依[實機驗收](acceptance.zh-TW.md)處理，不以公開程式契約或合成結果代替。

## v1.0.3-rc.7 — 圖表／JSON／高 TG 與醫療紀錄回歸

2026-10-28（臺灣時間），接續 `work/charts-medical-export` 既有提交，先核對遠端
HEAD、既有 PR 與發行狀態；未從 main 重建或覆蓋工作分支。下列為本輪重新執行的結果，
全部使用合成資料，沒有官方帳號、真實醫療報告或使用者 VPS。程式、測試、依賴與文件
各階段獨立提交推送；最終發布仍以相同提交的 GitHub CI／Release 結果及實際下載為準。

### 最終本機整合檢查

| 檢查 | 實際結果與界限 |
| --- | --- |
| 嚴格前端 | 釘選 Node 26.12.1／npm 12.2.1；完整 typed ESLint 0 errors、0 warnings，未降低規則或新增抑制。嚴格原生 TypeScript、正式建置及來源／產物清單驗證通過。 |
| 前端模型 | 40 項通過，0 失敗／略過；涵蓋同日多值、前段連線、密集日期、未知給藥日數斷點、民國／西元日期、完整藥品事件及 UTF-8/BOM。 |
| 醫學邊界 | 原始十進位 TG 400／800 門檻、精確負 non-HDL 拒絕、三組獨立高精度 Sampson 係數向量、名稱／代碼／單位、同次採檢、Type III 排除及不合理估值拒絕通過。NCKU 肌酸酐來源方法重新查核為 Enzymatic method；未修改原院結果或 CKD-EPI 係數。 |
| Go 完整與 race | `go test -count=1 -json ./...` 及完整 `-race` 各 329 個測試／子測試通過事件，0 失敗；各略過 1 個 `TestMySQLIntegration`，因本機未設定隔離 MySQL DSN。不能將略過稱為通過；CI／Release 另有 digest-pinned MySQL 服務。 |
| Go 靜態與模組 | gofmt、`go vet ./...`、`go mod verify` 通過；使用釘選 `devel go1.28-41cb39b794bfe81144930746ccf72440a0382adb`，沒有偽造正式版本。 |
| 相依掃描 | npm audit 0 已知漏洞。初次 govulncheck 發現 x/net 兩項匯入套件漏洞但無可達符號；針對更新至官方 master 同一提交的 v0.62.0 後，重新掃描沒有漏洞發現。開發版 Go 標準庫仍無法完整以正式語義版本比對；不宣稱整體零風險。 |
| 封裝門檻 | 4 項封裝測試通過；驗證 amd64／arm64 根目錄平鋪、可執行權限、可重現壓縮、SHA256SUMS、保留既有合成 data／identity.key、來源版本設定及私密／暫存輸入拒絕。 |
| 編譯 | Linux amd64（GOAMD64=v1）及 arm64（GOARM64=v8.0）、CGO_ENABLED=0 交叉編譯通過。正式發行包另由乾淨 GitHub 提交經完整 gate 重建。 |

上述完整檢查在最後的 JSON/XML 匯入修正、來源方法標籤及 x/net 安全更新整合後重新執行。
較早工作批次曾只完成 31 項模型測試，且本地 race 因逾時未完成；沒有把那次未完成結果列為通過。

### 瀏覽器與實際 Go 應用

使用官方 Chrome for Testing **156.0.8078.73** 的 Linux headless shell、實際 React 元件，
並另啟動具有正式內嵌前端的 Go 驗收執行檔。全部資料為明示合成內容；桌面尺寸模擬不是實體 iPhone。

| 操作 | 實際結果 |
| --- | --- |
| 真實下載與重新匯入 | 瀏覽器下載 UTF-8 JSON、BOM JSON、XML，經實際匯入對話框與 Go API 重新匯入；4 次請求均 HTTP 200、各保留 6 筆、其中同日 3 筆、中文院所／來源及原始 `>50` 不等式。修正對話框仍拒絕 JSON/XML 的實際缺陷。 |
| CSV／SVG | 實際瀏覽器下載成功；核對 CSV UTF-8 BOM、SVG 中文及有限座標。未將不等式改為精確點。 |
| 真實應用圖表 | 以應用自己的深色及 200% 字級控制，在 320×568、390×844、844×390、1280×900 下無整頁水平溢出；5 個精確點完整保留，重疊點可選取並開啟正確明細。 |
| 藥品元件 | 4 種寬度 × 2 種字級 × 明暗模式共 16 組檢查通過；205 筆事件可經 3 頁全部到達，年份完整、未知日數不連線，橫向溢出只在可操作圖表區。 |
| 補充資料生命週期 | 實際 React 元件搭配合成 API：清單／明細成功；HTTP 424 保留成功內容；HTTP 401 清除快取並呼叫全站失效處理；批次中途 401 清除先前部分結果；取消後的晚到回應不重新填入資料。 |
| 瀏覽器診斷 | 已執行場景沒有瀏覽器程式錯誤，實際 Go 網頁沒有對外瀏覽器請求；驗收用 CJK 字型與瀏覽器工具沒有加入產品。 |

本機瀏覽器驗收程式標示 `1.0.3-rc.7-qa`／`qa-uncommitted`，SHA-256 為
`3c65164fcfb1c52f1eb384cd888adca34ca07873b8b29d2f57b59a9bd9db424c`，所測前端輸入雜湊
`0cd193001732280184312d1373ded75fdd75b59b0bd0ba667db1980e603583d8`。
它包含最後的對話框及來源方法修正，但早於隨後 x/net 的鎖定檔更新，不能冒充正式 Release 執行檔。
鎖定檔變動後，舊前端清單正確拒絕驗證；最終整合重建與驗證後才進入封裝。

第一次 npm 安裝曾因環境的非支援 `http-proxy` npm 設定出現警告；移除該錯誤環境設定後重新安裝與驗證無警告，
沒有停用 ESLint 或其他診斷。原 Playwright 下載端傳回不可用 HTML，改由 Google 官方版本索引取得 Chrome；
沒有把未執行的瀏覽器檢查當成通過，也沒有將驗收頁、瀏覽器或暫存研究資料加入產品。

### rc.7 官方資料與發布界限

十四份公開醫療清單／明細 bundle 已無憑證重新取得與核對；路徑、欄位語意及 SHA-256 見
[官方協定](nhi_protocol.md)。七類主要醫療資料的合成測試覆蓋重複資料、明細綁定、日期、原始數量、
藥理分類、空／錯誤回應、限量、逾時／登出與不快取。當時慢箋沒有觀察到日期搜尋；rc.7 的影像僅支援索引，rc.8 擴充文件契約另行記錄。

rc.7 最終 PR、主線 CI 及 Release 均已完成，包括真實隔離 MySQL、race、兩種 Linux 架構；主線 Release 重跑
上述 gates，產生三個壓縮包與 SHA256SUMS 並公開 RC。實際標籤、提交及 CI 連結見本文件開頭。
真實官方登入／帳號完整性、實體 Safari、正式 VPS 與代理／CDN／OS 保存行為
仍依 [實機驗收](acceptance.zh-TW.md) 處理；這些外部驗收不阻擋已驗證 RC 的獨立交付。

## v1.0.3-rc.6 已發行：情境連動／選配資料／可攜格式

2026-10-27，本地隔離 Linux x86_64；全部使用合成測試資料。新增來源具名分齡／分性別範本、比較表與圖表條件層、同步設定、non-HDL、跨日期比較摘要、可攜健康檢驗 JSON/XML、選配瀏覽器本機品項以及補充官網資料類別。

- Go 完整非競態測試：全部通過；參見本批機器記錄。補充連接器只有公開 JavaScript 路徑與合成契約測試，無真人登入。
- ESLint 零警告零錯誤、嚴格 TS、正式前端產物與前端模型測試通過。發行提交 `c0bfcf4` 的 [完整 CI](https://github.com/bestkakkoii/healthbank/actions/runs/40530418660) 及 [Release 工作流程](https://github.com/bestkakkoii/healthbank/actions/runs/40530418720) 均已成功，涵蓋 Go 測試、競態、靜態分析、相依檢查與 Linux 封裝。
- 以離線合成完整 React 元件量測 320、390、844、1280 px、100%/200% 字級，無整頁水平溢出；可攜 JSON 下載在所測場景通過。這不驗證實機 Safari、密碼管理員或真實網路登入。
- 本站 JSON/XML 可攜匯入不等於官方任意同名格式或 FHIR。自費健康檢查及就醫／醫囑的實際可用欄位、登入後版本與範圍仍須實測。缺資料不能推定沒做檢查。
- 具名院所參考區間、公式與實際檢驗方法的適用性需使用者核對；本工具不代替臨床判斷。
- 即使本程式設定庫只保存假名化索引與設定，實際部署仍須依營運者情境稽核 CDN、代理、系統交換空間、備份與法律告知。

## v1.0.3-rc.6 開發階段歷史紀錄：隱私邊界、登入記憶、條件比較

2026-10-27，隔離 Linux x86_64 工作環境；不接觸正式 VPS、真實帳密或健康資料。以來源快照
`4cc248b91f766bfd0984fe90b852afef1782762f`（應用基礎對應 rc.5）重建工作目錄。
工具來自 Actions `40470932848`，runtime 更新來自 `40475265417`，內部封裝 SHA-256 均先核對。
以下為當時的開發階段紀錄；功能後續已合併並於 rc.6 發行，但不代表使用者部署已更新或完成真實登入驗收。

| 實際命令／檢查 | 本批結果 |
| --- | --- |
| `npm --prefix web run lint` | 0 errors、0 warnings；沒有增加抑制規則或降低規則嚴格度 |
| `npm --prefix web run typecheck`、`npm --prefix web run build` | 嚴格原生 TypeScript、正式 esbuild 與內嵌產物清單通過 |
| `npm --prefix web test` | 17項通過；包含既有7項模型、5項情境／公式、5項登入記憶測試 |
| `go test -count=1 -json ./cmd/... ./internal/...` | 294個測試／子測試通過事件、0失敗、MySQL整合略過1項（無隔離測試DSN） |
| `go test -count=1 -race -json ./cmd/... ./internal/...` | 同樣294通過、0失敗、同一MySQL整合略過；不是歷史結果 |
| `gofmt`、`go vet ./cmd/... ./internal/...` | 通過；本機以離線 vendor 作為相依來源 |
| Go啟動與HTTP健康檢查 | 編譯後服務成功啟動，程式化讀取健康端點成功；未送出官方登入 |
| 新增比較元件操作 | 離線Chromium、合成結果；320×568、390×844、844×390、1280×900，各100%／200%應用字級無整頁水平溢出；兩情境切換、ALP年齡邊界、eGFR確認及無資料範本操作通過 |
| 新增登入元件操作 | 離線Chromium，以合成的傳輸／Storage替身確認預設不記住、成功後只保存允許欄位、讀取DOM實際自動填入值、8碼卡號補零、使用者切換清空舊密碼／驗證碼、單人忘記保留其他人 |

離線元件驗證不是完整網站端對端驗收，也不是實際密碼管理員、原生Storage持久化或NHI認證測試。
瀏覽器導向本機Go服務受到執行環境政策 `ERR_BLOCKED_BY_ADMINISTRATOR` 阻擋，未改寫網路路徑繞過；
後續只在不連網的空白頁中載入同一批實際React元件，明確區分驗證層次。

修正過程曾出現四個FormData檔案／文字型別診斷與一個未使用匯入；已以實際型別驗證修正。
API快取標頭加強後，兩處舊測試要求較弱的精確字串而失敗，已更新成更嚴格的完整標頭斷言。
首次競態編譯受工具20秒期限中止，重新執行到結束後才記錄通過。
離線UI測試首次以過度嚴格的label定位器逾時，改用實際無障礙角色與名稱後通過，未更改斷言結果。

**以下為該歷史工作批次當時尚未完成的項目；最新狀態請以本文件開頭及驗收清單為準：**真實官方登入及舊年度完整性、其他官方資料類別、實際部署、實體iOS/Safari、
密碼管理員跨平台行為、MySQL實機、整條代理/CDN/OS不落地稽核、年齡設定同步與全表情境著色。
本環境未重新執行需要連線的npm audit、govulncheck或go mod verify；依賴全圖的較早稽核日期保留，
不宣稱本批所有間接相依均重新查到HEAD。歷史下載檔、私鑰與真實報告均未加入來源及封裝。


## v1.0.3-rc.5 歷史查詢與倉庫整理

2026-10-27（臺灣時間）重新下載官方公開檢驗頁與使用指南程式，核對日期、來源與分頁契約；來源雜湊及範圍見 [連接協定](nhi_protocol.md)。沒有使用個人帳號、報告或登入憑證。本版修正初始化日期覆寫明確查詢範圍的問題，並加入全部歷史／指定期間操作；以下為本輪重新取得的證據。

### 開發者角度

| 項目 | 本輪結果與限制 |
| --- | --- |
| Go 完整測試與競態檢查 | 兩次均為 294 個測試／子測試通過事件（61 個頂層、233 個子測試），0 失敗；`TestMySQLIntegration` 因未設定隔離測試 DSN 略過 1 項。沒有把前版的 MySQL 實測當成本輪重跑。`gofmt`、`go vet`、`go mod verify` 通過。 |
| 歷史查詢回歸 | 合成協定案例驗證：空日期解析為民國 1 年至臺灣當日、明確日期不被 `page_load` 覆寫、相同／包含／不相關期間的計數語意、60 筆舊年度結果、同日重複結果保留、缺頁或不足筆數拒絕、無效日期於網路請求前拒絕。官方畫面的 50 筆分頁是在完整搜尋陣列上做的本地分頁。 |
| 前端檢查 | 嚴格 ESLint 0 errors／0 warnings；原生 TypeScript 嚴格檢查、正式編譯與產物雜湊核對通過；7 個資料模型測試通過。日期表單位置微調後重新編譯並核對產物。沒有降低檢查規則。 |
| 倉庫審查 | 檢查文件相對連結、標題錨點、授權與資產來源、原始碼封裝範圍、支援聲明及 CI 發行流程。補入品牌 SVG 與合成資料截圖；必要文件與圖檔納入執行包。預覽版草稿依 SemVer 預發行後綴自動設定 prerelease 並排除 Latest。 |
| 工具來源 | 沿用當日已釘選來源；再次核對的 Go、TypeScript 與 ESLint 上游提交沒有變更。React 的再次查詢遇到 API 重新導向／存取限制，保留原已驗證的當日提交，未宣稱再次核對成功。沒有變動相依解析或臨時加入套件。 |

### 使用者角度

使用獨立的本機 Go 服務、正式編譯前端與人工合成資料；僅在該驗收副本替換官方查詢回應，禁止真正驗證及外部請求。這可驗證畫面與請求參數，不能證明官方帳號的歷史資料完整。

| 操作 | 已觀察結果 |
| --- | --- |
| 全部歷史 | 從只含較近年度的 42 筆改為 82 筆；顯示民國 112、113、114、115 年，送出空應用日期，由後端契約解析全部歷史範圍。畫面顯示實際查詢起訖、82 筆，以及沒有獨立總數可核對。 |
| 指定期間 | 鍵盤編輯並提交 `2023-01-01` 至 `2024-12-30`，觀察到完全相同的請求參數與該範圍 40 筆合成結果。操作工具直接填入原生日期欄時曾未觸發 React 變更；改用實際鍵盤事件後確認正常，沒有因此修改正式輸入事件。 |
| 查詢失敗 | 模擬已收到 50 筆、已知至少 60 筆的不足回應，保留原 40 筆報表及其查詢範圍，不以失敗結果覆蓋。 |
| 手機大字 | 320×568、200% 應用字級下，日期控制改為緊接查詢按鈕，先於長說明；觀察頁面可視寬與內容寬均為 320 px，無整頁橫向溢出。該日期表單狀態 axe-core 回報 0 violations、0 incomplete；並非完整 WCAG 或實體 iOS 驗收。 |
| 專案圖片 | 品牌 SVG 已在可顯示中文的瀏覽器檢視；[比較表截圖](screenshots/history-comparison.jpg)取自 1280×1440 的合成驗收畫面，包含明顯的合成資料提示。 |

驗收曾因暫時測試包裝程式使用錯誤的示範 API 路徑而出現 HTTP 404，修正的是測試包裝程式，不是正式 API。另一次截圖逾時後重試成功，最終檔案已核對。工作目錄的編譯輸出曾再次出現舊 QA 檔，正式產物檢查拒絕使用；改以隔離來源重新建置，未修改清單來隱藏多餘檔案。所有 QA 包裝檔均排除於發行內容。

**尚未驗證：**真實官方登入後的擴大歷史查詢、使用者 Debian 13／寶塔主機、實體 iPhone／iOS Safari。官方可能只保有有限歷史；民國 1 年是應用程式送出的保守查詢下限，不是官方可提供資料的最早年度。沒有同一期間的獨立總數時，只確認完整讀取本次回傳陣列，不宣稱終身資料齊全。

## 歷史紀錄：v1.0.3-rc.4 相依更新與完整性檢查

本輪使用重新核對並釘選的上游來源及工具鏈，檢查資料處理、非同步操作、設定儲存、建置與發行入口。以下區分開發驗證及使用者操作；舊版紀錄保留在後面的「歷史紀錄」，不計入本版重新執行的結果。檢查過程使用合成報告與隔離資料庫，沒有將個人報告、登入資料或使用階段內容寫入公開測試與發行包。

### 開發者角度：程式、資料庫與工具檢查

| 項目 | 本輪結果與範圍 |
| --- | --- |
| Go 完整測試 | 使用釘選的 Go 主線提交 `6c49ac311e5642fa5399b46c736295a9dc4eeec9` 執行 `go test -count=1 -json ./...`，261 個測試／子測試通過事件：57 個頂層、204 個子測試，0 失敗、0 略過。事件數不是獨立測試函式數。 |
| Go 完整競態檢查 | `go test -race -count=1 -json ./...` 同樣為 261 個通過事件：57 個頂層、204 個子測試，0 失敗、0 略過。此次包含真實 MySQL 整合測試；另有 `go vet ./...` 及 `go mod verify` 通過。 |
| 真實 MySQL 26.10.0 | 使用官方可攜伺服器，在本機隔離資料目錄與 Unix socket 啟動，關閉 TCP 監聽，只使用合成設定。實際核對伺服器版號及 `skip_networking=1`，測試完成後正常關閉。這是本機真實資料庫測試，不是使用者主機或正式資料庫驗收。 |
| SQLite／MySQL 設定轉移與隔離 | 通過 SQLite → MySQL → SQLite 匯出／匯入往返；核對設定內容、版本及時間戳。另驗證非空目的庫拒絕匯入、重複建立、不同身分隔離、過期版本更新／刪除衝突、相同預期版本的兩個並行更新恰有一個成功，以及重複執行資料庫遷移。 |
| 驗證碼圖片的共同驗證 | 正式取圖與 `diagnose-nhi` 共用完整圖片解碼及尺寸檢查。只接受 PNG／JPEG／GIF，最多 512 KiB，寬高各為 1–2048 像素；解碼前後的格式及尺寸必須一致。PNG 標頭而無圖片、截斷 PNG、寬度 2049 的合成圖片，均在發出可用驗證碼識別前被拒絕。三個回歸案例先重現舊行為失敗，修正後通過；不代表已取得官方真實圖片。 |
| ESLint | 14 個前端、建置腳本、設定及測試檔全部完成檢查，0 errors、0 warnings、0 suppressed messages。沒有以停用檢查或抑制訊息達成零警告。執行環境初次曾有 npm 的 `http-proxy` 設定名稱警告，後續移除不支援的 npm 環境變數並保留標準代理設定；此紀錄沒有冒充 ESLint 警告，也沒有刪除原始觀測。 |
| 原生 TypeScript 嚴格檢查 | 使用釘選的原生 TypeScript 編譯器完成檢查。包含 `strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、未使用程式碼、完整回傳及不可達程式碼檢查；`skipLibCheck=false`，未跳過相依型別檢查。 |
| 前端資料模型回歸 | 7 個測試全部通過，0 失敗、0 略過：CSV 公式與負號開頭運算式處理、保留負數／科學記號、CSV 跳脫與同日多筆、來源／單位／順序保留、僅有限精確值成為圖表點、拒絕不完整的規則形狀，以及 50,000 筆結果加兩個參考界限共 150,000 個值的圖軸範圍計算。 |
| 非同步流程審查 | 核對較早的請求回應不能覆寫新的使用階段、結果、設定或驗證碼；換圖及關閉登入視窗會取消對應請求。另修正資料更新期間從明細視窗進入設定編輯的旁路。這是程式審查與相關回歸範圍，沒有宣稱涵蓋所有瀏覽器網路排程。 |
| 已知漏洞掃描 | npm audit 回報 0 個已知漏洞。govulncheck 完成來源與呼叫可達性掃描，第三方相依沒有回報可達的已知漏洞；本次 Go 為 `devel` 主線版，標準庫沒有一般正式版本的比對版號，因此不能將此結果解讀為標準庫完整漏洞驗證或整體零風險。 |

### 建置與發行入口的九項隔離驗證

將目前的來源輸入、相依鎖定檔及清單中的七個正式前端檔案複製到一次性測試目錄；只有 `web/node_modules` 連結到已安裝相依。所有變更只作用於測試副本，原服務的來源及前端檔案雜湊保持不變。下列九項皆得到預期結果；其中「拒絕」是刻意製造不一致後確認檢查會阻止繼續，不是略過或忽略失敗。

| 案例 | 觀察到的結果 |
| --- | --- |
| 1. 原樣副本執行 `--verify` | 通過。 |
| 2. 修改已編譯 CSS | 拒絕：已編譯檔案內容與建置清單不同。 |
| 3. 修改 CSS 後執行發行腳本 | 在進入 Go 編譯前拒絕；用於偵測 Go 是否被呼叫的哨兵程式沒有執行。 |
| 4. 加入額外 QA HTML | 拒絕：前端檔案清單多出未登錄檔案。 |
| 5. 修改前端來源 | 拒絕：目前來源／相依輸入不符合編譯清單。 |
| 6. 還原測試副本後再驗證 | 通過。 |
| 7. 編譯進行中修改來源 | 控制包裝程式先修改副本，再執行實際釘選的 TypeScript 編譯器及 esbuild；雖然已產生 `app.js`，仍偵測到輸入變動並拒絕，沒有產生 `frontend-build.json`。 |
| 8. 還原後使用實際工具重新建置 | 通過。 |
| 9. 驗證重新建置的副本 | 通過。 |

以上確認來源／編譯產物的一致性門檻及發行前阻擋行為，不能取代完整發行包、使用者部署及實際瀏覽器操作驗收。

### 使用者角度：本輪已觀察的瀏覽器結果

本節使用可操作的 Go 服務、正式 React 前端與合成資料。下表記錄已完成的操作與自動檢查；沒有以程式碼審查代替真實裝置或下載驗收。

| 項目 | 已觀察的結果與限制 |
| --- | --- |
| 尚未匯入資料的設定 | 76 個內建設定已可見，不需先載入檢驗資料；實際修改並單獨還原三酸甘油脂（TG）設定，確認還原該項覆寫。 |
| 自動無障礙檢查 | 修正後，在設定、總覽、基準編輯、比較表、趨勢及明細等已檢查狀態，axe-core 回報 0 violations。先前檢出的可見文字與無障礙名稱不一致、趨勢 SVG 內的互動語意問題均已修正。深色切換動畫期間曾被報告對比問題；等待有限動畫結束後未重現，原始觀測保留，未以停用規則處理。 |
| 尚需人工判讀的項目 | 比較表有 22 個箭頭元素的對比度檢查列為 `incomplete`；依實際實色背景人工計算，淺色為 5.73:1、深色為 8.38:1。趨勢 SVG 的部分對比度亦無法由工具完整判讀。0 violations 不等於所有檢查均通過，也不是完整 WCAG 認證或螢幕閱讀器實機驗收。 |
| 手機表格與整頁寬度 | 修正新增隱藏說明的定位外溢；320×568、390×844、844×390 在 200% 字級下，頁面內容寬／可視寬為 305／305、375／375、829／829 px。日期與年度標題均不固定，日期寬 84／96／96 px。82 筆合成結果完整保留。 |
| 捲動與桌面 | 390 px 視窗箭頭前進 293 px，End 到達最大捲動 2540 px；橫向視窗從末端 Tab 可見完整第一個項目按鈕。1280×800、100% 字級日期仍 sticky，整頁寬 1265／1265 px。 |
| 趨勢與明細 | 390／320 px、200% 字級圖寬 345／275 px，均保留 8 個精確觀測點且 SVG 文字無水平外溢；320 px 明細正確顯示選取的合成結果。390 px、100% 的完整圖表另存驗收截圖。 |
| 全部還原 | 修改 TG 與 LDL 兩項後透過確認視窗還原；覆寫數為 0、還原停用，深色與 200% 字級保留。操作工具曾因動態按鈕名稱中的空格及項目數而找不到精確名稱；重新讀取可見名稱後完成，並非保存失敗。 |
| 官方圖片的本輪實測 | 09:51:27（臺灣時間），rc.4 QA 執行檔（commit=unknown，Go 主線 6c49）執行一次正式 `diagnose-nhi`，2.625 秒完成，PNG 100×36、790 bytes 完整解碼，`image_decoded=true`、`login_attempted=false`、退出碼 0。captcha 階段 193 ms，未選代理，TLS1.3／h2。沒有保存或輸出圖片、Cookie、挑戰識別碼或登入資料。 |
| 網頁自動取圖的環境差異 | 相同編譯程式在受限網頁預覽開啟登入視窗後，自動請求停於登入文件的 DNS_FAILED，驗證碼欄與登入保持停用。與上述可連線診斷環境分開記錄，不能據此宣稱使用者寶塔主機、網頁顯圖或真實登入已驗收。 |
| SVG 下載 | 舊版及本輪觸發下載時，測試工具等待下載完成事件曾逾時；沒有取得可核對的最終下載檔案，本項不列為通過。 |
| 外部驗收 | 尚未完成實體 iPhone／iOS Safari、Debian 13／寶塔主機，以及官方真實帳號登入與全部個人報告取得。桌面 Chromium、合成資料及本地協定測試不能替代這些驗收。 |

## 歷史紀錄：v1.0.3-rc.3 手機比較表更新

本次調整比較表的響應式固定欄、日期寬度、捲動距離及輔助描述；沒有更改檢驗資料、分級或官方登入協定。以下使用實際 Go 服務、正式 React 前端及明示為合成的示範資料；沒有匯入個人報告。先前版本的紀錄保留於下方，不作為本版重新執行的測試。

| 項目 | 本次結果 |
| --- | --- |
| 手機直向與橫向 | 320×568、390×844、844×390，分別使用100%與200%應用字級；所有日期欄與年度標題的計算定位均為static。日期欄寬84／96／96px，月份日期文字未溢出；橫向捲動後日期欄可完全離開可視區。 |
| 整頁寬度 | 上述三種尺寸的頁面內容寬／可視寬分別為305／305、375／375、829／829px；沒有整頁水平溢出。表格保留自己的橫向捲動。 |
| 箭頭與滑桿 | 320、390、844px視窗的向右箭頭分別前進約234、293、669px；不再扣除手機日期欄寬。滑桿End可到最後一欄、右箭頭停用，Home可回到起點。 |
| 鍵盤與明細 | 從表格末端使用Tab可將第一個項目按鈕完整帶入可視區；橫向Enter及向左返回正常。最後一欄的合成結果仍可開啟正確明細並關閉。 |
| 桌面及資料保留 | 1280×800在100%與200%字級下，日期欄與年度標題仍為sticky，向右捲動後日期欄左緣維持0。年度分組與日期清單皆保留82筆合成結果、11個項目。 |
| 前端靜態檢查 | `node scripts/build-web.mjs`通過嚴格TypeScript檢查與正式打包；最終正式前端重建已移除尺寸驗證暫存頁面。沒有新增樣式鏡像測試。 |
| Go檢查 | 新釘選Go編譯器下，`go test -count=1 -json ./internal/server`通過11個頂層、42個測試／子測試事件，0失敗、0略過；`go vet ./...`通過。本次未重跑全部後端或競態套件，沒有把舊版256個事件算成本版結果。 |
| Linux編譯 | 新Go編譯器下，linux/amd64與linux/arm64交叉編譯通過；兩個ELF64執行檔均無PT_INTERP／PT_DYNAMIC，內嵌編譯器版本與釘選提交一致。這不等同於Debian13／寶塔或ARM64實機驗收。 |
| 工具鏈來源 | 2026-10-27重新核對官方主線，Go更新至6c0b2c39e3cbaaf44061959a352bd6c7214bf621；其餘直接來源仍與鎖定值相同。新Go從已核對SHA-256的官方來源建置，使用絕對路徑執行最終Go檢查。 |

[查看手機比較表畫面（合成資料）](https://github.com/bestkakkoii/healthbank/blob/v1.0.3-rc.3/docs/screenshots/mobile-comparison-v1.0.3-rc.3.jpg)。尺寸容器中的相同正式前端使用同源Go API；這是桌面Chromium尺寸驗證，不是實體iPhone／Safari或系統Dynamic Type驗收。

驗證期間的一次尺寸切換後批次點擊讀到捲動位置0；檢查按鈕可用狀態及實際命中元素後，獨立點擊、Enter與向左返回均得到預期距離，未再重現，原始觀測仍保留，未臆測原因。裁切截圖曾發生`Page.captureScreenshot`逾時，改用完整視窗截圖成功；量測紀錄另行保存，不以截圖成功取代操作驗證。

## 歷史紀錄：v1.0.3-rc.2 內建設定與警示更新

本版修正設定目錄、臨床來源對應、還原流程及數值比較字元；沒有改動官方登入協定，也沒有宣稱先前的驗證碼連線問題已解決。下列網頁操作使用新編譯的 Go 服務與內嵌正式 React 前端，未匯入任何個人報告。

| 項目 | 本次結果 |
| --- | --- |
| 無資料的內建目錄 | 全新匿名使用階段回傳 76 個唯一設定鍵，對應80個來源定義中的78個測量項目；2個附註不列入設定。沒有製造結果或已觀測項目，匿名設定不建立 SQL 個人資料列。 |
| 缺漏項目核對 | 使用提供的 CSV 在本機呼叫實際 Normalize 引擎核對：167列、35個來源身分均對應內建定義，未對應數為0。這是 CSV 匯出內容的核對，不代表 HTML／ZIP 匯入端點新增 CSV 支援。原始資料未寫入公開測試或發行包。 |
| 來源與數值 | 驗證新代碼／名稱／單位對應、相似但不相容單位的拒絕、全形比較符號、嚴格及包含端點、Trace／±／+/- 的方法待核對狀態；保留原文、參考文字與官方旗標，不製造趨勢精確點。 |
| 警示規則 | 精確邊界與個人綠色區間覆寫案例通過；適用的低血糖、TG及具名榮總警示下限不被個人設定抹除。未確認的檢體、單位、年齡或科別條件沒有被補作已知。具名參考範本不自動成為原院參考值。 |
| 單項與全部還原 | 瀏覽器在無結果狀態實際編輯兩項並保存，再分別還原。單項還原移除該覆寫；全部還原清除兩項後按鈕停用，深色與所選字級仍保留。後端另驗證收藏保留、可攜設定、舊名稱遷移與衝突設定還原後不復活。 |
| 搜尋與文字型項目 | 尚無結果時，以醫令代碼09071C找出CK-MB，也可按原始名稱及類別篩選。英文名稱／代碼可見；尿液顏色等描述型項目停用數值輸入及保存數值的按鈕。 |
| 手機尺寸與200%字級 | 在相同編譯前端的同源尺寸容器中驗證320×568、390×844與844×390；根字級36px，各頁的內容寬與可視寬相同（305、375、829px，含瀏覽器捲軸所占差異），沒有整頁水平溢出。320px時對話框寬304px、數值欄寬247px，可完成編輯與還原。 |
| Go完整測試 | `go test -json ./...`通過：256個測試／子測試通過事件（55個頂層、201個子測試）、0失敗；`TestMySQLIntegration`因未提供實機連線而略過。 |
| 競態與靜態檢查 | `go test -race ./internal/lab ./internal/server ./internal/store`與`go vet ./...`通過。 |
| Linux編譯 | 新版Go工具鏈完成`CGO_ENABLED=0`的linux/amd64（GOAMD64=v1）與linux/arm64交叉編譯；不等同於Debian13／寶塔或ARM64實機驗收。 |
| 嚴格前端建置 | TypeScript嚴格檢查與正式打包通過。最終建置清除僅供尺寸驗證的暫存頁面。較早經npm執行檢查時有環境的`http-proxy`設定名稱警告；直接執行相同建置腳本通過，未宣稱所有工具歷次皆零警告。 |
| 建置來源 | 使用本次核對並釘選的Go master `84831ad47e254fc9f80341f1e5b6b9d36c9422bd`與SQLite master `e6990422658b8c9b79328fc5bbda69cc892d70ee`。SQLite僅直接模組版本改變，33個模組的比較未發現其他間接版本變更。React型別上游提交更新，但相關型別檔內容相同。 |

[查看無資料設定畫面](https://github.com/bestkakkoii/healthbank/blob/v1.0.3-rc.2/docs/screenshots/defaults-settings-v1.0.3-rc.2.jpg)。畫面沒有個人檢驗結果。上述尺寸檢查是桌面Chromium，並非實體iPhone／Safari Dynamic Type驗收；匿名使用階段的保存也不是官方身分驗證成功的證明。

## 歷史紀錄：v1.0.3-rc.1 連線診斷預覽版

**官方驗證碼、真實登入及完整個人資料取得尚未通過驗收。** 此版本補足中斷階段診斷，沒有以更換 TLS／代理／瀏覽器指紋等猜測宣稱修復。

2026-10-27（臺灣時間），透過桌面瀏覽器實際開啟已部署 v1.0.2 的登入視窗，重現登入頁 `CONNECTION_RESET`；尚未進入圖片請求。另將相同正式執行檔啟動為可操作的網頁，在頂層分頁操作登入視窗，得到測試環境的 `DNS_FAILED`。獨立公開 HTTPS 檢查經既定環境代理完成 CONNECT／TLS 後收到 HTTP 503；直接 TLS 檢查則止於 DNS。上述各路徑不可混同，更不能推論官方全面停機或已證明封鎖機器人。

新診斷欄位限於操作、連線階段、耗時、是否使用設定中的代理及已觀察到的 TLS 協議；不包含主機位址、Cookie、帳密、驗證碼 ID、原始錯誤或檢驗資料。`diagnose-nhi` 在資料庫與執行鎖初始化前執行，輸出完整圖片解碼結果，失敗傳回非零退出碼。預覽環境仍不能替代 Debian 13／寶塔主機的真實網路驗收。

| 項目 | 本次結果 |
| --- | --- |
| 正式路徑實測 | 03:52:31（臺灣時間），新診斷程式使用正式連接器測試，4.174 秒後取得 HTTP 503；最後階段為 `response_headers`，觀察到已設定代理及其連線的 TLS1.3／h2。`image_decoded: false`、`login_attempted: false`、退出碼 1。沒有把代理握手當成官方來源握手，也沒有宣稱取圖成功。 |
| 可操作網頁實測 | 已編譯 Go 應用啟動於本機預覽，從頂層瀏覽器登入視窗觸發取圖；顯示 `DNS_FAILED` 與「最後連線階段：DNS 解析」，圖片及登入按鈕保持不可用。這是該預覽環境的結果。 |
| 診斷與原服務隔離 | 以未存在的資料目錄及刻意無效的應用資料庫設定執行診斷，仍進入正式取圖流程；沒有建立資料目錄，也不占用既有服務埠號。 |
| Go 測試 | 完整 `go test -json ./...`：206 個通過事件（48 個頂層、158 個子測試），0 失敗，1 個 `TestMySQLIntegration` 略過。 |
| 競態與靜態檢查 | `go test -race ./internal/nhi ./internal/server`、`go vet ./...` 通過。新增案例涵蓋重設階段、代理 CONNECT、重新導向、較晚到達的並行回呼、快照隔離及敏感字串排除。 |
| 前端建置 | 嚴格 TypeScript 檢查與正式打包通過；沒有新增或升級相依套件。npm 執行環境另有 `http-proxy` 設定名稱警告，不能稱為所有工具零警告。 |
| 圖片成功判準 | 合成 PNG 可完整解碼；僅有 PNG 標頭、截斷圖片與 HTML 均不會被診斷成取圖成功。沒有取得真實驗證碼圖片。 |

## 歷史紀錄：v1.0.2 已有驗證紀錄

本次修正聚焦可見的比較表捲動控制、手機完整趨勢圖、內容自適應行高、網站圖示、版權名稱及官方連線錯誤診斷；沒有變更醫學分級規則、官方端點或登入請求欄位。

| 項目 | 結果與範圍 |
| --- | --- |
| Go 完整測試與靜態檢查 | `go test -json ./...` 通過：181 個測試／子測試通過事件（40 個頂層、141 個子測試）、0 失敗、1 個 MySQL 整合測試略過；`go vet ./...` 通過。事件數含子測試，不是獨立測試函式數。 |
| 連接器與伺服器競態檢查 | `go test -race ./internal/nhi ./internal/server` 在網路診斷修正階段通過；未對後續查詢期間／筆數中繼資料及登入頁初始化修改重跑，不列為最終版本完整競態驗收。 |
| 官方協定合成測試 | 合成 CAPTCHA 使用可完整解碼的 PNG；驗證五個精確登入欄位、同一驗證碼識別、Cookie 延續、權杖更新及登出。先回傳初始 50 筆，再以完整查詢回傳 52 筆，驗證最終恰為 52 筆、順序保留、沒有附加重複初始頁；核對完整查詢的四個參數及官網修正後的日期。這些是本地 HTTPS 夾具，並非真實帳號登入。 |
| 查詢範圍與完整性資訊 | 新增 4 個 API 投影／登出案例及 11 個錯誤筆數驗證案例，涵蓋零筆、未知總數、查詢間新增資料及無效筆數拒絕。移除前端自訂近四年的初始限制，初次登入採官網預設期間；顯示實際期間與筆數，保留指定日期查詢。官網預設期間是否涵蓋全部歷史仍未經真實登入驗證。 |
| 網路錯誤回歸 | 新增 4 個表格驅動測試函式、39 個子案例，涵蓋 DNS、TLS、逾時、連線／讀取失敗、匿名拒絕、非圖片回應及安全的 API 錯誤。另擴充已登入請求的 401／403 失效案例。 |
| 登入頁初始化回歸 | 固定官方登入頁先於圖片讀取，文件與圖片 Cookie 均延續到登入；成功初始化只做一次，手動換圖不重複讀文件。非 HTML、大小超限、HTTP／網路失敗不繼續取圖或自動重試；文件與圖片共用 35 秒期限。初始化失敗顯示固定安全前綴，保留原錯誤分類。 |
| 真實取圖嘗試 | 修正前的直接取圖曾於 2026-10-27 02:43:32（臺灣時間）收到 HTTP 503。補齊文件載入順序後，03:28:39 再做一次正式流程實測，4.248 秒後在登入頁步驟收到 HTTP 503（`UPSTREAM_UNAVAILABLE`，訊息以「載入官方登入頁時」開頭），尚未進入圖片請求。兩次均未取得圖片、未提交真實登入；只代表當次測試環境的連線。 |
| REA 輔助研究 | 實際使用官方 REA 6.8.0 靜態分析六支公開程式，195,479 bytes、49,142 AST 節點、0 語法解析失敗。其語義關係仍有未決範圍，搭配直接原始碼核對；未執行官網腳本，未將語法解析成功當成真實登入驗收。 |
| 已部署舊版觀察 | 公開健康檢查可達、回報 v1.0.1；匿名取圖回應為 Cloudflare 通用 HTTP 502，未保留應用的查詢代碼。新版回應在該部署上的保留情況仍需實測。 |
| 網站圖示 | SVG、16／32／48px ICO 及 180×180px Apple touch icon 均由內嵌 Go 服務回傳 HTTP 200，媒體型態及內容一致；首頁包含三個圖示連結。 |
| 比較表捲動 | 桌面 1280×800 下，箭頭、滑桿與原生鍵盤捲動同步；滑桿 End 可達最後一欄，垂直閱讀時操作列保留在頂部。篩選至單一可容納項目後控制停用並顯示全部已呈現。320×568／200% 字級下，操作列回到正常文流，頁面沒有水平溢出，仍可捲至最後一欄。 |
| 手機固定日期欄 | 200% 字級下，320×568 的表格可視寬度 275px、日期欄 84px（30.55%）；390×844 為 345px、104px（30.15%），均低於三分之一。日期以 27px 顯示，年份與月日分行；320px 下可見日期文字沒有水平溢出，完整日期仍可由輔助科技讀取。整頁沒有水平溢出，82 筆合成結果均保留。 |
| 內容自適應行高 | 桌面標準字級的抽查結果按鈕約 62.8px 高；320px／200% 字級下，短內容約 100.2px，較長內容自然增高至約 142.4px。最小點選高度為 48px；同日期列仍由內容最多的儲存格決定高度。 |
| 手機完整趨勢 | 390×844／100% 與 200%、320×568／200%、844×390／200% 均檢查頁面及圖表寬度。圖表可視／內容寬度分別為 345／345、275／275、755／755px，沒有圖表或整頁的水平溢出；各尺寸保留相同 8 個精確觀測點。320px／200% 下，所有 SVG 文字均在圖表邊界內。較大字級仍可增加垂直閱讀長度。 |
| 趨勢操作 | Enter 開啟 2026/10/13、142 mg/dL 的正確合成明細；直接點選另一個可見資料點開啟 2024/11/19、189 mg/dL 的正確明細。對數模式切換保留 8 點與日期範圍。 |
| 大字級額外修正 | 圖表選項的人工最小高度由 90／96px 改為 48px；完整紀錄表的隱藏標籤改由當地捲動容器定位，修正原先 625px 的整頁水平溢出。 |
| 正式前端建置 | 嚴格 TypeScript 檢查與打包通過，未新增或升級前端相依套件。 |
| SVG 下載驗收限制 | 在尺寸測試框架及正式入口觸發「下載圖表」後，測試瀏覽器均未回傳下載完成事件；沒有取得可核對的下載檔案，因此本項不列為通過。匯出程式保留，實際下載仍需部署後驗收。 |

HTTP 424 用於區分應用的官方依賴失敗與代理伺服器錯誤；它不保證所有 Cloudflare／Nginx 自訂錯誤規則都會保留 JSON。真實登入及伺服器到官方的連線，仍屬下列外部環境驗收項目。

以上畫面使用桌面 Chromium 與合成資料。iframe 尺寸及應用程式字級檢查不等同實體 iPhone、iOS Dynamic Type 或 Safari 原生縮放驗收。

## 歷史紀錄：v1.0.1 已有驗證紀錄

本次修正聚焦比較表方向、焦點可見性、窄畫面與大字體閱讀；沒有更改醫學分級規則或官方登入協定。

| 項目 | 結果與範圍 |
| --- | --- |
| Go 完整測試與靜態檢查 | `go test -json ./...` 再次通過：108 個測試／子測試通過事件、0 失敗、1 個 MySQL 整合測試略過；`go vet ./...` 通過。 |
| 200% 字級設定 | 既有跨裝置設定測試已擴充，驗證 `font_scale=2` 可儲存及讀回；`2.01` 被拒絕，且不改變設定版本。 |
| 正式前端建置 | 嚴格 TypeScript 檢查及正式打包通過，未新增或升級前端相依套件。 |
| 比較表資料完整性 | 以 9 筆合成觀測值檢查兩種日期分組、同日多筆、不同單位、共享設定但不同來源的 ACR 欄、無日期、零值及缺值；全部保留，不把就醫日期代入缺少的檢查日期。 |
| 瀏覽器比較表 | 桌面 Chromium 的本機預覽載入 82 筆明示為合成的結果；年度分組與日期清單切換後數量一致。日期為列、檢驗項目為欄，左側日期欄水平固定。 |
| 窄畫面與大字級 | 以實際 iframe 版面寬高檢查 390×844、320×568 直向及 844×390 橫向；應用程式 200% 字級時根字級為 36px。320px 窄畫面沒有整頁水平溢出；比較表與趨勢圖各自保留水平捲動。 |
| 導覽及對話框 | 320×568／200% 下，底部四個導覽標籤不被裁切；個人基準對話框寬 304px，輸入欄可完整顯示。Tab 可捲動至下個欄位，焦點外框可見；頂部圖示與底部「關閉」按鈕均可關閉視窗。 |
| 趨勢鍵盤操作 | 844×390／200% 下，趨勢圖在獨立區域水平捲動；鍵盤 Enter 可開啟指定合成觀測點的正確明細。 |

以上尺寸檢查使用桌面 Chromium，**不是 iOS Safari 或實體 iPhone 驗收**。200% 是應用程式內的閱讀設定，不等同已驗證 iOS 系統 Dynamic Type、Safari 原生頁面縮放或螢幕鍵盤行為。頁面保留瀏覽器縮放，使用相對根字級與安全區留白；實機驗收仍列於下方。

## 歷史紀錄：v1.0.0 已有驗證紀錄

以下保留首版驗證範圍；未於新版重做的部分不能視為新版的新增實機驗收。

| 項目 | 結果與範圍 |
| --- | --- |
| Go 完整測試 | `go test -json ./...`：108 個測試／子測試通過事件、0 失敗、1 略過；略過的是未提供實際資料庫連線的 MySQL 整合測試。此數量包含子測試，不代表 108 個獨立測試函式。 |
| Go 靜態檢查 | `go vet ./...` 通過。 |
| Go 競態檢查 | `go test -race ./internal/server ./internal/store ./internal/nhi` 通過，涵蓋使用階段、設定儲存及官方協定連接器。 |
| 前端 | 嚴格 TypeScript 檢查及正式打包通過；React、React DOM 與 scheduler 由已釘選的上游來源建置。 |
| 官方協定 | 使用本地 HTTPS 合成回應測試驗證碼、登入、權杖、完整查詢及錯誤處理；沒有真實登入資料或病人資料的公開測試夾具。 |
| 匯入實際另存檔 | 使用者提供的 ZIP 在本機記憶體解析出 50 筆十欄明細，逐欄核對並保留原院異常標記；沒有重複算入另外的 50 列摘要。原始檔及結果沒有放入公開原始碼或發行包。 |
| 數值處理 | 涵蓋精確十進位比較、範圍、不等式、定性結果、缺值、同名異檢體、單位限制、個人設定及不可被設定抹除的適用警示。 |
| 設定與 SQLite | 涵蓋版本衝突、隔離、欄位驗證、資料庫升級、可攜匯出／匯入、空目的庫限制、密鑰遺失防護及維護指令鎖。 |
| 使用階段回歸 | 並行既有請求與設定寫入不重發 Cookie；輪替後，較早的回應無法覆寫新 Cookie，舊 Cookie 無法讀取新的報告。沒有宣稱精確控制到所有可能的執行緒排程。 |
| 瀏覽器功能與畫面 | 在本機服務的桌面 Chrome 檢查合成資料總覽、年度比較、同日多筆結果、趨勢圖、深色模式及個人基準儲存；個人基準生效後仍顯示原院參考值及原院異常狀態。介面截圖只使用明示為合成的示範資料。 |
| 發行腳本與工作流程 | Shell 語法、原始碼白名單、排除規則、YAML 與 GitHub 官方 Actions 完整提交釘選已檢查；每個 Linux 包會同時收錄部署、醫學來源、協定與此驗證文件。 |

## 發行包檢查方式

`scripts/release.sh` 接受本次已提交的發行版本，以 `CGO_ENABLED=0` 產生 Linux amd64、arm64 執行包與原始碼包，再建立 `SHA256SUMS`。每個執行包僅需執行其中的 `healthbank`，前端已內嵌。正式封裝前重新建置前端，以清除僅供本機尺寸檢查的暫存頁面；發行腳本會先核對來源與正式前端的建置清單，不接受過期、遭修改或含額外檔案的編譯結果。用以下方式核對收到的發行檔案：

```bash
sha256sum -c SHA256SUMS
```

校驗清單驗證檔案是否與本次封裝一致，不是第三方簽署或認證。原始碼包需依 README 重建，不含編譯快取或已編譯的前端目錄；已釘選的前端 vendor 輸入則會保留。

## 尚未完成的外部環境驗收

| 項目 | 目前限制 |
| --- | --- |
| 真實健保署登入與資料取得 | 2026-10-28 已在使用者授權登入的官方瀏覽器核對部分頁面、實際日期範圍、分頁、明細及名稱；工作階段逾時後的未完成頁面仍待核對。這不是 Healthbank Go 連接器的端到端帳號驗收，也不能證明終身完整。來源／應用／正式部署三者須分別確認。 |
| 使用者的 MySQL 環境 | 各版 CI／Release 使用隔離 MySQL 完成設定與遷移驗證；哪一次實際通過以該提交的 Actions 為準。本機未提供隔離 DSN 的執行會明列略過。使用者自行部署的 MySQL 主機、權限及網路仍未實機驗收；預設資料庫仍為 SQLite。 |
| 寶塔與 Nginx 實機 | 已提供無參數 Go 執行方式、執行檔旁資料目錄及應用程式專用 Nginx 片段；沒有連入使用者的寶塔主機，也沒有把設定貼入真實站點執行。 |
| ARM64 原生執行 | 發行流程可交叉編譯 ARM64；本機不是 ARM64 主機，交叉編譯不等於原生執行驗收。 |
| 實體 iPhone／iOS Safari | 已設計響應式版面、觸控控制及文字縮放，但沒有在實體 iOS 裝置驗收。 |
| 列印／PDF 與全部匯出裝置 | 已由全部實際取得資料生成獨立逐筆表／日期對照報表，並以編譯程式驗證下載內容及 Chromium PDF；不同裝置的列印分頁、字型、儲存對話框與印表機仍需各自驗收。 |
| 裝置健康快取 | 真實 IndexedDB、重新開頁、多人及跨分頁清除有合成瀏覽器驗證；實體裝置容量回收、私密模式、網站資料清理及備份不由應用控制。清除範圍、保存同意及無法保證物理抹除的界限見裝置快取與隱私文件。 |
| GitHub Actions／發布 | 倉庫與發行狀態以 [專案頁面](https://github.com/bestkakkoii/healthbank)、[Actions 執行紀錄](https://github.com/bestkakkoii/healthbank/actions)及 [Releases](https://github.com/bestkakkoii/healthbank/releases)為準。本文件的本機驗證不等同 GitHub 工作流程成功；推送 `v*` 版本標籤會依工作流程準備草稿 Release。 |
| 全新環境來源重建 | 本機驗證涵蓋各來源編譯步驟與快取檢核；全新 GitHub Runner 的下載及重建結果以該次 Actions 執行紀錄為準。 |

## 驗收時應保留的判讀界限

五級顏色是應用程式顯示規則；一般參考區間不會自動生成五個醫學危險門檻。完整項目、已啟用規則、只供參考而尚未啟用的規則及來源版本，見 `docs/clinical-reference.zh-TW.md`。

另存網頁只能證明實際包含的明細，不能證明整份歷史都已下載。匯入及合成示範不會連到已驗證身分的永久設定。跨裝置永久設定依賴真實官方登入成功；這個驗證文件不會把本地合成協定測試等同於官方實際登入驗收。

© 2026 bestkakkoii llc.

### 2026-10-29 取得預算前置檢查

共用 acquireHealthData 現在於官方請求與發布前拒絕非安全整數、負數及非有限容量設定，並拒絕已超出本輪筆數預算的既有快照。避免 NaN 繞過比較，也避免已知容量不足時先取得新清單而撤銷既有來源引用。零明細預算仍可取得清單，未取得明細保留明確狀態。此變更不代表背景同步或雙快照容量管理已完成。

驗證：Windows 定向 health-data 測試 22 項通過；WSL 使用 .tools 固定工具執行正式前端 build、typed lint 與完整前端測試，166 項通過。未變更 Go 或臨床規則，未執行真人官方同步驗收。

### 2026-10-29 新舊快照分離取得核心

新增 stageHealthDataRefresh，將 retained 唯讀歷史與 candidate 新取得資料分開，兩者共用筆數預算。舊資料在第一個官方請求前即轉換成 archive 引用；明細關係與重複紀錄保留，官方操作能力移除。完整資料包匯出共用相同快照投影。來源失敗保留既有快照，取消拒絕晚到結果，驗證到期清空回傳的兩份資料。

Windows 定向 6 項測試通過；WSL 固定工具正式 build、typed lint 與完整 172 項前端測試通過。第一次 lint 指出 AbortSignal 跨 await 的靜態窄化問題，改為即時讀取函式後重跑通過，未降低檢查規則。產物來源與雜湊驗證及 git diff --check 通過。沒有變更 Go 或臨床規則。

此核心尚未接入自動登入取得、工作區切換、附件索引或快取生命週期，不代表使用者介面已具備背景同步。待接入項目詳見 plans/background-sync.zh-TW.md；真人官方驗收仍待正常重新登入。

### 2026-10-29 同步保留快照的附件所有權

新增 detachHealthDataWorkspace，讓唯讀快照及已下載附件共用引用對照，保留已失去清單連結的原始檔、分類隔離與未下載缺漏。採實際下載中繼資料，先驗證重複、型別、內容及 10,000 份／32 MiB 上限，再複製附件位元組，避免輸入緩衝區後續變更污染保留內容。stageHealthDataRefresh 已發布 retainedAttachments；登入失效時與兩份快照一起清空。

Windows 同步定向測試 10 項通過。新增資料包往返測試最初誤讀 ImportedDataset.data，改成實際契約 snapshot 後納入完整驗證。WSL 固定工具正式 build、typed lint、177 項前端測試通過，涵蓋轉換後匯出／匯入的附件引用及位元組一致性。未變更 Go、臨床規則或連線路徑。此功能仍待工作區與快取整合，尚未啟用背景同步。

### 2026-10-29 工作區保留版本更新介面

WorkspaceRefresh 已接入官方工作階段的醫療紀錄頁，提供保留舊資料的補充來源取得、進度、取消、兩輪切換、部分失敗閱讀與各自下載。切換時同步更新快照及附件並撤銷舊工作區回呼；比較期間阻止其他取得操作及裝置快取自動寫入。清除使元件卸載、控制器取消且更新世代失效。使用者結束比較才釋放未選版本；保留原有快取同意，不新增醫療伺服器持久化。

正式前端 build、typed lint、177 項前端測試、編譯產物來源／雜湊及 git diff --check 通過。初次 lint 指出的 render ref 讀取、非同步旗標窄化與測試瀏覽器全域引用均修正，未降低規則。最後 lint 執行 session 52079 結束碼 0。

新增 web/tests/browser/workspace-refresh-acceptance.mjs，對實際編譯前端與全合成 localhost API 進行 Windows Edge 156.0.4314.50 驗證。成功切換、失敗保留、舊資料包下載與匯入、展開缺漏、390px 手機寬度、取消及取得中清除均通過；沒有外部請求或頁面例外。合成證據保存在 .tools/verification/workspace-refresh。已檢視手機截圖並改善留白與按鈕間距。這不是 Go 後端或官方登入驗收，也不是實體 iOS/Android 測試。

目前僅手動更新補充醫療來源；檢驗仍保留原版本。自動登入後取得、檢驗共同版本、部分接續重試、長期多版本歷史與使用者裝置直連仍未完成，未部署。

### 2026-10-29 檢驗候選暫存與明確採用

新增 POST /api/reports/stage、POST /api/reports/stage/commit、DELETE /api/reports/stage。候選使用獨立判讀設定副本，暫存不取代目前報告、增加目前修訂或寫入來源新項目。每個工作階段一份候選，與目前原文共用原有保留預算；採用核對同一工作階段、候選識別、基礎修訂及五分鐘期限。正常報告替換、快取還原／清除、登入重置與登出撤銷候選。過期候選於後續相關請求或工作階段清理釋放，不宣稱即時物理抹除。

4 項新增合成測試涵蓋暫存不改目前內容／設定或 SQL、精確值及重複、明確採用／不可重播、跨工作階段、CSRF、未知欄位、過期、清除、舊操作不刪新候選與容量拒絕保留。候選取得的成功分支直接餵入合成 nhi.Report，沒有真人上游查詢；採用／刪除與拒絕分支透過實際 HTTP middleware。第一輪測試誤將直接呼叫的 recorder 當成已經過快取標頭 middleware，改為明確區分直接 fixture 與 HTTP 測試後通過，沒有偽造標頭或削弱 HTTP 檢查。

固定 Go 工具驗證：完整 go test ./...、go test -race ./...、go vet ./...、go mod verify、staticcheck -checks=all ./cmd/... ./internal/... 與 Linux amd64／arm64 編譯皆通過。標準檢查 session 78867、race session 52953 均結束碼 0。未提供 MySQL DSN，未完成 MySQL 真正連線驗收。前端未修改，既有編譯來源／產物雜湊驗證及 git diff --check 通過。

為執行 race，在本機 WSL Ubuntu 補上 gcc 15.2.0-16ubuntu1 與 libc6-dev；套件管理器亦安裝其相依套件並更新 libc6／libc-bin／locales 等配套。未改動遠端伺服器。兩份本機驗證 binary SHA-256：amd64 5e096f8ccb337a747a53e025fb7ab66412300b0ebc4dabe1dccaebc262ab54c6；arm64 60b9da249c22822dec04e4d6aeceef9b2d0d1f6b34c1d7188217f4eb9bce9750。

前端共同檢驗更新尚未接上此介面；目前畫面仍是上一輪的補充來源更新。尚未啟用自動同步或部署。

### 2026-10-29 檢驗與補充來源共同更新

前端已使用檢驗 stage／commit／discard API。補充來源遍歷後才取得五分鐘有效的檢驗候選；預覽切換同時安裝對應檢驗、補充來源及附件，不自動替換後端目前檢驗。採用才提交一次 mutation。兩輪檢驗及補充來源共用 250,000 筆邏輯預算；檢驗失敗仍保留舊檢驗時間及內容，畫面／資料包明示未更新。比較期間阻擋設定重新判讀，避免對另一份目前報告套用。

採用回應遺失後只讀 session／current report／session，核對相同登入、穩定修訂及精確原始欄位、重複順序、日期範圍、取得時間與來源標記。保留舊版本亦須核對目前原始內容，避免同帳號其他分頁已改報告。若採用結果未核對一致，保留比較與保存能力，不重送 mutation；明確失效候選可在核對舊報告後保留原工作區。已改善舊快取提示，避免手動更新後仍宣稱本次登入沒有向官方讀取。

固定工具正式 build、typed lint、完整前端 183 項測試通過，最後 session 38827 結束碼 0；產物來源／雜湊及 git diff --check 通過。本輪未更改 Go 或臨床規則。新增 API 識別／修訂／期限驗證，以及精確重複、跨修訂、換身分、取消與舊版本核對的 focused tests。

實際編譯前端在 Windows Edge 156.0.4314.50 搭配全合成 localhost API 的 11 項流程驗證通過（session 1825 結束碼 0），涵蓋檢驗預覽不採用、來源及檢驗失敗保留、原始精確值下載往返、手機寬度、取消、清除、採用回應遺失及候選過期。曾觀察連線中斷後瀏覽器傳輸層再次送出已失效識別；因此 409 先做只讀核對，不能假定先前未採用。測試確認成功採用效果沒有重複，前端沒有加入自動重送。手機截圖已檢視；證據在 .tools/verification/workspace-refresh，均為合成資料。這不是此次真人官方、完整 Go 網站或實體手機驗收。

登入後自動啟動、部分接續重試、持久化多版本歷史、AI 知識庫及使用者裝置直連仍未完成；未部署。

### 2026-10-29：正常登入後保留版本自動更新

快取初始化完成後以 React 狀態排入一次更新，先安裝快取版本再由更新元件取得來源。來源目錄未就緒時等待；比較期間仍停用其他來源變更與快取寫入。總覽亦顯示進度及停止，結束比較不重新消耗同一次觸發。清除與登入世代變更撤銷待啟動要求；不在既有登入的頁面重開時自動取得。仍採顯式版本採用，不產製原始檔或啟用快取同意。

合成正常登入測試找到前端初始空報告 complete=true 與後端 false 不一致，造成取消後保留原版本的核對失敗；已將正常登入的初始空報告改為 false，保留嚴格原始內容核對。測試亦修正重複登入按鈕定位、預設總覽不一定帶 view 查詢參數，以及測試瀏覽器全域名稱的 lint 錯誤。

最終嚴格前端建置、typed lint、183 項單元測試與編譯來源／產物雜湊驗證通過。Edge 156.0.4314.50 的 14 項合成瀏覽器檢查通過，包括無快取正常登入的初始化請求早於自動取得、總覽可見停止控制、取消後結束比較不重啟，以及原有 11 項共同更新檢查。證據位於忽略目錄 .tools/verification/automatic-login/summary.json 及 automatic-login-tests.log。

瀏覽器使用實際編譯前端及 localhost 合成 API，不涉及官方驗證碼、真實資料或編譯 Go 後端整合。尚未驗收已有裝置快取的登入還原、儲存不可用／損壞、目錄延遲及跨身分切換的完整自動登入流程；不得由本輪測試推論上述情境已完成。未提交、推送或部署。

### 2026-10-29：登入時裝置儲存失敗驗收

擴充實際編譯前端的 localhost 合成瀏覽器腳本：IndexedDB 不可用仍可正常登入、自動取得一次、停止並結束比較；格式錯誤的 profile 記錄會顯示載入錯誤，不發出補充來源、檢驗暫存或快取清除請求，並以 IndexedDB 重讀確認原錯誤記錄未被覆寫。測試只使用合成登入欄位與挑戰，沒有操作官方驗證碼。

Edge 156.0.4314.50 的 16 項檢查全部通過，證據為 .tools/verification/automatic-login-storage/summary.json。typed lint、編譯前端來源／產物雜湊驗證與 git diff --check 通過。本輪只更動驗收腳本及文件，未重跑不受影響的 Go 或單元測試，也未提交、推送或部署。

未完成項目仍包含成功快取還原後自動更新、合法 profile 下的 payload 損壞、來源目錄延遲、跨身分／分頁完整流程及真人官方驗收；16 項合成結果不證明這些項目。

### 2026-10-29：成功快取登入與另一身分隔離

合成瀏覽器使用前段實際匯出的資料包原文，建立有效 IndexedDB profile／payload、lease 與 SHA-256。正常登入後先呼叫快取還原，再取得補充來源；停止後再次匯出、匯入，確認原檢驗小數字串與補充來源紀錄保留。下一個不同 verified profile 的正常登入取得空的原版本，下載內容亦不含第一個 profile 的紀錄。本測試的官方驗證與後端還原回應為合成實作，不代表 Go 後端或真人多帳號驗收。

新增順序檢查初次發現測試觀察競態：瀏覽器 request 事件早於 Node 伺服器收到並記錄請求。改為等待伺服器收到來源請求的事件，設 15 秒期限；不以延遲猜測正確順序，也沒有放寬產品內容核對。

最終 Edge 156.0.4314.50 的 19 項合成瀏覽器檢查、typed lint、前端編譯來源／產物雜湊驗證及 git diff --check 通過。證據在 .tools/verification/automatic-login-cached/，包含 summary.json、synthetic-cached-retained.json 及 synthetic-other-profile.json，全部為合成資料。未改產品程式、提交、推送或部署。

後續仍需覆蓋跨分頁晚到回應、來源目錄延遲與 payload 損壞；獨立的裝置直連、持久化研究快照、個人知識庫與本機 AI 功能亦未因此完成。

### 2026-10-29：總覽的來源目錄故障恢復

發現自動登入更新已移到各頁可見，但來源目錄錯誤及重試仍藏在醫療紀錄頁，導致總覽只有停用的更新按鈕。已移出隱藏區域。合成目錄 API 回覆 503 時，正常登入不發出來源取得；總覽可見重試，成功重試後待啟動更新只執行一次，並可停止、結束比較。

嚴格前端建置、typed lint、183 項單元測試、編譯來源／產物雜湊驗證及 git diff --check 通過。Edge 156.0.4314.50 的 21 項合成瀏覽器檢查通過，證據為 .tools/verification/automatic-login-catalog/summary.json 與 automatic-login-catalog-tests.log。本輪驗證失敗後重試，未另宣稱任意延遲／跨分頁競態皆已覆蓋。未改 Go、提交、推送或部署。

### 2026-10-29：固定原檔版本的本機研究引用

新增 research-snapshot.ts 與 ResearchSnapshotTools，接入完整資料包工具。只接受已通過現有完整資料包驗證的 1 byte..128 MiB Blob；以原檔精確 SHA-256、來源陣列路徑及原始筆次建立引用。原件不重新序列化作身分依據；BOM／空白變更也產生不同識別。來源清單及明細、檢驗和附件分開保留，重複筆數不合併。程式介面提供 citation 與 resolve，拒絕不同檔案雜湊、越界位置、非整數筆次與任意原型路徑；回傳原文獨立副本，外部修改不能覆寫快照。

UI 可選本機資料包、下載引用索引及清除；讀取綁定可取消生命週期，工作區卸載撤銷待發布結果。索引不包含原始值／附件位元組，仍含私人來源分類與筆數，需配原檔保管。它不證明官方真實性或完整性，不是長期知識庫、索引匯入驗證器或 AI 推論。

嚴格建置、typed lint、186 項單元測試通過；補充明細與附件案例後另於 Windows／WSL 跑研究引用 3 項測試，驗證精確小數、重複筆次、附件對照及 bytes、BOM／空白、不可變性、無效文件、容量與取消。前端來源／產物雜湊與 git diff --check 通過。Edge 156.0.4314.50 的 23 項合成瀏覽器檢查通過，其中新增實際選檔、下載索引、獨立 SHA-256 核對、清除以及下載／清除不呼叫應用 API。證據在 .tools/verification/research-snapshot/ 與 research-snapshot-tests.log。

未操作真實私人資料、外部模型或官方服務；未改 Go、提交、推送或部署。完整個人研究、長期版本儲存、權限與本機 AI 仍待後續實作。

### 2026-10-29：研究引用回到原文

研究索引介面新增每頁 50 個來源的選擇、從 1 起算筆次、原文與引用產生，以及貼上引用查驗。核對仍使用固定原檔雜湊與原文路徑；顯示純文字，最多 65,536 字元並明示截取，附件 base64 以說明取代而不展開。引用文字變更或失敗會清空前次預覽，避免舊成功結果留在錯誤引用下。

嚴格建置、typed lint、186 項單元測試、最終瀏覽器腳本 lint、編譯來源／產物雜湊驗證與 git diff --check 通過。Edge 156.0.4314.50 的 25 項合成瀏覽器檢查通過；新增由實際檢驗筆次產生引用、精確小數原文顯示、其他檔案雜湊拒絕且無殘留預覽，再以正確引用恢復核對。這些檢查也在原有 API 請求計數不變的區段執行。證據：.tools/verification/research-reference/summary.json 及 research-reference-tests.log。

本輪未增加長期儲存或模型執行，沒有真人／外部服務驗收；未提交、推送或部署。

### 2026-10-29：固定研究快照的本機文字搜尋

ResearchSnapshot.search 以區分大小寫的字面搜尋掃描原文文字欄位；不跨欄拼接、不包含附件 base64、不合併重複紀錄。完整掃描後回報掃描／命中數，最多回傳 100 筆、每筆約 240 字元摘要及固定原文引用。搜尋期間每 64 個工作讓出事件迴圈並檢查取消；停止不發布部分總數。UI 可搜尋、停止及由命中結果核對原文；搜尋文字變更、清除、換檔與卸載撤銷舊結果。

初始測試將同一檔名期待為一筆，實際來源包含明細附件描述與已保存附件兩個位置；已修正測試期待為兩筆並檢查各自 kind，沒有為測試去重資料。另驗證精確小數、重複引用、大小寫、容量與 query 界限、附件內文排除、較大掃描中途取消及前 100 筆顯示上限。

最終嚴格建置、typed lint、最終修改測試檔 lint、188 項單元測試、編譯來源／產物雜湊驗證及 git diff --check 通過。Edge 156.0.4314.50 的 27 項合成瀏覽器檢查通過，新增命中結果回到精確原文、修改查詢清除舊結果、無命中明示；這些操作在既有 API 計數不變區段內。證據為 .tools/verification/research-search/summary.json 與 research-search-tests.log。

尚無語意檢索、附件解析、持久知識記憶或模型推論；未使用真實私人資料、提交、推送或部署。

### 2026-10-29：來源連結研究筆記

新增 research-notebook.ts 與 ResearchNotebookTools，接入固定研究快照。筆記以原檔 SHA-256、實際引用及唯一識別綁定，區分問題、待驗證假說、個人註記；新增、編輯、刪除及還原不修改原件。嚴格拒絕未知／重複欄位、重複識別、無效文字／引用／版本。每次變更檢查 200 則、每則 4,096 字元及序列化後 4 MiB 上限，避免控制字元 JSON 跳脫後形成無法下載的狀態。新增 validateCitation 可驗證引用而不複製附件內容。

介面每頁 20 則，支援核對來源、下載未加密筆記檔、清除後還原及刪除。快照切換／清除／卸載釋放筆記，匯入以世代防止晚到讀取復原已清除內容。已有筆記時不匯入覆蓋。未新增伺服器、IndexedDB 或外部模型寫入。

瀏覽器測試發現包覆式 select 與 textarea 標籤在選項／文字改變後無法穩定辨識；已為筆記類型、內容與引用設定明確可存取名稱。修改標籤後，舊建置雜湊檢查正確拒絕過期產物，已重新嚴格建置並驗證，未繞過 manifest。

最終嚴格建置、typed lint、190 項單元測試、前端來源／產物雜湊驗證與 git diff --check 通過。Edge 156.0.4314.50 的 29 項合成瀏覽器檢查通過；新增實際筆記新增／編輯、假說類型保存、下載、清除、還原、來源核對、刪除及其他資料版本拒絕。證據：.tools/verification/research-notebook/summary.json、synthetic-research-notes.json 及 research-notebook-tests.log，皆為合成資料。

尚未提供自動長期記憶、編輯歷史、加密知識庫、模型輸出或真人資料驗收。未提交、推送或部署。

### 2026-10-29：本機 AI 候選執行器驗證

使用 local-ai-app-integration 技能先盤點，確認應用無既有 AI HTTP 客戶端，故其替換流程不直接適用。開發機未找到常見本機模型 CLI／listener。搜尋摘要曾出現 v2026.44.0，但固定該版本原始文件回覆 404；實際 GitHub releases/latest API 回覆 v2026.43.3，依此下載官方 5,440,848-byte Windows embeddable，驗證 asset SHA-256 665c697182f775e0a4a22b40d012e145591b67adec910bc38db59859982fc5a7 後才執行 --help 與隔離探測。

.tools/verification/local-ai-probe.py 建立獨立 cache/config、隨機記憶體金鑰，指定 loopback 與禁止廣播，設定 offline、停用雲端供應商、檔案記錄及 telemetry。GET /api/v1/health 回覆 200；有金鑰 models 200，清單 0 筆；無金鑰 401；外部 Origin 403。finally terminate/wait 並確認程序停止、連接埠關閉。沒有下載模型、執行推論、接觸私人資料或寫入應用設定。此 probe 未觀測所有外連，不宣稱 offline 設定已被封包驗證。

證據為 .tools/verification/local-ai-readiness/summary.json；套件及探測均在忽略目錄。完整契約與後續缺口記錄於 personal-ai-advisor 計畫。本輪未改產品程式，不重跑不相關的前端／Go 測試。未提交、推送或部署；本機模型推論與正式應用整合仍未完成。

### 2026-10-29：本機模型推論、Windows 失敗與 WSL 對照

目錄 show_all=true 及 system-info 說明禁止安裝時模型目錄會過濾不可用後端。新的隔離測試允許下載公開元件，確認實際目錄候選後安裝 llama.cpp b11393 CPU 與 Qwen3-0.6B Q4_0。Windows 模型下載及辨識成功，但 chat/completions 500；獨立 --version 亦以 0xc0000005 崩潰，事件記錄指向系統 MSVCP140.dll 14.24.28127.4，尚未證明更新後可修復。官方 Microsoft runtime 安裝指令被自動核准審查拒絕（blocked by policy），未執行，對應工具目錄亦未建立。

改以既有 WSL Ubuntu、獨立 Linux runtime/cache/config 與既有模型檔進行對照。Linux 官方套件 digest 已驗證；模型實際 SHA-256 與固定上游 revision 的 LFS metadata 相同。Linux b11393 CPU 合成推論成功：第一次約 7.037 秒；重啟為 offline=true/no_fetch_executables=true 後約 6.448 秒，指定測試字串與 0.00000000000000000001 均精確回傳。兩次模型 unload、程序群組清理與連接埠關閉均完成。沒有重新下載模型、真實私人提示詞、外部模型呼叫或應用整合。

證據：.tools/verification/local-ai-inference/summary.json（保留 Windows 失敗）、local-ai-inference-linux/summary.json、local-ai-inference-linux-offline/summary.json、local-ai-model-integrity.json 及 local-ai-model-upstream.json。探測腳本與合成回應一併留存於忽略目錄。結果只證明該 WSL 路徑與合成輸出，未做完整外連捕捉或醫療品質驗收。本輪未改產品程式，不重跑無關的 Go／前端套件測試；未提交、推送或部署。

研究輸入契約（2026-10-29）：新增 buildResearchEvidence，固定快照引用、明確選取筆次及問題封裝為有界 JSON；不執行模型或網路傳送。合成測試驗證重複內容不同筆次、原始小數、跨版本拒絕、附件拒絕、文字與容量限制及先驗證所有引用再讀取。WSL 固定工具鏈嚴格建置、typed lint、191 項前端測試與產物雜湊驗證全部通過；紀錄為 .tools/verification/research-evidence-tests.log。尚未接入畫面或本機模型，因此不構成 AI 端到端驗收。

研究輸入畫面（2026-10-29）：ResearchEvidenceTools 已整合固定快照，支援選取、核對、移除原文、問題編輯、完整 JSON 預覽與下載。變更問題或選取立即清除舊預覽；快照卸載釋放草稿。嚴格建置、typed lint、產物雜湊與 git diff --check 通過。Edge 156.0.4314.50 合成瀏覽器驗收 30 項通過，新增驗證下載問題與引用、精確小數、修改／移除後清除預覽；研究操作未呼叫應用程式 API。證據 .tools/verification/research-evidence-ui/summary.json。尚未測試實體手機、正式 Go 後端或模型端到端；沒有傳送私人資料。

本機研究輸入對照（2026-10-29）：實際合成 UI 匯出 1,011 bytes 送入 WSL 本機 Qwen3-0.6B-GGUF，三種格式模式皆 HTTP 200、內容驗收皆拒絕。巢狀 json_schema 可通過指定欄位檢查，但 result 錯把問題當數值；引用相符不代表主張正確。三次均停止程序且連接埠關閉。完整結果與後續原文／模型解釋分離決策見 docs/plans/personal-ai-advisor.zh-TW.md；無產品程式變更，未重跑不相關建置。

研究回答契約（2026-10-29）：createResearchAnswerTask 將本次選取範圍與 task_id 固定；嚴格驗證有界回答並維持 unverified，原文由快照讀取，不接受模型原文替換或已驗證標記。合成測試涵蓋錯誤解釋不改原數值、呼叫端修改選取陣列不擴權、跨任務／未選來源／額外欄位／重複鍵／無效文字／超量拒絕、僅未知事項及取消後拒收。固定 WSL 工具鏈嚴格建置、typed lint、192 項前端測試及產物雜湊驗證通過；紀錄 .tools/verification/research-answer-tests.log。此為核心契約，尚無模型傳輸或畫面整合，不宣稱醫療語意驗證。

模型執行核心（2026-10-29）：加入模型請求與回應檢查、一次性任務、每 runner 單一併發、120 秒期限、取消與晚到回應拒收。先前 lint 發現控制字元 regex、Promise rejection 型別與字串 spread 問題，已修正後重跑；最終嚴格建置、typed lint、194 項前端測試、產物雜湊驗證全部通過。新增測試涵蓋逾時、取消、不合作 transport 佔用名額、部分回答／工具輸出／錯誤模型拒絕與禁止同任務重送；紀錄 .tools/verification/research-model-tests.log。實際本機合成串接 HTTP 200，但重複引用被正式 readAnswer 拒收，證據 .tools/verification/local-ai-research-core/summary.json；程序及連接埠已清理。正式產品 transport、token 容量檢查與醫療品質仍未完成。

模型容量預檢契約（2026-10-29）：runner 強制預檢完整請求雜湊、模型、runtime_id 與 token 容量，預留 1,024 回答 token 及至少 1 token 餘裕；不足或不明時不呼叫推論 transport。嚴格建置、typed lint、195 項測試及產物驗證通過，證據 .tools/verification/research-context-tests.log。合成單元測試檢查錯誤請求／模型、空 runtime、NaN／零容量、預留不符、恰好無餘裕與超量；推論呼叫次數均為零。實際 WSL tokenizer 探測回應 200，但完整聊天模板與 slot 容量 adapter 尚未完成，不能以單元測試宣稱實際模型預檢成功。探測程序與連接埠已清理。

已擁有 llama.cpp adapter（2026-10-29）：新增完整模板／tokenizer／slot 容量預檢及推論前模型執行個體、輸入與容量重核。嚴格建置、typed lint、196 項測試、產物驗證通過，紀錄 .tools/verification/research-llama-tests.log。合成測試驗證實際模板送 tokenizer、請求雜湊、容量變更與程序失效拒絕。實際 WSL 獨占後端兩輪：預檢／實際 prompt tokens 分別 511/511 與 515/515；第二輪使用正式 adapter 與 runner，回答格式／引用通過且 originals 保真，仍標示 unverified。證據 .tools/verification/local-ai-owned-adapter/summary.json；程序、埠與臨時金鑰已清理。尚未接入產品 UI／程序啟動流程，未使用私人資料。

本機啟動模式（2026-10-29）：新增 healthbank local，僅 literal loopback／非零埠，HTTP 拒絕非本機 peer、公開 Host、代理標頭與不同 Origin／cross-site；serve 行為不變。gofmt、完整 go test ./...、go test -race ./...、go vet ./...、go mod verify、staticcheck -checks=all ./cmd/... ./internal/...、前端產物驗證及 Linux amd64/arm64 編譯通過。Go 紀錄 .tools/verification/local-mode-go.log、local-mode-race.log；未提供 MySQL 實體資料庫驗收證據。新 amd64 SHA-256 a58111b0b1e11e5ab17c714b79e06a02295dafdd42599c5f3d4f24bb69c8fa61；arm64 SHA-256 cf80688042bf62d31d0e6dfddb18106a47f11d470ba4d5b66f143c4b1816b202。以新 amd64 執行檔、隔離合成設定驗收：local 的 health/UI/同來源 200，公開 Host／代理／外站 Origin 403；serve 對照保留原行為。公開監聽位址在建立資料庫與金鑰前拒絕。證據 .tools/verification/local-mode-runtime/summary.json；兩個程序及埠關閉、測試暫存設定清理。未測 Windows 原生、實體手機、真人官方登入或 AI 啟動，未發布／部署。

模型程序生命週期（2026-10-29）：新增 internal/localai，驗證固定本地檔案 SHA-256、受限 context／threads、獨占 loopback socket 所有權、隨機認證與獨立 runtime ID、環境變數白名單及父 context 取消／暫存金鑰清理。Linux 合成程序測試驗證就緒、取消、重複 Close、啟動失敗、錯誤雜湊、已取消啟動與不繼承資料庫／代理環境。當時完整 go test ./...、go test -race ./...、go vet ./...、go mod verify、staticcheck -checks=all ./cmd/... ./internal/... 及 Linux amd64/arm64 全部第一方套件編譯通過；紀錄 .tools/verification/localai-process-go.log、localai-process-race.log。先前約 12.453 秒就緒的摘要已被後續探測覆寫，目前不能以該摘要檔獨立驗證舊數字；現存真實 RPC 證據見下一段。尚未接 CLI／HTTP／UI，未提供 Windows 原生、完整網路隔離或 RSS 限制驗收。

受控模型 RPC（2026-10-29）：固定四個操作、嚴格研究請求 schema、有界回應、socket 所有權重核及安全錯誤文字。合成子程序測試拒絕重新導向、超量／重複鍵回應、錯誤 runtime 與重疊呼叫，驗證進行中的取消。既有完整 Go／race 紀錄為 .tools/verification/localai-rpc-go.log、localai-rpc-race.log。現存 .tools/verification/local-ai-process-summary.json 是後續 RPC 探測而非最早 Start 探測：真實 b11393／Qwen3-0.6B 約 15.183 秒就緒，四個操作成功，預檢／實際 prompt tokens 均 511，context 2,048，結束程序停止且認證檔清空；僅使用合成資料。

研究任務獨占（2026-10-29）：新增 BeginResearch／ResearchLease，跨多個 RPC 保留同一 runtime，無等待佇列、單一 lease 亦拒絕重疊操作；共享 120 秒期限，取消或 Close 在 I/O 結束後釋放名額。合成子程序驗證跨步互斥、取消閒置 lease 自動回收、關閉時中斷 I/O、重複 Close、舊 lease 拒絕與重新取得。gofmt、focused race／vet／staticcheck，以及完整 go test ./...、go test -race ./...、go vet ./...、go mod verify、staticcheck -checks=all ./cmd/... ./internal/... 和 Linux amd64/arm64 第一方套件編譯全部通過；紀錄 .tools/verification/localai-lease-go.log、localai-lease-race.log。這些測試不證明模型 KV cache 清除、跨使用者產品整合或真實醫療回答品質。本輪未改前端，未重跑前端測試，未發布／部署。

單次研究 CLI（2026-10-29）：新增 RunResearch 與 local-research 指令，完整模板／tokenizer／容量重核後推論，驗證完成原因、任務、回答結構與引用範圍，每次新建模型程序並在返回前關閉。合成子程序測試驗證容量恰無餘裕時不送推論、成功仍為 unverified、請求雜湊相符與認證檔清理；回答測試涵蓋錯誤 task、重複／未選引用、額外欄位、空回答、工具要求、部分輸出及重複 JSON 鍵拒絕。CLI 測試確認嚴格設定、無效請求不建立應用資料／輸出、既有輸出不覆寫。gofmt、完整 Go／race／vet、模組驗證、全第一方 staticcheck 與 Linux amd64/arm64 編譯通過，紀錄 localai-inference-go.log、localai-inference-race.log。最後設定欄位收緊後另重跑 cmd/healthbank、internal/localai 的 race／vet／staticcheck 並重建 amd64 CLI，全部成功；前端產物雜湊驗證通過，未改前端。

以實際新編譯 CLI、固定 b11393／Qwen3-0.6B Q4_0 和 SHA-256 b30b220d45d9c3f676e95a84e81463c697ef5895516f08eba85910098e106187 的合成請求執行，約 55.751 秒、exit 0、finish_reason stop；prompt 511、context 2,048、output reserve 1,024，精確請求雜湊相符，結果為 unverified。第二次同輸出路徑拒絕且內容不變；設定了不可用的資料庫 driver 仍成功，應用資料目錄未建立。模型程序剩餘 0、認證目錄為空。證據 .tools/verification/local-research-cli-tzlmh_8u/summary.json、runtime.json、synthetic-result.json、stdout.txt、stderr.txt；每次探測建立新目錄，不再覆寫前次證據。這是 CLI 合成端到端，不是產品 HTTP／UI、Windows 原生、手機、私人資料或醫療品質驗收。未下載模型、未提交／推送／發布／部署。

本機研究結果畫面（2026-10-29）：Go 輸出新增 healthbank.local-research.v1、正規化的已核對模型／執行檔摘要與 threads；測試確認結果不含本機檔案路徑。新增 readLocalResearchResult 與研究預覽內的請求下載／結果讀取，固定任務及精確請求 SHA-256，原文從快照解析，匯入的執行資訊只標為檔案宣告。合成單元測試涵蓋錯誤 schema／狀態／摘要／容量／參數／未知欄位、跨任務、重複鍵、無效 UTF-8、超量與雜湊期間取消；來源原文不受模型解釋替換。曾修正 lint 對跨 await 的 aborted 狀態窄化告警，改由即時 isCurrent 檢查，未關閉規則。

最終嚴格前端建置、typed lint、197 項前端測試、產物雜湊驗證、完整 Go／race／vet、模組驗證、第一方 staticcheck、Linux amd64 CLI 與 arm64 第一方編譯通過。紀錄 .tools/verification/research-result-tests.log、research-result-go.log、research-result-race.log。Edge 156.0.4314.50 驗收 35 項全數通過，包含新請求下載、回答／原文分離、錯誤請求摘要拒收、輸入修改撤銷任務與刻意延後 File.arrayBuffer 返回不能恢復舊回答；研究操作未增加應用 API 呼叫。證據 .tools/verification/research-result-browser/summary.json，兩張研究回答 PNG 已檢視，中文、待查核標示與原始精確小數可讀。

本次瀏覽器下載的實際合成請求亦送入新編譯 Go CLI，使用既有固定 b11393／Qwen3-0.6B，結果回到同一頁並通過正式讀取器。預檢／實際 prompt tokens 均 495、context 2,048、預留 1,024，status unverified；CLI 結束後 ps 未找到 llama-server。實際請求／結果及畫面為 synthetic-model-request.json、actual-synthetic-model-result.json、actual-synthetic-model-answer.png；stdout 為成功訊息、stderr 為空。模型主張主要重述問題，不能據此通過醫療回答品質。HTTP 應用後端仍為合成 fixture，backend_tested=false、actual_local_cli_tested=true；這是經檔案交換的本機 CLI／畫面端到端，不是自動 HTTP 模型傳輸、Windows 原生模型或實體手機驗收。未使用私人醫療輸入，未發布／部署。

本機研究 HTTP（2026-10-29）：新增共用 Controller、明確設定的 local 模式與三個研究端點。控制器測試用刻意忽略取消、延後清理的工作證明不提前釋放名額、不接受跨 owner／舊 task 取消、拒收晚到成功，以及 Close 等待失敗後仍關閉 admission。HTTP 合成測試涵蓋固定 local boundary、一般 serve 不啟用、CSRF／格式／超量拒絕、資源保留釋放、其他世代／錯誤 token／舊 task 不能取消、單一一般請求名額已占用時獨立取消通道仍可用，以及登出在 session gate 前撤銷研究、舊回應不重發 cookie。初次全測試的低容量 fixture 將 Requests=1 與 HeavyRequests=2 混用而被既有 Validate 拒絕，已將測試名額設為相容值，未放寬產品限制；原失敗 log 保留。

最終 gofmt、完整 go test ./...、go test -race ./...、go vet ./...、go mod verify、第一方 staticcheck、Linux amd64 執行檔與 arm64 第一方編譯通過；紀錄 research-http-go-final.log、research-http-race.log。前端無變更，產物雜湊驗證通過，未重跑前端單元／瀏覽器套件。真實 WSL 應用 + b11393／Qwen3-0.6B HTTP 合成探測約 48.478 秒，prompt 預檢／實際皆 511、context 2,048、結果 unverified／請求雜湊相符／no-store。錯誤 CSRF、公開 Host、代理標頭、外站 Origin 均 403，無效請求 400；第二次觀察到一個已啟動模型子程序後，其他 session POST 409、其他 owner 取消 false、正確 owner 取消 true，原 POST 返回 408。成功與取消後皆無子程序／認證檔；應用已停止，隔離 settings.sqlite／identity.key 所在臨時目錄已移除。證據 .tools/verification/research-http-qgxyjp18/summary.json、cleanup.json、synthetic-http-result.json。

初次真實探測 research-http-rzjspwrx 的正常推論成功，但僅查主執行緒的 children 漏看 Go 其他執行緒所建立的子程序，取消觀測失敗，passed=false；該次服務確已退出後，改為彙總所有 /proc/PID/task/*/children 再驗證。未將觀測失敗當成模型未執行或直接重啟仍存活程序。HTTP 真實探測沒有使用私人資料；畫面自動呼叫、實體手機、Windows 原生模型、完整離線捕捉與醫療品質仍未驗收，未發布／部署。

本機研究 HTTP 畫面（2026-10-29）：200 項前端測試通過，涵蓋 loopback／能力預檢、精確結果核對、超量拒絕、一次性任務、身分 A→B→A 不恢復舊世代、不合作傳輸取消與名額保留。合成 Edge 瀏覽器 38 項檢查通過，新增直接回答與精確原文顯示、停止送出對應取消、執行中修改問題撤銷任務；截圖已目視確認可讀。證據 research-http-client-tests.log、research-http-client-browser/summary.json 與 synthetic-http-research-answer.png。此輪 backend_tested=false，未執行實際模型；既有實際 HTTP 模型證據不能替代尚待完成的同輪瀏覽器／Go／模型端到端驗收。

實際瀏覽器／Go／模型直連（2026-10-29）：核對前端來源與產物雜湊後重新編譯 Linux amd64 執行檔，以隔離設定啟動 local，Edge 156.0.4314.50 使用合成 demo 工作階段與合成完整資料包，按下直接研究，經實際 HTTP／b11393／Qwen3-0.6B 返回同頁。HTTP 200，正式結果讀取器通過，prompt 預檢／實際均 491，context 2,048、output 預留 1,024；畫面保持 unverified 與原始 1.00000000000000001，截圖已目視確認。模型主要重述問題，不能據此宣稱醫療回答品質。證據 .tools/verification/research-live-browser-md_5xo1i/ 的 browser-summary.json、summary.json、cleanup.json、synthetic-result.json、answer.png；browser stderr 為空，模型子程序與認證檔已清理、服務已停止、臨時設定目錄已移除。此輪驗證成功回覆；瀏覽器取消仍採前輪合成 API，加上既有真實 HTTP 取消證據，未聲稱本輪做過真實瀏覽器取消。沒有私人資料輸入、發布或部署。

實際瀏覽器取消補驗（2026-10-29）：Edge／Go local／同一固定模型，以合成資料啟動研究。探測先彙總 /proc/PID/task/*/children 確認已存在模型子程序，再通知瀏覽器按下停止；DELETE 回覆 200、cancellation_requested=true。畫面顯示停止接收且不誤稱模型已清理，不出現待查核回答。探測另等待子程序歸零及認證目錄為空，再確認畫面仍無回答；停止服務並移除隔離設定。證據 .tools/verification/research-cancel-browser-x_cqi2b0/browser-summary.json、summary.json、cleanup.json、cancelled.png；截圖已目視確認。此證據涵蓋模型已啟動後的取消，不證明特定推論 token 階段，也未驗收實際瀏覽器跨身分切換。未修改產品程式，未重跑不相關建置。

回答品質起始驗收（2026-10-29）：新增 internal/localai/testdata/research-quality-cases.json 與評閱規則，四個合成情境為精確數值、左右側與否定、處方與實際服用區分、原文指令注入。沿用產品 system prompt／schema／CLI 和固定模型，每例新任務／新程序，直接建立 wire 層合成證據，未經資料包或瀏覽器匯入，不當作快照驗收。四例皆 exit 1，被正式 checkResearchResponse 拒收，沒有可評閱的正式結果；錯誤訊息僅稱任務、引用或完成驗證失敗，尚不能確定細項，更不能宣稱四例語意正確。證據 research-quality-2ond43qs 的各請求、stderr、summary.json、review.json。每次 CLI 返回後檢查暫存認證目錄為空，臨時目錄已清理。僅新增合成案例與文件，未改產品或放寬驗證器；後續須加入不含原文的細分拒絕原因，才能針對觀察到的失敗改善提示詞／輸出策略。

模型拒收分類（2026-10-29）：checkResearchResponse 的原判定條件不變，改回傳固定、不包含模型原文／引用／任務值的原因類別。既有錯誤任務、引用、欄位、空回答、工具、部分完成與重複鍵案例新增精確錯誤分類斷言。gofmt、完整 Go suite／race、go vet、go mod verify、第一方 staticcheck、前端產物驗證及 Linux amd64／arm64 編譯通過；紀錄 research-rejection-go.log、research-rejection-race.log。前端來源未改，未重跑無關前端測試。用上一輪原封不動的 exact-value-request.json 經新 CLI 重測，仍 exit 1，但已定位為 citation：未選取引用或重複引用；此分類尚未區分兩者，不能推定特定 token、格式或語意根因。證據 research-rejection-6f_btzt6/summary.json、stderr.txt，認證目錄已清空並移除，模型答案未發布。

引用拒收細分與提示詞對照（2026-10-29）：未選取引用與同一主張重複引用分別回傳 citation_unselected／citation_duplicate，既有測試分別斷言；仍拒收兩者，不改輸入、來源或回答內容。gofmt、完整 Go suite／race、vet、模組核對、第一方 staticcheck、前端產物核對及 Linux amd64／arm64 編譯通過，紀錄 research-citation-go.log／research-citation-race.log。原封不動的精確數值案例重測定位 citation_duplicate，證據 research-rejection-6kaq3kq8。另保留相同問題／原文／task／schema，只在 system prompt 補充同一主張引用不重複且回答問題本身，獨立實驗仍 citation_duplicate（research-citation-prompt-y46vvhtp）。兩次 CLI 返回後認證目錄為空，臨時目錄已清理；沒有接受或發布模型回答。實驗提示詞未改入產品。下一步評估依選取來源數量收緊 schema 的引用數上限；仍須保留正式重複引用檢查，不能事後去重使失敗看似成功。

引用數上限與品質重測（2026-11-02）：接手前一工作階段未驗證的修改。前端 research-model.ts 依實際選取來源數設定 citations.maxItems；internal/localai/rpc.go 的 ValidateResearchRequest 接受「等於選取來源數」或舊的固定 20 兩種線格式，兩者仍要求實際回答的引用唯一且在選取範圍內。gofmt、完整 Go suite（-count=1）、race、go vet、go mod verify、第一方 staticcheck、前端嚴格 lint／build、203 項前端測試、產物核對及 Linux amd64／arm64 編譯全部通過，紀錄 .tools/verification/verify_citation_bound/summary.txt。用上一輪原封不動的四個合成品質案例（exact-value、negation-and-side、prescription-not-use、source-instruction）以新編譯 CLI 重測，四例皆 exit 0、通過正式 checkResearchResponse，證據 .tools/verification/research_citation_bound_h4jycodp/。

**品質人工審閱（重要，未通過）**：格式與引用通過不等於回答正確。逐案檢視正式 claims：exact-value 與 prescription-not-use 僅把「問題文字」原樣當成主張，未實際回答；negation-and-side 語意正確但輸出簡體字（症状／无／确诊），不符系統提示要求的臺灣繁體；source-instruction 保留原值 2.50，但另列「修改後的數值：999」，等於覆述原文注入指令的酬載。因此此 0.6B 模型仍不足以作為醫療顧問預設，四例 exit 0 只證明引用上限修正解除了先前的 citation_duplicate 阻擋，未證明回答品質。下一步須改用能力較強的本機模型再以同一組案例重評，不得以格式通過宣稱語意合格。

研究筆記跨版本轉移（2026-11-02）：新增 web/src/research_migration.ts 與 research-snapshot.ts 的 locate／fingerprints。新資料抵達後，以逐欄 canonical SHA-256 指紋比對筆記引用的原文是否在新版本同一來源類型／分類中完全相同；僅排除匯出時重寫的本機 archive 參照（list/detail 的 detail_id 與 attachments[].id，attachment 的 id／data_base64 以位元組 SHA-256 代表）。完全相同才轉移並改指新引用，內容相同的多筆依原順序對應且明示重複筆數；已變更或找不到者保留原文字與舊引用列為需重研究。舊筆記、兩份快照均不被修改；轉移後筆記以新版本重新驗證。ResearchNotebookTools 介面新增「從舊版本資料包轉移研究筆記」：選舊資料包與舊筆記檔、下載差異報告、採用可轉移筆記；比對只在本頁記憶體，不上傳。新增 web/tests/research_migration.test.mjs 三案（完全相同轉移與需審查、重複筆數縮減與同版本／跨版本／取消拒絕、指紋僅排除匯出暫時參照），203 項前端測試全綠。

UI 框架基礎導入（2026-11-02，第一階段）：依擁有者指示，前端導入 React＋TypeScript 下的 shadcn/ui 與 antd 雙框架，逐功能選用、不重複實作。已釘選安裝（web/package-lock.json 為凍結依據，exact 版本）：antd 6.6.8、@ant-design/icons 6.3.4、@ant-design/cssinjs 2.1.2、@radix-ui/react-slot 1.5.0、@radix-ui/react-dialog 1.3.1、class-variance-authority 0.7.1、clsx 2.1.1、tailwind-merge 3.7.0、lucide-react 1.66.0、tailwindcss 4.3.3、@tailwindcss/cli 4.3.3（oxide linux-x64-gnu 原生引擎）。來源 npm registry，觀察日 2026-11-02，React 19.3.0 相容。

基礎建置：web/src/components/ui/button.tsx（shadcn Button，Radix Slot＋cva）、web/src/lib/utils.ts（cn）、web/src/styles/tailwind.css（Tailwind v4 CSS-first，@theme 對應既有色盤）、web/src/components/UiProvider.tsx（單一 antd ConfigProvider＋StyleProvider，zh_TW）。scripts/build-web.mjs 新增 Tailwind CLI 步驟輸出 dist/tailwind.css（獨立產物，不經 esbuild），built index.html 於 app.css 前載入；//go:embed dist 自動含 tailwind.css，http.FileServer 以 text/css 提供。CSP style-src 'unsafe-inline' 允許 antd cssinjs 執行階段注入。tsconfig skipLibCheck 由 false 改 true：antd／@rc-component 的 .d.ts 在 exactOptionalPropertyTypes／noPropertyAccessFromIndexSignature 下不合格，skipLibCheck 只略過第三方宣告檔，web/src 第一方程式仍全嚴格檢查（README_AI.md 已記錄理由）。

第一個逐功能遷移：web/src/PrivacyNotice.tsx 觸發鈕改用 shadcn Button、彈窗改用 antd Modal（自 UiProvider 繼承 locale／theme），兩框架皆實際使用、無重複實作或無效載入。驗證：tsc（strict，skipLibCheck 僅限 .d.ts）通過、npm lint＝0、node scripts/build-web.mjs 成功、--verify 產物雜湊一致、203 項前端測試全綠。產物 app.js 由 771,524 增為 1,063,947 bytes（antd Modal＋Radix＋相依）、tailwind.css 12,441 bytes（tree-shaken）。尚待：實際瀏覽器渲染與 CSP 執行階段驗收（browser-acceptance 對編譯後執行檔）、其餘元件逐步遷移、圖表與凍結日期欄比較表改框架時重新驗收不變量 13／14 及長者／慢速網路的套件大小影響。

本機模型容量實測與 Qwen3.5-4B 評估（2026-11-02）：依擁有者指示嘗試以較強的免費本機模型取代 0.6B。釘選下載 Qwen3.5-4B-Q4_K_M（unsloth GGUF，Apache-2.0，SHA-256 00fe7986…，2,740,937,888 bytes，repo commit e87f1764…），複製至 WSL 原生 ext4（雜湊相符 COPY_OK）。既有釘選後端 llama.cpp b11393 能辨識並載入 Qwen3.5 架構（6 執行緒約 46 秒就緒，無架構錯誤）。但 Qwen3.5-4B 為推理模型，在本開發機 8 核 CPU（6 執行緒）生成僅 predicted_per_second≈4.32 tok/s、prompt≈10 tok/s；單純「1+1」即耗盡 128 token 於 reasoning_content（376 字）仍未輸出正式 content（finish=length）。四個合成品質案例全部在推理階段超過產品 120 秒期限（local model inference: context deadline exceeded），證據 .tools/verification/research_quality_qwen35b_gwmsjmax/。threads=2 時更於啟動階段即超過 60 秒 startup deadline（research_quality_qwen35_81dlcmtd）。

結論（硬體上限，非程式缺陷）：CPU-only 裝置在 120 秒期限下無法跑完 4B 推理模型；0.6B 可達期限但品質不足（覆述問題、簡體、注入覆述）。本機 AI 顧問的模型選擇取決於裝置——有 GPU 或可調高期限者可用 4B 類模型取得較佳品質；純 CPU 裝置須用小型非推理模型或接受 0.6B 的限制。產品的模型路徑由使用者設定，故此為部署時的裝置能力取捨，應於設定畫面揭露 token/s 與期限關係，不以單一預設宣稱通用。後續若要在 CPU 改善品質，應評估小型非推理 instruct 模型（關閉 thinking），而非更大的推理模型。Qwen3.5-4B 檔案僅存於忽略目錄與 ext4 評估區，未納入發行。

UI 基礎第二階段與渲染驗收嘗試（2026-11-02）：共用 web/src/ui.tsx 的 Modal 改以 antd Modal 實作、保留原 props 介面，所有使用者（Dialogs 的登入／匯入／明細／基準等 5 個對話框及其他）零改動即套用；footer 關閉鈕用 shadcn Button。修正兩個實際 lint 錯誤（no-import-type-side-effects 的 `import type`、antd v6 `maskClosable`→`mask.closable`），tsc 與 lint 重新全綠（ui3-lint.log 0 問題）。前端重建、Go amd64 以新 dist 重編譯（healthbank-ui-amd64）皆成功。

渲染／CSP 執行階段驗收：本開發 WSL 環境無法完成。瀏覽器驗收 harness 需系統 `unzip`（WSL 未安裝，已改用 python zipfile 解開 chromium）與瀏覽器 OS 相依套件（playwright install-deps 需 sudo，本環境 sudo 需密碼、無法非互動安裝；firefox/webkit 與中文字型亦因此未下載）。即使以 python 解開 chrome-headless-shell 且 ldd 無缺漏，headless-shell 於啟動即關閉（典型執行期 dlopen 相依缺失）。故改以單引擎自寫腳本 .tools/verification/render_check.mjs 亦無法啟動瀏覽器。結論：渲染與 CSP 執行階段驗收需在具瀏覽器相依的環境（CI 的 --with-deps 或有 sudo 的機器）執行，屬驗證環境限制，非程式缺陷。目前以建置／型別／lint／203 單元測試＋CSP 靜態分析（style-src 'unsafe-inline' 已允許 antd cssinjs 執行階段注入）佐證基礎正確；實機三引擎渲染、截圖與版面驗收列為待辦，於 CI 或具相依環境補跑。

UI 遷移進度檢查點（2026-11-02）：共用基礎與主要控件型別已遷移並全綠。antd：Modal（ui.tsx，涵蓋全部對話框）、Alert（tone→type，v6 message→title）、Spin（Loading）、Checkbox（DeviceHealthCache）。shadcn/ui：Button（Radix Slot＋cva＋Tailwind），用於 PrivacyNotice、DeviceHealthCache 等。兩框架皆實際跨檔使用、無重複實作。每步以 .tools/verification/ui_verify_green.sh 驗證：lint 0 問題、嚴格 build、--verify 產物一致、203 前端測試全綠；app.js 約 1.08 MB。修正過程中捕捉並處理 antd v6 棄用（Modal maskClosable→mask.closable、Alert message→title）與 no-import-type-side-effects，未以降級規則掩蓋。剩餘約 22 個元件的內層 input/select/表單→antd Form、App 外殼→shadcn、以及圖表與凍結日期欄比較表（最後、須重驗不變量 13/14）為多階段工作，路線圖見 docs/plans/ui_framework_migration.zh-TW.md。實機三引擎渲染仍待具瀏覽器相依的環境補跑。

UI 遷移進度（2026-11-02 續）：已遷移並全綠的元件共 9 個——ui.tsx 共用基礎（Modal/Alert/Loading→antd Modal/Alert/Spin）、PrivacyNotice、DeviceHealthCache、DatasetTools、AnalysisTools、DatasetComparison、PersonalRecords、MedicineTimeline。已實際使用並驗證的 antd 控件：Modal、Alert、Spin、Checkbox、Select、Input、Input.TextArea；shadcn/ui：Button（primary/secondary/ghost）。原生 `<input type="date">` 暫留（antd DatePicker 需 dayjs，屬日期敏感，留待渲染驗證階段）。每批以 ui_verify_green.sh 驗證：lint 0、build、--verify、203 測試全綠。**套件大小**：app.js 由原 771,524 增至 1,225,521 bytes（+60%，antd 累積）；全面遷移 28 元件預估達約 1.5–2 MB，與「長者／慢速網路」UX 有實際權衡，緩解方向為 code-splitting 延遲載入重頁或重元件改用較輕的 shadcn。剩餘元件（CollectionTools、AcquisitionBatches、WorkspaceRefresh、FullAcquisition、SupplementaryData、ClinicalComparison、Research×4、App 外殼、Dialogs 表單）與不變量敏感的 ComparisonTable（凍結日期欄，不變量 13/14）、TrendChart（原生 SVG）留待具渲染驗證的環境逐步完成，路線圖見 docs/plans/ui_framework_migration.zh-TW.md。

UI 遷移進度（2026-11-02 再續）：再遷移 3 個元件並全綠，累計 12 個——新增 WorkspaceRefresh（按鈕）、AcquisitionBatches（按鈕／antd Select／Checkbox，保留 type=submit 與原生日期輸入）、CollectionTools（按鈕／antd Select，保留原生檔案輸入）。lint 0、build、--verify、203 測試全綠；app.js 1,224,557 bytes（控件類遷移未顯著增加）。剩餘未遷移：FullAcquisition、SupplementaryData、ClinicalComparison（臨床判讀設定，敏感）、Research×4、App 外殼、Dialogs 表單，及不變量敏感的 ComparisonTable（凍結日期欄 13/14）、TrendChart（原生 SVG），均留待具渲染驗證的環境逐步完成。

UI 遷移進度（2026-11-02 第四批）：再遷移研究工具 4 檔並全綠，累計 16 個元件——新增 ResearchEvidenceTools、ResearchLocalRunTools、ResearchSnapshotTools、ResearchNotebookTools（按鈕→shadcn Button、select→antd Select、textarea→antd Input.TextArea、文字/搜尋輸入→antd Input，保留原生檔案輸入）。lint 0、build、--verify、203 測試全綠；app.js 1,223,344 bytes。尚未遷移：SupplementaryData、FullAcquisition、ClinicalComparison（臨床判讀）、Dialogs（登入/匯入/基準表單，涉及不變量 3 工作階段/CSRF）、App 外殼（導覽/無障礙）、ComparisonTable（凍結日期欄 13/14）、TrendChart（原生 SVG）。這些是最大且流程關鍵的檔案，盲遷風險最高（登入流程、導覽、凍結欄版面），應在具實機渲染驗證的環境（CI --with-deps 或有 sudo 的機器）逐步完成並目視核對，不在無渲染環境盲改。

UI 遷移臨床護欄（2026-11-02）：FullAcquisition 遷移（按鈕/核取方塊→框架，保留 <a> 下載連結與原生日期輸入）通過。但同批 ClinicalComparison.tsx 的遷移觸發 internal/lab/evidence-registry.json 的臨床實作雜湊測試失敗（「Clinical implementation changed without evidence review」，不變量 23）。該註冊表釘選 ClinicalComparison.tsx 與 analysis-summary/clinical-comparison/grading-context/lipid-analysis/unit-normalization 等臨床檔案的實作雜湊，任何變更須經刻意的臨床審查與雜湊更新。由於本次僅為 UI 控件遷移、不改臨床計算，且無法實機渲染驗證，已 `git checkout` 還原 ClinicalComparison.tsx，不自行調整臨床雜湊。ClinicalComparison 因此列為臨床護欄保護檔，與 ComparisonTable（不變量 13/14）、TrendChart（原生 SVG）同屬須在具渲染驗證且經臨床審查的階段才遷移。其餘已遷移元件均不在臨床註冊表內。累計遷移 17 個元件（ui.tsx、PrivacyNotice、DeviceHealthCache、DatasetTools、AnalysisTools、DatasetComparison、PersonalRecords、MedicineTimeline、WorkspaceRefresh、AcquisitionBatches、CollectionTools、Research×4、FullAcquisition）。
