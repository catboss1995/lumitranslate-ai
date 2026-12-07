import { getSettings, saveSettings } from '../shared/storage';
import { sendTabMessage } from '../shared/messaging';
import type { ApiResponse, RuntimeRequest } from '../shared/types';
import {
  GeminiTranslationError,
  benchmarkFastModels,
  getModelHealthSnapshots,
  testConnection,
  translateBatch,
  translateText,
} from './geminiService';

const MENU_TRANSLATE_SELECTION = 'lumitranslate-selection';
const MENU_TRANSLATE_INPUT = 'lumitranslate-input';
const MENU_TOGGLE_PAGE = 'lumitranslate-toggle-page';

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
      id: MENU_TOGGLE_PAGE,
      title: 'LumiTranslate AI：切換整頁雙語對照翻譯',
      contexts: ['page', 'selection'],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
});

chrome.runtime.onStartup?.addListener(() => {
  setupContextMenus();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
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

      case 'OPEN_OPTIONS': {
        await chrome.runtime.openOptionsPage();
        return { ok: true, data: true };
      }

      case 'TEST_API_KEY': {
        const result = await testConnection(message.apiKey, message.model);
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
        });
        return { ok: true, data };
      }

      case 'TRANSLATE_BATCH': {
        const settings = await getSettings();
        const data = await translateBatch(message.items, settings, {
          targetLang: message.targetLang,
          style: message.style,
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
