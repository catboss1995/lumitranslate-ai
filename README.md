# LumiTranslate AI v3.0 — 超越沉浸式翻譯的多免費引擎 AI 套件

跨瀏覽器（**Chrome / Edge** 與 **Firefox**，Manifest V3）免費 AI 網頁翻譯擴充功能，整合 **12 種免費翻譯與 AI 引擎**、**圖片／漫畫 AI 視覺翻譯**、**AI 整頁重點摘要**、**多引擎並排對比**、**個人雙語生字本（Anki CSV）** 與 **三連空白鍵外語語氣改寫**。

## 為什麼選擇 LumiTranslate AI？

### 1. 12 種免費翻譯與 AI 引擎 ＋ 跨供應商自動故障轉移
- **免 Key 毫秒極速引擎（整頁雙語 ＆ 影片字幕）**
  - **Microsoft Edge / Bing 翻譯**（預設免 Key、原生 JSON 批次請求、~180ms）
  - **Google 免費極速翻譯**（免 Key、語系最廣，與 Bing 自動互相備援）
  - **Chrome 內建離線 AI (`Translator` API)**（本機 0 延遲、離線無上限）
  - **DeepL API Free**（每月 50 萬字元免費）
- **免費 AI LLM 供應商（SSE 逐字／逐段串流 ＋ 獨立儲存金鑰）**
  - **Google Gemini**（官方 `@google/genai` SDK，內建 `minimal`/`low` 低延遲思考優化與自動快穩模型切換）
  - **Groq**（LPU 晶片 300–800 字/秒極速）
  - **Cerebras**（千字/秒超低延遲晶片）
  - **OpenRouter**（`:free` 免費開源模型池）
  - **GitHub Models**（GitHub 帳號 Token 免費呼叫 `gpt-4o-mini` 等模型）
  - **Mistral AI**（歐美語系翻譯強項）
  - **Ollama 本機 AI**（完全離線免費無上限）＋ **自訂 OpenAI 相容端點**
- **極速體感優化**：`IntersectionObserver` 視窗懶載入、`MutationObserver` 無限捲動自動翻譯、本機語言預過濾、以及 **1,200 筆本機持久快取（重訪 0ms 秒開）**。

### 2. 全面涵蓋並超越沉浸式翻譯的獨家功能
- **🖼️ 免費圖片／漫畫／截圖文字 AI 視覺翻譯**：對網頁上任意圖片按右鍵即可呼叫 Gemini 多模態辨識並串流翻譯圖片中文字（競品通常鎖在付費方案）。
- **🧠 一鍵 AI 整頁重點摘要 ＆ 專有名詞整理**：從懸浮球、Popup 或右鍵選單 3 秒提煉長文核心結論與關鍵術語。
- **⚖️ 多引擎並排對比翻譯**：同時並行呼叫 Bing / Google / AI（與 DeepL），同框比較各引擎譯文與延遲毫秒數，一鍵複製最自然的版本。
- **📚 個人雙語生字本 ＆ Anki/Quizlet 匯出**：劃詞翻譯時一鍵收藏單字、譯文、原句與網址出處，內建大畫面閃卡測驗模式與 Anki CSV 匯出。
- **✍️ 輸入框「三連空白鍵」外語翻譯 ＋ 語氣改寫模式**：在 Gmail、GitHub、Discord、X、Slack 等輸入框打中文後連按 3 下空白鍵秒換成外語（附還原按鈕），支援「自然／商務禮貌（含日文敬語）／親切口語／技術精準」語氣改寫，並自動偵測 Monaco / CodeMirror / Ace 程式碼編輯器避免寫程式誤觸。
- **🎨 6 種雙語排版主題 ＋ 純譯文模式 ＋ 單段 `✨ AI 精譯`**：左側強調線、極簡虛線、柔和底色塊、淡雅弱化、純淨無框與純譯文模式；任意段落懸停皆可點 `✨ AI 精譯` 升級譯文。
- **🎬 YouTube / 課程即時雙語字幕 ＆ 📄 雙語文件／SRT 字幕閱讀器**：支援拖曳 `.txt` / `.md` / `.srt` 檔並一鍵匯出雙語 Markdown、雙語 HTML 與雙語 SRT 字幕檔。
- **🔁 專屬術語對照表（`原文=譯文`）＆ 設定跨瀏覽器安全匯出／匯入 JSON**。

## 開發與建置

```bash
npm install
npm run typecheck
npm run build      # 輸出 dist/chrome 與 dist/firefox
npm run package    # 產出 release/*.zip 與 release/*.xpi
```

## 最簡易安裝方式

直接雙擊專案根目錄的 **`安裝套件.bat`**，選擇 Chrome / Edge / Firefox，依照畫面 2 步驟即可完成載入！

## 作者與版權

- **Copyright © 2026 LIEN HSI CHEN**
- **Email**：catboss.tw@gmail.com
- **License**：MIT（詳見 [LICENSE](./LICENSE)）
