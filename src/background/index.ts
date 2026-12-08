import {
  addHistoryItem,
  addVocabItem,
  clearHistory,
  clearVocabList,
  deleteVocabItem,
  getHistory,
  getSettings,
  getVocabList,
  saveSettings,
} from '../shared/storage';
import { sendTabMessage } from '../shared/messaging';
import type {
  ApiResponse,
  RuntimeRequest,
  StreamPortEvent,
  StreamPortRequest,
} from '../shared/types';
import { testDeepLConnection } from './deeplService';
import {
  GeminiTranslationError,
  benchmarkFastModels,
  compareTranslations,
  explainTextStream,
  getModelHealthSnapshots,
  summarizePageStream,
  testConnection,
  translateBatch,
  translateBatchStream,
  translateImageStream,
  translateText,
  translateTextStream,
} from './geminiService';
import { testOpenAICompatConnection } from './openaiCompatService';

const MENU_TRANSLATE_SELECTION = 'lumitranslate-selection';
const MENU_TRANSLATE_INPUT = 'lumitranslate-input';
const MENU_TRANSLATE_IMAGE = 'lumitranslate-image';
const MENU_TOGGLE_PAGE = 'lumitranslate-toggle-page';
const MENU_SUMMARIZE_PAGE = 'lumitranslate-summarize-page';
const MENU_OPEN_READER = 'lumitranslate-open-reader';

function setupContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_TRANSLATE_SELECTION,
      title: '使用 LumiTranslate AI 翻譯選取文字',
      contexts: ['selection'],
    });

    chrome.contextMenus.create({
      id: MENU_TRANSLATE_INPUT,
      title: 'LumiTranslate AI：將輸入框內容翻譯成他國語言',
      contexts: ['editable'],
    });

    chrome.contextMenus.create({
      id: MENU_TRANSLATE_IMAGE,
      title: '🖼️ LumiTranslate AI：翻譯圖片／漫畫／截圖文字',
      contexts: ['image'],
    });

    chrome.contextMenus.create({
      id: MENU_TOGGLE_PAGE,
      title: 'LumiTranslate AI：切換整頁雙語對照翻譯',
      contexts: ['page', 'selection'],
    });

    chrome.contextMenus.create({
      id: MENU_SUMMARIZE_PAGE,
      title: '🧠 LumiTranslate AI：AI 整頁重點摘要',
      contexts: ['page'],
    });

    chrome.contextMenus.create({
      id: MENU_OPEN_READER,
      title: '開啟 LumiTranslate 雙語文件／字幕閱讀器',
      contexts: ['page'],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
});

chrome.runtime.onStartup?.addListener(() => {
  setupContextMenus();
});

function openReaderTab(): void {
  const url = chrome.runtime.getURL('reader.html');
  chrome.tabs.create({ url });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_OPEN_READER) {
    openReaderTab();
    return;
  }

  if (!tab?.id) return;

  if (info.menuItemId === MENU_TRANSLATE_SELECTION) {
    void sendTabMessage(tab.id, {
      type: 'CONTENT_TRANSLATE_SELECTION',
      text: info.selectionText,
    });
  } else if (info.menuItemId === MENU_TRANSLATE_INPUT) {
    void sendTabMessage(tab.id, {
      type: 'CONTENT_TRANSLATE_INPUT',
    });
  } else if (info.menuItemId === MENU_TRANSLATE_IMAGE && info.srcUrl) {
    void sendTabMessage(tab.id, {
      type: 'CONTENT_TRANSLATE_IMAGE',
      imageUrl: info.srcUrl,
    });
  } else if (info.menuItemId === MENU_SUMMARIZE_PAGE) {
    void sendTabMessage(tab.id, {
      type: 'CONTENT_SUMMARIZE_PAGE',
    });
  } else if (info.menuItemId === MENU_TOGGLE_PAGE) {
    void sendTabMessage(tab.id, {
      type: 'CONTENT_TOGGLE_PAGE_TRANSLATE',
    });
  }
});

chrome.commands?.onCommand.addListener((command) => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const activeTab = tabs[0];
    if (!activeTab?.id) return;

    if (command === 'toggle-page-translate') {
      void sendTabMessage(activeTab.id, {
        type: 'CONTENT_TOGGLE_PAGE_TRANSLATE',
      });
    } else if (command === 'translate-input') {
      void sendTabMessage(activeTab.id, {
        type: 'CONTENT_TRANSLATE_INPUT',
      });
    }
  });
});

// Streaming Port Handler (instant token & paragraph streaming)
chrome.runtime.onConnect?.addListener((port) => {
  if (port.name !== 'lumi-stream') return;

  let disconnected = false;
  port.onDisconnect.addListener(() => {
    disconnected = true;
  });

  const safePost = (event: StreamPortEvent) => {
    if (disconnected) return;
    try {
      port.postMessage(event);
    } catch {
      disconnected = true;
    }
  };

  port.onMessage.addListener((msg: StreamPortRequest) => {
    void (async () => {
      try {
        const settings = await getSettings();

        if (msg.type === 'STREAM_TRANSLATE_TEXT') {
          const result = await translateTextStream(
            msg.text,
            settings,
            {
              onDelta: (chunk) => safePost({ event: 'delta', text: chunk }),
              isAborted: () => disconnected,
            },
            {
              sourceLang: msg.sourceLang,
              targetLang: msg.targetLang,
              style: msg.style,
              forceEngine: msg.forceEngine,
            }
          );

          if (!disconnected) {
            safePost({
              event: 'done',
              text: result.translated,
              usedModel: result.usedModel,
              latencyMs: result.latencyMs,
              cached: result.cached,
            });
            if (msg.saveHistory !== false && result.translated) {
              void addHistoryItem({
                source: msg.text,
                translated: result.translated,
                targetLang: msg.targetLang || settings.targetLang,
                usedModel: result.usedModel,
              });
            }
          }
          return;
        }

        if (msg.type === 'STREAM_EXPLAIN_TEXT') {
          const result = await explainTextStream(
            msg.text,
            settings,
            {
              onDelta: (chunk) => safePost({ event: 'delta', text: chunk }),
              isAborted: () => disconnected,
            },
            msg.targetLang
          );
          if (!disconnected) {
            safePost({
              event: 'done',
              text: result.text,
              usedModel: result.usedModel,
              latencyMs: result.latencyMs,
            });
          }
          return;
        }

        if (msg.type === 'STREAM_SUMMARIZE_PAGE') {
          const result = await summarizePageStream(
            msg.title,
            msg.url,
            msg.content,
            settings,
            {
              onDelta: (chunk) => safePost({ event: 'delta', text: chunk }),
              isAborted: () => disconnected,
            },
            msg.targetLang
          );
          if (!disconnected) {
            safePost({
              event: 'done',
              text: result.text,
              usedModel: result.usedModel,
              latencyMs: result.latencyMs,
            });
          }
          return;
        }

        if (msg.type === 'STREAM_TRANSLATE_IMAGE') {
          const result = await translateImageStream(
            msg.imageUrl,
            settings,
            {
              onDelta: (chunk) => safePost({ event: 'delta', text: chunk }),
              isAborted: () => disconnected,
            },
            msg.targetLang
          );
          if (!disconnected) {
            safePost({
              event: 'done',
              text: result.text,
              usedModel: result.usedModel,
              latencyMs: result.latencyMs,
            });
          }
          return;
        }

        if (msg.type === 'STREAM_TRANSLATE_BATCH') {
          const result = await translateBatchStream(
            msg.items,
            settings,
            {
              onItem: (id, translated) =>
                safePost({ event: 'item', id, translated }),
              isAborted: () => disconnected,
            },
            {
              targetLang: msg.targetLang,
              style: msg.style,
              forceEngine: msg.forceEngine,
            }
          );

          if (!disconnected) {
            safePost({
              event: 'done',
              usedModel: result.usedModel,
              latencyMs: result.latencyMs,
            });
          }
        }
      } catch (err) {
        if (err instanceof GeminiTranslationError) {
          safePost({ event: 'error', error: err.message, code: err.code });
        } else {
          safePost({
            event: 'error',
            error: err instanceof Error ? err.message : '串流翻譯發生未預期錯誤。',
          });
        }
      }
    })();
  });
});

async function handleRuntimeRequest(
  message: RuntimeRequest
): Promise<ApiResponse> {
  try {
    switch (message.type) {
      case 'GET_SETTINGS': {
        const settings = await getSettings();
        return { ok: true, data: settings };
      }

      case 'SAVE_SETTINGS': {
        const updated = await saveSettings(message.settings);
        return { ok: true, data: updated };
      }

      case 'GET_HISTORY': {
        const items = await getHistory();
        return { ok: true, data: items };
      }

      case 'CLEAR_HISTORY': {
        await clearHistory();
        return { ok: true, data: true };
      }

      case 'GET_VOCAB': {
        const items = await getVocabList();
        return { ok: true, data: items };
      }

      case 'ADD_VOCAB': {
        const items = await addVocabItem(message.item);
        return { ok: true, data: items };
      }

      case 'DELETE_VOCAB': {
        const items = await deleteVocabItem(message.id);
        return { ok: true, data: items };
      }

      case 'CLEAR_VOCAB': {
        await clearVocabList();
        return { ok: true, data: true };
      }

      case 'COMPARE_TRANSLATE': {
        const settings = await getSettings();
        const results = await compareTranslations(message.text, settings, {
          sourceLang: message.sourceLang,
          targetLang: message.targetLang,
          style: message.style,
        });
        return { ok: true, data: results };
      }

      case 'OPEN_OPTIONS': {
        await chrome.runtime.openOptionsPage();
        return { ok: true, data: true };
      }

      case 'OPEN_READER': {
        openReaderTab();
        return { ok: true, data: true };
      }

      case 'TEST_API_KEY': {
        const result = await testConnection(message.apiKey, message.model);
        return { ok: true, data: result };
      }

      case 'TEST_OPENAI_PROVIDER': {
        const result = await testOpenAICompatConnection(
          message.provider,
          message.config
        );
        return { ok: true, data: result };
      }

      case 'TEST_DEEPL': {
        const result = await testDeepLConnection(message.apiKey);
        return { ok: true, data: result };
      }

      case 'BENCHMARK_MODELS': {
        const results = await benchmarkFastModels(message.apiKey);
        return { ok: true, data: results };
      }

      case 'GET_MODEL_HEALTH': {
        return { ok: true, data: getModelHealthSnapshots() };
      }

      case 'TRANSLATE_TEXT': {
        const settings = await getSettings();
        const data = await translateText(message.text, settings, {
          sourceLang: message.sourceLang,
          targetLang: message.targetLang,
          style: message.style,
          forceEngine: message.forceEngine,
        });
        if (message.saveHistory !== false && data.translated) {
          void addHistoryItem({
            source: message.text,
            translated: data.translated,
            targetLang: message.targetLang || settings.targetLang,
            usedModel: data.usedModel,
          });
        }
        return { ok: true, data };
      }

      case 'TRANSLATE_BATCH': {
        const settings = await getSettings();
        const data = await translateBatch(message.items, settings, {
          targetLang: message.targetLang,
          style: message.style,
          forceEngine: message.forceEngine,
        });
        return { ok: true, data };
      }

      default:
        return { ok: false, error: '不支援的指令類型。' };
    }
  } catch (err) {
    if (err instanceof GeminiTranslationError) {
      return { ok: false, error: err.message, code: err.code };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : '發生未預期的錯誤。',
    };
  }
}

chrome.runtime.onMessage.addListener((message: RuntimeRequest, _sender, sendResponse) => {
  if (!message || typeof message !== 'object' || !('type' in message)) {
    return false;
  }

  void handleRuntimeRequest(message).then(sendResponse);
  return true;
});
