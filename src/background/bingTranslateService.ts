import {
  getLanguageByCode,
  type BatchTranslateItem,
  type BatchTranslateResult,
} from '../shared/types';

const EDGE_AUTH_URL = 'https://edge.microsoft.com/translate/auth';
const EDGE_TRANSLATE_URL =
  'https://api-edge.cognitive.microsofttranslator.com/translate';
const BING_TIMEOUT_MS = 6000;

let cachedToken = '';
let tokenExpiresAt = 0;

async function getEdgeAuthToken(forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && cachedToken && now < tokenExpiresAt) {
    return cachedToken;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BING_TIMEOUT_MS);

  try {
    const res = await fetch(EDGE_AUTH_URL, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Bing Auth HTTP ${res.status}`);
    }
    const token = (await res.text()).trim();
    if (!token) {
      throw new Error('Bing Auth 回傳空憑證');
    }
    cachedToken = token;
    // Edge tokens typically live ~10 minutes; refresh after 7.5 minutes
    tokenExpiresAt = now + 7.5 * 60_000;
    return token;
  } finally {
    clearTimeout(timer);
  }
}

async function callBingApi(
  texts: string[],
  targetLangCode: string,
  sourceLangCode = 'auto',
  retryAuth = true
): Promise<string[]> {
  const token = await getEdgeAuthToken(false);
  const to = getLanguageByCode(targetLangCode).bingCode;
  const from =
    sourceLangCode && sourceLangCode !== 'auto'
      ? getLanguageByCode(sourceLangCode).bingCode
      : '';

  const params = new URLSearchParams({
    'api-version': '3.0',
    to,
    includeSentenceLength: 'false',
  });
  if (from) params.set('from', from);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BING_TIMEOUT_MS);

  try {
    const res = await fetch(`${EDGE_TRANSLATE_URL}?${params.toString()}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(texts.map((Text) => ({ Text }))),
      signal: controller.signal,
    });

    if ((res.status === 401 || res.status === 403) && retryAuth) {
      await getEdgeAuthToken(true);
      return callBingApi(texts, targetLangCode, sourceLangCode, false);
    }

    if (!res.ok) {
      throw new Error(`Bing 翻譯 HTTP ${res.status}`);
    }

    const data = (await res.json()) as Array<{
      translations?: Array<{ text?: string }>;
    }>;

    return texts.map((_, idx) =>
      (data?.[idx]?.translations?.[0]?.text ?? '').trim()
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function bingTranslateText(
  text: string,
  targetLangCode: string,
  sourceLangCode = 'auto'
): Promise<{ translated: string; latencyMs: number }> {
  const startedAt = Date.now();
  const [translated] = await callBingApi([text], targetLangCode, sourceLangCode);
  return {
    translated: translated ?? '',
    latencyMs: Date.now() - startedAt,
  };
}

export async function bingTranslateBatch(
  items: BatchTranslateItem[],
  targetLangCode: string,
  onItem?: (id: number, translated: string) => void
): Promise<{ translations: BatchTranslateResult[]; latencyMs: number }> {
  const startedAt = Date.now();
  if (items.length === 0) {
    return { translations: [], latencyMs: 0 };
  }

  const outputs = await callBingApi(
    items.map((item) => item.text),
    targetLangCode
  );

  const results: BatchTranslateResult[] = items.map((item, idx) => {
    const translated = outputs[idx] ?? '';
    onItem?.(item.id, translated);
    return { id: item.id, translated };
  });

  return {
    translations: results,
    latencyMs: Date.now() - startedAt,
  };
}
