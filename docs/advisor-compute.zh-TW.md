# 健康問答：計算、連線與 headless 報表契約

Copyright © 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

2026-12-03 phase B 已加入連線、傳輸與儲存的 headless API；尚無新畫面整合、實際帳戶推論或部署。政策依 README_AI 11／24／29／32 及 [隱私文件](privacy.zh-TW.md)。視覺設計由 Claude UI 設計者負責，本文只定資訊契約。下方 phase A 細節保留歷史，與本節衝突以本節為準。

## phase B：交給 UI 的服務介面

入口 `web/src/advisor-service.ts` 的 `createAdvisorService({profile,origin,readSource?})` 綁定單一已驗證 profile。呼叫端只能用 `verifiedCacheProfile(session)` 所得值建立，登出、session／profile變動或卸載必須 `dispose()`，不能重用舊服務。測試可注入 fetcher／passkeys／storage，產品不提供任意API URL或relay。

| API／順序 | UI 行為與回傳 |
| --- | --- |
| `init()`、`getState()`、`subscribe(fn)` | 讀取本機密文／Wiki同意／使用者帳戶聲明；訂閱回副本、取消訂閱有回呼 |
| `consent(adultConfirmed, revision)` | 自行確認18+與本供應商告知；revision須等於匯出的 `ADVISOR_CONSENT_REVISION`。拒絕保留正常頁面；同意本次分頁有效，不作身分證明 |
| `connect()` | 必須由使用者操作直接呼叫，先開背景授權視窗再導向官方PKCE。state與verifier只留原分頁；取消／10分鐘／視窗關閉失效。callback先移除URL code，再以精確origin和window來源回傳，正常App不啟動 |
| `beginAuthorization()`、`acceptCallback(code,state,origin)` | 非視窗UI的低階接線點；必須保留同一服務實例與原分頁，不能先導離後丟失verifier。無credential輸出 |
| `protectKey()`、`unlock()`、`lock()` | 支援PRF預設保護新key；需要裝置操作時可再次點擊。鎖定清掉記憶體key；解鎖先使用者驗證，再向官方GET/key檢查期限／額度。每次新分頁需驗證 |
| `attestAccountSettings(checks)` | 三項全部true才接受；儲存 `kind:user-confirmed`、keyHash、時間。這不是verified account policy |
| `withdrawAccountAttestation()` | 中止題目、撤回聲明；下題在網路推論前回 `privacy_attestation_required` |
| `setSnapshot(lab,snapshot,catalog,version,anchorDate)` | 回本機 `AdvisorSnapshot`：dataset、missingSources、omitted、aliases／labels、sourceLocators、cacheProvenance；呼叫會取消舊題並失效不同版本Wiki |
| `requestSource(source,signal)` | 只接受目前missing且使用者明確選定的一個來源，呼叫既有reader callback；完成後呼叫端重新setSnapshot，不bulk讀、不由模型自動讀 |
| `ask(question,{scenario?,signal?,preview?,progress?})` | 回 `{kind:'report',execution:{report,previews}}` 或 `{kind:'blocked',code,label}`。先檢查key、成人同意、帳戶聲明和snapshot，再查官方合格endpoint並執行工具。progress給逐輪已驗證的 `AdvisorReport` 副本；preview給每輪實際出站資料與abort signal |
| `setWikiConsent(bool)`、`saveWiki()` | Wiki獨立同意且健康快取須啟用；只保存最近完整且有引用答案的程式配方，最多3頁，每頁最多12工具，首版每頁保存一個已選computed result。撤回清除配方 |
| `setModel(id)`、`cancel()` | 模型需namespace/id；每題重新查能力與嚴格endpoint。取消即失效本題epoch，不能讓晚結果寫入 |
| `disconnect()`、`deleteAll()`、`dispose()` | disconnect移除本profile密文並停用key；deleteAll清所有裝置健康快取及衍生內容／聲明／密文；dispose釋放監聽與記憶體。皆不等於遠端撤銷或OS passkey刪除 |

`AdvisorServiceState` 包含connection、vault、hasKey／needsReconnect／canUnlock、adultOptIn／providerConsent／consentRevision／disclosure、model、busy、missingSources、wikiConsent／wikiPages、安全error、revokeURL／revokeText；另有 `accountAttestation`、`needsAccountConfirmation`、`accountChecklist`、`accountConfirmationLabel`。vault枚舉為locked／unlocking／unlocked／unsupported／error。失去key時先顯示解鎖或重新連線，不讓第一題變成不明401。沒有新樣式或元件；資訊與互動可交由Claude設計者呈現。

帳戶檢查清單來自 `advisor-attestation.ts`，每項有固定標籤、官方settingsURL、documentationURL與documentedDefault說明。Input & Output Logging及Inputs/Outputs Use官方預設關閉；Broadcast須明確啟用，但官方未明述新帳戶預設布林值。UI在第一題前顯示三項與「帳戶設定由使用者確認，Healthbank無法查核」，提醒在官方頁切換至key所屬workspace；不能預勾或標成查核成功。同key重連／解鎖沿用時間，新key重新問；可撤回。這是2026-12-03擁有者核准的剩餘風險。官方若新增readable policy／request override，改用它；不向使用者索取management key。[預設](https://openrouter.ai/docs/guides/privacy/data-collection)、[Logging](https://openrouter.ai/docs/guides/features/input-output-logging)、[Broadcast](https://openrouter.ai/docs/guides/features/broadcast)，2026-12-03查閱。

## phase B：實作邊界與預設

| 模組 | 責任 |
| --- | --- |
| `advisor-provider.ts` | S256／state／單次code、官方key交換與限額檢查、固定origin fetch、SSE byte bounds、錯誤映射；不存credential |
| `advisor-vault.ts` | WebAuthn UV-required PRF→HKDF→AES-GCM；每次使用後丟棄衍生key，密文綁origin/profile/credential |
| `advisor-routing.ts` | 官方ZDR清單、strict safety_retention:false、可用tools/schema完整tag、60秒有效能力證明 |
| `advisor-snapshot.ts` | 現有lab/source DTO正規化，保留occurrence重複與日期角色、保守coverage；未知品項／單位省略並計數 |
| `advisor-persistence.ts`、`device-health-cache.ts` | 同一IDB保護範圍內的嚴格schema／CAS lease、最多8個內容槽、每profile 2MiB、單一清除與跨tab失效 |
| `advisor-attestation.ts` | 明確不可驗證的帳戶使用者確認與官方清單；不與endpoint證明混用 |

PKCE預填US$0.01、1-hour、無週期重置；使用者可修改官方表單，所以交換後GET/key再次核對，超出就拒絕並保留官方撤銷連結。沒有已發行key的自動管理API權限，不聲稱disconnect可遠端刪除。PRF不支援退回記憶體；passkey可能同步、驗證可用PIN，不能保證硬體專屬。密文及metadata確實持久保存；明文只在記憶體。這是擁有者明確選擇，偏離[官方PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth)不在瀏覽器持久保存key的字面建議；解鎖後XSS仍有風險。規格來源見[連線設計](plans/ai-provider-connection.zh-TW.md)的W3C／WebKit／Apple／Chromium連結。

預設 `anthropic/claude-haiku-5.5`，`reasoning:{enabled:false,effort:'low'}`（endpoint支援reasoning時）、stream、parallel tool calls、1024 generated-token上限。官方稱其小型快速候選；未付費測得全平台最快。官方標準短context價為每百萬input US$0.10／output US$0.50，實際價格／長context依官方帳務。僅嚴格合格endpoint有priority時送service_tier:priority並接受額外費用，否則standard最低latency；不為加速放寬ZDR。查閱當日合格Haiku tag為google-vertex/global，未提供合格priority候選，仍須逐題重新查核。`zdr:true,data_collection:deny,allow_fallbacks:false,require_parameters:true,sort:latency,only:[exact tags]`全部保留；沒有合格路由回zdr_unavailable。來源：[模型](https://openrouter.ai/anthropic/claude-haiku-5.5)、[reasoning](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens)、[tier](https://openrouter.ai/docs/guides/features/service-tiers)、[ZDR](https://openrouter.ai/docs/guides/features/zdr)，2026-12-03查閱。

輸出仍是原 `AdvisorReport`，僅新增status／日期角色與可選的Wiki `program` metadata，沒有移除舊欄位。sourceLocators／labels／aliases僅供本機來源按鈕與真名日期還原。adapter目前只接受產品builtin lab catalog；藥品原名留本機、模型見藥物D代號；不從quantity猜dose、從處方猜服用或從同日猜同一次採樣。未支援的細項誠實省略，missing不是absent。內容hash連同dataset/cache/epoch使新官方讀取、restore及變更失效；UI須明確傳更新cache generation。

Wiki持久層保存**可重跑配方**而非複製來源或模型段落；讀取時在獨立引擎重算並檢查版本、anchor與資料相等，再複製有引用結果。首版3頁上限、單一結果、不能再次保存含wiki_read的答案；跨題引用新result ids。不自動累積個資文字。單人／全部刪除、refresh及跨tabrevision阻止晚回寫，每次模型request前再次查IDBlease，即使BroadcastChannel不可用亦不放行過期題目。

問題輸入先做本機識別模式與已知私有字串遮蔽，才投影為有限安全詞彙／concept／數值／相對日tokens；無法安全投影則回unsafe_payload，請改述，不能偷偷原文送出。preview含redactedQuestion及真正body。provider只收這個builder的不可偽造payload與綁定本key的使用者聲明，不可另組request。SSE完整native call才可執行，任何模型文字、reasoning或refusal內容均拒絕，不顯示原文錯誤。

每題單一5秒上限含routing、preview等待與模型回合；人為preview尚未另行扣除，因此互動確認太久會安全逾時，UI須清楚告知並重試。最多4回合（含finish）、每輪4獨立call、合計12；同輪相依call拒絕。progress在完整回合驗證執行後觸發，未實作部分JSON先執行。0.5秒操作回饋／2秒首算／5秒完成仍是目標，尚無真實雲端／手機延遲證據，不把mock時間當達標。

測試全部合成：含PKCE重播／篡改限額、SSE碎片／文字／狀態碼、PRF加密／tamper／跨profile／UV／取消、real-shaped snapshot injection、typed/voice question identifiers、帳戶聲明撤回／換key、Wiki重跑與版本失效。無credential OPTIONS對auth/keys及chat/completions均204並允許CORS，僅是preflight證據。實帳PKCE、官方GET/key真實schema、iOS／Android PRF與workspace設定操作、額度／計費、live工具正確率／速度仍待使用者授權測試；不做live red-team。宿主Go測試目前缺正式embedded dist，完整Go／race／vet及正式frontend由release CI驗證，不用假dist繞過。

2026-12-03 暫停紀錄：擁有者要求立即收尾，不再啟動新檢查或CI。已完成strict TypeScript check、零警告lint與完整web測試311／311（phase B新增34項）；30筆問題文字canary、30筆real-shaped mock傳輸canary均0洩漏，另保留phase A的30筆payload、75項變形及4項允許欄位偽裝檢查。gofmt已執行；本機Go suite因缺embedded dist未能開始，release CI／實際IndexedDB瀏覽器gate尚未啟動，提交標WIP保留此驗證待辦。沒有建立帳戶、live completion、browser視窗、伺服器或部署；本次暫時編譯器已清除，既有模型／共用cache保留。

## phase A 歷史紀錄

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
