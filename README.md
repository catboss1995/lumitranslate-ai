# LumiTranslate AI — 免費 Google Gemini 瀏覽器翻譯套件

跨瀏覽器 AI 網頁翻譯套件（支援 **Chrome / Edge** 與 **Firefox**，Manifest V3），使用 Vite + TypeScript + React 與官方 `@google/genai` SDK 串接 Google Gemini 免費 API。

## 核心功能

1. **智慧自動切換快穩模型（Auto Fast-Stable Switcher）**
   - 預設啟用 **「智慧自動切換（快又穩）」** 模式：針對翻譯任務自動套用最低延遲思考等級（`minimal` / `low`），大幅縮短等待時間。
   - 內建模型健康與延遲追蹤：單次逾時（7.5 秒）、遇到免費額度限流（429）或服務忙碌（503）時，立即自動冷卻並無縫切換至下一個高速可用模型（`gemini-3.5-flash-lite`、`gemini-3.1-flash-lite`、`gemini-4-hydrogen`、`gemini-4-argon`、`gemma-4-26b-a4b-it`）。
   - 設定頁提供 **「一鍵測速快穩模型」**，可即時測出各模型回應速度並自動排序優先使用。
2. **輸入翻譯成他國語言（網頁輸入框 + 彈窗雙向快譯）**
   - **網頁輸入框即時翻譯替換**：在任何網頁輸入框、留言區或編輯器（`<input>`、`<textarea>`、`contenteditable`，如 Gmail、GitHub、Discord、X、YouTube、Notion）打字後，點擊右下角浮動 `✦ 譯→EN` 按鈕、按下 **`Alt + Q`** 或點右鍵選單，即可翻成指定他國語言（預設 English，支援 13 國語言自由切換），並一鍵 **套用替換** 或 **還原原文**。
   - **Popup 雙向輸入翻譯**：支援來源語言自動偵測／指定、13 國目標語言下拉、常用外語快捷鍵（English / 日本語 / 한국어 / 繁體中文）與 **一鍵互換原文與譯文（⇄）**，且獨立記憶語言，不影響閱讀翻譯設定。
3. **選取文字即時翻譯（劃詞翻譯 + 右鍵選單）**
   - 反白任意網頁文字即出現浮動 `✦ 翻譯` 按鈕，點擊展開獨立 Shadow DOM 翻譯氣泡視窗（不受網頁 CSS 干擾），顯示實際回應模型與延遲毫秒數。
4. **整頁雙語對照翻譯（類似沉浸式翻譯）**
   - 保留網頁原文並在段落下方插入 AI 譯文，視窗可見範圍優先翻譯，支援批次結構化 JSON 翻譯與記憶體快取。
   - 支援一鍵隱藏／顯示譯文、還原原文，以及全域快捷鍵 `Alt + T`。

## 開發與建置

```bash
# 1. 安裝相依套件
npm install

# 2. 產生擴充功能圖示（已預先產生於 public/icons/）
npm run icons

# 3. 型別檢查
npm run typecheck

# 4. 同時建置 Chrome/Edge 與 Firefox 版本
npm run build

# 5. 打包發行檔（輸出至 release/ 供分享或上架商店）
npm run package
```

建置完成後會輸出：
- `dist/chrome`：適用於 Chrome、Edge、Brave、Arc 等 Chromium 核心瀏覽器
- `dist/firefox`：適用於 Firefox（109+）
- `release/LumiTranslate-AI-v1.0.0-chrome-edge.zip`：Chrome / Edge 商店上架與分享用壓縮包
- `release/LumiTranslate-AI-v1.0.0-firefox.xpi`：Firefox 附加元件包

## 最簡易的安裝方式

### 方式一：雙擊「安裝套件.bat」（Windows 推薦）
直接雙擊專案根目錄的 **`安裝套件.bat`**，選擇 Chrome / Edge / Firefox：
- 自動開啟瀏覽器擴充功能頁面並幫你選好資料夾、複製路徑。
- **Chrome / Edge 最快密技**：開啟「開發人員模式」後，直接把 `dist\chrome` 資料夾 **拖曳** 進擴充功能視窗就完成安裝！

### 方式二：手動載入
- **Chrome / Edge**：前往 `chrome://extensions`（或 `edge://extensions`）→ 開啟 **開發人員模式** → 直接拖曳 `dist/chrome` 資料夾進視窗（或按「載入未封裝項目」）。
- **Firefox**：前往 `about:debugging#/runtime/this-firefox` → 點擊 **載入暫時附加元件** → 選擇 `dist/firefox/manifest.json`。

### 方式三：上架官方商店（給所有人一鍵安裝）
執行 `npm run package` 產生 `release/` 檔案後，可直接上傳至：
- **Microsoft Edge Add-ons**（開發者註冊完全免費）→ 上傳 `.zip`
- **Firefox Add-ons (AMO)**（開發者註冊完全免費，可選擇公開上架或「自助簽章分發」取得永久 `.xpi`）→ 上傳 `.xpi`
- **Chrome Web Store**（一次性註冊費 US\$5，支援公開或「僅限知道連結的人」安裝）→ 上傳 `.zip`

## 免費申請 Google Gemini API Key

1. 前往 [Google AI Studio API Keys](https://aistudio.google.com/apikey) 並登入 Google 帳號（免費層級免綁定信用卡）。
2. 點擊 **Create API key** 建立並複製金鑰。
3. 點擊瀏覽器工具列的 **LumiTranslate AI** 圖示 → 右上角齒輪進入 **設定頁** → 貼上 API Key → 點擊 **測試連線** 或 **一鍵測速快穩模型** → **儲存設定** 即可開始使用。

## 作者與版權

- **Copyright © 2026 LIEN HSI CHEN**
- **Email**：catboss.tw@gmail.com
- **License**：MIT（詳見 [LICENSE](./LICENSE)）
