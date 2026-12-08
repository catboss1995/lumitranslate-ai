/**
 * Chrome Built-in On-Device Translator API (Gemini Nano / Chrome Translator API).
 * Runs 100% locally in Chrome with 0ms network latency, zero API key, and unlimited quota!
 * Gracefully returns null on browsers without built-in Translator support (e.g. Firefox).
 */

interface ChromeTranslatorInstance {
  translate(input: string): Promise<string>;
}

interface ChromeTranslatorAPI {
  availability(options: {
    sourceLanguage: string;
    targetLanguage: string;
  }): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(options: {
    sourceLanguage: string;
    targetLanguage: string;
  }): Promise<ChromeTranslatorInstance>;
}

interface ChromeLanguageDetectorAPI {
  create(): Promise<{
    detect(text: string): Promise<Array<{ detectedLanguage: string; confidence: number }>>;
  }>;
}

function getTranslatorAPI(): ChromeTranslatorAPI | null {
  const g = globalThis as unknown as { Translator?: ChromeTranslatorAPI };
  return g.Translator && typeof g.Translator.create === 'function'
    ? g.Translator
    : null;
}

function getDetectorAPI(): ChromeLanguageDetectorAPI | null {
  const g = globalThis as unknown as {
    LanguageDetector?: ChromeLanguageDetectorAPI;
  };
  return g.LanguageDetector && typeof g.LanguageDetector.create === 'function'
    ? g.LanguageDetector
    : null;
}

const instanceCache = new Map<string, ChromeTranslatorInstance>();

export function isChromeBuiltinSupported(): boolean {
  return getTranslatorAPI() !== null;
}

function guessSourceLanguage(text: string, targetLang: string): string {
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
  return targetLang === 'en' ? 'zh-Hant' : 'en';
}

function mapToBcp47(code: string): string {
  if (code === 'zh-TW') return 'zh-Hant';
  if (code === 'zh-CN') return 'zh-Hans';
  return code;
}

async function detectSourceLang(text: string, targetLang: string): Promise<string> {
  const detectorApi = getDetectorAPI();
  if (detectorApi) {
    try {
      const detector = await detectorApi.create();
      const results = await detector.detect(text.slice(0, 400));
      const top = results?.[0];
      if (top?.detectedLanguage && top.detectedLanguage !== 'und' && top.confidence > 0.35) {
        return top.detectedLanguage;
      }
    } catch {
      // fall through to heuristic
    }
  }
  return guessSourceLanguage(text, targetLang);
}

/**
 * Attempts 100% local on-device translation via Chrome Built-in Translator API.
 * Returns null if unavailable so caller can seamlessly fall back to Bing/Google Fast.
 */
export async function tryChromeBuiltinTranslate(
  text: string,
  targetLangCode: string,
  sourceLangCode = 'auto'
): Promise<{ translated: string; latencyMs: number } | null> {
  const api = getTranslatorAPI();
  if (!api) return null;

  const startedAt = Date.now();
  try {
    const targetLanguage = mapToBcp47(targetLangCode);
    const sourceLanguage =
      sourceLangCode && sourceLangCode !== 'auto'
        ? mapToBcp47(sourceLangCode)
        : await detectSourceLang(text, targetLangCode);

    if (sourceLanguage === targetLanguage) return null;

    const pairKey = `${sourceLanguage}->${targetLanguage}`;
    let translator = instanceCache.get(pairKey);

    if (!translator) {
      const status = await api.availability({ sourceLanguage, targetLanguage });
      if (status === 'unavailable') return null;
      translator = await api.create({ sourceLanguage, targetLanguage });
      instanceCache.set(pairKey, translator);
    }

    const translated = (await translator.translate(text)).trim();
    if (!translated) return null;

    return {
      translated,
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return null;
  }
}
