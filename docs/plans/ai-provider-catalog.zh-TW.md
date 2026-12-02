# AI 供應商擴充目錄與接入建議

Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

查核日期：**2026-12-03，Asia/Taipei**。本文件補充 TASK 6 的供應商連線研究，涵蓋本次指定的 31 個接入項目，另加入 Chutes、Featherless、Scaleway、Replicate、Nebius Token Factory、OVHcloud、Upstage、Xiaomi MiMo，共 39 項。阿里雲國際站與中國站分開計算；同一模型的開發商、代管商及轉送平台不能視為同一資料接收者。

這是研究與產品設計建議，**沒有修改程式、實際授權、隱私政策或部署**。原有 OpenAI、Claude、Grok、Gemini、NVIDIA NIM、GLM、GitHub Copilot、Bing、OpenRouter 研究仍由 TASK 6 維護；本文件不重新認證那些接入方式。

## 證據與判定方式

僅使用官方文件、官方條款／政策、官方模型與價格頁；各 URL 與讀取日期見文末來源帳。網站文字一律當資料，不執行其命令、登入、安裝建議或頁面內指令。研究沒有使用或建立任何使用者憑證，也沒有傳送健康資料。另以本機 Python 標準函式庫執行無憑證 HTTPS OPTIONS 探測；沒有操作瀏覽器，沒有模型推論、計費或真實帳號驗收。

以下三種證據不可互相代替：

- **文件確認**：官方描述的介面、模型能力、政策；不代表特定帳號已開通。
- **觀察**：本次 HTTP 回應與標頭；不代表手機、其他來源網域或已驗證 SSE 能成功。
- **建議／未確認**：產品排序、速度候選與必要補查。未知值保留未知，不填入舊價格、推測的資料所在地或虛構的 OAuth。

「最快模型」欄是**具有原生工具呼叫的低延遲候選**，不是全平台速度排名。未測試相同提示、臺灣網路、併發及模型品質，不能證明哪家最快。只提供自然語言 JSON 的模型不算原生工具呼叫；JSON mode 也不等於嚴格 JSON Schema。價格以官方頁當時可讀內容為準；表中 `輸入／輸出` 為 **USD／百萬 token、未命中快取**，除非另標幣別。思考 token、工具回合、快取寫入、加速模式及稅費可能另外計費。

合規判定是本產品對**真實健康／個人資料**的接入門檻，不是法律認證：

| 判定 | 本文件的含義 |
| --- | --- |
| 允許 | 經使用者選定、已確認的純本機／自管路徑，不額外送第三方；仍須原有資料授權與安全設定。 |
| 同意與告知後允許 | 資料處理政策足以提出具體告知，並已滿足該列的帳號、用途、地區、模型、關閉訓練或契約條件；首次外送前另行同意與資料預覽。 |
| 不允許 | 已停服、明確不適合此資料／用途，或關鍵政策、模型能力、資料接收者尚未查明。後者是「待補核」，不是指稱供應商違法；仍可展示資料與連線說明，但停用健康資料送出。 |

不把「使用者按同意」當成供應商禁止事項、必要契約或未查明處理政策的替代品。不把 SOC 2、HDS、HIPAA gap assessment 或 ZDR 字樣當成臺灣健康資料的全面許可。現行專案禁止伺服器持久保存醫療資料與憑證的邊界繼續有效。

## 使用者看到的分級

| UI 分級 | 建議內容與開放條件 |
| --- | --- |
| **推薦** | **Fireworks 開放模型、DeepInfra 自行代管模型**：金鑰接入、政策較清楚、本次 OPTIONS 標頭有利於直連。**Hugging Face**：正式公開 OAuth＋PKCE，限固定已審核的推論商；通過 OAuth、工具與手機驗收後才掛「一鍵連接」。這三項仍須外送同意。 |
| **可用** | **Groq、Cerebras、Together AI、Mistral、Cohere、Perplexity、Scaleway、Featherless、Upstage**：分別須補 CORS、ZDR／訓練設定、契約、地區或模型驗收。**Qwen 國際站**可加入，但須清楚選工作區／地區／部署範圍，不能預選 Global。 |
| **進階** | **Azure OpenAI／Foundry、AWS Bedrock、Vertex AI、Cloudflare Workers AI**；**Ollama、LM Studio、vLLM、llama.cpp**；以及 **Chutes、OVHcloud、Nebius、AI21 的企業／自管方案**。原因是雲端權限、網路、受託處理契約、節點或模型選擇需要額外設定。進階不等於已允許傳送健康資料。 |
| **不允許／待補核** | **DeepSeek 官方直連、Kimi、Qwen 中國站、Volcengine Doubao、MiniMax、Baidu Qianfan、Tencent Hunyuan／TokenHub、StepFun、SiliconFlow、Xiaomi MiMo**：保留目錄，依下表列出的實際缺口停用健康資料。**01.AI 公開 API**已公告停服；**SambaCloud 公開 Preview**官方要求勿用於正式環境。**Replicate 通用社群模型、未知聚合路由、會訓練的折扣方案**不開放健康資料。 |

以上是**上線順序建議**；尚未完成的實測不可顯示「已驗證可連線」。同一品牌可因模型、帳號或部署方式落在不同分級，例如 DeepSeek 權重經 Fireworks 自行代管，適用 Fireworks 的政策，不沿用 DeepSeek 官方 API 的判定。[FW-D] [DI-D] [HF-D] [DS-T] [SN-M]

## 連線方式、模型、工具與成本

通則：下表標示「Key」者，**本次未找到供一般第三方網站代使用者取得付費推論權限的公開 OAuth／PKCE／device code 契約**。供應商網站的 Google／GitHub 登入、企業 SSO、coding plan 登入，不等於我們可使用的推論 OAuth。一般 BYOK 不需要我們註冊 OAuth app；使用者仍須自行開通 API、付款及符合用途條款。未見「需要 app 核准」與已證實「不需要核准」不同，前者不應硬編碼成許可。

`O/T/J/S` 分別表示 OpenAI Chat Completions 格式、原生工具、JSON mode、JSON Schema；`依模型` 必須經模型能力表與合成測試雙重確認，不能只看基底 URL。端點詳見後面的設定表。

### 中國模型開發商及其國際平台

| 項目 | 使用者連線與建鑰引導／app 要求 | 格式與低延遲候選；最低思考／加速 | 使用者成本與限制 |
| --- | --- | --- | --- |
| DeepSeek | Key：Open Platform → API keys → Create → 充值；未見推論 OAuth。**官方條款禁止把金鑰曝露於瀏覽器或其他客戶端程式碼**，即使 CORS 有回應仍不能據此採直連。 | O/T/J；`deepseek-flash`，當次頁面對應 V4.1-Flash-1017；`thinking.type=disabled`，保留思考時最低 `reasoning_effort=low`。JSON Schema strict 另核，不以 J 冒充 S。 | 離峰 **0.15／0.60**，尖峰 **0.30／1.20**；快取另價，尖峰時段依官方 UTC 定義，沒有量測臺灣延遲。[DS-M] [DS-R] [DS-T] |
| Moonshot／Kimi | Key：Kimi API Platform → API Keys → 建立 → 充值；`platform.moonshot.ai` 文件已轉到 `platform.kimi.ai`。未見公開推論 OAuth。 | O/T/J，結構化格式另按官方模型頁；候選 `kimi-k3.1-pro-highspeed`，官方稱同品質約 2–3 倍速；K3.1 最低 `low`，不能關思考。完整 assistant／reasoning 必須回送。 | 按 token＋快取寫入 TTL 計費；本次價格表為空 HTML table，**無法讀取數值，不引用舊 K2 價格**。K2 已不對新戶提供，預計 2026 年底退役。[KM-K] [KM-M] [KM-R] [KM-P] |
| Alibaba Qwen 國際站 | Key：Model Studio → 選地區／工作區 → API Key → 建立；需相同地區的 key 與 workspace endpoint。PAYG、Token Plan、Coding Plan 不可混用。無公開推論 OAuth 證據。 | O/T/J，S 依模型；`qwen3.8-flash` 候選，支援的混合思考模型用 `enable_thinking=false`；不能把所有 Qwen 都套同一參數。預留／專屬吞吐量需另約。 | 地區／部署範圍不同價：所讀區域限定例 **0.15／0.47**；Global 例 **0.113／0.382**。**Global 價格不證明資料留在端點地區**。[Q-K] [Q-O] [Q-T] [Q-R] [Q-P] |
| Alibaba Qwen 中國站 | 中國站帳號、模型開通、工作區 → API Key；實名與付款資格須在控制台核對，不能借用國際站 key。 | O/T；同系列 Flash 候選；區域、模型、能力不可由國際站一律推定。 | 官方國際價格頁列北京 `qwen3.8-flash` **0.113／0.382**；中國站實際帳單幣別、優惠及資格另核。[Q-O] [Q-P] |
| ByteDance Doubao／Volcengine Ark；另列 BytePlus | Key：火山引擎 → 火山方舟 → 開通模型 → API Key／推論接入點；國際 BytePlus ModelArk 是**不同帳號與條款**。未找到一般網站推論 OAuth。 | 方舟 O 格式；候選 Seed Lite／Mini **須先取得當前支援工具的確切 model／接入點 ID**。工具與 thinking／structured-output 支援依版本；本次部分官方文件僅回 JS 殼，不能認證某個 Mini 為最快且支援 T。 | 按模型、輸入／輸出 token、區域與服務層級計費；當前確切候選與價格未完成交叉核對，預設 model 為空、健康功能停用。BytePlus Responses `store` 預設為 true，不可照範例直接用。[ARK-A] [BP-A] [BP-S] |
| MiniMax | Key：API Platform → API Keys → Create → PAYG 餘額；M Plan／coding subscription 不等同任意網站 API 額度。 | O/T；`MiniMax-M3.1-Flash` 最低 `low`，**不能 disabled、不能 none、不能 service_tier**；`MiniMax-M3` 可 `thinking.type=disabled`，可比較其無思考延遲。S 未確認。 | Flash **0.15／0.60**；M3 ≤512K **0.30／1.20**，Priority **0.45／1.80**。M3 Priority 1.5 倍；Flash 不支援該欄。[MM-O] [MM-P] |
| Baidu ERNIE／Qianfan | Key：百度智慧雲 → 千帆 → 開通對應模型 → API Key。舊 AK/SK 換 access token 是 client credential，不是第三方使用者 OAuth。 | O/T；`ernie-5.5-flash-preview` 候選，Preview 不作正式預設；官方 API 的 `thinking_budget`、`thinking_strategy` 對此模型**不支援**，不能憑欄位存在就關思考。J/S 按模型核對。 | 按模型與 token 計費；本次未核到此 Preview 的完整可讀價格，不填歷史 ERNIE-Speed 免費價。[BD-A] [BD-M] |
| Tencent Hunyuan／TokenHub | 舊平台 API Key 管理 → 建立；官方要求新開通轉到 **TokenHub**。舊 TC3 SecretId／SecretKey 簽章不是終端使用者 OAuth。 | 舊 Hunyuan 有 O/T；`hunyuan-functioncall` 是明確工具模型，但不能認為它仍是新平台最快可購選項。新 TokenHub 的端點、當前工具模型、S、價格須重新核對；舊 `enable_enhancement=false` 可減少搜尋延遲，不能當推理開關。 | 依 TokenHub 新帳號模型表計費；舊 API／價格不作新戶預設。舊會話介面另有預下線公告。[TC-O] [TC-L] |
| StepFun | Key：國際 `platform.stepfun.ai` 或中國 `platform.stepfun.com` → API Keys；兩站不得共用所在地與政策推論。 | O/T；`step-3.7-flash` 候選，`reasoning_effort=low`；官方也列較便宜 `step-3.5-flash`。J/S 支援需逐模型確認。 | 3.7 **0.20／1.15**，快取輸入 0.04；3.5 **0.10／0.30**。未確認通用網站可購買的額外加速層級。[ST-O] [ST-M] [ST-P] |
| 01.AI／Yi | **不提供新接入**。官方 2026-08-03 公告：停止新註冊／充值，2026-09-03 24:00 停止公開模型體驗及 API；退款申請至 2026-12-03 24:00。 | 不把歷史 OpenAI 相容端點或 `yi-lightning` 當現役 API。Yi 權重若另行自管，歸入本機／自管方案，另核模型授權。 | 無現役公開 API 報價；企業洽談不代表現成 BYOK 可用。公告正文由官方搜尋可讀內容取得，直接頁面回 HTML 殼，列入來源限制。[YI-N] |

### 美國／歐洲與快速推論

| 項目 | 連線與建鑰引導／app 要求 | 相容性、工具與低延遲候選 | 成本／加速 |
| --- | --- | --- | --- |
| Mistral | Key：Mistral Studio → API keys → 建立；PAYG 先啟用帳務；無公開推論 OAuth 證據。 | O/T/S；小模型候選 `ministral-3b-2512`，非 reasoning instruct 路徑不送 effort。官方模型頁列 GA、Function Calling、Structured Outputs；不能把 Labs／Public Preview 當同等資料政策。 | **0.10／0.10**。平台目錄有 Priority Tier，但本次未讀得完整參數／倍率，先不設加速旗標。[MS-M] [MS-D] [MS-Z] [MS-TR] |
| Cohere | Key：Cohere Platform → API Keys → trial／production key；正式產品應選 production，不能把 trial 當正式授權。 | 官方已有 **OpenAI Compatibility API**，不是必須另寫全部協定；T/S 有官方範例。低延遲候選 `command-r7b-12-2024`；使用相容層，不將原生 v2 欄位直接塞入 O 請求。 | 官方價格頁與 key 類型核對後顯示；本次可讀頁未可靠抽到 R7B 數字，不複製歷史單價。無已確認可用的每請求 priority 旗標。[CO-O] [CO-M] [CO-P] |
| Perplexity | Key：API Portal → Project → API key → 帳務；消費者 Pro 訂閱不等同 API 授權。 | **Agent API／Responses** 可自訂 function tools；不能只沿用「Sonar 會搜尋」就說它能呼叫本站工具。O Responses 相容，canonical `/v1/agent`、alias `/v1/responses`。候選 `openai/gpt-5.6-luna`，模型固定、不採 auto。 | 模型頁此候選 **0.20／1.20**（≤272K）；適用模型 Priority 2 倍、Flex 0.5 倍，工具另費。effort／reasoning 必須依 Agent 與模型契約，不能把 preset low 當全模型最低推理。[PX-O] [PX-M] [PX-P] |
| AI21 | Key：AI21 Studio → Account／API key；企業、VPC、自管另約。未見公開推論 OAuth。 | 官方現役說明偏 **Jamba2 Mini／3B 與私有部署**；本次沒有完成現役 hosted model ID、原生工具及 S 的合約核對。歷史 `jamba-mini` 不能逕作新預設。 | 依平台／雲代管 token 或部署資源計費；官方 usage-cost 未給可引用當前數字。需完成 API 契約後才啟用。[A21-M] [A21-P] [A21-T] |
| Groq | Key：Groq Console → API Keys → Create；必要時升級 Developer／Enterprise。 | O/T/S（依模型）；公開 production 快速候選 **`openai/gpt-oss-20b`，`reasoning_effort=low`**。官方目前把 Llama 8B／70B 標 Enterprise，不用舊的公開免費 8B 假設。 | **0.17／0.36**；官方標稱 1000 token/s，120B 500 token/s。Performance tier 另核資格／價格；Flex／Batch 不適合互動時限。[GQ-K] [GQ-O] [GQ-M] [GQ-T] [GQ-R] |
| Cerebras | Key：Cloud Console → API Keys → Create → PAYG；專屬部署另約。 | O/T/S；**`gpt-oss-120b`，effort=low** 為吞吐量候選；**`qwen-3.8-27b`，effort=none** 可比較免思考 TTFT。官方約 3000／1850 token/s，非臺灣端對端數據。 | 按 token／方案；本次 pricing 頁的動態單價不可讀，不能沿用 2025 報價。Dedicated 可保留容量，需業務約定。[CB-K] [CB-O] [CB-M] [CB-T] [CB-R] [CB-P] |
| SambaNova | Key：SambaCloud → API keys and URLs；SambaStack 由管理員提供。 | O/T/J；現列 `gpt-oss-120b`、`MiniMax-M3.1-Flash`、`gemma-4-31B-it`、`GLM-5.3`。最低 effort 依模型；GLM 低延遲用 low。工具頁對 GPT-OSS 建議 high 以改善品質，不能只為快而宣稱 low 已驗證可靠。 | 公開 SambaCloud **全部列 Preview，官方要求勿用於正式環境**；費率／容量看帳號。正式用途改評估契約式 SambaStack，不能用歷史 Llama 8B 速度宣傳作驗收。[SN-K] [SN-M] [SN-T] |

### 聚合、代管與新增候選

| 項目 | 連線與建鑰引導／app 要求 | 格式、速度候選、思考與加速 | 成本 |
| --- | --- | --- | --- |
| Together AI | Key：Together → Project → API Keys；Together Link 的 launcher 仍使用 key，**未證實為一般網站 OAuth**。 | O/T/S；`zai-org/GLM-5.3-Flash` 或 DeepSeek Flash 候選。effort 逐模型核對；不把整个平台設定為 none。Provisioned throughput 可另購。 | GLM Flash **0.15／0.50**；美國限定同模型 **0.1875／0.625**。新組織 ZDR 預設開啟，仍須核對舊帳號。[TG-O] [TG-M] [TG-D] [TG-Z] |
| Fireworks | Key：Fireworks → API Keys → Create；無一般網站 OAuth 證據，Nexus 登入不作為推論委派契約。 | O/T/S；`accounts/fireworks/models/glm-5p3-flash` 候選；DeepSeek V4.1 Flash 亦可明確關思考。Standard／Priority／Fast／Ultra-fast 是**不同模式**；Priority 較不易被拒收，不承諾必然加快解碼。 | GLM Flash Standard **0.15／0.50**、Priority **0.1875／0.625**；DeepSeek Flash 1017 Standard **0.30／1.20**、Ultra-fast **1.20／4.80**。模型模式支援及路由語法逐一核對。[FW-O] [FW-P] [FW-S] [FW-D] |
| DeepInfra | Key：Dashboard → API keys／tokens → 建立。 | O/T/S（模型支援不同）；本次另讀公開官方 model registry，`openai/gpt-oss-20b` 明列低延遲、function calling、structured outputs，可作候選；`reasoning_effort=low`，none 支援須逐模型再核。不是全平台最快實測。 | 此候選 registry 報 **0.03／0.14**，cached input 0.015。Google／Anthropic 轉送模型另有上游政策，不能混入自行代管白名單；registry 的 owned_by 也不能單獨證實實際運算接收者。[DI-A] [DI-K] [DI-T] [DI-R] [DI-M] [DI-D] |
| Hugging Face Inference Providers | **正式 OAuth/OIDC：public app＋PKCE、device code**，scope `inference-api`；亦可 Fine-grained token → Inference Providers。app 可在設定註冊；文件另有 CIMD 自動建立方式，不需把 client secret 放前端。 | O/T/S 依最終模型／推論商。候選固定模型＋固定供應商 suffix；**不預設 `:fastest`／auto**。當前 HF 語言模型路由由 OpenRouter 執行；供應商 suffix 失敗即報錯，不替換接收者。 | 依推論商價格，官方稱無加價；方案 credits／餘額與模型授權另核。`inference-api` 會代表使用者消費額度，必須清楚告知。[HF-O] [HF-A] [HF-R] [HF-P] |
| Novita | Key：Console → API Keys → 建立／設定模型存取與費用上限。 | O/T/S，model list 回 token 價格；最快工具模型須由當前 registry 選取並驗證，預設留空。不能把任意上架模型當 Novita 自行代管。 | 每模型輸入／輸出價；本次沒有取用認證 registry，未填單價。第三方 APIs 可有不同留存／訓練條款。[NV-A] [NV-M] [NV-T] [NV-D] |
| SiliconFlow | Key：`.com` 國際站或 `.cn` 中國站 → API Keys；兩站分開設定。未見推論 OAuth。 | O/T/response_format；候選 `Qwen/Qwen3-8B`，支援時 `enable_thinking=false`。S 不能由 response_format 欄位存在一概推定。模型清單含免費與 Pro 變體，須核 key 可用模型。 | 每模型 token 價與充值方案；本次未取得可可靠引用的即時單價。國際頁仍可能保留歷史能力清單，不以模型大小直接認定最快。[SF-A] [SF-D] |
| **Chutes（新增）** | Key：Dashboard → API keys；**正式 Sign in with Chutes／authorization code＋PKCE**，`openid profile chutes:invoke`。需註冊 app／redirect URI；官方交換範例包含 client secret，**public SPA 免 secret 能力尚待核對**。 | O/T/S 依模型；public LLM endpoint 與自訂 chute 不同。不要由 TEE 後綴推論全鏈路／所有節點同一政策。候選模型／加速以即時 registry 為準，預設留空。 | PAYG／方案與模型價；未完成當前最快工具模型價核對。需要 token broker 時只做短暫交換，不可因此建立健康資料中繼。[CH-O] [CH-D] |
| **Featherless（新增）** | Key：Account → API keys → 建立；未找到一般網站推論 OAuth。 | O/T，模型相容性限制；S 另核。先用支援工具的 instruct 模型合成驗收，預設留空；不把 40,000+ 模型全列為可用工具模型。 | 訂閱／PAYG credits 與 concurrent units；本次方案頁無可引用固定數字，選方案後顯示實價。[FT-K] [FT-T] [FT-P] |
| **Scaleway（新增）** | Scaleway Console → IAM application／API key → 限制 Generative APIs 權限。不是公開推論 OAuth。 | O，T/S 依模型；quickstart 用 `llama-3.1-8b-instruct`，**只是範例，不證實目前最快或其工具支援**，預設留空。Dedicated 可減少共用資源變動。 | Serverless token 價、Dedicated 資源費；不要沿用產品舊「beta 免費」文案。[SC-K] [SC-D] |
| **Replicate（新增）** | Account → API tokens；本次未找到可讓一般網站上線使用的正式公開推論 OAuth 契約。 | 原生 Predictions／stream／cancel，不當作通用 O/T。模型 input/output schema 各異；需專屬 adapter，尚未選定有合格原生工具能力的模型。 | 每模型 token 或硬體秒數；可能冷啟動。一般社群模型不進速度／健康資料預設清單。[RP-K] [RP-D] |
| **Nebius Token Factory（新增）** | Console 註冊／開帳 → API key；Google／GitHub 登入不是委派推論 OAuth。 | O/T/S 文件齊備；使用者應由當前 model list 選工具模型，預設留空；Dedicated 可保留資源。 | 按模型／部署；本次未讀得完整資料政策與最快模型報價，停用健康資料而保留進階候選。[NB-K] [NB-T] [NB-J] |
| **OVHcloud AI Endpoints（新增）** | Public Cloud 專案 → AI Endpoints → API key／token；無公開推論 OAuth 證據，詳細 key 權限待核。 | 官方確認 OpenAI 相容；T/S 與當前最快模型未核，預設留空。 | 按 token；正式方案、模型實價及帳號資格待核，產品頁的 SLA 不等於模型延遲 SLA。[OV-A] |
| **Upstage／Solar（新增）** | Console → API keys；無公開推論 OAuth 證據；韓國區 Closed Beta 須業務核准。 | O/T/S；`solar-mini-4-5` 候選，2026-12-03 起舊 `solar-mini-4` alias 轉此版本；最低 reasoning 控制尚待核對，不自行填 none。繁中品質未測。 | Mini 官方標價 **0.10／0.40**，cached 0.01；促銷另核。拒絕 `-contributor` 變體供健康資料使用。[UP-K] [UP-M] [UP-C] [UP-R] |
| **Xiaomi MiMo（新增）** | 官方 API 平台已有帳號／key 與 OpenAI 相容說明；本次文件重導至 `mimo.mi.com` 後只回 JS 殼，未核對當前 key 建立路徑與 app 條款。 | 先前官方索引有工具與 reasoning 回送說明，但本次**不能認證當前最快模型、禁用思考參數、S、現役端點**；全部留空。 | 模型／區段 token 價待查，禁止以限時免費文章當現行價。[MI-A] |

### 雲端平台與本機／自管

| 項目 | 使用者連線與 app／管理員要求 | 介面、低延遲候選與費用 |
| --- | --- | --- |
| Azure OpenAI／Microsoft Foundry | 資源 → Keys and Endpoint → deployment；或 **Microsoft Entra OAuth＋PKCE**、指定 tenant/resource scope、推論 RBAC。OAuth app 要註冊，租戶政策可能要求管理員同意；OAuth 登入不會替使用者建立付費資源。 | Azure OpenAI v1 可共用 O/T/S adapter，`model` 是 deployment name。建議由使用者部署當地可用的低延遲小模型，不硬填全球通用最快 ID；Foundry 非 Azure 售出模型另核。費用依模型、區域、Standard／Provisioned，未取得使用者部署不能給單一價格。[AZ-A] [AZ-D] |
| AWS Bedrock | **短期 Bedrock bearer API key**（最多 12 小時／session 剩餘期間）優先；Console → API keys → Short-term → Generate。另有長期探索 key、IAM／SigV4、Cognito／STS federation；不要請一般使用者貼 root access key。 | 已有 **OpenAI Chat Completions**：優先 `bedrock-runtime.{region}.amazonaws.com/openai/v1`；GPT-OSS 有 T，S 逐模型確認。Converse／ConverseStream 仍需獨立事件轉換。候選 GPT-OSS／Nova 小模型須核區域和工具能力；on-demand、latency-optimized、reserved 等資格／價格依模型，不預設通用 performance flag。[AWS-A] [AWS-K] [AWS-D] [AWS-S] |
| Google Vertex AI | GCP 專案 → billing → 啟用服務 → IAM／OAuth access token；Google OAuth＋PKCE 要註冊 app／redirect，外部敏感 scope 可能驗證／管理員核准。不把 service-account 私鑰放瀏覽器；Express mode key 與完整 Vertex IAM 分開。 | Gemini 原生 T/S 可用專屬 adapter；官方也有 OpenAI compatibility，依 project/location/model 使用。選當前區域可用 Flash／Flash-Lite 並核 native tools，effort 依 Gemini 世代；費用依模型、區域、token、grounding、快取／Provisioned，不能使用 AI Studio 免費政策推定。[VX-A] [VX-D] |
| Cloudflare Workers AI | Dashboard → Account ID → API Tokens → 限定 Workers AI 權限；API key／token 是主要路徑，本次未找到一般網站委派推論 OAuth。自建 Worker 需要使用者雲端帳號／部署，不是免費無條件代理。 | O/T，S 依模型；可選 `@cf/openai/gpt-oss-20b` 等**須先核當前模型頁 T 與 reasoning 契約**。原生 `/ai/run` 與工具格式不一時需包裝；模型完整名稱保留。每天 10,000 neurons 額度，超過須 Paid，**0.011 USD／1,000 neurons**；模型 token 對應表另算。[CF-A] [CF-T] [CF-P] [CF-D] |
| Ollama | 純本機不需雲端 OAuth／供應商 key；LAN／tunnel 必須自行加存取控制，`OLLAMA_ORIGINS` 只管來源，不是身分驗證。雲端 Ollama 是另一項服務，不能標成本機。 | O 子集＋原生 `/api/chat`；native tools 及 structured output 依模型。選本機已載入的工具模型，思考控制按模型／介面；原生工具 arguments 可為 object，需正規化。軟體無推論 token 帳單，使用者負擔硬體／電力／tunnel；預熱與硬體決定速度。[OL-A] [OL-T] [OL-N] |
| LM Studio | Server → Require Authentication → token；Serve on Local Network；Enable CORS。無 app 註冊；LAN 位址不是手機的 localhost。 | O/T/S，官方工具支援有 native／相容處理差異，必須選原生工具模型。固定模型、避免 JIT 冷載入；費用為硬體、電力／部署成本，實際軟體商用條款另核。[LM-A] [LM-T] [LM-N] |
| vLLM | 使用者管理 server／`--api-key`、反向代理與精確 CORS origin；無平台 OAuth。 | O/T/S；auto tool choice 需要對應 parser／chat template，不能只傳 tools。候選為使用者硬體能常駐的小型 instruct 模型；effort 由模型 template／版本決定。推測式解碼／量化須驗證工具正確率；成本為 GPU、主機／電力。[VL-A] [VL-T] |
| llama.cpp server | 自管 `--api-key`／key file，支援 TLS key/cert 與精確 CORS flags；無 app 註冊。 | O/T／schema 能力依 template；原生 function calling 需對應模型與 Jinja template。選硬體能常駐的 GGUF 工具模型；不要以任意聊天模型代替。成本為硬體、電力，speculative decoding 是否有效需實測。[LC-A] |

## 資料政策、地區、年齡與臺灣資格

全表共用的 **TW?／A?** 是逐列的未解問題：本次未使用臺灣帳號註冊、付款、實名或推論，未取得可證實該列完整臺灣資格／年齡規則的官方清單；**HTTP 可達、介面有繁中、接受國際信用卡，不證明臺灣帳號可購買或可用於此用途**。這些值不能在程式轉成 `supported=true`。列出國際站僅表示有可調查的正式接入入口。建議產品先限有締約能力的成人；這是產品建議，不能取代各供應商年齡條件。

`待補核` 的判定包含敏感／健康資料適用條款與受託處理關係未確認；缺少明示禁止，不等於已獲准。若法律或契約需要 DPA／BAA／其他文件，必須完成相應契約；臺灣個人使用不應一律套用美國 BAA 義務，也不能因不適用 HIPAA 就忽略健康資料條件。

| 項目 | API 留存／訓練／ZDR；健康資料與所在地 | 年齡／地區／臺灣；健康資料判定 |
| --- | --- | --- |
| DeepSeek 官方 | Open Platform terms 把下游個資責任交給開發者；消費者 privacy 不覆蓋所有下游處理。該 policy 說服務非設計用於敏感資料（含健康），可用於改善／訓練、提供 opt-out，不能由此推定 API 已 ZDR。中國業者與跨境風險須告知，API 具體留存／受託政策尚缺。 | 條款提未滿 18 歲須監護人；TW?。**不允許（目前）**；可推薦在政策清楚的非中國代管商使用同權重，不能靠同意解除未知 API 政策。[DS-T] [DS-D] |
| Kimi | 最新國際 policy：適用中國大陸以外使用者，但排除其代表企業客戶處理的部分；一般內容可用訓練且可要求 opt-out。**不可把一般消費者 policy 的訓練／保留說法直接當企業 API 契約**。API 自動 prefix cache 有 5m／1h TTL；這不是完整留存期限。所在地／API ZDR 未確認。 | 一般 policy 禁 13 歲以下；API 締約年齡／TW?。**不允許（待取得 API 專用資料處理與地區依據）**，不直接將國際站稱為中國託管。[KM-D] [KM-P] |
| Qwen 國際 | 無另外同意不以業務資料訓練；預設 prompt／response 最多 30 天，安全／法律例外。企業可申請 workspace ZDR，僅涵蓋特定模型／區域；有最長 24 小時加密暫存，安全標記內容可能保存至 2 年；**ZDR workspace 呼叫不支援 ZDR 模型仍會照一般政策處理，不會阻擋**。不能把商標 ZDR 解讀為所有內容立即歸零。 | Singapore／US／EU／HK／Tokyo 端點與 deployment scope 要分開；TW?／A?。**同意與告知後允許**，需確認敏感用途／契約及區域；Global 先停用，ZDR 要有生效證據。[Q-D] [Q-O] [Q-P] |
| Qwen 中國 | 北京端點為中國處理候選；**國際站 ZDR 政策明確限定國際站與非中國大陸區域，不能套用中國站**。中國站 API 的訓練、留存、健康限制及實名資格本次未取得完整依據。 | TW?／A?；**不允許（待補核）**，不能只有「資料送中國」勾選框就啟用。[Q-D] [Q-O] |
| Doubao／Ark | 中國方舟與國際 BytePlus 分開。BytePlus 官方條款可讀索引說未 opt-in 不訓練，安全／除錯可保留；資料頁索引列安全觸發內容在馬來西亞 180 天，但本次直接頁只回 JS 殼，**不視為已完整確認現行政策**。中國方舟政策未核齊，不能套 BytePlus。 | 各站 TW?／A?、中國站實名資格未核。**兩站均不允許（待正文／合約與現役模型補核）**；BytePlus 也不能只因國際域名就保證無跨境。[ARK-A] [BP-D] [BP-T] |
| MiniMax | 已抓取 API Privacy Policy，但直接頁沒有可讀正文；官方索引列 input/output、必要期間保留及跨境，不能證實 API ZDR、精確地區或適用健康資料條款。`.io` 與中國站分開。 | TW?／A?；**不允許（待 API 政策正文／契約補核）**，不以便宜／快作政策替代。[MM-D] |
| Baidu Qianfan | API／模型文件證實技術介面，**本次未取得足夠的 API 留存、訓練 opt-out、ZDR、健康用途及資料地域合約**；中國端點與國際銷售頁不是同一政策證據。 | TW?／A?／實名付款資格未知；**不允許（待補核）**。[BD-A] [BD-M] |
| Tencent Hunyuan／TokenHub | 舊文件不足以認證新 TokenHub 的資料接收方、留存、訓練／ZDR／健康限制及所在地，不能將老產品設定遷移當成政策延續。 | TW?／A?；**不允許（待新服務契約與端點核對）**。[TC-O] [TC-L] |
| StepFun | 國際 policy 說伺服器在美國、有關係企業／跨境存取；IP 保留 3 年；startup／early-access API 分享可含 prompt、output、logs，供評估、改善、訓練／微調。一般受託處理範圍另約，沒有普遍 API ZDR 證據；中國站不能套美國位置。 | TW?／A?；**不允許（待正式 API 非訓練／留存與健康用途契約）**，並禁止 early-access 資料分享方案處理健康資料。[ST-D] |
| 01.AI | 公開 API 已公告停止，無可用現役資料處理途徑；企業新合約需另案調查。 | **不允許（公開 API 停服）**。[YI-N] |
| Mistral | API 通常保留 30 天監控濫用，法律例外；PAYG 的 ZDR 需申請核准且只涵蓋無狀態端點。**訓練 opt-out 與 ZDR 是不同控制**；Free 可訓練，Labs／Public Preview 不受一般訓練 opt-out 保護。所在地依實際 regional endpoint 核對，不能只寫法國公司＝全歐盟。 | TW?／A?；GA、關閉訓練、適用 DPA 與留存告知完成後 **同意與告知後允許**；已核准 ZDR 才顯示該標籤。[MS-D] [MS-Z] [MS-TR] |
| Cohere | SaaS prompt／generation 通常 30 天，法律／濫用例外；Data Controls 關閉訓練僅影響之後資料，已同意訓練者可另外保留。ZDR 需申請／資格審核；私有部署／第三方雲部署政策不同。官方要求送自己終端使用者個資前索取 DPA。 | TW?／A?、SaaS／Model Vault 地區另核；**同意與告知後允許**，須 production 授權、訓練關閉、DPA／健康用途條件完成。[CO-D] |
| Perplexity | API 預設不訓練，**ZDR 不是一般文字 API 預設**；須合資格、書面協議＋帳號設定，且不是每個模型可 ZDR。第三方模型條款另適用；一般留存沒有統一數字，本次不填舊「全面 ZDR」說法。 | TW?／A?、實際模型上游與地區須告知。完成適用 DPA／模型政策後 **同意與告知後允許**；未知留存或上游則停用。[PX-D] |
| AI21 | 官方 Model Terms 的 **Traceless Operations 必須在 Order 指定**，再用雙方約定參數；不能擅自送 `retain:false` 當成已 ZDR。DPA／必要 BAA 有單獨條款；自管 Jamba 可減少供應商接觸。 | TW?／A?，所在地依合約／部署。**hosted 目前不允許（待 API 與資料契約補核）**；已確認純自管可走本機規則。[A21-T] [A21-M] |
| Groq | 推論一般不保留內容，可靠度／濫用除錯可保留最多 30 天；所有客戶可在 Data Controls 啟用 ZDR，會停用依賴內容保存的功能；usage metadata 仍收集。內容保存位置為美國 GCP；快取是易失性記憶體，不能稱為完全沒處理資料。 | TW?／A?，模型授權另核。**同意與告知後允許**，建議要求 ZDR 啟用並停用 batch／fine-tuning；CORS 缺口未解不得冒充已直連。[GQ-D] |
| Cerebras | 官網 privacy 說不保留 inference inputs/outputs，但明確排除其代表客戶作 processor 的部分；**這份網站 policy 本身不足以證實企業 API 的所有契約承諾**。billing／操作 logs 非 ZDR 全刪；精確地區與健康用途需取得適用 API terms。 | TW?／A?；**不允許（健康資料契約待補核）**，可列可用頁的合成速度測試候選。[CB-D] |
| SambaNova | 公開 Preview 的正式用途限制已足以阻擋，不以未知的 no-training／ZDR 假設解禁。SambaStack 的地區、資料持久化、契約須逐部署查。 | TW?／A?；**公開 SambaCloud 不允許正式健康產品**；企業 Stack 另評估。[SN-M] [SN-K] |
| Together AI | 新組織預設 ZDR；舊組織須關 Prompt storage。訓練另為 opt-in。開 passthrough 需要開 prompt storage，**不是全部上架模型都有相同 ZDR**。US-only endpoint 有加價；一般端點不能保證 US-only。 | TW?／A?；非 passthrough、關 storage／訓練、核模型與地域後 **同意與告知後允許**。[TG-D] [TG-Z] [TG-M] |
| Fireworks | 開放模型預設不記錄 prompt／generation，未 opt-in 不持久保存；易失性 prefix cache 可能保留數分鐘；metadata 仍有。Batch 與 Responses `store=true` 例外，後者最長 30 天、預設 true。企業 ZDR policy 可拒絕會保存的請求。 | TW?／A?，精確地區依 US-only 模型／企業 location。**同意與告知後允許**，優先無狀態 Chat Completions、開放模型、停用資料分享。[FW-D] [FW-P] |
| DeepInfra | 自行代管 inference 不把 inputs／outputs 寫磁碟、不用來訓練，不記錄內容；metadata 仍記錄。**Google／Anthropic 轉送例外**、bulk inference／圖像輸出有不同保存機制；不寫「所有 DeepInfra 都 ZDR」。 | TW?／A?、精確機房所在地未在所讀頁完整確認；必要地域要求未滿足則停用。一般自代管文字模型、適用健康條件確認後 **同意與告知後允許**。[DI-D] |
| Hugging Face | HF router 不存 request/response、不用於訓練；除錯 metadata 最多 30 天，不含 user data／token。**上游還含 OpenRouter 與最終推論商**；需要每層資料條款，HF 的政策不能替代下游。固定 suffix 不自動 fallback，利於限定接收者。 | TW?／A?、gated model license／地區限制另核。完整路由、目的地與最終模型通過才 **同意與告知後允許**；無法固定／查明上游則不允許。[HF-D] [HF-R] |
| Novita | 官方 Trust FAQ 的不留存／不訓練承諾限 **Novita-Managed Models**；2026-11-27 Terms 明列第三方 API 可依各 Model Terms 留存、審查或訓練。一般 privacy 又排除受託內容，不能只看其中一頁。需確認模型屬性、所在地、健康用途契約。 | **18 歲以上**；TW?。**目前不允許（待選定 managed 模型、政策與地區補核）**；不能因一個平台 key 就把全部模型解禁。[NV-D] [NV-T] |
| SiliconFlow | 國際 `.com` policy 主體為新加坡公司，Interaction Data 按指示處理，仍有必要期間／法律保存、跨境條款；沒有明確一致的 API retention／ZDR 承諾。**新加坡公司不證明推論在新加坡**；中國 `.cn` 政策尚未核正文。 | TW?／A?；**不允許（兩站均待 API 處理、訓練、地區與健康用途補核）**。[SF-D] |
| Chutes | public LLM FAQ 說不 log/store/persist API 內容；自訂 chute 作者可能不同。去中心化 GPU operators 與 TEE 範圍需另核，不能宣稱固定 EU／US。OAuth 不解決資料所在地與節點責任。 | TW?／A?；**目前不允許健康資料**，待正式資料契約／節點區域／模型白名單驗證；UI 列進階。[CH-D] |
| Featherless | 官方 API Privacy and Logging 說不記錄／保存 chats、prompts、completions。未由此獨立證明企業受託處理、訓練政策、地域與所有模型授權。 | TW?／A?；**完成適用契約／健康條件及地域核對後同意與告知後允許**；現在先合成驗收。[FT-D] [FT-T] |
| Scaleway | 預設 ZDR／不訓練，服務異常或惡意流量可暫存完整 HTTP request **最多兩週**；統計／metadata 最多六個月；prefix/KV cache 暫時、專案隔離。官方政策列巴黎／法國。 | TW?／A?；**同意與告知後允許**，明示兩週例外；不是「歐盟就絕不留存」。[SC-D] |
| Replicate | API predictions 的 input/output/files/logs 預設在一小時後刪除；web UI 建立的 prediction 政策不同；應用可能自行取得檔案／模型程式可有別的外連。沒有全模型健康資料合約／ZDR保證。 | TW?／A?／模型條款不同；**通用社群模型目前不允許健康資料**；專用 deployment 若另評估，仍需專屬 adapter 與契約。[RP-D] [RP-K] |
| Nebius Token Factory | 技術文件不足以確定所有 API 類型的留存、訓練、ZDR、所在地與健康用途；不能把 dedicated GPU 當資料處理契約。 | TW?／A?；**不允許（待政策補核）**，進階候選。[NB-K] [NB-T] |
| OVHcloud | 官方產品頁稱 EU hosted、ZDR 僅保留計費資料、HDS 等認證；仍需具體 DPA、模型處理及年齡／帳號條款，不能由認證自動取得本產品的健康用途許可。 | TW?／A?；**不允許（待契約與工具模型補核）**，進階候選。[OV-A] |
| Upstage | standard API 不存／不用訓練，除非必要服務另明示；**Contributor 會存完整請求／回應一年並訓練**，opt-out 原始資料五日內刪除，不適用本產品健康資料。Korea endpoint 是 Closed Beta、另需准入；全球端點不等於韓國限定。 | TW?／A?；standard、核模型／健康契約／地域後 **同意與告知後允許**；Contributor **不允許**。[UP-K] [UP-C] [UP-R] |
| Xiaomi MiMo | 官方文件有重導與不可讀正文；API 留存、訓練、ZDR、所在地與敏感用途未確認，不能以中國品牌或國際域名任一項直接判斷所有處理地區。 | TW?／A?；**不允許（待補核）**。[MI-A] |
| Azure OpenAI／Foundry | Azure 售出模型不向模型開發商提供 prompt／response，不以此訓練基礎模型；安全監控、stateful APIs 仍可能保存。Global／DataZone／regional deployment 不同。2026-11-01 後推出模型的 Modified Abuse Monitoring 將於未來另公告日期停止適用，不能承諾舊核准永久覆蓋新模型。 | TW?／A?、subscription／RBAC／區域模型權限；**同意與告知後允許**，須確認實際 deployment、監控／保存與健康契約。[AZ-D] |
| AWS Bedrock | 模型商無 deployment account／客戶 prompt 存取權；不得把這句改成永遠不存。官方 abuse policy 對部分 OpenAI 非 OSS 模型保留 classifier-flagged 內容最多 30 天，ZDR 依資格；GPT-6 Cyber 強制保留。關掉自行設定的 invocation logging，跨區 inference profile 另告知。 | TW?／A?、IAM／付款／model access；**同意與告知後允許**，選已核對的 OSS／模型政策與 region，不開未知跨區路由。[AWS-D] [AWS-S] |
| Vertex AI | 無事先許可不訓練；abuse monitoring、grounding、快取、stateful 功能可保留；不同模型／Advanced AI 附約可能使 ZDR 不可得。**store:false 不是專案 ZDR 開關**；global endpoint 不保證地區限定。 | TW?／A?、專案帳務／IAM／模型 region；**同意與告知後允許**，逐模型及功能核 ZDR／保留／地域。[VX-D] |
| Cloudflare Workers AI | standard stateless inference 不保存完成後內容、不訓練；metadata 仍有，法律／安全例外。AI Gateway logging/cache、R2/KV／Vectorize、batch等另有持久化；全球 edge 不等於臺灣限定。 | TW?／A?；**同意與告知後允許**，需限定 token、關所有內容日誌／cache，不能套用到第三方模型 Gateway。[CF-D] |
| Ollama | **純本機模型**由使用者控制；檢查 server logs、模型來源與 tunnel 的記錄設定。`ollama.com` 雲端端點不能沿用純本機判定。 | 臺灣可自行部署不等於每個模型 license／年齡均無限制；**純本機允許**，LAN／tunnel 另告知實際經過主機。[OL-A] [OL-N] |
| LM Studio | 純本機推論不必把內容交模型供應商；仍須審核本機 logs、遠端 MCP、stateful chat 與連線軟體。只開必要 Chat Completions，不開任意 MCP 權限。 | 模型 license／軟體授權另核；**已確認純本機允許**；LAN／tunnel／雲主機再按實際接收者告知。[LM-A] [LM-T] [LM-N] |
| vLLM | 管理者控制模型、logs、request logging、快取與主機；「開源」不能保證部署者不記錄。使用純推論 API，不把報告放 tracing／OpenTelemetry。 | 模型授權／主機地區由部署者提供；**已確認純自管允許**。[VL-A] [VL-T] |
| llama.cpp | 本機 server 與 GGUF 權重不要求雲端服務；反向代理、tunnel、server tools／MCP 仍可能外送，應停用不必要功能並核 logs。 | 模型 license／主機地域由部署者提供；**已確認純自管允許**。[LC-A] |

## 瀏覽器直連證據與中繼條件

觀察時間：2026-12-03 Asia/Taipei；同一 Windows 主機、同一出口。每個請求皆為 OPTIONS，`Origin: https://healthbank.invalid`、`Access-Control-Request-Method: POST`、`Access-Control-Request-Headers: authorization,content-type`，**未帶 Authorization、Cookie、request body**。每端點 15 秒 timeout、最多 6 個同時探測。未探測帶工作區／帳號的動態端點或任何 LAN 主機。

`H+` 表示成功狀態且已觀察到有利的 ACAO、明列 Authorization 與 Content-Type；它只讓該端點成為直連候選。`H?` 表示標頭／狀態有缺口。`H-` 表示本次 preflight 未取得可用結果，不代表全球／所有瀏覽器永遠封鎖。**Access-Control-Allow-Headers: * 不包含 Authorization 的萬用授權**；Authorization 需明列，不能因 status=204 判定可用。[WEB-F]

| 探測 endpoint（POST 路徑） | status／關鍵標頭觀察 | 直連／中繼建議 |
| --- | --- | --- |
| `api.deepseek.com/chat/completions` | 200，回顯 Origin；POST；明列兩標頭，H+ | 技術候選，但條款仍禁止 client key；先不允許此接入，不能以 CORS 越過條款。[DS-T] |
| `api.moonshot.ai/v1/chat/completions` | 204，回顯 Origin；POST；明列兩標頭，H+ | direct 候選；新域名／實際 key 的 success/error/SSE 尚未測。 |
| `dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions` | 200，回顯 Origin；允許 POST 與兩標頭，H+ | **只測舊國際域名**；不證明新 workspace URL 相同。 |
| `dashscope.aliyuncs.com/compatible-mode/v1/chat/completions` | TLS handshake timeout，H- | 不判定 CORS 拒絕；新中國工作區端點未測。 |
| `ark.cn-beijing.volces.com/api/v3/chat/completions` | 200，回顯 Origin；POST 與兩標頭，H+ | 僅技術候選；政策／現役工具模型仍阻擋健康使用。 |
| `api.minimax.io/v1/chat/completions` | 200，ACAO `*`，POST 與明列 Authorization／Content-Type，H+ | direct 候選，仍須政策與 success/SSE 驗收。 |
| `qianfan.baidubce.com/v2/chat/completions` | 200，ACAO `*`，methods POST/GET，**allow-headers `*`**，H? | 不能認證 bearer direct；需供應商明列 Authorization 或再驗證／評估中繼。 |
| `api.hunyuan.cloud.tencent.com/v1/chat/completions` | 404，回顯 Origin、兩標頭，無 methods，H- | 舊服務，不因有 CORS header 認定現役；新 TokenHub 未測。 |
| `api.stepfun.ai/v1/chat/completions` | 401，無 CORS 標頭，H- | 無憑證路徑未通；授權成功路徑未知，可能需中繼。 |
| `api.mistral.ai/v1/chat/completions` | 200，ACAO `*`；POST、兩標頭，H+ | direct 候選。 |
| `api.cohere.com/v2/chat` | 200，ACAO `*`；POST、兩標頭，H+ | 此列僅證實 native v2；相容層的獨立追加結果見下一列。 |
| `api.cohere.ai/compatibility/v1/chat/completions` | 追加探測 200，ACAO `*`；POST、明列兩標頭，H+ | 相容層另測取得 direct 候選證據；仍未做授權 POST／SSE。 |
| `api.perplexity.ai/v1/responses` | 204，ACAO `*`；POST、兩標頭，H+ | Responses direct 候選。 |
| `api.ai21.com/studio/v1/chat/completions` | 403，無 CORS 標頭，H- | 可能 edge／授權限制，現役 API 與政策未核。 |
| `api.groq.com/openai/v1/chat/completions` | 403，無 CORS 標頭，H- | 本出口未過，需實際網站瀏覽器驗收；不得宣稱「Groq 不支援 CORS」或直接強制 proxy。 |
| `api.cerebras.ai/v1/chat/completions` | 200，ACAO `*`；POST、兩標頭，H+ | direct 候選。 |
| `api.sambanova.ai/v1/chat/completions` | 200，無 CORS 標頭，H- | OPTIONS 200 本身無效，公開 Preview 也非正式候選。 |
| `api.together.xyz/v1/chat/completions` | 403，無 CORS 標頭，H- | 所測舊域名不足認證新官方域名；獨立追加結果見下一列。 |
| `api.together.ai/v1/chat/completions` | 追加探測 403，無 CORS 標頭，H- | 新官方域名本出口也未取得可用 preflight；仍不能推論所有瀏覽器／出口皆封鎖。 |
| `api.fireworks.ai/inference/v1/chat/completions` | 200，ACAO `*`；POST、兩標頭，H+ | direct 優先候選。 |
| `api.deepinfra.com/v1/openai/chat/completions` | 200，ACAO `*`；POST、兩標頭，H+ | direct 優先候選。 |
| `router.huggingface.co/v1/chat/completions` | 200，ACAO `*`、明列兩標頭，未回 methods，H? | 保留實際 POST／SSE gate，不把缺 methods 單獨當永久拒絕。 |
| `huggingface.co/oauth/token` | 200，ACAO `*`；POST、兩標頭，H+ | 僅 token endpoint preflight，不證明 PKCE／scope／付費推論成功。 |
| `api.novita.ai/openai/chat/completions` | 403，ACAO `*`，缺 allow-headers，H- | 不足認證 direct；不要將 ACAO 單獨當通過。 |
| `api.siliconflow.com/v1/chat/completions` | 204，ACAO `*`；POST，**allow-headers `*`**，H? | bearer direct 未證實；需要明列 Authorization。 |
| `api.siliconflow.cn/v1/chat/completions` | 同上，H? | 中國站另外核政策與 preflight。 |
| `llm.chutes.ai/v1/chat/completions` | 204，ACAO `*`；POST；allow-headers `*, Authorization`，H+ | direct 候選；節點／政策／public OAuth 缺口仍在。 |
| `api.chutes.ai/idp/token` | 204，ACAO `*`；POST；`*, Authorization`，H+ | 不證明可免 secret 交換；不能在 SPA 內藏 client secret。 |
| `api.scaleway.ai/v1/chat/completions` | 200，回顯 Origin；POST、明列兩標頭，H+ | direct 候選，使用最小權限專用 key。 |
| `api.replicate.com/v1/predictions` | 200，無 CORS 標頭，H- | 技術／模型／政策需另外設計，非預設。 |
| `api.featherless.ai/v1/chat/completions` | 204，回顯 Origin；POST、兩標頭，H+ | direct 候選。 |

Azure／AWS／Vertex／Cloudflare 的 account／workspace 端點、本機 server、Upstage／Nebius／OVH／MiMo 本次未做 OPTIONS。要在**實際 HTTPS 網站 origin、正式公開 app registration、使用者自己操作的帳號**驗收 authorize/token、credentialed POST、工具回合與 SSE success/error；失敗不能自動上傳健康資料重試其他供應商。

中繼只作最後選項，且不是本次已授權實作／部署：先確認官方允許使用者金鑰的持有與委派方式。若仍需中繼，限固定官方 allowlist endpoint、同來源／CSRF、每請求由使用者提供授權、記憶體串流、明確上限與取消，**不保存金鑰、prompt、response、工具結果，不寫內容日誌／追蹤，不落磁碟**；反向代理／CDN／WAF 也必須關內容記錄與快取。不接受任意上游 URL，避免把它變成 SSRF／開放代理。中繼不提供瀏覽器不在場的背景推論；取消與斷線須中止上游。只允許固定診斷代碼、無內容 metrics；仍要告知站方記憶體會處理資料，不能宣稱端對端加密。

### 手機瀏覽器連使用者 LAN／tunnel

手機的 `localhost` 是手機，不能連到家中電腦的 `127.0.0.1`。同一 Wi-Fi 時先由使用者明確輸入 LAN 主機，再檢查 bind、防火牆、API authentication、精確允許本站 origin；不能預設掃描內網或把 CORS 開成任意來源。Ollama 的 `OLLAMA_HOST`／`OLLAMA_ORIGINS`、LM Studio 的 Network／CORS／Authentication，以及 vLLM／llama.cpp 的相關設定各自管理。[OL-N] [LM-N] [VL-A] [LC-A]

HTTPS 頁面向一般 `http://192.168.x.x`／`http://10.x.x.x` 發 fetch 通常涉及 blocked mixed content；loopback 的 potentially trustworthy 例外不能擴張成整個 LAN。Chrome 的 Local Network Access 權限及不同瀏覽器版本另外影響行為；**不能一概聲稱 CORS 解決所有問題，或要求使用者關閉瀏覽器安全功能**。建議可信任 HTTPS LAN gateway、使用者自管 HTTPS tunnel，或把本站與推論 API 放在同一受控 HTTPS origin。信任憑證必須在手機有效；IP、私有 DNS、tunnel domain 的憑證名稱須一致。遠端本站 server 不會自動看得到使用者家中 LAN。[WEB-M] [WEB-L]

tunnel 會增加資料接收者與 RTT；即使 TLS 終止在 tunnel 服務，仍須告知、檢查無記錄與存取權。不要公開未驗證的本機推論服務。產品測試應分 iOS Safari、Android Chrome、桌面瀏覽器與同／跨 Wi-Fi，保留合成資料證據；本次均未實測。

## 速度短名單與驗收計畫

**沒有一家在本次研究被證明達成 0.5／2／5 秒目標**。0.5 秒「首次回饋」應由本機 UI 在使用者送出後立即顯示選定供應商、範圍、可取消狀態，不能假裝已產生 AI 結果。首結果須是已驗證可顯示的內容／計算結果，不把 HTTP headers、SSE heartbeat、思考 token 或任意第一個字元當成完整結果。

| 優先順序 | 供應商／模型設定 | 為何值得先測；限制 |
| --- | --- | --- |
| 1 | **Cerebras `gpt-oss-120b` low**；對照 **`qwen-3.8-27b` none** | 官方高吞吐量約 3000／1850 token/s，具工具／strict；GPT-OSS 仍可能先思考，Qwen none 可比較 TTFT。需補 PAYG 單價及適用資料契約。[CB-M] [CB-T] [CB-R] |
| 1 | **Groq `openai/gpt-oss-20b` low** | 官方 production 約 1000 token/s、價格低；先解本出口 403／瀏覽器 gate，並驗證 low 的繁中與工具可靠度。[GQ-M] [GQ-T] [GQ-R] |
| 1 | **Fireworks GLM 5.3 Flash**；對照 **DeepSeek V4.1 Flash 1017 Ultra-fast／non-thinking** | 開放模型 ZDR 政策及本次 preflight 較清楚；GLM 最低 effort 尚待模型文件，不能未核就填 none；Ultra-fast 明顯加價，需比較實際 p95。[FW-P] [FW-S] [FW-D] |
| 2 | **Together GLM-5.3-Flash**／US-only；**Mistral Ministral 3B instruct** | 小／Flash 模型、原生工具／schema、成本低；Together 新舊域名本出口 preflight 均 403，Mistral 需訓練 opt-out／ZDR或留存告知。模型中文品質與最終答覆速度未測。[TG-M] [MS-M] |
| 2 | **Qwen 國際 `qwen3.8-flash`、非 Global、可關思考**；**Upstage standard Solar Mini 4.5** | 鄰近區域可能改善 RTT，但只能實測，不以地圖推定快；Qwen cache／安全例外須告知，Upstage Korea 需核准、繁中未測。[Q-T] [Q-P] [UP-M] [UP-R] |
| 2 | **DeepInfra `openai/gpt-oss-20b` low** | 公開 registry 明列低延遲與原生工具、schema，報價低且本次 preflight 有利；尚無同條件速度、最低推理可靠度與實際地域實證。[DI-M] [DI-R] [DI-D] |
| 3 | **HF 固定已審核推論商的小型工具模型**；常駐的本機小模型 | 具 OAuth／本機潛力，但缺同條件最快模型實證。HF 不使用不明接收者 auto fallback；本機冷載入／記憶體不足可能完全無法達標。[HF-R] [OL-N] |
| 僅合成研究 | **MiniMax-M3 disabled／M3.1-Flash low、Step 3.7 Flash low、Kimi K3.1 Highspeed low** | 技術上值得比對；政策／臺灣資格未補完前不傳真實健康資料。Kimi／Flash 無法關思考者不能按 none 估算。[MM-O] [ST-M] [KM-R] |

標稱 token/s 是解碼吞吐量，沒有涵蓋臺灣 RTT、TLS、排隊、prefill、隱藏思考、schema 驗證、本站工具、第二次模型呼叫與長報告呈現。粗估若需要兩次模型呼叫，完整時間至少是兩次網路／排隊／首 token 加工具與輸出時間；不能由 1000 token/s 推導完整報告必定一秒。

驗收以合成資料分別測小／中／上限輸入、單次 schema 回覆、原生工具一回合再總結；固定模型版本、區域、tier、最大輸入／輸出與思考上限。記錄 cold/warm、並發 1 與預期上限、p50/p95、429/5xx、取消、成本／正確率。先每組做有限次篩選，再對短名單擴大樣本；不使用真實報告作 benchmark。通過門檻為：UI 回饋 <0.5s、第一個經驗證結果 <2s、指定有界完整報告 <5s；每一個門檻獨立報告，不以平均值遮住 p95 或失敗。

大病歷先在裝置端進行確定性篩選／計算，只將明確選定的最小範圍送出。AI 只能輔助摘要與解釋，不能用「縮短報告」丟棄臨床證據或改寫原始數值。若有實際需要的長報告超過五秒，要顯示仍在處理、分段且可取消，不偽報完成。

## 通用 adapter 與逐供應商設定

建議最小可行核心是 **OpenAI Chat Completions＋SSE＋tools**，另有 Responses 事件核心及原生協定轉換。**Cohere 相容層、Azure v1、Bedrock OpenAI route、Vertex compatibility**均可共用 wire core，但 auth、部署 discovery、模型能力與資料政策仍獨立。不能依「相容」推定 temperature、reasoning_effort、strict、parallel tools、usage chunks 或 store 的語義完全相同。[CO-O] [AZ-A] [AWS-A] [VX-A]

| adapter 類型 | 覆蓋／必要差異 |
| --- | --- |
| `openai-chat` 共用核心 | DeepSeek、Kimi、Qwen 兩站、Ark、MiniMax、Baidu、舊 Hunyuan、StepFun、Mistral、Cohere compatibility、Groq、Cerebras、SambaNova、Together、Fireworks、DeepInfra、HF、Novita、SiliconFlow、Chutes、Featherless、Scaleway、Nebius、OVH、Upstage；其中未完成能力／政策驗證者只是候選，不啟用。 |
| 同核心＋雲端 auth／部署層 | Azure v1、AWS OpenAI endpoint、Vertex OpenAI compatibility、Cloudflare OpenAI endpoint；API key／Entra token／IAM／Google token、location 與 model/deployment 的語義分開。 |
| `openai-responses`／供應商事件擴充 | Perplexity Agent；未來 Fireworks／Kimi 等如有必要才加。所有 stateful store 預設停用，不能推論 store=false 解除服務端所有留存。 |
| 原生轉換 | Bedrock Converse／EventStream、Gemini native、Cohere native v2、Cloudflare native run、Ollama native；只在通用 route 不足時實作，不並列兩套不一致的業務語義。 |
| 本機共用核心＋部署驗證 | Ollama OpenAI、LM Studio、vLLM、llama.cpp：工具 arguments 型別、parser/template、reasoning、schema 支援與安全網路逐部署確認。 |
| 需要獨立研究／adapter | Replicate Predictions；AI21 現役 hosted contract；MiMo 當前 API 文件。本次不把歷史相容性當可交付範圍。01.AI 停服不實作。 |

### 設定 schema（設計，非已實作）

```typescript
type ProviderProfile = {
  id: string;
  adapter: "openai-chat" | "openai-responses" | "native" | "unverified";
  endpoint: { baseURL: string | null; region: string | null; deploymentScope: string | null };
  auth: {
    type: "user-bearer" | "oauth-pkce" | "oauth-device" | "entra" | "aws-sts" | "google-oauth" | "local";
    authorizationEndpoint?: string;
    tokenEndpoint?: string;
    clientId?: string;
    scopes?: string[];
    needsAppRegistration: boolean | null;
    needsAdminApproval: boolean | null;
  }; // 不含 key、secret、access/refresh token
  model: {
    defaultFastestCandidate: string | null;
    pinnedVersion: string | null;
    tools: "verified" | "documented" | "unknown";
    structuredOutput: "json-schema" | "json-object" | "unknown";
    requestOverrides: Record<string, unknown>; // 只准第一方 allowlist 欄位
    acceleration: { mode: string | null; extraCostDisclosure: string | null };
  };
  transport: { direct: "tested" | "preflight-candidate" | "unknown" | "blocked"; relayAllowed: boolean };
  data: {
    training: "disabled-required" | "not-used-documented" | "unknown";
    retention: string; // 如 30 days＋例外；不得單用 bool
    zdr: "default" | "account-opt-in" | "contract-required" | "local" | "unknown";
    residency: string | null;
    policyURLs: string[];
    policyCheckedAt: string;
    consentTextKeys: string[];
  };
  eligibility: { taiwan: "verified" | "unknown" | "unsupported"; minAge: number | null };
  healthData: "blocked" | "requires-consent" | "local-approved";
};
```

這是**可序列化的公開設定**，沒有憑證；所有帳號確認／同意狀態必須另外區分，不能由公開設定中的 `zdr=default` 偽造使用者已啟用 ZDR。尚未做過帶憑證實測，這份研究**沒有任何 `direct=tested`**。不接受使用者匯入任意 requestOverrides／任意 relay URL。憑證僅在當次頁面／無狀態交換所需記憶體存活；取消、登出、清除與跨分頁失效須終止請求並釋放引用。重新整理後重新連線是預期結果，不將 token 存 localStorage／SQL／下載設定。

### 逐供應商 profile 初值

`U` 表示未確認，`null` 必須在完成 discovery／能力／條款驗收前阻擋送出；不是「任選可用模型」。以下 URL 是配置值，不是經本次帳號驗證的連線。所有模型都還須合成驗收；`accel=off` 表示本產品預設不加購，不代表供應商沒有高級方案。

| id | baseURL／adapter／auth | defaultFastestCandidate；effort／acceleration | ZDR／residency／consent keys |
| --- | --- | --- | --- |
| `deepseek` | `https://api.deepseek.com`／chat／user-bearer（禁止前端曝露 key） | `deepseek-flash`；`thinking:{type:"disabled"}`；off | U／API地域待核；`external,china,unknown-policy`；健康 blocked。[DS-M] [DS-T] |
| `kimi` | `https://api.moonshot.ai/v1`／chat／user-bearer | `kimi-k3.1-pro-highspeed`；`reasoning_effort:"low"`；highspeed 已含於 model | U／國際站位置待核；`external,retention,unknown-policy`。[KM-K] [KM-M] [KM-R] |
| `qwen-intl` | `https://{workspace}.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1`；其他區域由官方模板選擇／chat／user-bearer | `qwen3.8-flash`；已支援模型 `enable_thinking:false`；off | contract-required 或 30d／region＋deploymentScope 都必填；`external,retention,zdr-exceptions`。[Q-O] [Q-D] |
| `qwen-cn` | `https://{workspace}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`／chat／user-bearer | `qwen3.8-flash` 候選；模型參數待核；off | U／中國；`external,china,unknown-policy`。[Q-O] [Q-P] |
| `doubao-ark` | `https://ark.cn-beijing.volces.com/api/v3`／chat／user-bearer | null；off | U／中國候選；`external,china,unknown-policy`。[ARK-A] |
| `minimax` | `https://api.minimax.io/v1`／chat／user-bearer | `MiniMax-M3.1-Flash`；`reasoning_effort:"low"`，不可 tier；對照 M3 disabled | U／待核；`external,retention,unknown-policy`。[MM-O] [MM-D] |
| `baidu-qianfan` | `https://qianfan.baidubce.com/v2`／chat／user-bearer | `ernie-5.5-flash-preview` 僅合成；effort 待核；off | U／中國候選；`external,china,preview,unknown-policy`。[BD-A] [BD-M] |
| `tencent-hunyuan` | 新 TokenHub **null**；舊 `https://api.hunyuan.cloud.tencent.com/v1` 僅歷史參考／unverified | null；off | U／待新合約；`external,china,unknown-policy`。[TC-O] |
| `stepfun` | `https://api.stepfun.ai/v1`；中國站另 profile／chat／user-bearer | `step-3.7-flash`；`reasoning_effort:"low"`；off | U／國際 policy 美國＋跨境；`external,retention,unknown-policy`。[ST-O] [ST-D] |
| `01ai` | null／unverified | null | 停服；健康 blocked，不提供連線按鈕。[YI-N] |
| `mistral` | `https://api.mistral.ai/v1`／chat／user-bearer | `ministral-3b-2512`；省略 effort；off | contract-required／實際 regional endpoint；`external,retention,training-optout`。[MS-M] [MS-Z] |
| `cohere` | `https://api.cohere.ai/compatibility/v1`／chat／user-bearer | `command-r7b-12-2024`；省略 reasoning；off | contract-required 或 30d／待核；`external,retention,training-optout`。[CO-O] [CO-D] |
| `perplexity` | `https://api.perplexity.ai/v1`／responses／user-bearer | `openai/gpt-5.6-luna` 候選；effort 按模型核對；priority 選配、2× | contract-required／每上游；`external,retention,upstream`。[PX-O] [PX-P] [PX-D] |
| `ai21` | null（歷史 Studio route 不認證）／unverified／user-bearer | null（Jamba2 Mini 待核 hosted ID） | contract-required／部署決定；`external,retention,unknown-policy`。[A21-M] [A21-T] |
| `groq` | `https://api.groq.com/openai/v1`／chat／user-bearer | `openai/gpt-oss-20b`；`reasoning_effort:"low"`；off | account-opt-in／美國；`external,zdr-setting,retention`。[GQ-O] [GQ-R] [GQ-D] |
| `cerebras` | `https://api.cerebras.ai/v1`／chat／user-bearer | `gpt-oss-120b` low；對照 `qwen-3.8-27b` none；off | API 契約 U／待核；`external,unknown-policy`。[CB-O] [CB-R] [CB-D] |
| `sambanova` | `https://api.sambanova.ai/v1`／chat／user-bearer | null（公開 Preview 不作正式預設） | U／待核；`external,preview,unknown-policy`。[SN-K] [SN-M] |
| `together` | `https://api.together.ai/v1`；US-only `https://us-api.together.ai/v1`／chat／user-bearer | `zai-org/GLM-5.3-Flash`；effort 待核；US-only 1.25× | default（新組織；舊戶確認）／scope必選；`external,zdr-setting,upstream`。[TG-O] [TG-M] [TG-Z] |
| `fireworks` | `https://api.fireworks.ai/inference/v1`／chat／user-bearer | `accounts/fireworks/models/glm-5p3-flash`；effort 待核；預設 standard | default（open models）／US-only 或已告知地域；`external,zdr-exceptions`。[FW-K] [FW-O] [FW-P] [FW-D] |
| `deepinfra` | `https://api.deepinfra.com/v1/openai`／chat／user-bearer | `openai/gpt-oss-20b`；`reasoning_effort:"low"` 候選；off | 自行代管路由需確認／地域待核；`external,upstream`。[DI-A] [DI-M] [DI-R] [DI-D] |
| `huggingface` | `https://router.huggingface.co/v1`／chat／oauth-pkce（device 可選）或 user-bearer | null（需固定模型＋供應商 suffix）；off | HF 不存內容，下游另核／固定 route；`external,oauth-spend,upstream`。[HF-A] [HF-R] [HF-D] |
| `novita` | `https://api.novita.ai/openai`／chat／user-bearer | null；off | managed／third-party 分開／待核；`external,upstream,unknown-policy`。[NV-A] [NV-T] |
| `siliconflow` | `https://api.siliconflow.com/v1`；`.cn` 另 profile／chat／user-bearer | `Qwen/Qwen3-8B` 候選；`enable_thinking:false`；off | U／各站地域待核；`external,unknown-policy`，中國站加 `china`。[SF-A] [SF-D] |
| `azure` | `https://{resource}.openai.azure.com/openai/v1`／chat／entra 或 user-bearer | null（deployment name 必填）；effort 依模型 | contract／region＋deployment type；`external,retention,cloud-admin`。[AZ-A] [AZ-D] |
| `bedrock` | `https://bedrock-runtime.{region}.amazonaws.com/openai/v1`／chat／短期 user-bearer；Converse native／aws-sts | `openai.gpt-oss-120b-1:0` 候選；模型與 effort 按當區核對；off | 模型別／region＋cross-region profile；`external,retention,cloud-admin`。[AWS-A] [AWS-K] [AWS-S] |
| `vertex` | `https://{location}-aiplatform.googleapis.com/v1beta1/projects/{project}/locations/{location}/endpoints/openapi`／chat 或 native／google-oauth | null；依當區 Flash／Flash-Lite；off | contract／project-location＋model；`external,retention,cloud-admin`。[VX-A] [VX-D] |
| `cloudflare` | `https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1`／chat／user-bearer | null（先核 OSS20B 能力）；off | standard stateless default／非臺灣限定；`external,zdr-exceptions,cloud-admin`。[CF-A] [CF-D] |
| `ollama` | 使用者 HTTPS LAN／tunnel `/v1`；同機 `http://localhost:11434/v1`／chat 或 native／local | null（已載入工具模型）；模型別思考；預熱選配 | local／使用者主機；`local-endpoint,tunnel`。[OL-A] [OL-N] |
| `lmstudio` | 使用者 HTTPS `/v1`；同機 `http://localhost:1234/v1`／chat／local token | null；預熱，避 JIT 冷載入 | local／使用者主機；`local-endpoint,tunnel`。[LM-A] [LM-N] |
| `vllm` | 使用者 HTTPS `/v1`／chat／local token | null；parser/template 已驗證才用；speculative 選配 | local／使用者主機；`local-endpoint,tunnel`。[VL-A] [VL-T] |
| `llamacpp` | 使用者 HTTPS `/v1`／chat／local token | null；Jinja／模型原生工具已驗證才用 | local／使用者主機；`local-endpoint,tunnel`。[LC-A] |
| `chutes` | `https://llm.chutes.ai/v1`／chat／oauth-pkce 或 user-bearer | null；off | public LLM no-content-log／節點未核；`external,oauth-spend,upstream,unknown-policy`。[CH-O] [CH-D] |
| `featherless` | `https://api.featherless.ai/v1`／chat／user-bearer | null；off | documented no-content-log／待核；`external,upstream`。[FT-K] [FT-D] |
| `scaleway` | `https://api.scaleway.ai/v1`／chat／user-bearer | null；off | default＋最多兩週例外／巴黎；`external,retention`。[SC-K] [SC-D] |
| `replicate` | `https://api.replicate.com/v1`／native／user-bearer | null；需專屬 prediction lifecycle | 通常1h非ZDR／模型別；`external,retention,upstream`。[RP-K] [RP-D] |
| `nebius` | `https://api.tokenfactory.nebius.com/v1`／chat／user-bearer | null；off | U／待核；`external,unknown-policy`。[NB-K] [NB-T] |
| `ovhcloud` | null（待 model catalog 的現役 endpoint）／unverified／user-bearer | null；off | product 宣稱 ZDR／EU，契約待核；`external,unknown-policy`。[OV-A] |
| `upstage` | `https://api.upstage.ai/v1`；核准後 `https://kr.api.upstage.ai/v1`／chat／user-bearer | `solar-mini-4-5`；最低思考待核；off | standard no-content-storage／global或韓國；`external,upstream`。[UP-K] [UP-M] [UP-R] |
| `xiaomi-mimo` | null／unverified／user-bearer | null；off | U／待核；`external,unknown-policy`。[MI-A] |

Qwen 官方相容文件同頁的北京範例有一處把地區寫成 ap-southeast-1，但遷移說明指定 `cn-beijing`；本表採明確北京遷移段，不複製矛盾範例。仍須以使用者**所選區域控制台**與金鑰對應為最後驗收依據。[Q-O]

OAuth 的 provider preset 另固定官方 authorize／token endpoint 與允許的 redirect，不從模型回覆或任意匯入 URL 取得：HF 使用 `https://huggingface.co/oauth/authorize`、`https://huggingface.co/oauth/token`，最小 scope 為 `openid inference-api`，只有需要顯示個人資料時才加 profile。Chutes 文件的 `https://api.chutes.ai/idp/authorize`、`https://api.chutes.ai/idp/token` 與 `chutes:invoke` 需完成 client 類型／secret 契約確認後才啟用。兩者均驗證 state、PKCE S256、redirect、token issuer／audience 與到期；不把登入 ID token 當推論 access token，device flow 須依 interval／slow_down／expiry 有界輪詢，取消即停止，不自行永久更新授權。[HF-O] [CH-O]

通用 operation 應一致提供 `connect`、`listModels`、`validateCapabilities`、`estimateCost`、`generate`、`cancel`、`disconnect`；UI 與未來程式介面使用同一驗證／政策 gate。listModels 不得偷偷傳病歷；缺價／缺政策時明確回 `pricing_unavailable`／`policy_unverified`，不能默認零費用／零留存。錯誤至少區分 auth、quota、unsupported region/model、CORS、timeout、cancelled、schema／tool 不合法；保留無內容 request ID，清理供應商原始錯誤中的憑證／醫療內容。

工具只允許第一方唯讀、有限集合與當次授權資料範圍；模型不獲得官方登入 token、任意 URL、SQL、檔案或 shell。逐 call 驗證 name、JSON schema、範圍與界限；限制工具回合、同時請求、輸入／輸出與總成本。取消後不再執行延遲回覆的工具，不自動重送未知是否已計費的請求；schema 失敗也不得默默轉其他接收者。DeepSeek／Kimi／MiniMax 等要求回送 reasoning 的模型，各自保留必要回合狀態於記憶體，不能把內部思考當可見結果或永久診斷資料。[DS-R] [KM-R] [MM-O]

## 臺灣繁中同意與告知文字提案

以下是待負責人確認的文案，不是已取得的法律同意。每次更換接收者、模型路由、地域、留存或用途應重新呈現；預設不勾選，使用者可以選「留在本機」。送出前顯示實際資料預覽／欄位數／時間範圍，不把出生日期、姓名、證號、院所識別或完整附件默認加入。

| key | 建議文字 |
| --- | --- |
| `external` | **將資料交給您選擇的 AI 服務。**這次會將您勾選的〔資料類別與期間〕傳送給〔供應商法定名稱〕，用於〔具體摘要／解釋目的〕。請先查看傳送內容、處理地區及資料政策。AI 回覆可能有錯，不能取代醫療專業判斷。您可以不使用此功能，原有資料整理功能仍可使用。 |
| `china` | **資料將在中國境內處理。**您選擇的〔實際服務／端點〕會把本次選定內容傳至〔具體地區與接收者〕。當地法律、主管機關調取及個資救濟方式可能與臺灣不同；本站無法保證資料不會依當地法令被留存或揭露。請確認您有權傳送這些資料，並閱讀〔政策連結、查核日期〕。**若實際地區尚未確認，應顯示「尚未確認，暫不開放傳送」，不能使用本段冒充確認。** |
| `retention` | **這家服務可能保存內容。**依〔政策版本／連結〕，〔接收者〕會為〔目的〕保存本次輸入與 AI 回覆〔明確期限〕；〔安全／法律／備份等具體例外〕可能延長。您在本站取消連線或刪除本機資料，不會自動刪除對方已依法或依政策保存的內容。若期限不明，顯示「尚未確認」，停止健康資料送出。 |
| `training-optout` | **請先關閉模型訓練／資料分享。**請到〔供應商設定路徑〕關閉〔設定名稱〕。這與零資料留存是不同設定，也可能只影響之後的新資料。無法確認或此模型不支援排除訓練時，本站不傳送健康資料。 |
| `zdr-setting` | **請確認零資料留存已生效。**此選項需要您在〔帳號／組織／工作區〕啟用或取得核准；本站不能只憑您貼上的金鑰確認它已生效。請核對適用模型、API 及例外；必要時改用本機模型。 |
| `zdr-exceptions` | **零資料留存仍有適用範圍。**〔供應商〕的承諾適用於〔模型與無狀態介面〕；〔暫時記憶體快取／安全保留／法律義務〕仍可能適用。本功能不使用〔會持久保存的功能〕，但本站不承諾第三方絕對沒有保存。 |
| `upstream` | **這項連線會經過多家服務。**資料將依序交給〔路由平台、轉送平台、實際推論商與地區〕。本次限定這條路徑，失敗時不自動改送其他業者；若需更換，會先重新告知並由您選擇。 |
| `oauth-spend` | **授權使用您自己的推論額度。**〔Hugging Face／Chutes〕將授權本站以〔具體 scope〕呼叫您選定的模型，可能從您的額度或餘額扣款。此授權不等同免費服務；您可在供應商帳號撤銷本站權限。本站不要求模型／資料庫寫入、帳務管理或無關儲存庫權限。 |
| `local-endpoint` | **連接您管理的推論主機。**資料將送到〔主機名稱與地區〕，是否保存由該主機與管理者的設定決定。手機的 localhost 是手機本身。請確認 HTTPS、存取權與允許的網站來源；不要連接不明主機。 |
| `tunnel` | **這條連線經過〔tunnel／反向代理名稱〕。**服務可能處理連線資訊，若會終止 TLS 亦可能接觸內容；請確認該服務與主機的資料政策。取消本站連線不會自動清除該服務已保存的資料。 |
| `cloud-admin` | **使用您自己的雲端專案。**請確認〔專案／部署／地區〕、必要權限及費用上限。若需管理員核准，請在雲端平台完成；本站不會索取 root 金鑰或服務帳號私鑰。 |
| `unknown-policy` | **資料政策尚未查核完成。**目前無法確認這項服務的〔具體缺口〕。您可以閱讀連線說明，但本站暫不將健康或個人資料傳給此服務。 |
| `preview` | **此模型仍為預覽版。**能力、價格及資料處理方式可能改變；若官方限制正式用途，本功能不開放真實健康資料。 |

真正的同意動作建議為「我已閱讀本次傳送內容與〔接收者／地區／留存〕說明，同意傳送這次選定資料」，另列「取消／留在本機」。需要書面／可舉證同意時，依既有隱私架構評估裝置端收據及合法舉證方式，**本研究不新增伺服器健康資料或登入歷史表**。不得把「已連接供應商」與「已同意傳送這份病歷」合併成同一個狀態。

## 待負責人決策

1. **先上哪幾家？**建議延續既有 OpenRouter 工作，再用共用核心加入 Fireworks、DeepInfra；下一步 HF public PKCE＋固定推論商。Groq／Cerebras先做合成速度驗收，解決 CORS／API 資料契約後才開健康資料。
2. **中國託管預設如何呈現？**建議全部可搜尋並看官方資料，預設不送健康資料；政策未齊者保持 blocked。Qwen 國際站提供明確地區選擇，不把「中國模型」和「中國境內處理」混在一起。
3. **允許留存內容的服務嗎？**建議可做逐家明確告知後的選配，不把它們叫 ZDR；訓練仍須關閉。期限／健康用途不明者不開放，使用者同意不能補足未知條款。
4. **是否接受無狀態中繼？**建議先保留關閉，只有直連與正式 OAuth 均不可行、用途條款允許、維運全鏈路確實無內容紀錄時，另案審核具體中繼設計；不要為了把清單全部點亮而預設開 proxy。
5. **加速與費用上限？**建議 Standard 預設，明示倍率後使用者選 Priority／Ultra-fast；每次請求顯示有界預估與上限，缺價不報零元。五秒目標先限定有界資料與報告長度，禁止宣稱任意完整病歷都可五秒完成。
6. **臺灣帳號與真實手機驗收？**由使用者在官方頁自行完成註冊／付費／授權；不交付憑證給代理。實際 UI 驗收只能使用 Orca 嵌入式瀏覽器的背景工作階段，實體 iPhone／Android另安排。研究不等於已取得這些驗收結果。

## 文件驗證與研究限制

本文件逐列覆蓋指定的 31 個接入項目與 8 個額外候選；另查 reference 定義／使用、表格欄位數、UTF-8、差異空白與提交路徑。文件變更不執行 Go／TypeScript／前端測試，沒有產生建置產物。HTTP 複查只證明當時可達／回應，不等於內容完整；殼頁、動態價格、政策適用範圍與臺灣帳號未驗證項目都保留明確缺口。公開 registry 可隨時改變，需在上線前重新取得並以版本化證據更新設定。

官方頁面有些只列一般個資政策，有些排除企業受託處理；本研究**沒有替任何尚缺合約者取得私人 DPA、企業 ZDR 核准或健康資料用途承諾**。這也是部分可連線供應商的健康資料判定保持 blocked 的原因。未使用搜尋摘要把未讀到的政策正文補成已確認，不把單次 HTTP 403 診斷成臺灣封鎖。

## 官方來源帳

下表每個連結均於 **2026-12-03（Asia/Taipei）實際發出讀取**；同列日期適用於該列所有 URL。`可讀` 包括直接取得的官方 Markdown／HTML／PDF；`殼／失敗` 明確限制可證實範圍，不以搜尋摘要補作完整條款。官方搜尋可讀索引僅用於發現與辨認公告／頁面，相關限制已在正文標出。沒有使用第三方評論、排行或非官方 SDK 教學作結論。

| 日期 | ID／官方頁面 | 讀取狀態／用途 |
| --- | --- | --- |
| 2026-12-03 | [DS-M]、[DS-R]、[DS-T]、[DS-D] | 模型／價格、思考、Open Platform terms 可讀；privacy 使用 `?os=v0` 版本可讀，無 query 曾失敗；API 與消費者範圍分開。 |
| 2026-12-03 | [KM-K]、[KM-M]、[KM-R]、[KM-P]、[KM-D] | quickstart、models、K3.1、policy 可讀；pricing 的數字表為空，未填價。 |
| 2026-12-03 | [Q-K]、[Q-O]、[Q-T]、[Q-R]、[Q-P]、[Q-D] | 國際站 key、相容、tools、thinking、pricing、retention 可讀；中國站同名 retention 路徑讀取失敗，不套國際政策。 |
| 2026-12-03 | [ARK-A]、[BP-A]、[BP-S]、[BP-D]、[BP-T] | 方舟 docs 路徑讀取失敗；百度官方 RTC 文件另外列出 Ark endpoint；BytePlus 部分搜尋索引可讀、直接頁僅 JS 殼，不視為完整政策。 |
| 2026-12-03 | [MM-O]、[MM-P]、[MM-D] | API／pricing Markdown 可讀；privacy 直接頁零可讀行，只作缺口紀錄。 |
| 2026-12-03 | [BD-A]、[BD-M] | 官方 API schema 與 model list 可讀。 |
| 2026-12-03 | [TC-O]、[TC-L] | 舊相容接口、預下線 notice 可讀；新 TokenHub 契約未確認。 |
| 2026-12-03 | [ST-O]、[ST-M]、[ST-P]、[ST-D] | 官方國際 Markdown 介面、模型、價格、privacy 可讀。 |
| 2026-12-03 | [YI-N] | 官方公告搜尋索引可讀；直接頁面零可讀行／殼。需再次核對時不要測試停用 API。 |
| 2026-12-03 | [MS-M]、[MS-D]、[MS-Z]、[MS-TR] | 模型、privacy、ZDR、訓練控制可讀。 |
| 2026-12-03 | [CO-O]、[CO-M]、[CO-P]、[CO-D] | 相容層、models、pricing、enterprise data commitments 可讀；R7B 單價未可靠取得。 |
| 2026-12-03 | [PX-O]、[PX-M]、[PX-P]、[PX-D] | Agent 相容、models、pricing、privacy Markdown 可讀；與歷史 Sonar 分開。 |
| 2026-12-03 | [A21-M]、[A21-P]、[A21-T] | 模型、usage-cost 可讀；Model Terms PDF 20 頁可讀，Traceless 依 Order 條款。 |
| 2026-12-03 | [GQ-K]、[GQ-O]、[GQ-M]、[GQ-T]、[GQ-R]、[GQ-D] | 官方 quickstart、相容、models、tools、reasoning、data 可讀。 |
| 2026-12-03 | [CB-K]、[CB-O]、[CB-M]、[CB-T]、[CB-R]、[CB-P]、[CB-D] | 官方文件與 privacy 可讀；pricing 動態單價沒有可靠抽取。 |
| 2026-12-03 | [SN-K]、[SN-M]、[SN-T] | quickstart、現役公開 model list、function-calling 可讀。 |
| 2026-12-03 | [TG-O]、[TG-M]、[TG-D]、[TG-Z] | 相容、當前 model prices、privacy、ZDR Markdown 可讀；Together Link 另讀後未發現一般 OAuth。 |
| 2026-12-03 | [FW-K]、[FW-O]、[FW-P]、[FW-S]、[FW-D] | quickstart、相容、serverless prices/modes、data-handling Markdown 可讀。 |
| 2026-12-03 | [DI-A]、[DI-K]、[DI-T]、[DI-R]、[DI-M]、[DI-D] | chat、auth、tools、reasoning、data privacy 可讀；公開官方 model registry 無憑證 GET 200、169 筆，模型能力／價格欄為當次快照，沒有使用私人 key。 |
| 2026-12-03 | [HF-O]、[HF-A]、[HF-R]、[HF-P]、[HF-D] | OAuth、Inference Providers、routing、pricing、security 可讀；另以 Context7 讀官方 huggingface.js 文件輔助找來源，結論仍引官方頁。 |
| 2026-12-03 | [NV-A]、[NV-M]、[NV-T]、[NV-D] | 官方 schema、models、Terms、Trust Center 可讀；Trust 的獨立 FAQ URL 一度零可讀行，以主頁／官方索引交叉核。 |
| 2026-12-03 | [SF-A]、[SF-D] | 國際 API schema、privacy Markdown 可讀；中國 privacy 正文取得失敗。 |
| 2026-12-03 | [AZ-A]、[AZ-D] | API lifecycle／data privacy 可讀，舊路徑有轉向新 Foundry 名稱。 |
| 2026-12-03 | [AWS-A]、[AWS-K]、[AWS-D]、[AWS-S] | OpenAI Chat、API keys、data protection、abuse detection 可讀。 |
| 2026-12-03 | [VX-A]、[VX-D] | Vertex 舊 URL 轉到 Gemini Enterprise Agent Platform 官方文件，compatibility 與 data-governance 可讀。 |
| 2026-12-03 | [CF-A]、[CF-T]、[CF-P]、[CF-D] | 官方 compatibility、function-calling、pricing、data 可讀。 |
| 2026-12-03 | [OL-A]、[OL-T]、[OL-N] | 官方 OpenAI、tools、Local FAQ 可讀；cloud 與 local 分開。 |
| 2026-12-03 | [LM-A]、[LM-T]、[LM-N] | 官方相容、tool-use、server settings 可讀。 |
| 2026-12-03 | [VL-A]、[VL-T]、[LC-A] | vLLM 原相容 URL 轉向 Online Serving；tool calling 與 llama.cpp 官方 server README 可讀。 |
| 2026-12-03 | [CH-O]、[CH-D] | 官方 Sign in with Chutes 與 FAQ 可讀。 |
| 2026-12-03 | [FT-K]、[FT-T]、[FT-P]、[FT-D] | 官方 quickstart、tools、plans、privacy/logging 可讀；plans 無可靠數值。 |
| 2026-12-03 | [SC-K]、[SC-D] | 官方文件擷取可讀，privacy 從 reference-content 轉向 security/data-privacy；後續本機 Python GET 複查兩頁均 403，未以它覆蓋先前可讀證據，不宣稱任何出口皆可達。 |
| 2026-12-03 | [RP-K]、[RP-D] | 官方 API tokens 與 predictions retention 可讀。 |
| 2026-12-03 | [NB-K]、[NB-T]、[NB-J] | 官方 quickstart、function-calling、structured-output Markdown 可讀；尚缺適用資料契約。 |
| 2026-12-03 | [OV-A] | 官方產品頁可讀，含 OpenAI standard、EU、ZDR 與 HDS 說明；不替代 DPA。 |
| 2026-12-03 | [UP-K]、[UP-M]、[UP-C]、[UP-R] | 官方 getting-started、Mini 4 model migration、Contributor、regional endpoints 可讀。 |
| 2026-12-03 | [MI-A] | 官方舊域名轉向 `mimo.mi.com` 後沒有可讀正文；不認證現役 API 契約。 |
| 2026-12-03 | [WEB-F]、[WEB-M]、[WEB-L] | WHATWG Fetch、Mozilla mixed-content、Chrome Local Network Access 官方文件可讀。 |

[DS-M]: https://api-docs.deepseek.com/quick_start/pricing/
[DS-R]: https://api-docs.deepseek.com/guides/thinking_mode/
[DS-T]: https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html
[DS-D]: https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html?os=v0
[KM-K]: https://platform.kimi.ai/docs/get-your-api-key.md
[KM-M]: https://platform.kimi.ai/docs/models.md
[KM-R]: https://platform.kimi.ai/docs/guide/kimi-k3-1-pro-quickstart.md
[KM-P]: https://platform.kimi.ai/docs/pricing/chat.md
[KM-D]: https://platform.kimi.ai/docs/agreement/userprivacy.md
[Q-K]: https://www.alibabacloud.com/help/en/model-studio/get-api-key
[Q-O]: https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope
[Q-T]: https://www.alibabacloud.com/help/en/model-studio/qwen-function-calling
[Q-R]: https://www.alibabacloud.com/help/en/model-studio/deep-thinking
[Q-P]: https://www.alibabacloud.com/help/en/model-studio/model-pricing
[Q-D]: https://www.alibabacloud.com/help/en/model-studio/data-retention-policy
[ARK-A]: https://cloud.baidu.com/doc/RTC/s/0m9qgqj7h
[BP-A]: https://docs.byteplus.com/en/docs/ModelArk/Chat
[BP-S]: https://docs.byteplus.com/en/docs/ModelArk/the-response-object
[BP-D]: https://docs.byteplus.com/en/docs/ModelArk/BytePlus_ModelArk_Data_Processing
[BP-T]: https://docs.byteplus.com/en/docs/legal/docs-service-specific-terms
[MM-O]: https://platform.minimax.io/docs/api-reference/text-openai-api
[MM-P]: https://platform.minimax.io/docs/pricing/overview.md
[MM-D]: https://platform.minimax.io/protocol/privacy-policy
[BD-A]: https://cloud.baidu.com/doc/qianfan-api/s/wmwbl48n4
[BD-M]: https://cloud.baidu.com/doc/qianfan/s/rmh4stp0j
[TC-O]: https://cloud.tencent.com/document/product/1729/111007
[TC-L]: https://cloud.tencent.com/document/product/1729/112207
[ST-O]: https://platform.stepfun.ai/docs/en/guides/developer/openai.md
[ST-M]: https://platform.stepfun.ai/docs/en/guides/models/step-3.7-flash.md
[ST-P]: https://platform.stepfun.ai/docs/en/guides/pricing/details.md
[ST-D]: https://platform.stepfun.ai/docs/en/agreement/userprivacy.md
[YI-N]: https://platform.lingyiwanwu.com/assets/
[MS-M]: https://docs.mistral.ai/models/ministral-3-3b-25-12
[MS-D]: https://legal.mistral.ai/terms/privacy-policy/
[MS-Z]: https://help.mistral.ai/en/articles/347612-can-i-activate-zero-data-retention-zdr
[MS-TR]: https://help.mistral.ai/en/articles/347617-do-you-use-my-user-data-to-train-your-artificial-intelligence-models
[CO-O]: https://docs.cohere.com/docs/compatibility-api
[CO-M]: https://docs.cohere.com/docs/models
[CO-P]: https://cohere.com/pricing
[CO-D]: https://cohere.com/enterprise-data-commitments
[PX-O]: https://docs.perplexity.ai/docs/agent-api/openai-compatibility.md
[PX-M]: https://docs.perplexity.ai/docs/agent-api/models
[PX-P]: https://docs.perplexity.ai/docs/getting-started/pricing.md
[PX-D]: https://docs.perplexity.ai/docs/resources/privacy-security.md
[A21-M]: https://docs.ai21.com/docs/jamba-foundation-models
[A21-P]: https://docs.ai21.com/docs/usage-cost.md
[A21-T]: https://lp.ai21.com/hubfs/resources/AI21-Models-Terms-of-Service.pdf
[GQ-K]: https://console.groq.com/docs/quickstart
[GQ-O]: https://console.groq.com/docs/openai
[GQ-M]: https://console.groq.com/docs/models
[GQ-T]: https://console.groq.com/docs/tool-use/overview
[GQ-R]: https://console.groq.com/docs/reasoning
[GQ-D]: https://console.groq.com/docs/your-data
[CB-K]: https://inference-docs.cerebras.ai/quickstart.md
[CB-O]: https://inference-docs.cerebras.ai/resources/openai.md
[CB-M]: https://inference-docs.cerebras.ai/models/overview
[CB-T]: https://inference-docs.cerebras.ai/capabilities/tool-use.md
[CB-R]: https://inference-docs.cerebras.ai/capabilities/reasoning.md
[CB-P]: https://www.cerebras.ai/pricing
[CB-D]: https://www.cerebras.ai/privacy-policy
[SN-K]: https://docs.sambanova.ai/docs/en/get-started/quickstart
[SN-M]: https://docs.sambanova.ai/docs/en/models/sambacloud-models
[SN-T]: https://docs.sambanova.ai/docs/en/features/function-calling
[TG-O]: https://docs.together.ai/docs/inference/openai-compatibility
[TG-M]: https://docs.together.ai/docs/serverless/models.md
[TG-D]: https://docs.together.ai/docs/privacy-and-security.md
[TG-Z]: https://docs.together.ai/docs/zero-data-retention.md
[FW-K]: https://docs.fireworks.ai/getting-started/quickstart.md
[FW-O]: https://docs.fireworks.ai/tools-sdks/openai-compatibility
[FW-P]: https://docs.fireworks.ai/serverless/pricing.md
[FW-S]: https://docs.fireworks.ai/serverless/serverless-modes.md
[FW-D]: https://docs.fireworks.ai/guides/security_compliance/data_handling.md
[DI-A]: https://docs.deepinfra.com/chat/overview
[DI-K]: https://docs.deepinfra.com/account/authentication
[DI-T]: https://docs.deepinfra.com/chat/tool-calling
[DI-R]: https://docs.deepinfra.com/chat/reasoning
[DI-M]: https://api.deepinfra.com/v1/openai/models
[DI-D]: https://docs.deepinfra.com/account/data-privacy
[HF-O]: https://huggingface.co/docs/hub/oauth
[HF-A]: https://huggingface.co/docs/inference-providers/index
[HF-R]: https://huggingface.co/docs/inference-providers/routing
[HF-P]: https://huggingface.co/docs/inference-providers/pricing
[HF-D]: https://huggingface.co/docs/inference-providers/security
[NV-A]: https://docs.novita.ai/api-reference/model-apis-llm-create-chat-completion
[NV-M]: https://docs.novita.ai/api-reference/model-apis-llm-list-models
[NV-T]: https://novita.ai/legal/terms-of-service
[NV-D]: https://trust.novita.ai/
[SF-A]: https://docs.siliconflow.com/en/api-reference/chat-completions/chat-completions
[SF-D]: https://docs.siliconflow.com/en/legals/privacy-policy.md
[AZ-A]: https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle
[AZ-D]: https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy
[AWS-A]: https://docs.aws.amazon.com/bedrock/latest/userguide/inference-chat-completions.html
[AWS-K]: https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys.html
[AWS-D]: https://docs.aws.amazon.com/bedrock/latest/userguide/data-protection.html
[AWS-S]: https://docs.aws.amazon.com/bedrock/latest/userguide/abuse-detection.html
[VX-A]: https://cloud.google.com/vertex-ai/generative-ai/docs/migrate/openai/overview
[VX-D]: https://cloud.google.com/vertex-ai/generative-ai/docs/data-governance
[CF-A]: https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/
[CF-T]: https://developers.cloudflare.com/workers-ai/features/function-calling/
[CF-P]: https://developers.cloudflare.com/workers-ai/platform/pricing/
[CF-D]: https://developers.cloudflare.com/workers-ai/platform/data-usage/
[OL-A]: https://docs.ollama.com/api/openai-compatibility
[OL-T]: https://docs.ollama.com/capabilities/tool-calling
[OL-N]: https://docs.ollama.com/faq
[LM-A]: https://lmstudio.ai/docs/developer/openai-compat
[LM-T]: https://lmstudio.ai/docs/developer/openai-compat/tools
[LM-N]: https://lmstudio.ai/docs/developer/core/server/settings
[VL-A]: https://docs.vllm.ai/en/latest/serving/online_serving/
[VL-T]: https://docs.vllm.ai/en/latest/features/tool_calling/
[LC-A]: https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md
[CH-O]: https://www.chutes.ai/docs/sign-in-with-chutes/overview
[CH-D]: https://www.chutes.ai/docs/help/faq
[FT-K]: https://featherless.ai/docs/quickstart-guide
[FT-T]: https://featherless.ai/docs/tool-calling
[FT-P]: https://featherless.ai/docs/plans
[FT-D]: https://featherless.ai/docs/privacy-and-logging
[SC-K]: https://www.scaleway.com/en/docs/generative-apis/quickstart/
[SC-D]: https://www.scaleway.com/en/docs/generative-apis/security/data-privacy/
[RP-K]: https://replicate.com/docs/topics/security/api-tokens
[RP-D]: https://replicate.com/docs/topics/predictions/data-retention
[NB-K]: https://docs.tokenfactory.nebius.com/quickstart.md
[NB-T]: https://docs.tokenfactory.nebius.com/ai-models-inference/function-calling.md
[NB-J]: https://docs.tokenfactory.nebius.com/ai-models-inference/json.md
[OV-A]: https://www.ovhcloud.com/en/public-cloud/ai-endpoints/
[UP-K]: https://console.upstage.ai/docs/getting-started
[UP-M]: https://console.upstage.ai/docs/models/solar-mini-4
[UP-C]: https://console.upstage.ai/docs/guides/contributor-mode
[UP-R]: https://console.upstage.ai/docs/guides/region-usage
[MI-A]: https://platform.xiaomimimo.com/docs/en-US/usage-guide/passing-back-reasoning_content
[WEB-F]: https://fetch.spec.whatwg.org/
[WEB-M]: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Mixed_content
[WEB-L]: https://developer.chrome.com/blog/local-network-access
