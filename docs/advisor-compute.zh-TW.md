# 健康問答 phase A：純計算、出站與報表契約

Copyright © 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

2026-12-02。此階段沒有 UI、模型供應商呼叫、登入、token vault、Wiki 持久儲存或部署；保留舊功能，新增的 API 只可經 scripted mock 驗證。政策依 README_AI 11／24／29／32 及 [隱私文件](privacy.zh-TW.md)。視覺設計由 Claude UI 設計者負責，本文只定資訊契約。

## 模組與信任邊界

| 檔案 | 責任 |
| --- | --- |
| `web/src/advisor-domain.ts` | 型別、版本、來源、資料足夠性及 `AdvisorReport`；所有可見標籤固定繁體中文 |
| `advisor-exact.ts` | 有界十進位 → BigInt 精確分數；民用日曆日，不受本機 timezone／DST 影響 |
| `advisor-operators.ts` | 本題私有 registry；filter/group/aggregate/compare/align、summary/before_after macros、目前版本 Wiki memory hook |
| `advisor-tools.ts` | 唯一工具 schema registry、when-to-use／scenario examples、相同 schema 的程式 validator 及 OpenAI-compatible converter |
| `advisor-outbound.ts` | 唯一 payload builder／revalidator、opaque ApprovedPayload、payload preview；不包含 fetch、憑證或 URL transport |
| `advisor-executor.ts` | 有界 mock native-tool 迴圈；先全輪驗證相依關係，再執行彼此獨立 calls，finish-only 與取消／epoch guard |

`AdvisorDataset` 是後續應用 adapter 必須明確建立的**正規化本機快照**，不是任意 archive JSON 的直接 type cast。`catalog` 必須為程式核對的產品目錄，不能採用病歷原文或使用者自填名稱當可信工具說明；未知 source 欄位不會透過 object spread 進出站資料。occurrence id 每筆獨立，不以同日／同院／相同醫令消除重複。`privateFields` 僅供本機秘密／canary 偵測，不進運算儲存或模型 payload。

初版只做有限單位拼寫 normalization，大小寫依既有 finite map；不猜測檢體或跨分析物分子量換算，不相容即拒絕。count 對已取得空集合可為零，但 coverage 可仍是 partial；未取得來源回 `not_acquired`。其他空集合、非確切值／區間觀察、零分母、日期未知、端點同日有多筆等，依操作回明確拒絕。rate 必須有 filter 的明確 inclusive 日期窗口，以窗口日數當 exposure，不能把 first/last observed span 當完整追蹤期間。趨勢斜率保留每筆重複、n、缺口及「值／日」單位；before/after 排除同日未知先後，不能宣稱因果或實際服用。reference 使用每筆原院原範圍；完全未知範圍不能變成正常，crossings 需同一已知範圍／院所且日期無歧義。集合工具拒絕 scalar／interval，不會默默展開它們的引用紀錄重算；alignment 的配對次數與原始 occurrence 次數分開，重複配到同一原件不會製造額外 observation。

每個結果含 `id`、operatorVersion、status/reason、精確 value（numerator／denominator 字串）、unit、exposureDays、sufficiency、原件 occurrence ids 及 dataset/cache/epoch。版本與引用 closure 留裝置；outbound 改成本題 S/R ids。引擎只回傳 registry 副本，修改 input 或 returned object 不可修改既有結果。Wiki memory hook 只重用當前引擎已驗證結果；尚不接受跨題 storage 的任意頁面，持久化、重建與跨版本 lint 留後續階段。

## 呼叫與報表：交給 UI 設計者的資料契約

`createAdvisorExecutor(model, {rounds:3|4,budgetMs:1..5000})` 回傳 runner；輸入 `AdvisorQuestion` 明確綁定 dataset、anchorDate、本機 question、scenario、policy、signal 及 `isCurrent()`。每個 mock model 只接受 builder 產生的 ApprovedPayload，回傳 `{tool_calls:[{id,name,arguments:JSON字串}]}`；文字 content、未知工具、重複 ids、額外參數、同回合引用尚未存在結果或 finish 混其他 calls 都被拒絕。source／profile／session／cache epoch 的有效性由應用整合時的 `isCurrent` 檢查，不可改成永遠 true。

runner 回 `{report, previews}`，`report.schema = healthbank.advisor-report.v1`：

1. `interpretation`：程式實際執行過的 conceptIds／categories／dateRoles／relative fromDay／toDay；不把模型敘述當問題解讀。後續 UI 以本機 catalog／anchor 還原可閱讀文字。
2. `steps`：每個合法 native call 的 callId、tool、固定 label、已驗證 arguments、resultIds、status 及 program `output`；finish 的 output 為 null。UI 由固定模板呈現運算方法，不能執行模型產生的程式或 HTML。
3. `results`：finish 指定的已存在 computed results；不准直接以原 record set 或 group set 稱完成。未完成的中間結果保留在 steps，整份報表標 `complete:false`。
4. `sufficiency`：每個結果的 n／validN／missingDates／missingValues／duplicateDays／calendar gaps／coverage；coverage 不是來源終身完整證明。
5. `refusal`：固定 status／label，或 null；包括 not_acquired、insufficient、unit_mismatch、ambiguous、unsupported、stale、cancelled、budget_exceeded、invalid_call、unsafe_payload、unavailable。原始 provider/mock error text 不顯示。
6. `sources`：本機 recordId→concept／label、原始 institution、date／dateRole、原始 measurement／unit／reference；是**local-only** clickable-original resolver 的輸入，不可拿來組模型請求，點開原件仍依既有同源授權／失效 handle 規則。
7. `layout`、`complete`、`rounds`：固定 enum／程式狀態／實際模型回合；layout 只給 summary/table/series/comparison/timeline 的資訊種類，不指定外觀。

這些欄位是資訊順序與來源契約，不是排版、色彩或元件設計。取消／stale 清空前一主體的 values／steps／sources／previews，晚回應不能重新啟用。deadline／round cap 可留已驗證的本題部分步驟，但標示未完成，不存為 Wiki 完成答案。忽略 abort 的 mock 仍占名額到 settle，不立即開另一個工作造成失控並行。

## 出站、同意與預覽

phase A policy 僅接受 `mode:mock-only`，且成人年齡確認、另行 opt-in、ZDR-only、兩類 Safety Retention false、content logging/training false、明確 ZDR upstream list 全數滿足；未驗證連線不可放行。這只是**本機前置契約**，不能把傳入這些 booleans 說成已核對 OpenRouter 帳號政策。下一階段的 connection verifier 必須核實帳戶／guardrail／endpoint；不存在或只標「ZDR compatible with Safety Retention」時拒絕，不能靠 request `zdr:true` 自我證明。

builder 固定 request provider filters：ZDR、deny data collection、no fallback、require parameters、lowest-latency sort 及合格 upstream allowlist；尚無任何 transport 執行它，也尚未聲稱驗證實際模型 effort／加速欄位。所有源文字由 typed allowlist 重建：院所A/B、relative days、核對目錄、有限單位、精確數值／原院 range、藥類／劑量／頻率／給藥天數。只投影最多32筆 sample並標 sampled，集合統計仍在裝置計算整個已選集合；單輪結果8KiB、整題request128KiB。姓名、生日、識別碼、醫師、備註與未知 source 欄位從未加入 DTO。

自然問題本機用安全詞彙／已核對 concept／數值／relative-day tokens 投影，不是 keyword-to-answer routing；模型仍決定如何組工具。已知秘密移除、未知文字 fail closed，不能把原問題交雲端 scrubber。這是保守的 phase-A 語言輸入界限，後續 UI 需提供改述／確認，不應偷偷改成「只 regex 掃不到就直接傳」。數值 predicate 必須來自問題明確 literal，模型不能自行算 threshold。

每輪 `PayloadPreview` 含實際 canonical body、bytes、recipient/upstreams/model、round 與固定提醒；預覽字串與被驗證的送出字串相同。validator 解碼 JSON／Unicode／URL/full-width 變體、拒絕 forbidden keys／identifier patterns／本機 synthetic/private canaries；同時只接受本 session builder 產生的完整 body，所以未知欄位即使沒有 canary 亦不能外傳。憑證、OAuth callback、加密保存、真正 request preview 確認 UI、固定低 effort／fastest routing capability 驗收，全部留下一階段，不能從本階段 mock pass 宣稱上線。

## 驗證與格式

測試均為 synthetic；涵蓋 exact arithmetic、原院 interval、不相容／缺單位、同日重複、empty／not acquired、before/after、leap day、rate exposure、Wiki version、native schema、malformed／unknown calls、自由文字、injection data、round／deadline／取消／晚回、無 fetch。canary gate 包含30個實際builder出站檢查（0 leaks）、75個encoded/forbidden-field mutation阻擋，以及允許欄位偽裝識別資料的拒絕案例；新真實provider不能繞過同一出口。live OpenRouter red-team 仍需其書面核准，這裡只有 mocks。

2026-12-02 本機驗證：`node ../scripts/build-web.mjs --check`、`npm run lint`、`npm test` 全部通過；完整277項測試中，本階段新增63項，canary gate 的30次實際payload為0洩漏、75次變形與4次允許欄位偽裝全部阻擋。邊界複查另修正空集合中間步驟不能把partial coverage升成complete、單位篩選拒絕必須保留來源、集合／scalar型別隔離與多事件alignment的原件次數。命令均經devhost單worker執行。Windows宿主沒有可用WSL，原本Linux TSC不能執行，故從既有釘選TypeScript來源 `49e69830214c55a8cc361aa3c4e7412d0afd02fe` 以已裝Go 1.27.4建立暫時Windows TSC，僅作嚴格型別檢查，並在完成後清除；這不是釘選Go nightly的正式發行編譯證據。分支的release workflow另以釘選工具鏈執行完整發行gate，實際結論以該提交的Actions run為準；沒有部署或供應商live測試。

本宿主的 apply_patch 會把新文字檔正規化為LF；以同工具建立並提交的 `scripts/format-advisor-sources.mjs` 僅對明列的11個新source/test/script作BOM／CRLF機械格式化，沒有重寫其他工作。`.gitattributes` 對這批路徑以 `-text !eol` 保存原始BOM／CRLF位元組，其他既有路徑不變；不能採checkout換行轉換，因release preflight必須逐位元組等於Git提交，CI曾正確阻擋轉換後不同的source。腳本預設check，需明確`--write`才格式化。後續編輯同批檔案後可重跑；UTF-8解碼採fatal，避免把亂碼帶入提交。
