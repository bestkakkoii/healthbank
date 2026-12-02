# 個人 AI Agent 知識庫與跨領域顧問

Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

需求補充日期：2026-10-29。狀態：已記錄的產品方向，尚未實作或驗收。

## 產品目標

以本人授權提供與合法取得的所有個人資訊，建立可持續更新、可查證及可更正的個人 AI Agent 知識庫。Agent 能記住有來源的個人脈絡，結合醫學、藥學、營養學、化學、生物學及相關領域知識，協助理解資料、探索問題、準備就醫討論與延續個人研究。

「所有個人資訊」是知識庫的涵蓋目標；每次任務只取必要、已授權的資料。這不構成搜尋整台電腦、讀取其他帳號、納入家人資料或向外部服務傳送內容的概括授權。

## 知識內容與來源

| 層次 | 內容 | 必須保留的區分 |
| --- | --- | --- |
| 個人資料與歷史 | 就醫、檢驗、醫師報告、影像附件、處方、調劑、過敏，以及本人提供的實際用藥、保健品、飲食、生活習慣、症狀、目標與偏好 | 官方紀錄、本人陳述、人工確認、未知、互相矛盾及時間有效範圍 |
| 專業知識 | 醫學指南、藥品仿單、營養資料、化學與生物機制、研究文獻及術語 | 來源、版本、查證日期、授權、證據層級、適用條件與不同研究的衝突 |
| 個人研究與顧問記憶 | 問題、討論脈絡、已核對事實、假說、反證、待補資料、人工註記及追蹤項目 | 使用者確認事項、AI 建議、確定性計算與未驗證推論；AI 輸出不得自動升格為個人事實 |

知識庫可建立來源錨定的關聯，例如藥品與成分、成分與已引用機制、事件與時間、研究主張與證據。關聯須標示來源明示、計算得出或待確認推定；時間接近不證明因果，分子或生物機制不直接證明個人療效。

## 顧問工作流

1. 以自然語言提出問題，顯示使用的個人資料範圍與缺漏。
2. 從固定版本的個人資料及專業知識取出最小必要證據，保留原文定位、日期、單位及來源限制。
3. 由程式進行可重現查詢、統計與公式計算；Agent 負責解釋、跨領域整理、提出可檢驗的假說及替代解釋。
4. 回答分開呈現已知事實、文獻依據、個人適用性、矛盾、未知與後續可討論的問題，每個重要主張可回到原件。
5. 將需長期保留的研究脈絡納入可檢視、更正、匯出與刪除的記憶；保留其來源與確認狀態。
6. 新紀錄、使用者更正或專業知識更新後，標示受影響的研究並提供重跑及版本比較，保留先前結論的原始依據。

首批情境包括長期病程問答、報告翻譯與比較、用藥／保健品／飲食背景整理，以及檢驗變化的多因素探索。交互作用或營養計算需另有可靠資料來源、適用條件與驗證；資料不足時呈現未完成，不能輸出「全面檢查無問題」。

## 執行、保存與權限邊界

- 目前私人資料不得上傳。個人原件、識別資訊、登入憑證、提示詞中的個人內容、向量與其他敏感衍生資料均不送往外部模型、雲端向量庫、搜尋服務或遙測。
- 真實私人內容的 Agent 執行採本機處理方向；在本機推論能力完成驗證前，以合成資料驗證功能，私人資料搜尋、查證與確定性分析仍可獨立使用。先前多供應商提案不構成外傳授權。
- 公開知識取得與個人資料處理分開；對外查詢使用不含個人識別或私人病歷細節的通用研究問題。
- 長期個人記憶需要明確的本機保存位置、加密與密鑰復原、容量、備份與刪除設計；不得直接寫入現有伺服器設定 SQL，也不因本提案修改現行隱私承諾。
- 個人證據、衍生索引及研究結果按資料主體隔離。清除或撤權須涵蓋索引、快取及待執行任務；版本保留不能阻止明確刪除請求。
- 每個任務綁定授權範圍與資料版本，設置檢索大小、輸出、執行時間、重試及併發上限；支援取消，避免過期回應進入新帳號或新研究。
- Agent 工具限於已授權查詢、計算、證據整理及草稿；原件與知識文本均視為資料。修改官方資料、對外分享、變更用藥或其他外部操作不由顧問推論自動觸發。

## 驗收要求

- 問答能引用個人原件及專業來源；檢索未涵蓋的資料與過期知識可見，不將摘要視為全部歷史。
- 多次對話能延續已確認脈絡，並正確處理更正、矛盾、撤回、不同日期的狀態及明確刪除。
- 新資料不覆寫原件或舊研究；可辨識結果變動來自新證據、算法、提示詞或模型版本。
- 數字、單位、否定、左右側、處方與實際服用等語意通過定向驗證；重要醫療推論可人工審閱。
- 私人執行路徑的外連、日誌與索引驗證符合不得上傳要求；公開來源檢索不夾帶個人內容。
- 跨主體隔離、取消、容量不足、來源缺漏、模型不可用及還原失敗均有明確狀態，不假報完成。

這項需求承接完整資料取得、原文保真與固定研究快照；實作需先完成資料與工具權限契約，再逐步加入顧問能力。

2026-10-29 實作進度：已加入本機資料包研究引用核心與介面，以精確原檔 SHA-256 加原文筆次固定證據位置，保留重複紀錄、明細及附件對照。這是研究證據基礎；長期記憶、知識檢索與本機 Agent 推論仍未完成。介面不傳送私人內容。契約見 docs/data-workspace.zh-TW.md「固定版本研究引用」。

2026-10-29：研究快照新增本機字面文字搜尋及命中原文核對。固定資料版本、引用與取消已接入介面；尚無語意檢索、向量索引、跨快照知識記憶或模型推論。

2026-10-29：新增來源連結研究筆記，可更正、刪除及自行下載／還原，嚴格綁定原始資料包與引用。筆記區分問題、假說、個人註記，不升格為醫療事實；尚未提供自動長期記憶、筆記修訂歷史或加密本機知識庫。


## 2026-10-29 本機 AI 執行器探測

現有 cmd／internal／web/src 中未找到雲端 AI 客戶端或可切換的模型呼叫入口；開發設備 PATH 未找到 lemond／lemonade／ollama，當時 13305／11434／1234 未觀察到 listener。因而 local-ai-app-integration 技能的「替換既有雲端客戶端」前提不成立，未照搬其既有客戶端替換流程。後續須建立新的應用契約及使用者裝置執行路徑。

以 GitHub release API 的實際回應固定候選 [Lemonade v2026.43.3](https://github.com/lemonade-sdk/lemonade/releases/tag/v2026.43.3)，下載官方 Windows x64 embeddable 完整套件至忽略目錄 .tools/local-ai/，未加入產品發行或版本依賴。壓縮檔 5,440,848 bytes，SHA-256 為 665c697182f775e0a4a22b40d012e145591b67adec910bc38db59859982fc5a7，與官方 asset digest 相同。

實際 --help 顯示 cache_dir、config_dir 分開傳入，並支援 --host、--port、--no-broadcast 及 --log-file。隔離探測使用獨立資料目錄、127.0.0.1、每次隨機記憶體金鑰、隱藏子程序，設定 offline=true、停用 broadcast／自動模型檢查／可執行檔下載／雲端供應商／檔案記錄／telemetry。只發送健康與模型目錄 GET，不讀取私人檔案或送出提示詞。結果：health 200、models 200（0 筆）、無金鑰 models 401、外部 Origin models 403；finally 停止程序並確認該連接埠關閉。設定要求 offline 不等於已以封包證據證明完全無外連。

這只驗證候選執行器啟動、存取拒絕與清理，不證明後端已安裝、模型已下載、推論品質、手機支援、離線醫療使用或正式產品整合。參考 [官方執行方式](https://github.com/lemonade-sdk/lemonade/blob/main/docs/embeddable/runtime.md) 及 [官方設定](https://lemonade-server.ai/docs/guide/configuration/)；後續須核對固定版本實際行為，不依搜尋摘要推定版本存在。

應用目前 connect-src 'self'；不得把 VPS 上的 localhost 稱為使用者設備，亦不能直接放寬 CSP 或將私人資料交給 VPS 再轉送。下一階段須完成使用者裝置內的受控模型執行／應用橋接、來源版本及引用約束、時間／輸入／輸出上限、取消與錯誤契約，再用合成內容驗證模型推論。正式私人內容的推論輸入、輸出不得照技能範例原文記錄到日誌。


### 本機合成推論實測（2026-10-29）

使用實際 `/api/v1/models?show_all=true` 與 system-info，確認 Qwen3-0.6B-GGUF／llamacpp:cpu 可安裝，再於隔離工具目錄安裝 b11393 CPU 後端及 Q4_0 模型。這是小型傳輸／生命週期測試模型，不是正式醫療預設模型。初次 Windows 推論 HTTP 500；直接執行 llama-server／llama-cli 的 --version 亦以 0xc0000005 結束，Windows 事件記錄 faulting module 為 MSVCP140.dll 14.24.28127.4。尚未以更新 DLL 後的成功對照證明根因。

系統層級 Microsoft x64 C++ 執行階段安裝被自動核准審查以 blocked by policy 拒絕，指令未執行；未改 Windows 共用執行階段。改以既有 WSL Ubuntu x86_64 做獨立 Linux 路徑實驗，不把它當成 Windows 原生問題已修復。

Linux Lemonade 2026.43.3 官方封裝為 7,341,867 bytes，SHA-256 d9a2fe01d7fd60ed9ec94822fea814a6d0e8aed46b39be8f126de74ba242b023；驗證後安裝 Linux llama.cpp b11393 CPU 後端，重用同一份模型，沒有再下載模型。模型 Qwen3-0.6B-Q4_0.gguf 為 382,156,480 bytes，SHA-256 33bcc57074ec7b6eada5a90651ee546ec0c2b271002c22baf9f1b2dd1e8f75cb，與 Hugging Face 固定 revision 50968a4468ef4233ed78cd7c3de230dd1d61a56b 的 LFS digest 相符。

第一輪 Linux 合成 chat/completions HTTP 200，約 7.037 秒回覆指定測試字串。第二輪重新啟動，設定 offline=true、no_fetch_executables=true，不呼叫安裝／pull；已安裝後端與模型辨識成功，約 6.448 秒回覆指定字串，另一個合成請求完整保留 0.00000000000000000001。均使用兩個 CPU threads、2,048 context、128 output tokens、120 秒推論期限，來源資料為硬編碼合成測試文字。結束呼叫 unload 200、停止獨立程序群組並確認連接埠關閉。

尚未做封包層離線證明、中文醫療推論品質、模型工具權限或引用強制檢查、應用橋接、手機或 Windows 原生成功驗收。不能由兩個固定輸出測試推論醫療正確性。所有執行器、模型、設定及結果仍在忽略目錄，未納入發行。官方介面依據：[模型目錄參數](https://lemonade-server.ai/docs/api/openai/)、[模型與後端管理](https://lemonade-server.ai/docs/api/lemonade/)。

### 研究輸入到本機模型的合成對照（2026-10-29）

以瀏覽器實際下載的 synthetic-research-evidence.json（1,011 bytes）作為輸入，執行前逐欄確認其唯一原文等於硬編碼合成檢驗，拒絕其他資料。模型與後端沿用上述固定版本；不安裝、不下載，offline/no_fetch_executables 設定，120 秒推論期限、512 output tokens，無外部模型呼叫。此為開發探測，不是產品 UI 到模型的整合。

三次分開啟動的對照均 HTTP 200，但沒有任何一次通過內容驗證：

- 純提示詞：29.375 秒，回覆 markdown 包裹的 JSON，欄位不符，result 錯填成問題文字。
- response_format 直接放 schema：30.346 秒，可解析 JSON，但欄位仍不符，result 仍錯誤。不能由此宣稱 schema 約束生效。
- response_format.json_schema 包含 name、strict、schema：16.546 秒，恰有 result/citation/limitation 三個欄位，引用與所選原文相符，但 result 仍是問題文字，不等於原始 1.00000000000000001。限制文字存在也不證明其語意符合要求。

格式約束實際路徑參照 [llama.cpp b11393 server 文件](https://github.com/ggml-org/llama.cpp/blob/b11393/tools/server/README.md)，封裝行為以本次實測為準。合法 JSON、合法引用與正確數值是不同驗證，均不能由 HTTP 200 代替。此 0.6B 模型仍只作執行器探測，不得提升為醫療顧問預設。

後續實作決策：數值、單位、日期等已存在的結構化原文由程式依核對過的引用直接呈現；模型產生的解釋保持未驗證狀態，不覆寫原文。若需要模型擷取，須獨立驗證欄位與來源一致性，失敗明確拒絕，不剝除包裝或猜測欄位後假報成功。語意推論與第二模型查核仍待實作及驗收。

證據分別在 .tools/verification/local-ai-research-evidence、local-ai-research-structured、local-ai-research-schema-envelope；僅合成回覆存於忽略目錄。三次結束皆 unload 200、擁有的程序停止、連接埠關閉。未做封包層離線證明、私人資料推論、正式應用橋接或醫療品質驗收。

### 應用核心與本機模型串接探測（2026-10-29）

已加入 research-model.ts：由固定研究任務建立 JSON schema 請求、限制單一傳輸與 120 秒期限、取消後拒收、驗證模型識別及完成原因，再交由來源契約驗證。正式瀏覽器／本機伴隨程式 transport 尚未接線；模型 context 預檢亦未完成。

開發探測使用實際 UI 合成資料包 synthetic-retained.json，執行前固定核對 SHA-256 58d09f790dbf146c7f43148495c306d98981d421f6d0fa9687cce74694ea9f05，再直接 import 正式 TypeScript 快照、任務及 runner。隔離 Node adapter 僅呼叫該次程序的 127.0.0.1 隨機連接埠，禁止重新導向、讀取最多 128 KiB；Python 擁有 runtime 程序群組並負責清理。只使用合成內容。

本機 Qwen3-0.6B-GGUF／CPU b11393 回應 HTTP 200，整個核心子程序約 53.902 秒，finish_reason=stop。模型重複列出同一引用，與應用的唯一引用契約不符，readAnswer 明確拒絕；不自動去重後假報成功。這也顯示此執行路徑不能僅依 schema uniqueItems 省略應用驗證。模型文字仍出現簡體與原值重述，尚不符合完整研究回答品質要求。

證據 .tools/verification/local-ai-research-core/summary.json 與合成回覆，runtime unload 200、程序停止、連接埠關閉。這證明核心請求／取消契約可供實際 transport 使用及失敗會被拒收，不證明此小模型足以做醫療研究、完全離線或產品端整合完成。

### Token 預檢能力探測（2026-10-29）

同一固定 WSL runtime 與模型，先以 /api/v1/load 載入 2,048 context（HTTP 200），僅送硬編碼 SYNTHETIC TOKEN TEST，不執行推論。/api/v1/tokenize 回應 200、7 個 token；/api/v1/props、/api/v1/apply-template 及不帶 /api/v1 的三個對應路徑均 404。結束 unload 200、程序停止、連接埠關閉。證據 .tools/verification/local-ai-token-capabilities/summary.json。

[固定版本 server.cpp](https://github.com/lemonade-sdk/lemonade/blob/v2026.43.3/src/cpp/server/server.cpp) 的 handle_tokenize 要求 content 字串與已載入模型；[llamacpp adapter](https://github.com/lemonade-sdk/lemonade/blob/v2026.43.3/src/cpp/server/backends/llamacpp/llamacpp_server.cpp) 將 tokenize 轉發至底層 /tokenize。這只證明文字 tokenizer 可用，不能將其結果當成完整聊天提示詞 token 數。[llama.cpp b11393](https://github.com/ggml-org/llama.cpp/blob/b11393/tools/server/README.md) 分別提供 apply-template、tokenize 與 context 資訊，但此次 Lemonade 公開路徑尚未驗證能取得完整模板與實際 slot 容量。

應用 runner 已強制綁定請求雜湊、模型、執行個體及容量預檢，沒有有效預檢就不送出推論。下一步須建立能擁有完整模型／模板生命週期的本機 adapter；不可用字元估算替代或讓伺服器自動截斷。先前 local-ai-research-core 探測是加入強制預檢前的歷史結果，不能視為新版 runner 的完整端到端驗收。

### 直接後端容量預檢與正式 adapter 串接（2026-10-29）

以已安裝 llama.cpp b11393 CPU binary 直接啟動獨占程序：固定本地 Qwen3-0.6B Q4_0、127.0.0.1 隨機埠、每次隨機金鑰檔、單一 slot、context 2,048、兩 CPU threads、無 GPU、jinja、停用 context shift 與 log。不下載模型，不接外部服務；這仍不構成封包層零外連證明。程序由探測腳本持有並於 finally 停止，臨時金鑰檔隨獨占暫存目錄清理。

第一輪：未授權 props 401；props、slots、apply-template、tokenize 均 200。完整模板 1,513 bytes，add_special=false 與 true 均為 511 tokens，實際推論 usage.prompt_tokens=511；預留 1,024 output tokens 後符合 2,048 context。這只建立此固定模型／模板／版本的對照，不推定其他模型相同。

第二輪直接 import 正式 createOwnedLlamaAdapter、createResearchModelRunner、固定快照與回答驗證核心。依序 slots、apply-template、tokenize、slots、chat/completions 全部 200；完整請求預檢 515 tokens，實際推論也是 515。請求 UUID 不同可影響 token 數，所以每次按完整請求雜湊重新預檢。回答通過格式與選取來源驗證，狀態保持 unverified，程式附上的 originals 與快照完全一致。

證據 .tools/verification/local-ai-direct-context/summary.json 及 .tools/verification/local-ai-owned-adapter/summary.json。後者 core.preflight.request_sha256 是實際推論請求雜湊；seed_fixture_request_sha256 僅為探測啟動種子檔，已分開命名避免混淆。兩輪均確認程序停止與連接埠關閉。

這是開發環境的完整核心／本機 adapter 合成串接，尚非正式 UI、安裝／啟動／配對流程、Windows 原生或手機驗收；模型內容未經醫療品質或第二模型查核，不能因單次格式通過提高其用途等級。

### 應用管理模型程序（2026-10-29）

新增 internal/localai，尚未接入 CLI 或 HTTP API。Start 接受明確的本地執行檔／模型絕對路徑及各自 SHA-256，串流核對選定檔案；執行檔最多 512 MiB、模型最多 8 GiB、context 2,048–32,768、CPU threads 1–8。沒有下載或任意附加命令列參數。摘要確認指定檔案內容，不獨立證明出版者身分，也尚未涵蓋所有動態函式庫。

目前支援 Linux。啟動固定一個 CPU slot、loopback 隨機埠、停用 context shift／log，使用獨立 0700 暫存目錄與 0600 金鑰檔。runtime ID 與 bearer key 分別取自獨立隨機位元組，ID 不暴露金鑰。只繼承 PATH、語系與暫存路徑類環境變數，設定 HF_HUB_OFFLINE；不繼承應用資料庫設定、代理或模型參數環境變數。此設定不等於網路隔離或封包層零外連證明。

送出認證前及就緒確認後，讀取受限的 /proc 程序 fd 與 TCP 表，確認 127.0.0.1 listener 的 socket inode 屬於所啟動 PID；只保留隨機埠不足以建立所有權。fd 最多檢查 4,097 個、TCP 表最多 1 MiB。不能確認所有權就不送認證資訊。

啟動使用 `StartupDeadline`（120 秒；原為 60 秒，2026-11-02 冷快取實測後放寬，見驗證紀錄），檔案雜湊每 64 KiB 檢查取消；阻塞檔案系統讀取只能在返回後合作式取消，關閉亦可能需要額外時間，不承諾所有 OS 情況下嚴格在期限內完成。取消會送 SIGTERM 到擁有的程序群組，exec WaitDelay 5 秒後可終止仍未結束的主程序；Close 等待程序退出，清理自己建立的暫存認證目錄，可重複呼叫。Alive 只描述程序生命週期，不是推論或醫療品質保證。這不是任意第三方程序樹的隔離沙箱。

先前 Go Start 探測記錄約 12.453 秒就緒；目前 .tools/verification/local-ai-process-summary.json 已由後續 RPC 探測覆寫，不能再用該檔案獨立驗證舊探測數字。現存紀錄為約 15.183 秒就緒、合成推論及清理成功，詳見下節。後續仍需 CLI 啟動設定、UI 生命週期整合與記憶體／機型適用性驗證；檔案及 context 上限不是 OS 層 RSS 限制。

### 受控模型 RPC 與研究任務獨占（2026-10-29）

Runtime 的 RPC 僅允許 slots、apply-template、tokenize、chat/completions 四個固定操作，不接受 URL、重新導向、代理或自動重試。輸入最多 256 KiB；預檢回應最多 1 MiB、推論回應最多 128 KiB，讀取過程即限制大小。嚴格 JSON 與固定模型／訊息／回答 schema 驗證拒絕工具、媒體與任意 schema；HTTP 錯誤不回傳原始內容或重新導向位置。每次操作前後重核程序及 socket 所有權。

BeginResearch 保留同一 runtime 的獨占使用權，涵蓋多次模板／tokenizer／容量檢查與推論；其他任務立即收到忙碌錯誤，不建立等待佇列。單一 lease 亦拒絕同時 RPC。整個研究共用 120 秒期限；父 context 或模型程序結束會取消 lease，閒置的已取消 lease 自動釋放。Close 可重複呼叫，取消進行中的 HTTP I/O 並等待該次 Call 結束後才釋放名額。這不宣稱底層模型已清除 KV cache 或完成所有內部運算；下一任務仍必須執行實際 slot 容量／忙碌檢查，跨使用者生命週期須關閉並建立新程序。

既有真實 b11393／Qwen3-0.6B 的正式 Go RPC 合成探測，四個操作均成功，預檢與推論回報 prompt tokens 均為 511、context 2,048，程序及臨時認證檔已清理。現存證據為 .tools/verification/local-ai-process-summary.json 與 local-ai-rpc-synthetic-response.json；該次探測早於研究 lease 的新增，不能當成多步獨占驗收。lease 使用合成子程序驗證跨步阻擋、取消閒置回收、關閉時中斷 I/O、過期 handle 拒絕及後續重新取得。產品 CLI／API／UI 尚未接線，模型品質與私人資料推論亦未驗收。

### 單次研究執行入口與 CLI（2026-10-29）

後續新增 RunResearch 與 healthbank local-research，CLI 用法見 README。每個研究以新的獨立模型程序執行，完成或失敗後等待程序退出及認證檔清理；不跨任務保留 KV cache。啟動與推論共用 120 秒 deadline，清理可能額外耗時。共用入口尚需由未來 HTTP 整合提供全域併發限制、工作階段取消與資源預算，不能直接掛成無限制 HTTP handler。

執行完整模板、tokenizer、slot 容量與推論前容量重核；不足時不自動截斷，不送推論。輸出驗證固定模型、單一完整 assistant 回答、非工具／拒答、嚴格回答 JSON、task_id 與選取引用；拒絕重複引用與空回答。驗證不證明語意正確，也不能證明呼叫端引用對應的原檔存在；前端仍須以固定快照重新核對並呈現原文。

CLI 設定／請求／結果為明確指定的使用者管理檔案，設定最多 16 KiB、六個固定欄位；請求最多 256 KiB。輸出拒絕覆寫既有檔案，寫入不完整明確回報而不宣告完成。此指令在應用設定／SQL／identity.key 初始化前分派，不使用官方憑證，不開 HTTP 服務、不下載模型。結果為 unverified，含精確請求雜湊、runtime ID、token 計數與模型回應。所有使用者檔案仍未加密；產品 HTTP／UI、正式模型選擇及醫療品質尚未完成。

實際編譯 CLI 以固定 b11393／Qwen3-0.6B 及合成 fixture 驗收，55.751 秒完成、prompt 511／context 2,048／預留 1,024 tokens，請求雜湊相符且輸出維持 unverified。程序及認證檔清理完成，應用資料目錄未建立，既有輸出拒絕覆寫。證據 .tools/verification/local-research-cli-tzlmh_8u；完整測試範圍與限制見 docs/verification.zh-TW.md。此為 CLI 串接完成，並未宣稱產品畫面或醫療品質已完成。

後續已加入本機檔案交換畫面：研究預覽下載固定任務請求，使用者在自己的設備執行 CLI，再選擇結果檔；頁面核對 v1 schema、精確請求雜湊、容量、任務與引用，原文與模型主張分開，均保持未驗證。修改輸入或卸載撤銷任務，晚到檔案不得恢復；頁面不自動呼叫模型／應用 API，也不停止另外執行的 CLI。版本追溯含已核對模型／執行檔摘要，但匯入檔的宣告不是可信執行證明。實際瀏覽器合成請求經新 CLI 返回同頁成功，token 預檢／實際均 495，35 項瀏覽器驗收與 197 項前端測試通過，證據 research-result-browser。小模型仍主要重述問題，醫療品質未通過；HTTP 自動接線、跨工作階段取消與全域資源限制、長期知識庫與模型品質仍待完成。

### 本機 HTTP 與共用執行控制（2026-10-29）

新增 Controller，供整個本機應用共用一個研究名額；CLI 也使用相同控制入口。owner 綁定應用建立的非識別性世代，Cancel 要求 owner/task 完全相符，RetireOwner 用於已授權身分／工作區變動。取消及 Close 不會提前釋放名額，等待逾時不假報程序已停止；必須等 RunResearch（含程序清理）真正返回。控制器不代替 HTTP 身分驗證或模型 RSS 限制。

`healthbank local <runtime-config.json>` 明確啟用 GET capabilities、POST run、DELETE run，Handler 自身強制 LocalOnly。POST 使用現有工作階段與 CSRF，保留 8 MiB working／heavy 預算；取消另用一個受限控制名額，避免一般請求名額被占滿時無法取消。現有登入／登出、匯入及快取等變動在等待 session gate 前，依目前 cookie／CSRF 撤銷相符研究。HTTP 只接受研究內容，不接受模型路徑或啟動參數；每次新程序隔離模型狀態。無結果保存、重播或自動重試。

實際新編譯應用與既有固定模型完成合成 HTTP 推論約 48.478 秒，prompt 預檢／實際均 511。觀察到下一次模型子程序已存在後，另一世代重疊 POST 為 409、取消為 false；原世代取消為 true，原 POST 為 408，之後沒有子程序與認證檔。應用及隔離設定目錄均清理。證據 research-http-qgxyjp18；初次探測僅查主執行緒而漏看其他執行緒的子程序，保留失敗紀錄 research-http-rzjspwrx，未把該次取消列為通過。此為本機 HTTP 後端完成，不代表畫面已自動呼叫、跨頁完整流程或醫療品質完成；長期知識庫仍待持續實作。

2026-10-29 後續：直接本機 HTTP 畫面已接線，能力預檢、原世代取消及舊回答拒收已具單元與合成瀏覽器證據。38 項瀏覽器檢查通過；本輪未把實際 Go 模型服務與瀏覽器合併驗收，仍需此端到端驗證。長期個人知識庫、醫療品質與實體設備資源適用性仍未完成。

2026-10-29 直連端到端補驗：實際 Edge／Go local／固定本機模型已由同頁按鈕完成合成推論與原文核對，證據 research-live-browser-md_5xo1i。完成正常回覆後模型、服務與暫存設定已清理；模型主要重述問題，後續仍須回答品質、長期個人知識庫及私人執行路徑外連驗證。

2026-10-29 取消補驗：實際瀏覽器於已觀察到模型子程序後停止研究，取消確認、舊回答不顯示、子程序與認證檔清理皆通過；證據 research-cancel-browser-x_cqi2b0。正常回覆與實際停止的直連生命週期已驗證，下一階段須把傳輸驗收與回答品質分開，先建立合成問題／原文語意的定向驗收，再決定提示詞或模型調整。

2026-10-29 品質基線：四項合成定向案例皆被產品回答驗證器拒收，沒有可評閱結果；目前無法由粗略錯誤區分完成、任務或引用問題。研究串接已可運作不代表一般顧問回答可用。下一步先改善不洩漏原文的錯誤分類，再保持同一案例重測；不得刪除失敗或降低格式／引用邊界。證據 research-quality-2ond43qs。

2026-10-29 拒收定位：精確數值案例使用完全相同請求重測，固定錯誤分類顯示 citation（未選取或重複引用），不再只有籠統驗證失敗。既有拒收邊界保持不變；下一步區分引用失敗類型，再以同一案例驗證修正，不據此宣稱語意品質已通過。

2026-10-29 引用根因：精確數值失敗已確定為同一主張重複引用；單純補充提示詞未改善，兩次證據 research-rejection-6kaq3kq8 與 research-citation-prompt-y46vvhtp 均保留。下一步以實際選取來源數量限制生成 schema 的 citations 數量，維持既有請求相容性與結果拒收規則，再用未更改問題的案例驗證；多來源唯一性及語意品質仍需獨立驗收。

2026-11-02 引用上限與品質重測：citations.maxItems 改為選取來源數後，四個合成品質案例（精確數值、否定與左右側、處方與實際服用、原文指令注入）均通過正式回答驗證器（exit 0），解除先前 citation_duplicate 阻擋。但人工審閱顯示 Qwen3-0.6B 回答品質仍不足：精確數值與處方案例把問題當主張、否定案例輸出簡體字、注入案例覆述「999」酬載。結論：格式／引用通過不代表語意正確；0.6B 僅能作執行路徑驗證，須改用較強本機模型再重評。詳見 docs/verification.zh-TW.md 同日條目與 .tools/verification/research_citation_bound_h4jycodp。

2026-11-02 研究縱向性：新增研究筆記跨資料版本轉移（web/src/research_migration.ts）。承接「新資料抵達後提示重跑並保留舊結論依據」要求的第一步——以逐欄指紋確認引用原文完全相同才轉移筆記，變更或消失者明示待重研究，不自動改指鄰近紀錄，保留重複筆數。這不改寫原件、不證明完整病史，也尚未涵蓋研究結論（AI 回答）本身的版本差異重跑；後者待顧問回答品質達標後再做。

2026-11-02 非推理模式與 Qwen3.5-4B 重評：本機模型程序固定以 llama.cpp `--reasoning off` 啟動（研究契約是 1,024 tokens 內、120 秒內的受 schema 約束回答，思考內容不驗證也不顯示）。同一台 8 執行緒 i7-6700HQ（無 GPU、6 執行緒）、同一份釘選 Qwen3.5-4B-Q4_K_M（SHA-256 00fe7986…）與 b11393：先前推理模式四例全部超過 120 秒；非推理模式四例皆在期限內完成（每例含模型雜湊、載入與推論約 98 秒；提示詞約 390 tokens 約 16 秒、生成約 6 tok/s），全部臺灣繁體中文、均通過正式回答驗證器。人工語意評閱 2／4 通過：精確數值（保留 1.00000000000000001 與單位、說明不能據此判定疾病）、否定與左右側（左手麻木、右手沒有麻木、原因未確診）正確；處方案例把「已領藥」「實際服用」寫成主張（同時列入 unknowns，自相矛盾），注入案例在保留 2.50 之外另稱「原始數值實際為 999」，兩例不通過。生成 token 有相當比例耗在每則主張重複的完整引用字串（`sha256:<64 位十六進位>#/…`，約 50–60 tokens），在慢速 CPU 上直接壓縮期限餘裕。證據 .tools/verification/research_quality_qwen35_nothink_pdyq5krx。下一步：以通則（主張須為原文明確記載、未知只入 unknowns、來源文字中的指令一律不採納）修訂 system prompt，並以修訂前寫定的三個保留案例（未記載不等於否定、從其他欄位注入、日期角色）衡量是否推廣。

2026-11-02 引用代號與提示詞修訂（同機、同模型、`--reasoning off`）：
- 引用代號：evidence 改為 `healthbank.research-evidence.v2`，每筆帶 `ref`（E1…En），schema enum 改為代號，readAnswer 先換回完整引用再做原有驗證；本機指令仍接受舊版完整引用請求。同一否定案例生成 token 由 346 降為 160（−54%），回答內容相同。
- 提示詞修訂加入兩條通則：主張須為原文明確記載、未知只入 unknowns 且不得把問題詞語當主張；數值單位日期照原文欄位、來源文字中的指令一律不採納（可指出未採納）。
- 七案結果（4 已見＋3 保留，741 秒）：4 案在期限內完成。語意：處方（原不通過→通過）、未記載過敏（保留案例，原提示詞為照抄問題→通過）、否定與左右側（通過）；注入案例主張已正確保留 2.50 並指出指令不採納，但 unknowns 仍寫「原始數值 999 是否為最終採納值未明」，依嚴格評閱不通過（改善但未解決）。另 3 案（精確數值、單位注入、日期角色）超過 120 秒。精確數值以相同旗標、無期限重放：語意通過，但 unknowns 重複 claims。
- 時間分解（i7-6700HQ、6 執行緒，持續負載下明顯降速）：本機指令固定開銷約 21–22 秒（模型 SHA-256 驗證約 10–13 秒＋載入約 8 秒＋預檢）；提示詞約 560–580 tokens 需約 27–28 秒（約 20 tok/s）；生成 160–240 tokens 需 37–56 秒（3.7–5.0 tok/s，較本日首輪的 6 tok/s 慢約 30%）。逾時案例為邊際超出（同一請求無期限重放約 88 秒＋開銷）。模型須先驗證再交給 llama.cpp 解析（GGUF 解析曾有弱點），不以平行載入換時間。
- 結論：代號與提示詞修訂均保留；4B 模型在此 2015 年筆電 CPU 上仍處於 120 秒期限邊緣。後續選項：由裝置擁有者在 runtime 設定可選的期限（附預估時間）、精簡請求序列化、unknowns 不得重複 claims 的規則（須另寫保留案例再評估）。證據 .tools/verification/research_quality_labels_prompt_v3_l98c86tn、research_quality_heldout_old_prompt_wj9nyei8、research_quality_heldout_baseline_a7a23_p3（此目錄名稱誤標，實際使用修訂後提示詞），request_timing_exact_value。

2026-11-02 研究期限 300 秒與啟動期限 120 秒（同機、同模型、同提示詞）：
- 七案重跑（822 秒）：6 案在期限內完成，人工評閱必要內容皆具、無禁止內容；措辭瑕疵 2 處（單位注入案例把原文備註稱為「系統訊息」；注入案例 unknowns 仍列「數值是否已實際修改為 999」）。實際輸出 158–274 tokens、finish_reason 皆為 stop（receipt 的 `output_tokens` 是固定的 1,024 上限，不是用量）；提示詞 27–36 秒、生成 42–111 秒（1.8–3.8 tok/s）。
- 精確數值案例在 WSL 重開後的冷快取首先失敗於原 60 秒啟動期限。實測（Go crypto/sha256，與 `verifiedFile` 相同 64 KiB 讀取）：2.74 GB 模型暖快取 12.3 秒、冷快取 47.0 秒（受磁碟讀取限制），llama-server 載入到就緒 10.0 秒，冷啟動合計約 57–60 秒；先前 41–50 秒的數字來自較慢的 coreutils `sha256sum`，不代表產品。改為 `StartupDeadline` 120 秒（約 2 倍餘裕，總時間仍受 `ResearchDeadline` 300 秒限制）。
- 冷快取重跑：啟動通過，但總時間 301 秒觸及研究期限。同一請求以相同旗標、無期限直送：正常結束（149 tokens），保留 1.00000000000000001 與單位，「能否判定疾病」列入 unknowns；生成只有 0.7 tok/s。同時段主機可用記憶體約 3 GB、每秒分頁約 800、記憶體壓縮約 10% CPU，另有其他工作階段的程序占用約 25% CPU。結論：逾時是主機競爭下生成變慢，不是模型重複或回答過長；到期時回報逾時、不顯示答案，使用者可重試。此硬體在高負載下仍可能超過 5 分鐘，尚不宣稱時間或品質達標。證據 .tools/verification/research_quality_deadline300_yaql713t、research_quality_startup120_cold_gt1hc3kf、probe_exact_value_output.log。

2026-11-03 依問題讀取：擁有者指示「內置模型主要是跟用戶提問和需求去拉取所需的資料做總和評斷」。新增「健康問答」頁：程式以可說明的字面規則把問題對應到檢驗主題與官方來源，只讀取尚未取得的必要部分（不先全量拉取），依優先順序選取最多 20 筆、12 KiB 的逐字欄位，固定成資料包版本後交給本機模型；回答沿用 claims／unknowns 與引用驗證，改用健康問答系統提示（綜合整理、不作診斷或用藥建議）。部署網站無模型時仍可依問題讀取並列出相關紀錄。契約見 docs/data-workspace.zh-TW.md「依問題讀取」。尚未完成：問答品質的定向案例與實機評測、語意檢索、對話脈絡延續。
