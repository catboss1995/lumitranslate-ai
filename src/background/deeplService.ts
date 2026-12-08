import {
  getLanguageByCode,
  type BatchTranslateItem,
  type BatchTranslateResult,
} from '../shared/types';

const DEEPL_TIMEOUT_MS = 8000;

function getDeepLEndpoint(apiKey: string): string {
  return apiKey.trim().endsWith(':fx')
    ? 'https://api-free.deepl.com/v2/translate'
    : 'https://api.deepl.com/v2/translate';
}

async function callDeepLApi(
  texts: string[],
  apiKey: string,
  targetLangCode: string,
  sourceLangCode = 'auto'
): Promise<string[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('尚未填入 DeepL Free API Key。');
  }

  const targetLang = getLanguageByCode(targetLangCode).deeplCode;
  const payload: Record<string, unknown> = {
    text: texts,
    target_lang: targetLang,
  };

  if (sourceLangCode && sourceLangCode !== 'auto') {
    const src = getLanguageByCode(sourceLangCode).deeplCode.split('-')[0];
    if (src) payload.source_lang = src;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEEPL_TIMEOUT_MS);

  try {
    const res = await fetch(getDeepLEndpoint(trimmedKey), {
      method: 'POST',
      headers: {
        Authorization: `DeepL-Auth-Key ${trimmedKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (res.status === 403) {
      throw new Error('DeepL API Key 無效，請檢查是否正確複製（免費版結尾為 :fx）。');
    }
    if (res.status === 456) {
      throw new Error('已達 DeepL 每月 50 萬字元免費上限。');
    }
    if (!res.ok) {
      throw new Error(`DeepL HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      translations?: Array<{ text?: string }>;
    };

    return texts.map((_, idx) => (data.translations?.[idx]?.text ?? '').trim());
  } finally {
    clearTimeout(timer);
  }
}

export async function deeplTranslateText(
  text: string,
  apiKey: string,
  targetLangCode: string,
  sourceLangCode = 'auto'
): Promise<{ translated: string; latencyMs: number }> {
  const startedAt = Date.now();
  const [translated] = await callDeepLApi(
    [text],
    apiKey,
    targetLangCode,
    sourceLangCode
  );
  return {
    translated: translated ?? '',
    latencyMs: Date.now() - startedAt,
  };
}

export async function deeplTranslateBatch(
  items: BatchTranslateItem[],
  apiKey: string,
  targetLangCode: string,
  onItem?: (id: number, translated: string) => void
): Promise<{ translations: BatchTranslateResult[]; latencyMs: number }> {
  const startedAt = Date.now();
  if (items.length === 0) return { translations: [], latencyMs: 0 };

  const outputs = await callDeepLApi(
    items.map((item) => item.text),
    apiKey,
    targetLangCode
  );

  const translations: BatchTranslateResult[] = items.map((item, idx) => {
    const translated = outputs[idx] ?? '';
    onItem?.(item.id, translated);
    return { id: item.id, translated };
  });

  return {
    translations,
    latencyMs: Date.now() - startedAt,
  };
}

export async function testDeepLConnection(
  apiKey: string
): Promise<{ latencyMs: number; sample: string }> {
  const res = await deeplTranslateText('Hello, world!', apiKey, 'zh-TW', 'en');
  return {
    latencyMs: res.latencyMs,
    sample: res.translated,
  };
}
