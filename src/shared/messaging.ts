import type { ApiResponse, RuntimeRequest, TabRequest } from './types';

export function sendRuntimeMessage<T = unknown>(
  message: RuntimeRequest
): Promise<ApiResponse<T>> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (response: ApiResponse<T> | undefined) => {
        if (chrome.runtime.lastError) {
          resolve({
            ok: false,
            error: chrome.runtime.lastError.message || '無法連線至擴充功能背景服務。',
          });
          return;
        }
        if (!response) {
          resolve({
            ok: false,
            error: '背景服務未回傳結果，請重新整理頁面後再試。',
          });
          return;
        }
        resolve(response);
      });
    } catch (err) {
      resolve({
        ok: false,
        error: err instanceof Error ? err.message : '傳送訊息失敗。',
      });
    }
  });
}

export function sendTabMessage<T = unknown>(
  tabId: number,
  message: TabRequest
): Promise<ApiResponse<T>> {
  return new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tabId, message, (response: ApiResponse<T> | undefined) => {
        if (chrome.runtime.lastError) {
          resolve({
            ok: false,
            error: '目前分頁不支援注入翻譯腳本（例如瀏覽器設定頁或商店頁），請切換至一般網頁再試。',
          });
          return;
        }
        if (!response) {
          resolve({
            ok: false,
            error: '頁面尚未就緒，請重新整理後再試。',
          });
          return;
        }
        resolve(response);
      });
    } catch (err) {
      resolve({
        ok: false,
        error: err instanceof Error ? err.message : '無法與目前網頁通訊。',
      });
    }
  });
}

export function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (chrome.runtime.lastError || !tabs || tabs.length === 0) {
        resolve(null);
        return;
      }
      resolve(tabs[0]);
    });
  });
}
