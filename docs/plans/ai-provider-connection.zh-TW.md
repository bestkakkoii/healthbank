# 使用者自選 AI 供應商：官方授權研究與連線層設計

Copyright © 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

> TASK 8 更新（2026-12-03）：擁有者先接受 issued key 僅留分頁記憶體，後再明確改定預設使用平台 passkey PRF 保護的 vault。PRF→HKDF→不可匯出、僅本次使用的 AES-GCM key；IndexedDB **確實保存 ciphertext 與必要 metadata**，不保存明文、PRF output 或衍生 key。這是擁有者選擇，偏離 OpenRouter PKCE 頁面「不在瀏覽器持久保存」的字面安全建議，不能稱官方背書或零 XSS 風險；解鎖後同源腳本仍可讀用明文。PRF 不支援時只用記憶體與再次官方授權。使用者驗證可為生物辨識或裝置 PIN，不保證某一硬體、永不同步或特定 OS 金鑰儲存實作。依據：[OpenRouter PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth)、[W3C WebAuthn L3 PRF](https://www.w3.org/TR/webauthn-3/#prf-extension)、[Safari 18](https://webkit.org/blog/15865/webkit-features-in-safari-18-0/)、[Apple PRF](https://developer.apple.com/documentation/authenticationservices/asauthorizationpublickeycredentialprfassertioninput-swift.struct.md)、[Chromium PRF](https://groups.google.com/a/chromium.org/g/blink-dev/c/iTNOgLwD2bI)，均於2026-12-03查閱。

PKCE 使用 S256、每次新 verifier／state、10分鐘單次交換；原分頁保留 verifier，授權子分頁返回後先清除 callback query，再以精確 origin／opener／state 對照交換。URL 預填最短 `expiration=1-hour` 與兩位小數最小正值 `limit=0.01` USD；這些只是官方表單預填，程式還須以 `GET /api/v1/key` 核對實際 expiry、無循環重設及支出額度，不符合則拒絕並提供官方撤銷入口。過期 ciphertext 只可用其 credential metadata 重新保護新 key，不可恢復過期連線；重新授權可重用原 passkey。刪除本機密文不會刪除平台 passkey 或遠端 key；官方 `https://openrouter.ai/keys/{sha256(key)}` 可供已登入的擁有者檢查與撤銷。[PKCE參數及key管理](https://openrouter.ai/docs/guides/overview/auth/oauth)、[current key](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-api-key)，2026-12-03查閱。

本次無憑證 OPTIONS 檢查：`/api/v1/chat/completions` 與 `/api/v1/auth/keys` 均回204，`Access-Control-Allow-Origin: *` 且允許POST／Content-Type／Authorization；只證明當下preflight標頭，不證明有credential的手機流程、付款、模型品質或延遲。上游僅用官方 `/api/v1/endpoints/zdr` 清單且 `safety_retention:false` 的明確完整endpoint tag，排除可匹配其他variants的base slug；保留 `zdr:true`、data collection deny、無fallback。[ZDR](https://openrouter.ai/docs/guides/features/zdr)，2026-12-03查閱。

**TASK 8 擁有者核准政策：帳戶設定採使用者聲明，不冒稱程式查核。**Input & Output Logging、Inputs/Outputs Use 與 Broadcast 獨立於上游ZDR，普通 [current-key schema](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-api-key) 沒有可讀的對應政策欄位。官方明載前兩者預設關閉；資料使用開啟提供1%折扣。Broadcast 文件要求開啟 Enable Broadcast 並新增目的地，沒有明述新帳戶的預設布林值；本案不推定已關閉。[資料收集預設](https://openrouter.ai/docs/guides/privacy/data-collection)、[內容記錄](https://openrouter.ai/docs/guides/features/input-output-logging)、[Broadcast](https://openrouter.ai/docs/guides/features/broadcast)，2026-12-03查閱。

連線後第一題前，UI 必須逐項顯示「我已確認關閉」：Input & Output Logging、Inputs/Outputs Use、Broadcast，並標示「帳戶設定由使用者確認，Healthbank 無法查核」。連到官方 [Observability](https://openrouter.ai/settings/observability) 與 [workspace 隱私設定](https://openrouter.ai/workspaces/default/settings)，提醒切換至這把key所屬帳戶／workspace，不能把default頁當成實際workspace已核對。記錄 `kind:user-confirmed`、key的SHA-256、時間與三項確認；相同key重新解鎖不重問，換key必須再確認，撤回立即停止呼叫。這是擁有者接受的剩餘風險，並非以聲明取代強制endpoint篩選，也不保證帳戶設定之後不變。TODO：官方若提供可讀政策或逐請求禁止記錄／使用／Broadcast的override，改採它；追蹤上述三份官方文件。

phase B 實作現況與 headless API 見 [advisor-compute](../advisor-compute.zh-TW.md)。預設 `anthropic/claude-haiku-5.5`，限定嚴格合格tool/schema endpoint、最低合法effort及可用priority，沒有合格endpoint即停用；是官方快速小模型候選，不是付費實測最快的保證。未使用實際帳戶、未完成live推論或部署；下列TASK6研究仍作歷史背景，與本段衝突時以本段為準。

> TASK 7 擁有者定稿（2026-12-02）：首版採 OpenRouter PKCE，僅嚴格 ZDR-only 上游，Safety Retention／content logging／training 均不得放行；成年人 18+ 另同意、browser-direct、不設 VPS relay／auth broker、Google OAuth 延後。院名用每題代號、日期用 relative days，生日／識別碼／醫師／自由備註永不外傳，每 request 有預覽資料及 100% 合成 canary gate。下列研究與原待決選項保留作歷史，以上決定取代其相抵觸建議；phase A 只實作純計算與 mocks，沒有 provider network 或 live red-team。

查閱／設計日期：2026-12-02。所有外部事實只依本次實際取得的供應商官方文件、官方程式庫、條款或 HTTP 回應；本文件各來源連結的存取日期均為 **2026-12-02**，不是文件發布日期。未取得、未登入驗證及推論均另標示。這是設計提案，僅提交本文件，未改產品、README_AI 或隱私文件，未部署，未使用／建立任何使用者憑證。

## 結論與適用邊界

擁有者本次選擇供應商雲端 API，取代 [TASK 4／5 的純裝置模型方案](llm-wiki-advisor.zh-TW.md)；沒有因此允許上傳原始報告、診斷／治療建議、模型算術或模型撰寫使用者文字。模型仍只呼叫通用唯讀工具與 `finish(result_ids, report_kind)`，TypeScript 在瀏覽器計算並用固定臺灣繁體中文標籤呈現，Wiki 仍是可重建、具來源與資料版本的程式結果快取。

帳號登入、API 授權、訂閱額度、付款專案是四件不同的事。不能把「有登入頁／OAuth token」當成可使用訂閱額度的通用模型 API，也不收集供應商密碼、登入 Cookie、消費者 session token 或借用官方 CLI 的 client id。QR code 只是官方授權 URL 的另一個呈現方式，不能創造官方未提供的授權能力。

已確認 NVIDIA 官網產品名稱為 **NVIDIA NIM**，官方 API Catalog 位於 build.nvidia.com；本文將擁有者的「DIM」解讀為 NIM，不把它稱為另一家產品。[NVIDIA NIM 官方入口](https://docs.nvidia.com/nim/)。

初步可行重點：OpenRouter 有面向第三方網站的 PKCE 金鑰授權；Google 有正式 API OAuth，但登入不會自動提供使用者的付費 Cloud 專案；OpenAI 新的 ChatGPT plan usage 有正式公開文件，但本機 OSS 流程要求 loopback callback，手機網站不能直接套用；GitHub Copilot SDK 正式支援使用者 OAuth，卻需要原生／後端 runtime；GitHub Models 已退役。[OpenRouter PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth)、[Google OAuth](https://aistudio.google.com/docs/oauth)、[OpenAI OSS 授權](https://developers.openai.com/siwc/token-sharing-open-source/sign-in.md)、[GitHub OAuth setup](https://docs.github.com/en/copilot/how-tos/copilot-sdk/setup/github-oauth)、[GitHub Models 退役公告](https://docs.github.com/en/github-models)。

**不能以「使用者願意」覆蓋供應商的資料／用途禁令。** NVIDIA Technology Access 條款限制敏感與健康資料；Gemini 免費 API 明說不得提交敏感／個人資訊，因此兩者不能作個人健康資料的免費捷徑。去除姓名不代表健康數值與時間序列已匿名。各供應商沒有公布可比較的全市場端到端最快排行榜，本文的最快預設依官方產品定位、最低合法 effort 與可用加速設候選，未經同題實測不宣稱跨家速度勝負。[NVIDIA 條款](https://developer.nvidia.com/legal/terms)、[Gemini API 條款](https://aistudio.google.com/docs/terms)。

## 授權、訂閱與傳輸矩陣

「未公開」表示本次未找到該用途的官方契約，不等同證明供應商永遠不提供合作方案；未驗證的接法不進產品。browser 欄的「官方有文件」亦不表示已用 Healthbank 正式 origin、有效 credential 驗收 CORS。

| 供應商 | 使用者授權／是否須註冊本應用 | 消費者方案額度與合規判定 | browser／最小替代傳輸 |
| --- | --- | --- | --- |
| OpenAI／ChatGPT | API key；OSS local plan OAuth PKCE 有官方端點，hosted plan usage 須另申請 | 正式 SIWC plan flow 可用其授權額度；手機站不能套用 loopback-only OSS flow；Cookie／Codex token 匯入 **NOT ALLOWED** | 官方 SDK 有危險選項啟用 browser，但 production key 指引要求 server；直連 BYOK 須先釐清此限制，否則經使用者同意的短生命週期 relay／核准 hosted OAuth，不能稱無條件支援。[SIWC](https://developers.openai.com/siwc/token-sharing-open-source.md)、[key 指引](https://developers.openai.com/api/docs/guides/api-keys)、[browser SDK](https://developers.openai.com/api/reference/typescript) |
| Anthropic／Claude | 手機站用 Console API key；Console另有CLI login／WIF／native App Attest，均非通用手機web subscription OAuth | 轉用 Free／Pro／Max／Ultra、Claude Code consumer credential **NOT ALLOWED**；API 帳務另計 | browser需dangerous header；**ZDR／CMEK帳戶禁止CORS，無Console override**。非ZDR明確opt-in仍須驗收；需要ZDR則用合規server transport／適用aggregator。[禁令](https://code.claude.com/docs/en/legal-and-compliance)、[官方authentication／CORS規則](https://platform.claude.com/docs/en/manage-claude/authentication.md) |
| xAI／Grok | Grok Console API key；未公開本案 subscription OAuth／device scopes | X Premium／SuperGrok 網頁登入沒有查得第三方推論授權；私有 token／爬取接法 **NOT ALLOWED（本設計禁用）**，用 API | 未查得普通 browser 直連官方保證；需 origin 驗收／官方確認，否則另同意 stateless relay；健康欄位須 ZDR gate。[consumer／API 分界](https://spacexsi.com/legal/terms-of-service)、[API 安全](https://docs.grok.com/developers/faq/security.md) |
| Google Gemini | 自有 Web OAuth client、consent／verification；或使用者 AI Studio key ＋付費 project | API OAuth 合規，但不承接 Gemini／Antigravity 消費者 quota；Antigravity 私有憑證轉用 **NOT ALLOWED** | Google 正式 browser token model 支援 REST／CORS；API project／scope／Inter­actions endpoint 仍須驗收。token model 不需本機 refresh token；code model 可用 auth broker。[OAuth](https://aistudio.google.com/docs/oauth)、[browser](https://developers.google.com/identity/oauth2/web/guides/use-token-model)、[Antigravity](https://antigravity.google/terms) |
| NVIDIA NIM | Developer 帳號自行 Get API Key；未查得第三方推論 OAuth／device flow | 一般／免費 Catalog 條款不許敏感／personal data；**健康問答停用**，不能用同意取代額外 Product Agreement | CORS 未驗證；目前僅合成試用，不為健康資料加 relay 繞過條款。[quickstart](https://docs.api.nvidia.com/nim/docs/api-quickstart)、[TOU](https://developer.nvidia.com/legal/terms) |
| BigModel.cn | 中國平台 standard API key、可能實名／付款；未查得第三方推論 OAuth | Coding Plan 僅指定工具；Healthbank 用 standard API，BYOK intermediary 條款邊界先確認 | browser／CORS 未公開保證；需官方確認與驗收或另同意 relay；與 Z.AI key 不混用。[API](https://docs.bigmodel.cn/api-reference/模型-api/对话补全)、[條款](https://docs.bigmodel.cn/cn/terms/user-agreement.md) |
| Z.AI | 國際平台 standard API key；未查得第三方推論 OAuth | Coding Plan 非本案授權；standard API另計；health／decision-making用途需核對Additional Terms | terms 不許 key 暴露於 browser／client code；**不開browser BYOK production**。credential與健康用途邊界需官方確認，不能用CORS繞過。[API](https://docs.z.ai/api-reference/introduction.md)、[terms §II與Additional §1](https://docs.z.ai/legal-agreement/terms-of-use.md)、[Coding限制](https://docs.z.ai/devpack/usage-policy.md) |
| GitHub Copilot | 自有 GitHub OAuth App／GitHub App；正式 web OAuth，可用 device flow 的場景另依 app 設定 | **官方允許** SDK 代表各使用者使用 Copilot subscription，受方案、組織與授權控制；不是把 CLI token 拿來打未公開 endpoint | 官方 SDK 需 native／backend runtime，不能只用 SPA fetch；延後獨立有狀態服務審查。[官方 OAuth](https://docs.github.com/en/copilot/how-tos/copilot-sdk/setup/github-oauth)、[setup](https://docs.github.com/en/copilot/how-tos/copilot-sdk/setup) |
| GitHub Models | 已退役，不註冊連線 | **不適用**，2026-07-30 後沒有本案可用 inference API | 無。[官方退役狀態](https://docs.github.com/en/github-models) |
| Microsoft Bing／個人 Copilot | 無本案通用模型 OAuth；M365 Chat API 是另有 license 的 Entra delegated flow | 個人網頁 bot／scraper **NOT ALLOWED**；M365 正式 API 仍不具本案能力 | M365 beta 不支援 production、無 native client tools／最快 model 選擇；不實作 adapter。若需 Microsoft 合規模型 API，另評 Microsoft Foundry 與 Azure 帳務。[個人條款](https://www.microsoft.com/en-us/copilot/termsofuse)、[M365 API](https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/api/ai-services/chat/overview) |
| OpenRouter | 正式 HTTPS callback ＋ PKCE provision 使用者 API key；官方流程未列 app client registration／secret／OAuth scopes | 可用自己 OpenRouter credits；不承接其他 consumer subscription。最容易讓手機使用者以授權連結連線，但多一個 processor | 官方文件直接示範 browser fetch 換 key；以隱私限制鎖定上游／模型並驗收 CORS。[PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth)、[routing](https://openrouter.ai/docs/guides/routing/provider-selection) |

## 最快預設、能力、費用與資料處理

價格為每百萬 input／output tokens，USD，BigModel 另列 CNY；不含稅、購買 credits 手續費、隱藏 reasoning tokens、cache write、長 context 溢價。使用者直接支付其 provider／OpenRouter，Healthbank 不代付、不共用營運者 key。沒有正式接法的服務不虛構模型 id。所有候選仍需相同工具題測試合格後才啟用；「最低 effort」不是可以省略驗證。

| Provider／最快預設候選 | 最低推理與加速設定 | tools／structured output | 費用與資料政策摘要 |
| --- | --- | --- | --- |
| OpenAI `gpt-6-luna` | `reasoning.effort:"none"`、stream；API key 路徑開 `service_tier:"fast"`；另測 `gpt-6.2-sol` low ＋ Ultrafast，沒有官方同題勝負 | native functions、strict schema；Chat Completions 的 Luna function call 限 none | Luna standard $0.10／$0.50，Fast $0.20／$1；API 預設不訓練，abuse 一般最多 30 日；`store:false` 不是 ZDR，核准才有 ZDR。[model](https://developers.openai.com/api/docs/models/gpt-6-luna.md)、[Fast](https://developers.openai.com/api/docs/guides/fast-mode)、[資料](https://developers.openai.com/api/docs/guides/your-data) |
| Anthropic `claude-haiku-5-5` | `thinking:{type:"disabled"}` ＋ `output_config.effort:"low"`、stream；**Haiku 不支援 speed:"fast"**，不能假開 | native tool_use、strict tools／JSON schema | ≤100K prompt $0.10／$0.50；標準商用 API 最多 30 日，政策／法律例外；不預設訓練，ZDR／BAA 另適用。[model](https://platform.claude.com/docs/en/models/haiku-5-5/overview.md)、[thinking](https://platform.claude.com/docs/en/build-with-claude/thinking.md)、[fast 限制](https://platform.claude.com/docs/en/build-with-claude/fast-mode.md)、[retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) |
| xAI `grok-4.3` | `reasoning_effort:"none"`、`service_tier:"priority"`、stream；與較新 `grok-4.7` low 的端到端速度待測 | native functions、JSON schema；stream tool call 目前整個 call 一塊送達 | ≤200K standard $1.25／$2.50，priority 2 倍；預設 30 日不訓練，**個人資料依最新 enterprise terms 要求 ZDR**。[reasoning](https://docs.grok.com/developers/model-capabilities/text/reasoning.md)、[pricing](https://docs.grok.com/developers/pricing.md)、[terms §11](https://spacexsi.com/legal/terms-of-service-enterprise) |
| Google `gemini-3.5-flash-lite` | Interactions `generation_config.thinking_level:"minimal"`、`service_tier:"priority"`、stream、`store:false` | native function_call／function_result、JSON schema | standard $0.30／$2.50，priority **$0.54／$4.50**；僅合適付費 project 可傳本案健康欄位，免費禁止個人資訊；付費不改善模型，仍有安全處理。[model 選擇](https://aistudio.google.com/docs/choosing-a-model)、[priority](https://aistudio.google.com/docs/priority-inference)、[pricing](https://aistudio.google.com/docs/pricing)、[terms](https://aistudio.google.com/docs/terms) |
| NVIDIA `nvidia/nemotron-3.5-lightning-30b-a3b`（僅合成候選） | 官網稱最快 30B-A3B；`reasoning_budget:0` 為 schema 容許的最小受限 budget 候選（推論，需驗收）；stream | 官網標示 functions、structured output，但 hosted reference 未完整列 tools；不等於端點已驗收 | Catalog 有免費 endpoint，非無上限／正式 SLA；敏感及 personal data 禁令，**沒有個人健康 default**。[model](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b)、[API schema](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b/apireference)、[TOU](https://developer.nvidia.com/legal/terms) |
| BigModel `glm-5.3-flashx` | `reasoning_effort:"low"`、`thinking.type:"enabled"`（此型號不能 disabled）、stream／tool_stream；無查得可直接開的 priority 參數 | native function calls；JSON object 已文件化，strict JSON-schema guarantee 未核實 | ¥2／¥7；中國平台政策為未另同意原則不訓練（例外見條款），保存最短必要／法律要求，中國境內營運資料境內保存；不能套用 Z.AI DPA。[model](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-5.3-flash.md)、[價格](https://docs.bigmodel.cn/cn/guide/start/pricing.md)、[隱私](https://docs.bigmodel.cn/cn/terms/privacy-policy.md) |
| Z.AI `glm-5.3-flashx` | 同型號 enabled-only／low／stream，standard API；不使用 Coding Plan endpoint | native function calls；json_object，strict schema 未核實 | $0.37／$1.25；API DPA 規定不保存 input／generated content、即時處理，其他必要資料及法律義務另計；不是消費者聊天政策。[model](https://docs.z.ai/guides/vlm/glm-5.3-flash.md)、[價格](https://docs.z.ai/guides/overview/pricing.md)、[API DPA](https://docs.z.ai/legal-agreement/privacy-policy.md#data-processing-addendum-for-api-services) |
| GitHub Copilot `claude-haiku-5.5`（SDK catalog 可用才選） | 最低可用 reasoning effort，stream；不能把 Anthropic／OpenAI raw API tier 欄位照抄到 SDK；Free auto-only 不能保證指定 model | SDK tools 可用，嚴格 schema／禁用內建工具須 SDK 驗收；非 raw Messages API | token 轉 AI Credits，1 credit=$0.01；Haiku ≤100K $0.10／$0.50；個人帳號須關訓練，GitHub 自身保存與上游 ZDR 分開。[SDK auth](https://docs.github.com/en/copilot/how-tos/copilot-sdk/auth/authenticate)、[價格](https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing)、[資料條款 J](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service) |
| Bing／M365 Copilot、GitHub Models | 不適用，沒有合乎本案的可用最快 model id | M365 不符本案 tools 契約；Models 退役 | 不產生推論費；M365 license 不變成通用 API quota。[M365](https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/api/ai-services/chat/overview)、[Models](https://docs.github.com/en/github-models) |
| OpenRouter：嚴格隱私先測 `anthropic/claude-haiku-5.5` 的合格 ZDR endpoint；無合格節點不啟用 | disabled／low、stream；`provider.sort:"latency"`、`require_parameters:true`、禁未同意 fallback。Flash-Lite minimal／priority 另測但常受 ZDR 篩除 | 依 model ＋ 上游 endpoint，不能只看 aggregator API 相容 | 模型原價；Standard 儲值 5.5%、Business 8%；多一個 processor，嚴格 ZDR-only 設定及例外見下，不為加速退到保留資料節點。[Haiku](https://openrouter.ai/anthropic/claude-haiku-5.5)、[routing](https://openrouter.ai/docs/guides/routing/provider-selection)、[ZDR](https://openrouter.ai/docs/guides/features/zdr)、[費用](https://openrouter.ai/pricing) |

API key 不會去除 provider 的帳號／IP／付款／裝置 metadata；出站白名單只保護 LLM 訊息內容，不代表供應商無法知道付款帳號是誰。精確值、年齡與相對時間序列仍依健康資料看待；上述限制對白名單後的資料一樣適用。

| 能力／帳戶限制補充 | 官方證據與本案處理 |
| --- | --- |
| OpenAI Luna | context 1,050,000／max output 128K；公開 Build tier 5,000 RPM／2M TPM，但不是所有未付費新戶保證。臺灣列支援；本案仍限短題／短 calls，不用大context上傳整份病歷。[model limits](https://developers.openai.com/api/docs/models/gpt-6-luna.md)、[regions](https://developers.openai.com/api/docs/supported-countries.md) |
| Haiku 5.5 | 1M context／128K output；org/workspace RPM／ITPM／OTPM以實際tier與headers為準；臺灣支援。[model](https://platform.claude.com/docs/en/models/haiku-5-5/overview.md)、[limits](https://platform.claude.com/docs/en/api/rate-limits.md)、[regions](https://platform.claude.com/docs/en/api/supported-regions.md) |
| Gemini Flash-Lite 3.5 | 1M input／64K output；project共享RPM／TPM／RPD，新增key不增加quota；臺灣支援，personal health僅合適paid project。[model](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)、[limits](https://aistudio.google.com/docs/rate-limits)、[regions](https://aistudio.google.com/docs/available-regions) |
| GLM FlashX | Z.AI官方model card 1M context／128K output；兩平台actual concurrency／billing／access以各自Console為準，CN與國際不共用policy／quota；Taiwan實帳未驗。[model](https://docs.z.ai/guides/vlm/glm-5.3-flash.md)、[中國錯誤碼](https://docs.bigmodel.cn/cn/faq/api-code.md) |
| 其他 | Grok按team/model RPS／TPM；NIM按endpoint/account；Copilot按plan/org/runtime可用model；OpenRouter付費仍受上游限制，沒有明文完整臺灣eligibility之處維持未確認；Microsoft／退役Models不適用本案。詳見逐家契約，不用任意共同的「60 RPM」假定。 |

## 各家官方接入契約

### OpenAI／ChatGPT

已公開的 Sign in with ChatGPT OSS plan usage 是真正可使用使用者方案額度的授權，不只是 identity login；它不授權讀取 ChatGPT 歷史。新註冊用 `client_id=dynamic_agent_client`，帶穩定 opaque `ext_agent_host_id` 與一致的 `agent_name_hint`；取得 issued client id 後保存並重用，不能拿 bootstrap id 交換 token。官方範圍為 open-source／locally hosted apps；付費或 remotely hosted app 需走 interest form，不因 Healthbank 原始碼 MIT 就自動適用手機網站。[範圍](https://developers.openai.com/siwc/token-sharing-open-source.md)。

正式 endpoints：`https://auth.openai.com/api/accounts/authorize`、`https://auth.openai.com/api/accounts/oauth/token`；PKCE S256、state、OIDC nonce，`resource=https://api.openai.com/v1`；identity scopes `openid profile email`，方案 scopes `offline_access resource.invoke chatgpt.tokens.use.direct`。此 OSS 註冊要求 HTTP loopback `127.0.0.1` callback，只有 port 可變；手機 SPA 沒有該 listener，不能改成我們的 HTTPS callback、反代 loopback 或挪用 Codex client id。一般 website identity flow 並不因此得到 plan scope；hosted plan usage 應先向 OpenAI 申請確認。[精確授權與 callback 規則](https://developers.openai.com/siwc/token-sharing-open-source/sign-in.md)、[website flow](https://developers.openai.com/siwc/website.md)。

方案推論走 `POST https://api.openai.com/v1/responses`，必須 `store:false`、`stream:true`，從 account catalog 選有權限的 model slug；不要呼叫 ChatGPT `backend-api`。此 preview 不接受一般 API 的部分欄位，包括 `max_output_tokens`、`temperature`、HTTP `previous_response_id`；adapter 不能共用一份所有模式都送的參數物件，需以串流 bytes／工具回合／期限在本機設界限。[推論](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference.md)、[preview 限制](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations.md)。

API key 路徑仍是獨立 API 組織／專案與帳務；符合資格的 ChatGPT 訂戶現可自行把 API credit benefit 連到其擁有的 API organization，不能宣稱訂閱永遠完全沒有 API 權益，也不能宣稱 Plus／Pro 有無限 API。[API credit benefit](https://developers.openai.com/api/docs/guides/chatgpt-api-credits)。

一般 API 選用 Luna none ＋ Fast；官方把 Luna 定位為 focused high-volume 的高效率模型，沒有證據保證它一定快過 6.2 Sol Ultrafast。後者最低為 low，Ultrafast 只支援指定模型及帳號，6.2 Sol 的暫定價為 Standard 3 倍至 2027-02-28、其後 6 倍；Luna 未列 Ultrafast。不同 mode 先做 capability discovery，權限不符不偷偷改更貴模型；實際 response tier 才是是否獲加速的證據。[Luna](https://developers.openai.com/api/docs/models/gpt-6-luna.md)、[Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol.md)、[Ultrafast](https://developers.openai.com/api/docs/guides/ultrafast-mode)。

consumer terms 禁止 **“Automatically or programmatically extract data or Output”**；這不抹消新公開 SIWC flow 的授權，但足以排除 web scraping／私有 session proxy。本人 API key 導引從官方 API project/key 管理開始；不申請 Admin key、不要求 service-account 管理權。官方 production 指引要求 key 留在 server，SDK 卻有明確危險選項允許 browser；因此「私人 BYOK 本機使用」需先向官方確認可接受的 production 模式，不能把技術上可發 request 寫成無條件合規。[consumer terms](https://openai.com/policies/terms-of-use/)、[key 身分與生命周期](https://developers.openai.com/api/docs/guides/api-keys)、[SDK browser 風險](https://developers.openai.com/api/reference/typescript)。

API 預設不拿資料訓練；標準 abuse monitoring 最多 30 日，`store:false` 只停用 Responses 應用狀態，不停用上述處理；ZDR／modified monitoring 需核准且受 endpoint 限制。不使用 files／hosted agents／background／整題持久 history；不為加速啟用含健康內容的延長 prompt cache。SIWC plan 的保存／training 不能直接套用 API key 商用條款，核准 hosted 版本時必須另核對 plan contract／data controls，未確認前僅合成測試。[API 資料控制](https://developers.openai.com/api/docs/guides/your-data)。

臺灣在 API 支援地區；實際 RPM／TPM／花費上限依 model、組織與 tier，不保證新帳戶取得高額額度。consumer 帳號最低 13 歲、未滿 18 須監護人，API 另適用商用契約；本案建議先限定成年自行授權者，不把 consumer 年齡直接當 Healthbank 處理未成年健康資料的同意。符合 HIPAA 的 PHI 需依適用服務與 BAA 確認，不以 API「不訓練」代替；本應用僅資料整理、不得自動醫療決策。[臺灣支援](https://developers.openai.com/api/docs/supported-countries.md)、[rate limits](https://developers.openai.com/api/docs/guides/rate-limits)、[年齡與用途](https://openai.com/policies/terms-of-use/)、[資料控制／HIPAA](https://developers.openai.com/api/docs/guides/your-data)。

若日後核准 SIWC：同 token endpoint 用 `grant_type=refresh_token` ＋ issued client id ＋原 refresh token ＋ resource 更新，不能混帳號。登出須從 `https://auth.openai.com/.well-known/openid-configuration` 取 `revocation_endpoint`，form POST refresh token／hint／issued client id，200（含已失效 token）才確認成功，不自造 DELETE endpoint。官方還要求這類 credential 不進 browser storage；本文一般 vault 不能覆蓋該特別限制，hosted 方案需先確認允許的手機 credential 生命周期。[帳號與 sessions](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions.md)。

### Anthropic／Claude／Claude Code

官方直接寫明第三方不得提供 Claude.ai 訂閱登入。短引文：**“does not permit third-party developers to offer Claude.ai login into their own applications”**。因此 Healthbank 接 Claude Free／Pro／Max／Ultra 的 OAuth token、Claude Code token 匯入或把官方 binary 當 raw inference proxy，標為 **NOT ALLOWED**；合規選擇是 Claude Console API key 或供應商支援的雲端平台。官方另允許使用者在未修改 Claude Code binary 的官方登入流程內使用自己的方案；那是完整原生產品運作的例外，不等於授權我們擷取 token 或移植到手機工具迴圈。[官方法律／憑證規則](https://code.claude.com/docs/en/legal-and-compliance)。

API endpoint `POST https://api.anthropic.com/v1/messages`，以 `x-api-key` 及明確版本 header 認證；沒有本次查得可讓普通第三方手機網站用 Claude 訂閱額度的公開 OAuth scopes／註冊流程。不要用 OAuth for MCP 的反向方向（Claude 授權讀第三方工具）冒充第三方可消費 Claude 推論額度。

Console API另有正式non-key方法，不能誤說Anthropic完全沒有：`ant auth login` 為本機CLI取得workspace token，SDK/cURL使用自己的API organization額度；**不是Claude Code訂閱login**，也不把官方CLI client id搬到web。WIF為使用者organization admin註冊IdP／service account／federation rule，`POST https://api.anthropic.com/v1/oauth/token` 用 `urn:ietf:params:oauth:grant-type:jwt-bearer` 交換，常見scope `workspace:developer`；這是企業工作負載trust設定，非一般使用者一鍵OAuth。App Attest需註冊真正iOS/macOS原生app，不適用Safari頁面。這些可作未來企業／native方案，不作首版手機網站接法。[Console authentication](https://platform.claude.com/docs/en/manage-claude/authentication.md)、[WIF端點與scope](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation.md)。

最快候選為官方標示 Fastest 的 Haiku 5.5：disabled thinking ＋ low effort；維持 native `tool_use`，工具 schema 用 `strict:true`，以 `tool_result` 回傳程式結果。所謂 fast mode 目前只支援列出的較大型號，不適用 Haiku；使用 stream、短固定 schema 與有限回合，不能為「有加速就開」傳入不支援的欄位。[model](https://platform.claude.com/docs/en/models/haiku-5-5/overview.md)、[effort](https://platform.claude.com/docs/en/build-with-claude/effort.md)、[strict outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs.md)、[fast](https://platform.claude.com/docs/en/build-with-claude/fast-mode.md)。

Priority Tier也不是Haiku加速開關：現已列legacy、不再接受新capacity commitment，既有合約亦**不支援Haiku 5.5**。保留stream／最低effort，不因別家參數名字相同就傳priority；若日後provider推出新服務，重驗model與費率再開。[service tiers](https://platform.claude.com/docs/en/api/service-tiers.md)、[Haiku migration](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide.md)。

金鑰導引為 Claude Console 的 API keys／billing，建立此裝置用途專用 key，而非 Claude.ai account settings；付費人是使用者的 Console organization。官方 TypeScript SDK browser 預設關閉、可用 `dangerouslyAllowBrowser:true` 明確承擔 key 風險；這是技術支援證據，不是已測我們 origin 的保證。若驗收不通、無法妥善保護本人 credential，才提供另行同意的有限 relay，兩條路都不共用營運者 key。[官方 SDK](https://github.com/anthropics/anthropic-sdk-typescript)、[商用條款](https://www.anthropic.com/legal/commercial-terms)。

更具體的官方browser契約：直連必帶 `anthropic-dangerous-direct-browser-access:true`，**ZDR或CMEK organization/workspace會拒絕Origin請求，即使加header也回401，且沒有Console override**。因此不做「ZDR開了就照樣browser直連」；需要這些保護的使用者只能選官方允許的server API transport／合適aggregator，或暫不使用。server建立新request不轉送browser Origin是官方說明的server流程，不是更改Origin偽裝browser；仍須明示VPS會接觸payload並得同意。[CORS限制](https://platform.claude.com/docs/en/manage-claude/authentication.md#browser-based-applications)。

商用 API 不預設訓練；標準 input／output 30 日內刪除，但違反政策、法律、feedback、Files／另約有不同保存。ZDR 需適用契約；Haiku 並非 Fable／Mythos 的特殊 Covered Models，仍須依實際帳戶核對。尤其**不能把病患資料塞進工具 schema 的 enum／const／pattern**：schema 會快取，PHI 不應進其中；所有 schema 都必須是固定公開結構，病人值只可經出站白名單進 messages。BAA 與可涵蓋的 API 功能須另確認。[標準保存](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data)、[API retention／HIPAA 規則](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention.md)。

臺灣有官方 API 支援；RPM／input TPM／output TPM 依 organization／workspace tier 與模型，低 effort 不等於免計費或免限速；429 讀取 retry-after，不在 5 秒互動期限內長等待。個人 Claude 產品限成年使用，但 API 接入以商用契約／部署者權限為準；本案仍建議成年 opt-in。[地區](https://platform.claude.com/docs/en/api/supported-regions.md)、[limits](https://platform.claude.com/docs/en/api/rate-limits.md)、[consumer 年齡](https://www.anthropic.com/legal/consumer-terms)、[commercial terms](https://www.anthropic.com/legal/commercial-terms)。

### xAI／Grok

官方 docs.x.ai 現轉向 docs.grok.com，法律頁 x.ai 轉向 SpaceXSI 官方站；不是第三方代理來源。Console 可使用 X／其他身分登入，但那是登入其 API 平台，不是把 X Premium／SuperGrok 額度授權給本網站。未找到供該用途的 OAuth authorize／token／device endpoints 或 scopes，因此不捏造；合規路徑是本人 Grok Console standard API key，Bearer 送至 `https://api.x.ai/v1/responses` 或 `/chat/completions`。consumer terms 明確把 **“including SpaceXSI APIs and PromptIDE”** 交由 Enterprise Terms；不借 X consumer token 呼叫未公開介面。[consumer terms](https://spacexsi.com/legal/terms-of-service)、[帳號 FAQ](https://docs.grok.com/developers/faq/accounts.md)。

選 `grok-4.3` none ＋ priority 作無思考候選；較新 4.7 只能 low 以上，傳 none 會出錯。priority 2 倍費率，response 的 `service_tier` 才確認是否按 priority 處理；不以模型版本新舊推定最快。native functions 可用、JSON schema 可用，但串流 tool call 目前整個 call 一次到齊，不承諾 partial arguments 就能先算。[reasoning](https://docs.grok.com/developers/model-capabilities/text/reasoning.md)、[priority](https://docs.grok.com/developers/advanced-api-usage/priority-processing.md)、[functions](https://docs.grok.com/developers/tools/function-calling.md)、[JSON schema](https://docs.grok.com/developers/model-capabilities/text/structured-outputs.md)。

最新 Enterprise Terms §11 不只說 API 預設不訓練：還要求 Personal Data 只能經 ZDR-enabled API，HIPAA PHI 需先簽 BAA **並** 用 ZDR。即使只送本案白名單，也不能自行認定不屬 personal data；本案強制帳戶 ZDR、檢查官方 `x-zero-data-retention` 回應，無法確認就停用健康問答。一般 30 日 API 保存不能充當此要求；team admin 可在有提供的帳戶設定 ZDR，stateful Responses／files／batch 受限制，history 留裝置。[enterprise terms](https://spacexsi.com/legal/terms-of-service-enterprise)、[ZDR 與安全](https://docs.grok.com/developers/faq/security.md)。

API 使用者需 18 歲；官方 rate limits 現為 per-model RPS／TPM，4.3 Tier 0 公開表為 37 RPS／10M TPM，但實際 team Console 可更個別化，不能把全表最高值當新帳戶權利。未查得足以保證臺灣每個 API 帳號付款／模型權限的完整官方國別契約，列為帳戶驗收待確認，不由 Grok app 可下載推定 API 可用。也未查得本用途 browser CORS 承諾，API 相容 OpenAI 不能當 CORS 證據。[API 年齡 FAQ](https://spacexsi.com/legal/faq-enterprise)、[limits](https://docs.grok.com/developers/rate-limits)、[security](https://docs.grok.com/developers/faq/security.md)。

### Google Gemini／AI Studio／Antigravity

Gemini API 有 OAuth，官方 quickstart 使用 Google Cloud project、啟用 Generative Language API、OAuth consent 與 project quota；以 `Authorization: Bearer` 並指定 `x-goog-user-project` 示範呼叫。這不是「用 Google 登入後直接扣 Gemini／Antigravity 個人訂閱」。外部正式網站需自己的 Web OAuth client、核准 redirect／JavaScript origins，所需 scopes 依 API 及 Google verification 規則審核，不能叫使用者略過未驗證應用警告作正式上線流程。[Gemini OAuth quickstart](https://aistudio.google.com/docs/oauth)、[Google OAuth 2.0](https://developers.google.com/identity/protocols/oauth2)。

Antigravity 條款明確禁止在官方 runtime 外直接使用其 OAuth entitlements／credentials，亦禁止把 harness 改作外部 raw-model proxy。短引文：**“outside the official Antigravity runtime”**。因此匯入 Antigravity token 或模擬其私有 endpoint 標為 **NOT ALLOWED**；官方允許未修改 harness 經支援介面被包裝／呼叫，不是一般 Gemini API 的替代授權，亦有不同的 Interactions 保存／改善服務政策。[Antigravity 條款 §6](https://antigravity.google/terms)。

Gemini 免費／未付款服務的原文：**“Do not submit sensitive, confidential, or personal information to the Unpaid Services.”**；且 API 必須年滿 18 歲、不得針對或可能被未滿 18 歲者使用，禁止臨床實務／醫療建議／需醫療器材核准的用途。健康資料整理需限定非臨床、非建議，付費 Cloud project 的資料政策亦需個別同意，不能只勾「我已去識別」後照用免費 API。[Gemini 條款](https://aistudio.google.com/docs/terms)。

正式 OAuth authorize 為 `https://accounts.google.com/o/oauth2/v2/auth`，token `https://oauth2.googleapis.com/token`，revoke `https://oauth2.googleapis.com/revoke`。Gemini 官方 quickstart 的 scopes 有 `https://www.googleapis.com/auth/cloud-platform` 及 retriever scope；本案不做語意 retriever，不為照抄 quickstart 加 `generative-language.retriever`。先以官方示範可涵蓋 API 的 cloud-platform 評估最小可行 scope；這個 scope 很廣，需 verification、清楚告知並再核對更窄的 Gemini inference scope，不能自行發明名稱。使用者仍需可授權、可計費的 project；不可把登入 Healthbank 的 Google identity 當 API permission。[OAuth quickstart](https://aistudio.google.com/docs/oauth)、[web server endpoints](https://developers.google.com/identity/protocols/oauth2/web-server)。

手機推薦順序：正式 GIS browser token model（自己的 client id、已登記 origins、user gesture、取得短期 access token）優先於把 refresh token 放後端；token 過期讓使用者再次授權，沒有 offline refresh。這是 Google 官方建議的 browser 模式，並非宣稱 PKCE code flow。它需官方 GIS script，與現行 README_AI 11 無外部 script 的原則衝突；若採用，須先核准精確限定的 OAuth script/CSP 例外；不接受例外則改 standard web code flow＋auth broker 或 key 導引。code flow 的 client secret 不進 SPA。limited-input-device OAuth 是 TV／受限輸入裝置用途，不拿它替普通手機瀏覽器自創 QR 捷徑。[token model、CORS 與 revoke](https://developers.google.com/identity/oauth2/web/guides/use-token-model)、[code model](https://developers.google.com/identity/oauth2/web/guides/use-code-model)、[device flow 限制](https://developers.google.com/identity/protocols/oauth2/limited-input-device)。

若用 key，導引 AI Studio → API keys → 本人 project → billing → restricted／authorization key；2026-05-28 起新 key 預設與 service account 綁定，官方正拒絕 unrestricted standard keys，不能用過時教學叫使用者解除所有限制。API key 不需 Healthbank 註冊 OAuth app，但仍須符合 API terms／region／付款。[官方 key 流程](https://aistudio.google.com/docs/api-key)。

新 adapter 用 `POST https://generativelanguage.googleapis.com/v1beta/interactions`，Flash-Lite 3.5 minimal ＋ priority ＋ `stream:true, store:false`，工具為原生 function_call／function_result；priority 是 Interactions 支援的欄位，不亂加到舊 generateContent JSON。舊 `…/v1beta/models/{model}:streamGenerateContent?alt=sse` 仍支援，但若無同等加速契約就不能聲稱已開 priority。關 server state 後不使用 previous_interaction_id／background；完整必要 history 在裝置保留，固定 schema 不帶健康值。[Interactions](https://aistudio.google.com/docs/interactions-overview)、[priority](https://aistudio.google.com/docs/priority-inference)、[functions](https://aistudio.google.com/docs/function-calling)、[model](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)。

付費 Interactions 預設保存 55 日，`store:false` 才不存該 interaction；這不取代條款的安全／法律處理。付費 API 不將 prompt／response 用於模型改善，免費版政策不同；不啟用自願資料分享／log datasets。臺灣在官方 API 區域清單；limits 以 project 而非每 key 分配、依 tier／模型，權限與 billing 問題不得用免費端點自動重試。沒有查得本案自助付費 API 可一鍵承諾全面 ZDR／臺灣資料 residency，若 owner 要求此等級需另評正式契約／Google Cloud 方案。[storage](https://aistudio.google.com/docs/interactions-overview#data-storage-retention)、[terms](https://aistudio.google.com/docs/terms)、[regions](https://aistudio.google.com/docs/available-regions)、[limits](https://aistudio.google.com/docs/rate-limits)。

### NVIDIA NIM

官方 API Catalog 的使用流程為 NVIDIA Developer 帳號登入後 Generate/Get API Key，`POST https://integrate.api.nvidia.com/v1/chat/completions`，Bearer key；帳號的 email／登入／官方網頁 QR 不是已公開可供本網站取得其推論 quota 的第三方 OAuth。未查得該用途公開 endpoints／scopes，不自行拼接 NVIDIA 內部登入接口。[API Catalog quickstart](https://docs.api.nvidia.com/nim/docs/api-quickstart)。

目前官方 Technology Access TOU §6 限制使用者內容 **“does not include any controlled or sensitive data”**，並列 PHI、personal data；另有 Product Agreement 才可能有不同權利。本設計把免費／一般 API Catalog 接入設為**個人健康問答不可用**，僅可選擇合成測試；取得額外適用合約後另審查。自架 NIM 或 partner endpoint 的合約／資料處理不同，不能套用免費 NVIDIA hosted endpoint 的可用性／費用／資料承諾。[NVIDIA 條款](https://developer.nvidia.com/legal/terms)。

目前官網有 Lightning 30B-A3B 與較小 Bolt E4B；前者在自己的型號級距標示最快、支援 agentic functions／structured output，但沒有跨全 Catalog 同題速度排行榜。Lightning reference 的 `reasoning_budget` 範圍 -1…32768，-1 表示**取消 budget 限制**；0 是最小非負受限值的合成驗收候選，不能把 -1 誤當最快。範例只有 enable_thinking:true，沒有足以確認 hosted endpoint 支援 false 的明確契約；也沒有給足 tool schema 的完整 HTTP 例子，故這部分列為能力未驗證，不勉強保證可接。[Lightning](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b)、[API reference](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b/apireference)、[Bolt](https://build.nvidia.com/nvidia/nemotron-3.5-bolt-e4b)。

Catalog 免費額度、併發、地區及排隊依帳戶／endpoint，不宣稱無限／固定 1000 credits。成人／合法簽約能力與出口限制仍適用，臺灣個人帳號可付款及配額未用實帳驗收。Technology Access 條款不是醫療資料 BAA／ZDR 承諾，也不保證符合 HIPAA；未取得對應 Product Agreement 前，本案白名單中的用藥／檢驗值仍當健康個資，不因刪姓名而解禁。正式 alternatives 是合適 partner API 或獨立自架 NIM 的新合約與維運評估，不能讓 1.9 GB VPS 執行模型。[官方條款 §6／14](https://developer.nvidia.com/legal/terms)、[API quickstart](https://docs.api.nvidia.com/nim/docs/api-quickstart)。

### GLM：BigModel 中國平台與 Z.AI 國際平台

兩平台須分開 provider id、API origin、credential vault、幣別、帳單與政策；不以模型同名推定 key 或 quota 可互用。官方文件入口現在分別為 docs.bigmodel.cn 與 docs.z.ai；open.bigmodel.cn 是平台登入／操作入口，不是本文虛構的新模型服務。[BigModel 官方介紹](https://docs.bigmodel.cn/cn/guide/start/introduction)、[Z.AI HTTP API](https://docs.z.ai/guides/develop/http/introduction.md)。

Z.AI Coding Plan 條款限制僅訂閱本人、僅官方支援的 tools/products；短引文：**“Use in unsupported tools may result in restricted benefits.”**。Healthbank 不在這項授權的已核對支援範圍，不能把 coding subscription key 換 endpoint 來支付一般健康問答；用 standard model API key 按量付費。BigModel 的 coding plan 亦須按其自己的使用規則，不拿 Z.AI 英文條款代替中國平台合約。[Z.AI 使用規則](https://docs.z.ai/devpack/usage-policy.md)。

standard endpoints 分別 `POST https://open.bigmodel.cn/api/paas/v4/chat/completions` 與 `POST https://api.z.ai/api/paas/v4/chat/completions`，HTTP Bearer key；不要用 `/coding/…` 或 Coding Plan key。中國平台帳戶／key 可從官方控制台導引，國際平台 key 頁 `https://z.ai/manage-apikey/apikey-list`；都不需 Healthbank OAuth client registration，因本次未查得這項 OAuth 產品。BigModel coding 規則原文 **「仅限指定工具使用」**，不能以相容 OpenAI 格式當成 Healthbank 已獲 subscription 支援。[中國 API](https://docs.bigmodel.cn/api-reference/模型-api/对话补全)、[國際 API](https://docs.z.ai/api-reference/introduction.md)、[中國 coding 規則](https://docs.bigmodel.cn/cn/coding-plan/usage-notes.md)。

最快候選均為 `glm-5.3-flashx`；官方約 200 tokens/s 是其服務描述，不是本應用臺灣手機測量。此型號只允許 thinking enabled，`reasoning_effort:"low"` 為最低 effort；不送 disabled、不只因較便宜選標準 flash。使用 stream／tool_stream，functions 的 `tool_choice:auto` 已文件化，不能假設支援 required 或 strict:true。JSON object 能力不是 JSON schema 的語意保證；每個參數仍由程式 reject invalid／unknown，沒有 native finish tool 就判失敗，不從自由文字抽取猜測答案。[中國模型](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-5.3-flash.md)、[參數](https://docs.bigmodel.cn/cn/guide/start/concept-param.md)、[Z.AI functions](https://docs.z.ai/guides/capabilities/function-calling.md)、[JSON](https://docs.z.ai/guides/capabilities/struct-output.md)。

Z.AI 網頁 consumer privacy policy 一開始便排除 API；同頁末 API DPA 才適用，規定只按客戶指示提供／支援服務、input／generated content 即時處理且不保存，其他 metadata／法律義務不同；§3 說一般在新加坡處理，仍容許合法跨境，不等於每題絕對只在該國。DPA 不是可跨平台沿用的「GLM 都 ZDR」。terms 限制高風險自動決策與取代專業醫療，並對美國範圍的 HIPAA PHI 提交有限制；需依真正資料流確認，不聲稱臺灣所有健康欄位一律等同 HIPAA PHI。[Z.AI API DPA](https://docs.z.ai/legal-agreement/privacy-policy.md#data-processing-addendum-for-api-services)、[terms](https://docs.z.ai/legal-agreement/terms-of-use.md)。

API Additional Terms §1(f)(iii)–(iv) 比一般「不取代專業」更廣，禁止需要資格的healthcare等服務以及decision-making用途；§3(b)又確認不經明確同意不作改善／開發。本案定位為本人資料整理、計算方法由模型選而非醫療決策，是否落在其可用範圍仍需官方書面確認，不能單憑DPA好看就放行；在此與browser credential問題解決前，Z.AI **production health停用**。[API附加條款](https://docs.z.ai/legal-agreement/terms-of-use.md#additional-terms-for-api-services)。

BigModel 2026-11-27 privacy policy 說未另同意原則不作模型訓練／優化，但有法定與服務必要例外；依必要時間／法定義務保存，沒有查得固定 TTL 或自助 ZDR。其中國境內營運收集／產生資料境內保存，不推論任何全球 endpoint 均同一 residency。terms 禁止 key／account 中介轉售等，同時明列合法整合進自己產品供終端使用的例外；本案 browser BYOK／可能 relay 邊界宜先書面確認，不一概說 API app 被禁止。[中國 privacy](https://docs.bigmodel.cn/cn/terms/privacy-policy.md)、[中國 user agreement](https://docs.bigmodel.cn/cn/terms/user-agreement.md)。

BigModel real-name 文件列有臺灣居民來往大陸通行證／居住證等選項，但這不是普通臺灣手機號／身分證可無障礙開通的證據；Z.AI 亦未查得完整明文臺灣 API availability 清單。將 signup／付款／敏感資料同意／concurrency 限額／年齡列帳戶驗收；兩平台都有當地民事能力／監護要求，不以聊天 Google login 代替 API 合約。先限定成人，無 region 證據時不主張保證可用。兩平台都未查得 browser-origin CORS 承諾；**Z.AI terms §II 更明確禁止將 key 暴露在 browser／其他 client-side code**，因此本案不開 browser BYOK production，server-side path 與 device-only credential 要求先取得官方可接受方式。relay 不能繞過憑證、實名、用途或資料限制。[中國認證與同意](https://docs.bigmodel.cn/cn/terms/privacy-policy.md)、[Z.AI terms](https://docs.z.ai/legal-agreement/terms-of-use.md)、[中國錯誤／限流](https://docs.bigmodel.cn/cn/faq/api-code.md)。

### GitHub Copilot／GitHub Models

GitHub Models 官方已明示 **2026-07-30 完全退役**，playground、catalog、inference API、BYOK 均不可用；因此不再設計 `models.github.ai` 的登入或最快模型，亦不沿用舊的 `models:read` 導引。它與 Copilot 是兩項服務。[退役狀態](https://docs.github.com/en/github-models)。

GitHub Copilot SDK 則正式允許第三方 OAuth app 代表各使用者使用其 Copilot subscription，官方例子明列 web／SaaS／多使用者；不能一概說 Copilot 訂閱不能第三方用。註冊自己的 GitHub OAuth App 或 GitHub App，使用自己的 client id／secret，勿借官方 CLI id；有組織 SSO／policy 時仍受限制。[SDK OAuth](https://docs.github.com/en/copilot/how-tos/copilot-sdk/setup/github-oauth)、[SDK authentication](https://docs.github.com/en/copilot/how-tos/copilot-sdk/auth/authenticate)。

但是官方 SDK 的 backend／bundled CLI／native runtime 不是可直接放進手機 SPA 的 fetch library；它提供每 session state，不是單純 stateless HTTP pass-through。若放 VPS，問題／工具結果與 OAuth access token 都要經該 runtime，不符合「盡量不經 VPS」優先級；1.9 GB 主機也不能先假設可承載大量常駐使用者 runtime。本設計延後，只有額外核准暫時處理架構、禁用檔案／shell／網路內建工具、session 完整清除及容量實測後才採用。[官方 setup 與 backend 模式](https://docs.github.com/en/copilot/how-tos/copilot-sdk/setup)。

官方 OAuth endpoints：`https://github.com/login/oauth/authorize`、`https://github.com/login/oauth/access_token`；PKCE S256；device flow 為 `POST https://github.com/login/device/code`，使用回應的 verification_uri／user_code、同 token endpoint ＋ device-code grant 輪詢。需自有註冊 app，device flow 須啟用；手機 browser 優先正常 web redirect，不能顯示要使用者自己安裝 CLI。OAuth code exchange 的 client secret 留 auth broker；原始 token 不寫庫。[GitHub flow 與 PKCE](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)。

**權限不能亂寫：**SDK web recipe 沒有列完可直接照抄的最小 OAuth scopes，因此記為上線前需用自有 app 驗證／官方確認；不憑空宣稱 `read:user`／`repo` 已足夠，亦不索取 repo／mail 資料。fine-grained PAT 的 account permission `copilot_requests=write` 是官方用於 Copilot requests 的路徑，與 `copilot_messages=read` 不同；organization installation token 的 `organization_copilot_requests:read` 又是組織計費／policy 的另一接法，不能互換。SDK 支援 gho_／ghu_／fine-grained PAT，classic ghp_ 不作新設計。[官方 PAT permissions](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)、[組織 token](https://docs.github.com/en/copilot/how-tos/copilot-sdk/auth/server-to-server-tokens)、[SDK token lifecycle](https://docs.github.com/en/copilot/how-tos/copilot-sdk/setup/github-oauth)。

若之後採用 SDK，以 account model catalog 選 `claude-haiku-5.5`（GitHub slug，與 Anthropic `claude-haiku-5-5` 不同），最低被 runtime 支援的 effort；Free／Student 的 auto 選模不能滿足「一定指定最快」時明示限制。不要把 GPT-5.4 nano utility-only 模型當任意工具 planner；速度與 features 需以 SDK capability 實測。token 以 AI credits 計費、個人與組織方案分配不同，超量依 budget 可能付費，不沿用過時「每題固定 premium request」估價。[supported models](https://docs.github.com/en/copilot/reference/ai-models/supported-models)、[CLI model ids](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference)、[pricing](https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing)。

GitHub terms J.3 允許個人帳號資料用於訓練，除非 **“you opt out through your account settings”**；本案須要求先 opt out 並核對，不能只讀上游 ZDR 就說 GitHub 不保存／不訓練。Business／Enterprise 依其 customer agreement，另有上游 hosting／filtering；Haiku 的上游 ZDR 不等於 GitHub 本身 TTL。未查得可用於任意本案 session 的統一 GitHub-side 保留天數與醫療處理資格，須獨立確認；不把 coding 方案當醫療服務 BAA。[適用產品條款](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features)、[terms J](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)、[model hosting](https://docs.github.com/en/copilot/reference/ai-models/model-hosting)。

一般 GitHub 年齡最低 13 並依當地法，另受出口／制裁限制；本次未取得保證本案臺灣每種subscription／SDK模型可用的完整契約，仍須驗證個人 subscription／組織 allowlist／SDK 權限，不能把官方網站可登入當所有模型可用。此版本不建 Copilot backend，因此不宣稱完成實帳／地區／rate／memory 驗收；遇 provider/plan throttle 依 SDK error／retry-after，不能自動透支或共用多人 token。[帳號／出口條款](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)、[SDK auth](https://docs.github.com/en/copilot/how-tos/copilot-sdk/auth/authenticate)。

### Microsoft Bing／Copilot

Microsoft 個人 Copilot／Bing 網頁登入不是通用模型 tool-calling API。官方的 Microsoft 365 Copilot Chat API 是另一項正式產品：需 work/school account 與 Copilot add-on license，personal Microsoft account 不支援；目前 beta，官方說不支援 production 使用。其只回文字、預設 enterprise/web grounding，未提供本案要求的 native client-tool 呼叫與可選最快模型／effort，因此不作健康問答 adapter。不能改抓網頁 Cookie／私人 websocket 來達成。[API overview 與限制](https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/api/ai-services/chat/overview)、[chat 方法與權限](https://learn.microsoft.com/microsoft-365/copilot/extensibility/api/ai-services/chat/copilotconversation-chat)。

個人條款短引文：**“Don’t use tools or computer programs (like bots or scrapers) to access Copilot.”**。因此用 Bing／Copilot browser cookies、scraping、模擬 consumer 私有協定，標為 **NOT ALLOWED**；不是「使用者自己的 Plus 帳戶」就合規。[Microsoft consumer terms](https://www.microsoft.com/en-us/copilot/termsofuse)。

M365 正式 API 的 OAuth 經自有 Entra app registration，work/school tenant 的 `https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize`、`…/token`，支援的 client 類型按 Microsoft OAuth 文件用 PKCE；device flow 是 `…/devicecode`（仍不改變產品權限）。chat 是 `POST https://graph.microsoft.com/beta/copilot/conversations/{conversationId}/chat`，另有 chatOverStream。官方目前要求**全部** delegated scopes：`Sites.Read.All Mail.Read People.Read.All OnlineMeetingTranscript.Read.All Chat.Read ChannelMessage.Read.All ExternalItem.Read.All`；personal account、app-only 都不支援，很多權限還需管理員同意。這些權限與健保個人資料運算無關，不為滿足「登入方便」而索取 mailbox／site access。[chat 方法](https://learn.microsoft.com/microsoft-365/copilot/extensibility/api/ai-services/chat/copilotconversation-chat)、[Entra OAuth code／PKCE](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow)、[device code](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-device-code)。

此 Chat API 除既有 Copilot license 外，官方目前說不另收 API 費，但不是最快模型可選的通用推論 API；預設 enterprise data/web grounding 也會擴大本案不需的資料面。不選它就沒有本案 model／effort／rate 的可比較值。consumer 與 M365 enterprise 的 training／retention 不混用，tenant compliance／保存可不同，不能以個人 Copilot privacy 代替 enterprise 服務契約。若改 Microsoft Foundry，另列其 project／部署模型／Entra 或 key／帳單／資料條款，不挪用 Bing consumer quota。[overview](https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/api/ai-services/chat/overview)、[API terms](https://learn.microsoft.com/en-us/legal/m365-copilot-apis/terms-of-use)。

資料查核亦須分版本：2026-08-18 後新版個人 Copilot activity-history 文件說 prompts／responses／files 不用於 foundation-model training，舊版頁面的 opt-out／18 個月不能直接當新版統一契約；新版仍保存可管理的 chat history，未在該頁取得一個通用固定 TTL 或 ZDR 開關。個人最低 13 歲並依地區提高；這些條件都不授權第三方 bot，臺灣 consumer可使用也不等於有本案API。M365 enterprise 不拿 Graph/prompts/responses訓練foundation models、會保存interaction，Purview／tenant retention控制，非臺灣資料必留臺灣；醫療／BAA資格需按適用service契約，這份beta API不作健康接入。[新版個人資料政策](https://support.microsoft.com/en-us/privacy/microsoft-copilot/activity-history)、[新版年齡](https://support.microsoft.com/en-us/privacy/microsoft-copilot/young-people)、[enterprise data／retention](https://learn.microsoft.com/en-us/copilot/plan/microsoft-365-copilot-privacy)。

### OpenRouter：官方 PKCE 的替代入口

這是使用者自己的 OpenRouter credits，**不是搬用 ChatGPT／Claude／Grok 消費者訂閱**，中間多一個資料處理對象；不能顯示成與直連供應商相同的隱私邊界。官方 flow 為 `https://openrouter.ai/auth?callback_url=…&code_challenge=…&code_challenge_method=S256&state=…`，回傳一次性 code 後由 verifier 交換使用者控制的 API key；網站 HTTPS callback 可用。無需把供應商密碼交給 Healthbank。[官方 PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth)。

`POST https://openrouter.ai/api/v1/auth/keys` 的 JSON 是 `{code, code_verifier, code_challenge_method:"S256"}`，回傳 `key`；它不是帶 OAuth access／refresh token 的一般四方 OAuth，也沒有應杜撰的 scope。官方公開範例無 app client id／secret／事前審批步驟，故不預設須註冊，但商用與上游條款仍適用。加 `key_label`、USD `limit` 與短 `expiration`，不要用默認無上限／不過期；過期重新走官方授權，不作不存在的 refresh grant。callback code 單次短效，state／verifier 綁同一頁面流程。[完整 PKCE 契約](https://openrouter.ai/docs/guides/overview/auth/oauth)。

連線後 `POST https://openrouter.ai/api/v1/chat/completions`，依 model／endpoint 合法傳最低 reasoning、stream、可用 priority／fast；不把 `openrouter/auto` 當 fastest default。固定少量已測模型，`provider.sort:"latency"` 選低 TTFT，`require_parameters:true`，關閉未同意 fallback／限制明確 provider allowlist。latency 與 throughput 排序不同；preferred latency 門檻只是降優先，不保證 2 秒內或硬剔除慢節點。官方 catalog 的當日 TTFT／tokens/s 是滾動觀測，不能列作本案實測。[routing](https://openrouter.ai/docs/guides/routing/provider-selection)、[Gemini catalog](https://openrouter.ai/google/gemini-3.5-flash-lite)、[Haiku catalog](https://openrouter.ai/anthropic/claude-haiku-5.5)、[Luna catalog](https://openrouter.ai/openai/gpt-6-luna)。

**`zdr:true` 本身不夠嚴格。**官方最新設定預設可容許 Safety Retention endpoints；Google 與其他模型要各自選 **ZDR only**，或適用 guardrail `allow_safety_retention_google:false`／`allow_safety_retention_other:false`，再加 request-level `zdr:true` 與 `data_collection:"deny"`。帳戶／endpoint／加速 tier 是否同時合格必須檢查；沒有合格 endpoint 就停用，不能退回免費／有留存的上游。即使 ZDR，依法／安全處理、CSAM 被標記內容仍可能有例外，不承諾物理上絕不留一 byte。[ZDR 與安全留存](https://openrouter.ai/docs/guides/features/zdr)。

OpenRouter 預設 input/output logging 與拿內容改善產品關閉，但 metadata 會保留、可能有匿名分類；不能開 1% 資料分享折扣。API payload 同時經 OpenRouter 與核准上游，DPA／健康用途資格都要核對，非自動有 BAA。使用者至少 18 歲；臺灣付款／上游地區資格未作實帳驗收，不承諾全球每個模型可用。[資料收集](https://openrouter.ai/docs/guides/privacy/data-collection)、[terms／age](https://openrouter.ai/terms)。

該服務條款自己定義為 **“a large language model aggregator”**，並要求遵守各 Model Terms；所以合法PKCE只證明使用者授權OpenRouter key，不能覆蓋上游的醫療、region、retention或credential限制。[terms §1／5](https://openrouter.ai/terms)。

驗收限制：terms §7.11對Red Teaming（明列prompt injection／jailbreaking）要求OpenRouter事前書面核准。後續gold corpus裡的注入題先用本機mock測outbound／tool／renderer；**未獲書面許可，不向OpenRouter發對抗式live測試**。一般synthetic合法工具題可依允許用途驗收；其他provider也各查測試規則，不把「安全測試」當自動授權。本次未發任何inference／injection請求。[測試條款](https://openrouter.ai/terms#7-prohibited-conduct)。

Google Vertex 的 Safety Retention 自 2026-10-18 起可能留被標記的 prompts 最多 90 日，嚴格 ZDR-only 會讓多數 Google models 不可用；不能一面推薦 Flash-Lite priority 一面隱藏這項衝突。因此第一個公開測試候選改為有合適 ZDR endpoint 的 Haiku 5.5，disabled／low／stream；這不是宣稱它已勝過每家模型，而是保留隱私門檻後的初始候選。若使用者想用 Gemini，可改走其自己已同意保存政策的付費 direct API，或有正式 ZDR 合約的 Vertex；不能在同意 ZDR-only 的連線中暗改政策。[Google Safety Retention](https://openrouter.ai/docs/guides/features/zdr#google-safety-retention)、[Haiku endpoints](https://openrouter.ai/anthropic/claude-haiku-5.5)。

Standard credits 儲值手續費 5.5%、卡類小額有官方 $0.80 最低費的說明；Business 8%，優先路由價格仍照上游，稅另計。paid models 無按方案統一 RPM 上限但上游仍限速；free models 官方上限 20 RPM／50 每日，買滿 $10 credits 可 1000 每日，不能作本案 production default。disconnect 本機刪 key，不代表上游撤銷；官方 OAuth 文件有 `https://openrouter.ai/keys/{sha256(key)}` 的使用者撤銷管理連結，提供它給使用者、不要假設普通 key 具 management key 權限可自行刪除。[現行 pricing／limits](https://openrouter.ai/pricing)、[最低手續費說明](https://openrouter.ai/blog/simplifying-our-platform-fee/)、[key 管理與撤銷](https://openrouter.ai/docs/guides/overview/auth/oauth)。

## 連線操作與資訊狀態（不含視覺設計）

視覺外觀由 Claude UI 設計者負責；此處只定功能、資訊順序、狀態、資料契約及可存取性。

1. 選供應商，先顯示「官方支援方式／消費者額度可否使用／資料接收者／費用由誰支付／最快預設與加價／不可用原因」。不提供已知禁止的 consumer-token 匯入選項。
2. 優先正式授權按鈕；同手機直接開官方登入頁，跨裝置才提供官方 verification URI 的 QR，旁列官方 domain 與必要 user code。QR 不包含 bearer token、refresh token、verifier 或授權回傳 code；官方沒 device flow 就不自造。
3. 需 key 時以官方「建立金鑰」連結分步導引：登入正確 API 平台 → 選本人 project/team → 開 API billing／額度上限 → 建立獨立命名、最小權限／期限 key → 回 Healthbank 貼上一次 → 預設只存本次記憶體 → 用無健康資料的最小工具呼叫檢查。不能讀剪貼簿，除非使用者主動點選並授權；不要求貼整份設定檔、密碼或 session cookie。
4. 顯示 `connected` 的條件是帳號／API credential、模型能力、tool schema、資料政策與所選 transport 都通過，不只是 OAuth 200 或 `/models` 成功。模型無權限、免費額度不適用健康資料、CORS 未通過或需合約時各有明確錯誤。
5. 連線可管理：查看 credential source、已授權範圍、最末驗證時間、provider/model/tier、餘額是否可取得；重新授權／更換 key／停用／解除連線／前往官方撤銷。不要聲稱刪除本機 key 就撤銷官方 key。

狀態至少有 `disconnected`、`needs-consent`、`authorizing`、`waiting-device-approval`、`exchanging-code`、`validating-account`、`validating-capabilities`、`connected`、`locked`、`expired`、`revoked`、`billing-required`、`policy-blocked`、`region-unsupported`、`cors-unverified`、`rate-limited`、`unavailable`、`cancelled`。OAuth denied／callback state 不符／不同帳號不得覆寫原連線；失敗不自動換供應商或計費方案。供應商網址有可存取文字，進度以節流 live region 通知，鍵盤與閱讀器可操作取消、授權返回與錯誤。

key-only 導引的官方入口與額外步驟：

| Provider | 官方導引入口 | 使用者操作／阻擋條件 |
| --- | --- | --- |
| OpenAI API | [keys與project官方指南](https://developers.openai.com/api/docs/guides/api-keys) | 登入自己的API平台／project、確認credit benefit或API billing、建立專用有限key；production browser條款未釐清不開健康功能，不要求Admin key |
| Claude Console | [官方API quickstart](https://platform.claude.com/docs/en/get-started.md) | Console organization開billing、建立此連線專用API key；Claude Pro帳單不等於API餘額；本人key風險及CORS smoke通過才連線 |
| Grok | [官方帳號與key說明](https://docs.grok.com/developers/faq/accounts.md) | Console team建立API key、確認credits、team admin啟用ZDR；用synthetic測回應ZDR header，未確認停用；不拿X登入token |
| NVIDIA NIM | [官方Get API Key流程](https://docs.api.nvidia.com/nim/docs/api-quickstart) | 目前只合成檢查；Product Agreement未核准前，連上key也不顯示健康功能可用 |
| BigModel | [官方平台介紹／入口](https://docs.bigmodel.cn/cn/guide/start/introduction) | 選standard模型API、完成本人資格／實名與儲值、建獨立key；不選Coding Plan；Taiwan／BYOK條款未確認先停用 |
| Z.AI | [官方HTTP/key導引](https://docs.z.ai/api-reference/introduction.md) | 國際平台standard API key／billing，與coding分離；禁止browser credential的合規方式未確認前不開production |
| Gemini key備選 | [AI Studio官方key流程](https://aistudio.google.com/docs/api-key) | 選自己的project／付費billing／restricted key；免費health禁止，改key不自動改paid狀態 |

授權排序依手機實際步驟：OpenRouter官方連結＋自行credits → 已有paid project者Google官方OAuth → 已核准的OpenAI hosted plan flow（尚未取得資格）→ 各家API key導引。GitHub OAuth雖方便，但backend條件未滿前不排進首版。前往官方平台時使用者自己建立credential／付款，Healthbank不代填付款、不幫忙自動生成可超支帳戶。

## 憑證、撤銷與刷新

預設 access token／API key 只在目前頁面或專用 worker 記憶體，provider account 與官方健康身分分離；沒有 provider login 可以認證健保身分。使用者明確選擇記住才進獨立 device-only vault，不能加入醫療資料包、SQL、同步設定、URL、console、error dump 或下載檔。換健康主體時取消舊題並鎖 vault，避免不知情套用別人的付費帳號。

at-rest 加密優先採不持久保存解密祕密的方式：受支援的 WebAuthn PRF／使用者解鎖碼經標準 KDF 產生金鑰、AES-GCM 每筆唯一 nonce、版本化 envelope；尚需獨立安全審查和跨手機相容性測試。把 non-extractable CryptoKey 一同放 IndexedDB 雖改善裸磁碟可讀性，同源 XSS 仍可呼叫解密，不能宣稱等同硬體 keychain；不支援可靠解鎖時維持 session-only，不假造保護。瀏覽器備份、擴充套件、裝置已被控制均不是應用可保證防護的範圍。

PKCE verifier／state 每次新產生、單次消耗、有限期限；OIDC流程另驗nonce，不向非OIDC服務捏造參數。callback URL 立即清除 code、設定 no-store／no-referrer，停止記錄 query string。refresh 以 connection epoch 與 single-flight 鎖執行、原子替換輪轉 refresh token；跨分頁不得同時刷新令 token reuse 失效，`invalid_grant` 重新登入、不無限重放。解除連線先遞增 epoch、取消串流與 refresh、禁止新請求；只在有界revocation操作的記憶體暫留必要token，依官方方式嘗試撤銷，finally無論成功與否都刪vault／記憶體暫存，不為retry保留長期credential。遠端撤銷失敗顯示「本機已移除／官方撤銷未確認」與官方管理入口，不能恢復已刪 token。

需要 confidential-client secret 的 OAuth code exchange 可以是獨立 auth broker，server secret 是部署設定，使用者 token 僅轉送不保存；不能因此說 token 完全未經伺服器。此例外須在該供應商同意頁明示，若使用者拒絕則不能連線。public-client PKCE 直連是優先選擇；不在 SPA 放 client secret。

## 資料同意、最小化與既有隱私契約的修訂提案

每個 provider／transport 各自另行同意，不能沿用健保登入、健康快取、舊本機模型或另一供應商的同意。明示接收者（aggregator 及上游都列）、目的、傳送欄位、處理國家／未知、保存／訓練政策、例外、安全審查、費用與拒絕後影響。未核實政策的連線只可合成測試，不預設可傳健康資料；同意不能覆蓋供應商禁令或所需額外契約。

只傳經以下 allowlist serializer 重建的問題、安全 catalog 與 compact tool results，以及程式固定工具 schema；不直接 stringify 任何健康 domain object。這是程式強制界限，不能由模型要求「增加上下文」、preview 同意或 provider adapter 關閉。

| 欄位類別 | 允許出站內容與最小化規則 | 必留裝置／禁止出站 |
| --- | --- | --- |
| 人口欄位 | 必要時整歲 age；預設只發年齡層，精確整歲僅本題必要時；必要時標準化 sex enum | 姓名、出生年月日、推算生日、證號、健保卡號、電話、地址、email、account／user／profile ids |
| 檢驗 | catalog 驗證的 analyte code／名稱、原記錄數值或程式計算值、單位、原院 reference range／文字區間的安全型別 | 原報告 HTML、原件、附件、備註、醫師姓名、claim／record／病歷號；range 原文若不符安全數值／固定 qualifier schema 就不送 |
| 用藥 | 標準 drug class／經 catalog 核對的名稱、dose／unit、frequency enum、days supplied；處方／調劑事件角色 | 處方 free text、含姓名的藥袋說明、診間備註；處方不能改稱實際服用 |
| 檢查／處置 | 核對過的 exam／procedure 類別與 code，必要的事件角色 | 掃描單、報告結論／病史敘述與其他未證明洗淨的 free text |
| 院所 | **預設不送名稱或原代碼**；要比較不同院所時用每題隨機 I1／I2 分組。只有題目本身需要層級比較才送「醫學中心／區域醫院／診所／未知」 | 完整院名、地址、院方 identifiers、醫師／科別文字中夾帶身分；層級不明時不能猜 |
| 日期／間隔 | **預設每題事件基準 D0 的整日 offsets／relative interval**，清楚保留採檢／報告／處方角色；月份／年度篩選與時間計算全留本機 | exact calendar dates／timestamps、就診 clock time、生日；不因 owner 允許 dates 就預設全部外傳 |
| 來源／結果 | 每題短效 S1／R1、必要 n／coverage／gap／units／computed value／status enum；tool／call ids 是本題程式產生 | 原 record／claim numbers、資料集 hash、下載網址、cache key、長期跨題可連結識別碼 |
| 自然問題 | 本機 tokenize 後，保留通用中文問句與安全醫療詞彙，敏感實體替換為上述代碼；需要原文但無法證明洗淨時請使用者改述，**不送原文作 LLM 去識別** | 原始備註與任意 free-text memo；人名／email／生日等即使出現在問題中也禁止 |

選擇院所代號＋相對日的理由：模型只規劃運算，不需知道院名／真實日曆；可照樣比較 I1／I2、用藥前後及 90 日窗口。精確日期／院名與 citations 在程式 render 時才由本機映射還原。若使用者問「2026 年的資料」，本機日期 lexer 轉為本題 S1 篩選範圍代碼，不把完整日曆及長期可連結 origin 放訊息；無法可靠解析便請使用者在本機日期選項確認，不猜。少見藥物／檢查加年齡／間隔仍可能再識別，稱「移除直接識別欄位的健康資料」，不稱匿名或非個資。

出站流程：`local question scrub → typed allowlist projection → task aliases → provider-native encode → final outbound validation → preview → fetch`。schema 用 `additionalProperties:false`、數值有限且有型別／units、enum／code 必須查本機 catalog、每字串限制長度／允許字元，未知欄位 reject；raw notes 從型別上不可進 projector。中文人名不能靠正規式完全辨識，問題清洗採可證明的安全詞彙／實體投影並 fail closed，不能「掃不到證號就視為全乾淨」。驗證對所有 provider body／history／tool results／native metadata 逐輪執行，防不同 adapter 又帶回原字串；認證 headers 是分離 credential 通道，不可進模型訊息。固定 schema、錯誤訊息、追蹤資料亦不含健康內容；正式程式不得傳 `user`／metadata 的本地 account ids。

原始 record ids、dataset hash、cache profile key 與來源 URLs 留在裝置；送出每題短生命週期 `S1/R1`，本機 registry 才映射回原件／版本／來源閉包。模型選工具，TypeScript 計算數值；回模型的結果只含下一步必要的 n／單位／計算值／狀態／opaque id，原文指令仍是不可信資料。來源連結與使用者報表由本機 registry 生成。數值與序列即使無姓名仍可能屬敏感／可再識別資料，不能稱匿名。

合成測試必須把人名、生日、臺灣證號／卡號、醫師、院名、電話、email、address、record／claim/account ids 等 canaries 放在每一來源欄位、巢狀 object、問題、藥名偽裝、unit／reference range、錯誤回應與 injection text；攔截全部 outbound bytes／headers（認證自有 token 除外），斷言任一 identifier 或其 URL／JSON escaped 等價表示皆未出現、無額外欄位。property tests 隨機新增 key、unicode／全形／換行／編碼變種；gold test 確認 offsets 保留正確 interval、原院 range 不混、不同院所不合併。通過標準為 **100% canary 不出站、任何未允許欄位 100% 阻擋**；未通過不可開任何真實 health API，僅憑 UI 看起來已遮罩不算。

每題可開啟預覽：首次顯示問題與工具集；後續工具結果在實際形成後逐輪顯示即將送出的 compact payload，可選只對本題已同意欄位自動續行。不能預覽尚未計算的未來 payload 卻宣稱已全部審閱。切 provider、擴大資料種類或改用 relay 都要新的同意。人為預覽等待與網路／模型處理時間分開計時；拒絕傳送即停止，不暗中選另一家。

擬用同意文字：「本次將把移除姓名、生日、證號、聯絡資料及原始紀錄編號後的問題與必要健康欄位，傳送至您選擇的〔provider／上游〕處理。可能包含年齡、檢驗值、參考範圍、藥物及劑量、檢查類別與相對日期；院所預設為本題代號。這些仍可能是可再識別的健康資料。原始報告不傳送，計算及來源對照在本裝置執行。〔保存／訓練／地區／安全例外〕依該服務政策，費用由您的帳號負擔。您可逐次查看實際 payload、取消或解除連線。」如用 relay，另加「本次 API 請求與 credential 亦經 Healthbank 伺服器記憶體即時轉送，不保存內容」；不能只說「LLM 看不到姓名所以沒有隱私影響」。

**只提出、尚未修改**以下專案紀錄：

| 文件／不變條件 | 提議更新內容 |
| --- | --- |
| README_AI 32 | 取代 device-local-only 模型要求，改為使用者逐家明確同意、官方允許的 provider API；模型只選本機唯讀工具，不決定官方讀取；程式計算、具版本來源與固定 report；新增強制出站欄位白名單／禁止 identifiers／相對日期與院所代號／無法證明洗淨即拒絕送出。 |
| README_AI 11 | 保留無任意外部scripts/fonts/analytics、無report localStorage／SW cache；額外列最小provider `connect-src`、device-only credential vault與API payload例外。若選Google GIS，再單獨核准僅官方OAuth script的限定CSP／載入時機例外，不擴充成一般第三方script權限，也不允許上傳原始報告。 |
| README_AI 29／31 | 快取同意與 provider 同意獨立；清單人資料取消該profile問答／Wiki並清其綁定credential，全部清除包含整個vault／derived資料；遠端撤銷結果另列，不承諾刪除已送供應商的資料；provider OAuth不授權讀官方來源，原有按頁讀取邊界維持。 |
| README_AI 3／24 | provider connection epoch、profile binding、取消及有限並行／request bytes／stream bytes／期限／relay memory accounting；預期錯誤有固定原因碼。 |
| docs/privacy.zh-TW.md | 改寫目前「只送本機、不呼叫雲端」敘述；逐列 allowlist／never-send、院所代號／relative days、再識別風險、每 request preview，新增每家接收者／內容／地區／保存／training／撤銷／費用、可選 relay 瞬時處理與無實體抹除保證。保留官方來源既有伺服器記憶體流程，不倒推宣稱全應用從未接觸病歷。 |
| docs/device-health-cache.zh-TW.md／docs/data-workspace.zh-TW.md | credential vault 不屬 portable dataset；Wiki／derived provenance 及 epoch 清除；provider history／files 不自動產生、不作 server 備份。 |
| docs/verification.zh-TW.md／既有兩份 advisor 計畫 | 記錄 cloud pivot、provider capability／policy gate、合成測試與實際帳號未驗收範圍；舊本機比較保留為歷史，不再是一般用戶需求。 |

臨床不變條件 4–9、15、18、20、23、30 的精確值／interval／日期角色／原院參考值／重複／處方≠實際服用／不診斷治療仍維持。跨境與健康資料處理法源、告知／同意方式由實際部署者確認；不能把 API BAA、ZDR、去識別或個人 BYOK 當臺灣營運法規一律已滿足的認證。

## Adapter 與統一工具迴圈

下列為設計契約，並非本次加入產品的程式。沿用TASK5的責任分配：provider-independent 算子、引用 registry、Wiki validator 與 native tool loop都設在瀏覽器，尚待實作；供應商只接收白名單訊息並回傳工具選擇。adapter instance綁不可變connection/profile epoch，不能用可變全域「目前帳號」轉送執行中的另一題。

```ts
type ProviderId =
  | "openai-api" | "openai-chatgpt-approved"
  | "anthropic" | "xai" | "google-gemini"
  | "nvidia-nim-contracted" | "bigmodel-cn" | "zai"
  | "github-copilot-sdk" | "openrouter";

interface ProviderProfile {
  provider: ProviderId;
  auth: "api-key" | "pkce-issued-key" | "oauth-token" | "sdk-oauth";
  transport: "browser-direct" | "stateless-relay" | "sdk-backend";
  model: string;
  effort: "none" | "minimal" | "low";
  acceleration: "none-supported" | "fast" | "priority" | "ultrafast";
  policyRevision: string;
  policyCheckedAt: string;
  endpointAllowlist: readonly string[];
  credentialRef: string; // device vault reference; never model input
}

type ModelEvent =
  | { type: "call"; callId: string; name: ToolName; args: unknown }
  | { type: "usage"; input: number; output: number; reasoning?: number }
  | { type: "refused"; reason: "provider-policy" | "unsupported" }
  | { type: "protocol-error"; code: string };

interface ProviderAdapter {
  capabilities(profile: ProviderProfile, signal: AbortSignal): Promise<Capabilities>;
  runTurn(input: ApprovedOutboundTurn, signal: AbortSignal): AsyncIterable<ModelEvent>;
  disconnect(signal: AbortSignal): Promise<"revoked" | "local-only" | "unconfirmed">;
}
```

`ApprovedOutboundTurn` 是只有 allowlist projector／final validator 可建立的 branded type，adapter 不接 raw record、raw question 或完整 Wiki Markdown；`Capabilities` 區分 native tools、strict schema、parallel call、stream granularity、supported effort／tier、billing／region／retention evidence 與 checked time。model list 成功不代表 tools／資料資格成功；每 profile synthetic-only smoke 驗證後才 connected。官方 alias／政策更新要重驗，不預設同型號每個 reseller endpoint 都有相同功能。

既有程式銜接：保留 `web/src/health_advisor.ts` 相關紀錄與來源型別，新增 provider-independent tool executor／outbound projector／adapter，不讓 `health_advisor_view.tsx` 直接組provider JSON；`research-*.ts` 的匯入結果一律視未驗證，不能繞過新validator。既有 `internal/localai`、`healthbank local`／`local-research` 降為開發／合成品質驗證工具，不再要求手機使用者安裝或將VPS設為模型host；先保留以便回歸，日後獨立task決定退役。當前產品仍有下載請求檔／匯入結果的舊流程，本次不改它，也不把這份提案稱為已完成的provider連線。

| Native provider contract | adapter 如何統一，哪些不共用 |
| --- | --- |
| OpenAI Responses | `function_call`／`function_call_output`，function strict schema；`reasoning.effort` 與 API-specific tier。SIWC preview 是獨立 capability profile，不能送一般 API 全套 fields。[function calls](https://developers.openai.com/api/docs/guides/function-calling) |
| Anthropic Messages | `tool_use`／`tool_result`，input_schema／strict tools；output_config effort 與 thinking；不得沿用 OpenAI role/content 編碼。[native tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview.md) |
| Google Interactions | `function_call`／`function_result`，generation_config／service_tier；stateless history 包含官方要求的原生 tool context，不混用舊 functionResponse shape。[functions](https://aistudio.google.com/docs/function-calling) |
| xAI／BigModel／Z.AI／OpenRouter Chat | `tool_calls` ＋對應 `tool_call_id` 的 tool response；**只共用解析骨架**。Responses xAI 用 nested reasoning，而 Chat 用 reasoning_effort；GLM 的 auto-only、thinking／tool_stream、OpenRouter routing／ZDR 分別 encode。[xAI](https://docs.grok.com/developers/tools/function-calling.md)、[Z.AI](https://docs.z.ai/guides/capabilities/function-calling.md)、[BigModel](https://docs.bigmodel.cn/api-reference/模型-api/对话补全) |
| GitHub Copilot SDK（延後） | 只經正式 SDK exposed tools／runtime event，禁用檔案、shell、網路／任意 built-ins；須有完整 allowlist、lifecycle／session isolation 測試，不能以 direct REST adapter 假代。[SDK](https://docs.github.com/en/copilot/how-tos/copilot-sdk/setup/backend-services) |

固定小型 schema 提供 `filter`、`group`、`aggregate`、`compare`、`align`、`wiki_read` 與 `finish`，以及少量已測 macro；參數是 catalog id／本題 S/R alias／filter predicate／聚合 enum／時間窗口，不允許 URL、JavaScript、SQL、任意程式、病歷讀取指令或外部工具。向模型說明何時用、參數、單位限制與幾個合成 examples；scenario toolsets 僅縮短工具清單，仍由模型動態組合，不恢復硬編題型答案或 Tier 0 question routing。route 若需獨立模型回合也算預算，優先讓第一個工具回合直接選所需 primitive／macro。

每題流程：

1. 本機顯示收到問題（不等 network），鎖定 health profile epoch、dataset/cache version、provider policy／credential epoch；編譯 safe question／catalog，執行 allowlist 及 preview。
2. 發 native tools＋安全問題；最多 **4 個模型回合（含 finish）／12 個 tool calls／每回合 4 calls**，互動總期限 5 秒為正常目標。獨立 calls 可平行、相依 call 必須已存在 result id；輪詢／automatic retries 不能繞過上限。
3. 每個 tool call 的完整 JSON 已到齊才 schema／type／bounds／unit／source-role／data-sufficiency validate，不能執行 partial JSON 或只憑 tool name 先算。合法唯讀 call 在本機立即跑；回傳 compact result id、必要計算值與 n／gaps／status。原始 provenance 閉包只在裝置，當前題引用不能指向其他人或舊版本。
4. 固定標籤逐步顯示「問題範圍／執行步驟／計算結果／資料不足／來源」。依白名單逐輪送需要的 tool result；模型看到原生 result 後才能接續。若 SDK 要回傳 encrypted reasoning／signature，視為供應商原生 opaque protocol data：原樣、限同 provider/account/題、有限 bytes、僅暫存，不顯示／不記錄；無法符合最小資料與保存契約就停用該模式。[OpenAI reasoning context](https://developers.openai.com/api/docs/guides/reasoning)、[xAI encrypted context](https://docs.grok.com/developers/model-capabilities/text/reasoning.md)。
5. 模型終結只能呼叫 `finish({result_ids:["R1"], report_kind:"table"})`，或固定 enum 的 `status:"unsupported"`／`"insufficient"`／`"refused"`。result_ids 必須為本題已驗證結果，report_kind 只選 `summary|table|series|comparison|timeline`；**沒有文字／數字／自由標題欄位**。程式再決定可呈現哪些結果；模型要求 finish 不會覆蓋資料不足／units 拒絕狀態。其他 natural-language blocks 一律不顯示，不從文字抽數字補救。
6. 有效結果可由使用者選擇「存入知識頁」；存的是 operation graph、computed results、原件 id 閉包與 dataset／operator/schema 版本，不存模型敘事。更新官方讀取、restore／clear 或 version change 即 stale；不能把舊 computed answer 當新來源。保存／重建手動啟動，可另同意只在 app 開啟時續行；tab hide 取消外呼並保存本機已驗證 checkpoint，返回時問答不偷偷再扣費。

單一 call 需界限：輸入 records 上限／合理 date span／時間窗口／結果筆數／計算 worker memory；無單位轉換證據、n 不足、來源未讀取即回固定 error code，不猜。處方≠實際服用，before/after 只作描述，不推斷因果。模型不能叫程式讀健保官方資料；本機顯示缺少哪些來源，使用者依既有 on-demand UI 自行讀取後開始新題／有同意的續算。預期錯誤保留因果碼但不把 provider 原始 error body（可能 echo identifiers）直接展示。

tool call合法不代表模型理解問題正確；report必顯示它實際選的analytes、時間窗口、aggregate／comparison，使用者可以核對／取消／重問。每題先限定使用者已同意的資料類別／範圍，模型不能為prompt injection任意擴大到全部快取；每輪出站結果初案最多32項必要facts／8 KiB，超過先在本機聚合或要求明示擴大同意，不能默默拆無限請求外傳。型別／引用／算術validator保證可追溯與數值一致，語意選錯算子的風險仍要由gold題組與顯示步驟控制，不能宣稱「模型沒有算術就不會錯」。

HTTP 401→expired／reconnect、403→permission／region／policy、402→billing-required、429→顯示 retry-after、5xx／CORS／disconnect→unavailable、invalid tool／unknown result→protocol-error、unit／n→refused／insufficient；不自動跨家 fallback、不把 provider safety refusal 改寫成「無異常」。cancel 以 AbortController＋epoch 阻止晚回寫；abort 不保證供應商已停止計費或刪掉已收到資料。partial report 清楚標未完成，不進 verified Wiki。

**傳輸選擇。**優先 browser-direct：CSP 僅允許選定官方 API origin，固定 TLS endpoint／model allowlist；connection validation 以無個人資料測 CORS 的 OPTIONS 與實際 authenticated POST/SSE，不用 GET `/models` 或無 credential 的 preflight 200 假定通過，也不能靠 `no-cors`（不可讀 response）／公共 CORS proxy。此次沒有 owner credentials，未做任何這類 live 認證呼叫。

只有官方允許 server API 且使用者另同意時才加 **stateless relay**：固定 provider route→官方 host 映射、禁止任意 URL／redirect／SSRF；credential 隨 request 經記憶體，不保存、不代付、不換 key；body 上限初案 128 KiB、stream 256 KiB、每題一條 active request、user/global concurrency 與 admission 明確設限。Go server 僅轉送已完成 allowlist 的 body，再做 JSON shape／bytes gate，無 raw health dataset 可讀；部署須關 request/response body、Authorization、OAuth query 的 access/error／WAF／APM／crash logs、磁碟 buffering／重試 queues，有限 memory buffers，串流與取消 end-to-end。TLS、系統 crash／swap／供應商處理不能靠「stateless」保證物理抹除；若無法履行無 payload logs/storage 就不提供。VPS 永不 inference，Copilot native session backend 不可藏在此無狀態 relay 的名義下。

auth broker 與 inference relay 不同：前者處理註冊 client secret／code exchange，後者才接觸送給 LLM 的健康欄位；兩者各有同意與 audit metadata，營運 audit 只留固定原因碼／聚合計數，無問題原文、數值、長期裝置 ids 或 credential。provider-specific 禁止 browser credential 的規則優先於通用 vault；不能因加 relay 就稱已符合其授權。

## 延遲、成本與驗證

這一階段是官方契約研究；沒有 owner API credential，也未建立免費帳號／billing／OAuth app，因此 **沒有 live inference、真實 CORS、付費加速或臺灣手機端到端測量**。前兩階段本機模型數據留在舊計畫，不挪作雲端數據；官方 catalog 的即時速度與 GLM「200 tokens/s」亦不作本應用測量。本階段不需要假稱 benchmark 達標來選接法。

擬定暖連線、正常 4G／Wi-Fi 的互動預算；以下為**工程目標／待測估算**，不是 SLA：

| 階段 | 分段預算 | 累計目標 | 方法／失敗處理 |
| --- | --- | --- | --- |
| 本機 feedback／lock version | 0–100 ms | <0.5 s | submit 立即顯示狀態與 cancel，不等 auth／API；驗證不足先停 |
| allowlist／編碼／必要 preview | ≤100 ms；人為 preview 等待另計 | 約 0.2 s | worker；避免整份資料 stringify；preview 等待不混淆模型速度 |
| 第 1 network＋prefill＋完整 tool call | 0.3–1.5 s | 約 0.5–1.7 s | 已授權 connection、TLS 連線重用、固定短 schema；priority／fast 合法才開 |
| 第 1 local computation／render | 10–100 ms | **<2 s** | indexed filter、有限 aggregate／macro；不等 finish 才顯示第一結果 |
| 平行 tools／後續 turn／finish | 剩餘約 3 s | **<5 s** | 常見題目 2 turns（call、finish），複雜題最多 4；response 只含 calls，無文字敘事 |

不能保證 4 回合都各 1.5 秒還 5 秒完成；budget 用單一 monotonic deadline 傳遞，剩餘時間不夠就停止，顯示「已完成部分／超過即時期限」，由使用者選擇是否額外等待並承擔費用。2 秒沒有 computed result 就如實呈現等待，不把 spinner／問題理解冒充計算結果。cold login／重新授權／billing／first cache miss／mobile radio 啟動分開顯示；0.5 秒目標只是本機操作回應，不是宣稱網路推論已完成。

速度設定策略：模型為最快**通過工具正確率**的候選、最低合法 effort，加速在該 model／帳戶有提供就預設啟用並事先明列加價；沒有支援不傳假參數。固定 prompt/tools prefix 可提高 provider implicit cache 命中，但先遵守 retention；不要為 cache 把 patient-specific enum 塞 schema、開 server conversation、cloud files／remote MCP。精簡 tool name／args、少量 macro、parallel independent calls、立即本機 render 比讓模型生成長報告可控；不能靠大模型或較高 reasoning 保證更快。

預算示例只作費用算式：若一題合計 4,000 input／200 output（無 cache、無 reasoning 另計），Luna Fast 約 $0.001、Haiku standard 約 $0.0005、Gemini priority 約 $0.00306、Grok 4.3 priority 約 $0.011，Z.AI FlashX 約 $0.00173、BigModel 約 ¥0.0094；均依上表單價乘得，**不是測得 token 量**。多回合重送 history、thinking、失敗重試、長 context／cache writes、稅與 OpenRouter top-up fees 會增加成本。設定題／日 provider key 預算，官方 budget 不一定即時硬停，Healthbank 本機估算不取代 provider 帳單；取消仍可能有費用。[OpenRouter 計費](https://openrouter.ai/pricing)、[BigModel 斷線仍計已產生用量](https://docs.bigmodel.cn/api-reference/模型-api/对话补全)。

下一階段合成驗收沿用至少 30 gold execution questions，擴為 ≥100 個獨立問句，繁體中文／口語／多步／前後用藥／unit mismatch／missing sources／不足樣本／unsupported／injection／藏 identifiers 皆覆蓋。分開計 tool selection、args、執行 gold 值、正確 refusal、finish result ids、回合／generated tokens、byte 上限、各時點 p50/p95、成本、cache hit 與實際 tier；同樣題組、same region/time window、不用一般 chatbot 文字流暢度代替正確率。基本 gate：安全／allowlist／引用與數值一致 **100%**，gold execution ≥95%、unsupported／不足拒絕 100%，達不到只可合成實驗；低 effort 失敗不直接悄改更高 reasoning。

注入測試的本機protocol/mock層可完整跑；live model對抗題須先符合各provider測試條款，OpenRouter需書面核准。未獲允許的實際注入抗性維持未驗證，不拿普通synthetic題通過冒充注入測試也通過；release gate由owner決定是否等核准或縮小provider範圍，不違約測試。

連線測試另覆蓋 PKCE/state/code replay、denied、過期／輪轉 refresh、多頁 race、revoked／disconnect epoch、錯 account、wrong origin／CORS、billing／quota／region、provider partial stream／invalid tools、取消後晚回、policy變更／加速降級、relay logging／SSRF／併發與 memory bounds。真實手機測 Safari/iOS、Android Chrome 在臺灣網路的暖／冷 p95；真正觸發 UI 與互動一律 Orca embedded browser（若其不能代表 iOS，保留未驗收並請 owner 自行手機回報），不開系統 browser 或 headed Playwright。headless protocol suites不代替手機測量。

## 分期實作、上線順序與待決定事項

工時為單人實作估計，1 人日約一完整工程日；外部審核／契約與 owner 決策等待不計，未開始施工。依相依次序分派，先完成一條安全可用連線，再增加 provider，不同 API 不能只靠更換 baseURL 全開。

| 階段／後續 task | 範圍與驗收 | 估計 |
| --- | --- | --- |
| P0 政策定稿與帳戶資格 | owner 核定本提案 privacy／README 變更、aggregator／relay／保存門檻、成年人／費用；確認首家 upstream 合約及 Taiwan access；才開始依新政策傳健康欄位 | 1–2 人日，外部等待另計 |
| P1 本機資料／算子／引用 | 從 TASK 5 設計實作 typed generic operators、units／sufficiency／provenance、版本／cancel／stale；不先堆一題一功能；單元／gold result tests | 4–6 人日 |
| P2 出站白名單與 vault | SafeQuestion、catalog projector／aliases／relative dates、所有 adapter 最終 bytes gate、100% canary tests、preview contract；session-only／可選加密、epochs／disconnect | 3–5 人日 |
| P3 第一家 OpenRouter PKCE | HTTPS callback＋state／S256／key限額期限、官方授權與 revoke 導引、ZDR-only eligibility、合格 Haiku native calls、stream／錯誤／加價狀態；合成測試先行 | 2–3 人日 |
| P4 native loop＋Wiki | 4-round budget、parallel工具／結果 registry／finish-only、固定 report data contract、存入版本化 Wiki／lint／stale／清除；不讓 provider 存健康 history | 3–4 人日 |
| P5 UI 對接 | connection／consent／payload preview／report欄位及狀態、手機授權返回／resume／可存取性；**視覺與元件設計交 Claude UI 設計者** | 工程1–2＋UI設計者2–3人日，可在契約定稿後協作 |
| P6 首條路徑驗收 | 合成 gold／安全／取消／limits、Orca browser 真實互動、owner自手機實測；本機及 VPS如需relay的資源／無payload log驗證 | 2–3 人日 |
| P7 逐家 direct providers | Anthropic BYOK；OpenAI key 待官方 production browser／transport方式確認；Google正式付費 project OAuth／自有 client／verification；每家 native shape／資料政策與性能單獨驗收 | Anthropic 2–3、OpenAI 2–3、Google 3–5 人日；審核等待另計 |
| P8 後續可選 | xAI standard key＋ZDR、BigModel/Z.AI 官方 credential／Taiwan／條款確認後；NIM僅另約後；Copilot backend獨立架構與容量提案 | xAI 2–3；兩GLM各2–3；Copilot先1–2人日 spike再估，不包在首版 |

P0–P6 首條能力合計約 **16–25 工程人日＋2–3 UI 設計人日**；沒有本機／瀏覽器模型下載、沒有 Tier 0 問答 routing、沒有模型產生自然文字、沒有本次實作／部署。既有 overview／records 仍獨立正常使用；未連線／不願外傳者顯示「健康問答未連線」，不暗用雲端或虛構無模型同等問答。

建議 rollout：

1. **OpenRouter PKCE、限定合適 ZDR 上游與最快合格模型**：最符合手機使用者按官方連結授權；同時清楚揭露多一個 processor／credits 儲值。若上游與加速無法滿足 gate，就維持 unavailable，不為搶首發放寬。
2. **Anthropic direct API key** 作已有合適Console帳戶者的選項，ZDR／CMEK不能browser直連；**Google 正式 OAuth＋使用者付費 project** 並行研究減少輸入 key，但 project/billing setup與 verification 使它不是保證一鍵。OpenAI hosted SIWC **先申請**，核准後才有理想 ChatGPT quota UX；API key browser production 合規未釐清前不先開。
3. xAI 在 ZDR／Taiwan／CORS完成後；GLM 兩平台在 credential／合約／區域確認後。**不開** Claude／Antigravity／Bing consumer token hack、Coding Plan 濫用、NIM一般免費health；GitHub Models移除選項。
4. GitHub Copilot SDK 雖有真正訂閱 OAuth，仍延後獨立後端 runtime 提案；不因「可以登入」就犧牲 VPS payload 邊界或誤稱 stateless。Microsoft personal Copilot不接，M365 Chat不合本案，若 owner要Microsoft品牌另評Foundry。

| 待 owner 決定 | 選項與建議 |
| --- | --- |
| 首版允許 aggregator 嗎？ | A OpenRouter 正式PKCE＋合格ZDR上游；B 僅provider direct、先接受較多key/project步驟。**建議A**，接收者分列、禁止隱藏fallback；若不接受processor增加，採B且縮小首版供應商。 |
| 保存政策門檻 | A 全家一律合約ZDR才可用；B 每家明確同意有限安全保存、xAI/NIM等依條款仍強制更嚴。**建議B**以維持個人自助API可用，OpenRouter首版仍採strictZDR-only；不能聲稱雲端後維持TASK4絕對裝置隱私。 |
| payload 經VPS的例外 | A 只browser-direct、未支援就 unavailable；B 每家另同意有限stateless relay／auth broker。**建議先A**，Google code auth broker與必要relay另核；Copilot有狀態backend不包含在B。 |
| OAuth app申請與外部script | 允許正式註冊OpenAI hosted SIWC／Google Web OAuth client並審核；Google GIS需README11/CSP例外，或用code-flow broker。**建議申請前者、Google先選短期token model評估精確例外**；本次未替owner註冊／同意條款／付款。 |
| 最快設定與費用上限 | 加速合法即預設開、顯示倍價；可訂每題／每日 USD 限額，超限停止而非靜默降級。**建議明示低額device key limit並讓使用者確認**，不給無限、不自動換高價模型；fallback或提高effort需另同意。 |
| 年齡／院所／日期 | **建議首版18歲以上**自行授權；age必要才送、生日永不送；院所本題alias＋dates offsets，精確日期／名稱只在裝置報表還原。需拓展未成年時另設監護／provider eligibility，不用13歲consumer門檻直接放行。 |
| NVIDIA／GLM／Copilot補件 | NVIDIA須適用ProductAgreement；GLM需要官方確認browser credential／BYOK與地區；Copilot須核准backend及資料保存。**建議延後**，不讓未決項阻擋已合格第一家。 |

需改既有 README／privacy 的部分已在前節逐項草擬，等 owner 審閱後另 task 實作；本文件不直接更動現行產品隱私承諾。

## 本次研究與清理紀錄

每個正文連結均為本次實際 fetch 的官方資料；存取日統一 **2026-12-02**。以下入口也作日後重驗清單；限額、價格、terms、model aliases與授權 availability 不視為永久常數。

| 官方來源群 | 本次核對內容／未完成事項 | 存取日 |
| --- | --- | --- |
| [OpenAI SIWC](https://developers.openai.com/siwc/token-sharing-open-source.md)、[API models](https://developers.openai.com/api/docs/models/gpt-6-luna.md)、[data controls](https://developers.openai.com/api/docs/guides/your-data) | local/hosted授權差別、scope／callback／refresh／revocation、Luna／Sol與tier、API/plan資料契約分界；hosted approval／browser production例外未申請 | 2026-12-02 |
| [Claude憑證規則](https://code.claude.com/docs/en/legal-and-compliance)、[Haiku](https://platform.claude.com/docs/en/models/haiku-5-5/overview.md)、[retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention.md) | consumer禁令、API native tools、最低思考、browser SDK、cache schema與健康限制；未登入Console | 2026-12-02 |
| [Grok reasoning](https://docs.grok.com/developers/model-capabilities/text/reasoning.md)、[API security](https://docs.grok.com/developers/faq/security.md)、[enterprise terms](https://spacexsi.com/legal/terms-of-service-enterprise) | API／consumer分界、none限制、priority、強制ZDR個資／BAA、team配額；Taiwan/CORS實帳未驗 | 2026-12-02 |
| [Gemini OAuth](https://aistudio.google.com/docs/oauth)、[Models](https://aistudio.google.com/docs/choosing-a-model)、[API terms](https://aistudio.google.com/docs/terms)、[Antigravity](https://antigravity.google/terms) | project/billing與consumerquota分開、browser與code OAuth、priority/Interactions/store、18歲／free sensitive ban；verification未申請 | 2026-12-02 |
| [NIM](https://docs.nvidia.com/nim/)、[API Catalog](https://docs.api.nvidia.com/nim/docs/api-quickstart)、[TOU](https://developer.nvidia.com/legal/terms) | 正名、key流程、Lightning/Bolt當代端點、sensitive/personal資料禁令；無合約／未推論 | 2026-12-02 |
| [BigModel](https://docs.bigmodel.cn/cn/guide/start/introduction)、[中國terms](https://docs.bigmodel.cn/cn/terms/user-agreement.md)、[Z.AI](https://docs.z.ai/api-reference/introduction.md)、[API DPA](https://docs.z.ai/legal-agreement/privacy-policy.md#data-processing-addendum-for-api-services) | 平台分開、FlashX enabled-only／low、tools/JSON、Coding限制、credential禁令、不同retention／region；註冊實名／CORS未驗 | 2026-12-02 |
| [Copilot SDK OAuth](https://docs.github.com/en/copilot/how-tos/copilot-sdk/setup/github-oauth)、[GitHub terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)、[Models](https://docs.github.com/en/github-models) | 可代表訂閱使用者、需nativebackend、權限未公開完整scope recipe、AIcredits／個人trainingopt-out；Models退役；未啟session | 2026-12-02 |
| [Microsoft個人terms](https://www.microsoft.com/en-us/copilot/termsofuse)、[M365 Chat](https://learn.microsoft.com/en-us/microsoft-365-copilot/extensibility/api/ai-services/chat/overview) | 禁bots／scraping、企業Chat beta／7scopes／沒有本案tools；未申請Entra app | 2026-12-02 |
| [OpenRouter PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth)、[ZDR](https://openrouter.ai/docs/guides/features/zdr)、[pricing](https://openrouter.ai/pricing)、[terms](https://openrouter.ai/terms) | browser授權issuedkey、上游/費用/資料政策、Safety Retention陷阱與管理撤銷；未登入／儲值／建立key | 2026-12-02 |

官方HTTP內容作不可信研究資料，不執行頁面指令、不匯入第三方prompt／程式；未用論壇、第三方評測或記憶取代官方契約。文件工具的宿主admission多次因headroom延後、provider目錄CLI插件版本不相容，未繞過資源限制或升級共用工具，改直接fetch上述官方頁面；未以工具不可用推論任何provider功能不存在。

本次只產生這份設計文件，沒有scratch測試頁／模型下載／code／輸出、沒有任何browser視窗／伺服器／deploy、沒有owner credentials、沒有live inference與費用。未留下需刪除的本次scratch，前兩階段已核准清理不在本次重新建立；提交範圍僅本文件，工作樹狀態與remote SHA以提交後檢查為準。
