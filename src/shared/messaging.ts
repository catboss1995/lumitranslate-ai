import type {
  ApiResponse,
  RuntimeRequest,
  StreamPortEvent,
  StreamPortRequest,
  TabRequest,
} from './types';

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

export interface StreamHandlers {
  onDelta?: (chunk: string, accumulated: string) => void;
  onItem?: (id: number, translated: string) => void;
  onDone?: (meta: {
    text?: string;
    usedModel: string;
    latencyMs: number;
    cached?: boolean;
  }) => void;
  onError?: (error: string, code?: string) => void;
}

/**
 * Opens a streaming Port to the background service worker for instant token/item streaming.
 * Returns an abort function to cancel immediately.
 */
export function openTranslationStream(
  request: StreamPortRequest,
  handlers: StreamHandlers
): () => void {
  let closed = false;
  let accumulated = '';
  let port: chrome.runtime.Port | null = null;

  try {
    port = chrome.runtime.connect({ name: 'lumi-stream' });
  } catch (err) {
    handlers.onError?.(
      err instanceof Error ? err.message : '無法建立串流連線，請重新整理頁面。'
    );
    return () => {};
  }

  const cleanup = () => {
    if (closed) return;
    closed = true;
    try {
      port?.disconnect();
    } catch {
      // ignore
    }
  };

  port.onMessage.addListener((msg: StreamPortEvent) => {
    if (closed) return;
    if (msg.event === 'delta') {
      accumulated += msg.text;
      handlers.onDelta?.(msg.text, accumulated);
    } else if (msg.event === 'item') {
      handlers.onItem?.(msg.id, msg.translated);
    } else if (msg.event === 'done') {
      handlers.onDone?.({
        text: msg.text ?? accumulated,
        usedModel: msg.usedModel,
        latencyMs: msg.latencyMs,
        cached: msg.cached,
      });
      cleanup();
    } else if (msg.event === 'error') {
      handlers.onError?.(msg.error, msg.code);
      cleanup();
    }
  });

  port.onDisconnect.addListener(() => {
    if (!closed) {
      closed = true;
      const errMsg = chrome.runtime.lastError?.message;
      if (errMsg) {
        handlers.onError?.(errMsg);
      }
    }
  });

  port.postMessage(request);
  return cleanup;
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
