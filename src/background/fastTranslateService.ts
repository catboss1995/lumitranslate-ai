import {
  getLanguageByCode,
  type BatchTranslateItem,
  type BatchTranslateResult,
} from '../shared/types';

const GOOGLE_FAST_URL = 'https://translate.googleapis.com/translate_a/single';
const FAST_TIMEOUT_MS = 5000;

async function fetchGoogleTranslate(
  text: string,
  targetLangCode: string,
  sourceLangCode = 'auto'
): Promise<string> {
  const tl = getLanguageByCode(targetLangCode).googleCode;
  const sl =
    sourceLangCode && sourceLangCode !== 'auto'
      ? getLanguageByCode(sourceLangCode).googleCode
      : 'auto';

  const body = new URLSearchParams({
    client: 'gtx',
    sl,
    tl,
    dt: 't',
    q: text,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FAST_TIMEOUT_MS);

  try {
    const res = await fetch(GOOGLE_FAST_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: body.toString(),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`極速翻譯 HTTP ${res.status}`);
    }

    const data = (await res.json()) as unknown[];
    const segments = Array.isArray(data?.[0]) ? (data[0] as unknown[]) : [];
    let output = '';
    for (const seg of segments) {
      if (Array.isArray(seg) && typeof seg[0] === 'string') {
        output += seg[0];
      }
    }
    return output.trim();
  } finally {
    clearTimeout(timer);
  }
}

export async function fastTranslateText(
  text: string,
  targetLangCode: string,
  sourceLangCode = 'auto'
): Promise<{ translated: string; latencyMs: number }> {
  const startedAt = Date.now();
  const translated = await fetchGoogleTranslate(text, targetLangCode, sourceLangCode);
  return {
    translated,
    latencyMs: Date.now() - startedAt,
  };
}

/**
 * Translates up to ~12 paragraphs in ONE ~150ms request using an unambiguous numeric sentinel.
 * Falls back to parallel individual requests if the remote engine ever alters separators.
 */
export async function fastTranslateBatch(
  items: BatchTranslateItem[],
  targetLangCode: string,
  onItem?: (id: number, translated: string) => void
): Promise<{ translations: BatchTranslateResult[]; latencyMs: number }> {
  const startedAt = Date.now();
  if (items.length === 0) {
    return { translations: [], latencyMs: 0 };
  }

  if (items.length === 1) {
    const single = await fetchGoogleTranslate(items[0].text, targetLangCode);
    onItem?.(items[0].id, single);
    return {
      translations: [{ id: items[0].id, translated: single }],
      latencyMs: Date.now() - startedAt,
    };
  }

  const sep = '\n@@@998877@@@\n';
  const joined = items.map((item) => item.text.replace(/\r?\n/g, ' ')).join(sep);

  try {
    const translatedJoined = await fetchGoogleTranslate(joined, targetLangCode);
    const parts = translatedJoined.split(/\s*@@@\s*998877\s*@@@\s*/);

    if (parts.length === items.length) {
      const results: BatchTranslateResult[] = items.map((item, idx) => {
        const translated = (parts[idx] ?? '').trim();
        onItem?.(item.id, translated);
        return { id: item.id, translated };
      });
      return {
        translations: results,
        latencyMs: Date.now() - startedAt,
      };
    }
  } catch {
    // Fall through to parallel individual calls
  }

  // Reliable parallel fallback
  const results = await Promise.all(
    items.map(async (item) => {
      try {
        const translated = await fetchGoogleTranslate(item.text, targetLangCode);
        onItem?.(item.id, translated);
        return { id: item.id, translated };
      } catch {
        return { id: item.id, translated: '' };
      }
    })
  );

  return {
    translations: results,
    latencyMs: Date.now() - startedAt,
  };
}
