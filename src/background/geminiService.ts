import { GoogleGenAI } from '@google/genai';
import {
  AUTO_FAST_MODELS,
  AUTO_MODEL_ID,
  getLanguageByCode,
  getStyleById,
  type AIProviderId,
  type BatchTranslateItem,
  type CompareEngineResult,
  type ExtensionSettings,
  type ModelHealthSnapshot,
  type ModelProbeResult,
  type TranslateBatchResponseData,
  type TranslateTextResponseData,
  type TranslationEngine,
  type TranslationStyle,
} from '../shared/types';
import { bingTranslateBatch, bingTranslateText } from './bingTranslateService';
import { deeplTranslateBatch, deeplTranslateText } from './deeplService';
import { fastTranslateBatch, fastTranslateText } from './fastTranslateService';
import {
  streamOpenAICompat,
  streamOpenAICompatBatch,
} from './openaiCompatService';

const CACHE_STORAGE_KEY = 'lumitranslate_cache_v3';
const MAX_CACHE_ENTRIES = 1200;

const SINGLE_TIMEOUT_MS = 7000;
const BATCH_TIMEOUT_MS = 16000;
const PROBE_TIMEOUT_MS = 6500;

const COOLDOWN_TRANSIENT_MS = 60_000;
const COOLDOWN_RATE_LIMIT_MS = 75_000;
const COOLDOWN_UNAVAILABLE_MS = 10 * 60_000;

const ALL_AI_PROVIDER_ORDER: AIProviderId[] = [
  'gemini',
  'groq',
  'cerebras',
  'openrouter',
  'github',
  'mistral',
  'ollama',
  'custom',
];

interface CacheEntry {
  translated: string;
  usedModel: string;
}

interface InternalModelHealth {
  avgLatencyMs: number | null;
  cooldownUntil: number;
  status: 'ready' | 'cooldown' | 'unavailable';
  lastError?: string;
}

const translationCache = new Map<string, CacheEntry>();
const modelHealthMap = new Map<string, InternalModelHealth>();

let cacheHydrated = false;
let cachePersistTimer: ReturnType<typeof setTimeout> | null = null;

export class GeminiTranslationError extends Error {
  readonly code: string;

  constructor(message: string, code = 'UNKNOWN') {
    super(message);
    this.name = 'GeminiTranslationError';
    this.code = code;
  }
}

async function hydrateCache(): Promise<void> {
  if (cacheHydrated) return;
  cacheHydrated = true;
  await new Promise<void>((resolve) => {
    try {
      chrome.storage.local.get(CACHE_STORAGE_KEY, (res) => {
        if (!chrome.runtime.lastError && Array.isArray(res[CACHE_STORAGE_KEY])) {
          const entries = res[CACHE_STORAGE_KEY] as Array<[string, CacheEntry]>;
          for (const [k, v] of entries) {
            if (typeof k === 'string' && v && typeof v.translated === 'string') {
              translationCache.set(k, v);
            }
          }
        }
        resolve();
      });
    } catch {
      resolve();
    }
  });
}

function scheduleCachePersist(): void {
  if (cachePersistTimer !== null) return;
  cachePersistTimer = setTimeout(() => {
    cachePersistTimer = null;
    try {
      const entries = Array.from(translationCache.entries()).slice(-MAX_CACHE_ENTRIES);
      chrome.storage.local.set({ [CACHE_STORAGE_KEY]: entries }, () => {
        // ignore quota errors
      });
    } catch {
      // ignore
    }
  }, 1500);
}

function setCache(key: string, value: CacheEntry): void {
  if (translationCache.has(key)) {
    translationCache.delete(key);
  } else if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey !== undefined) {
      translationCache.delete(oldestKey);
    }
  }
  translationCache.set(key, value);
  scheduleCachePersist();
}

function makeCacheKey(
  engineTag: string,
  text: string,
  sourceLang: string,
  targetLang: string,
  style: TranslationStyle,
  customPrompt: string
): string {
  return `${engineTag}|${sourceLang}|${targetLang}|${style}|${customPrompt.trim()}|${text}`;
}

function getOrInitHealth(model: string): InternalModelHealth {
  let entry = modelHealthMap.get(model);
  if (!entry) {
    entry = {
      avgLatencyMs: null,
      cooldownUntil: 0,
      status: 'ready',
    };
    modelHealthMap.set(model, entry);
  }
  return entry;
}

function recordModelSuccess(model: string, latencyMs: number): void {
  const entry = getOrInitHealth(model);
  entry.avgLatencyMs =
    entry.avgLatencyMs === null
      ? latencyMs
      : Math.round(entry.avgLatencyMs * 0.65 + latencyMs * 0.35);
  entry.cooldownUntil = 0;
  entry.status = 'ready';
  entry.lastError = undefined;
}

function recordModelFailure(model: string, code: string, message: string): void {
  const entry = getOrInitHealth(model);
  const now = Date.now();
  entry.lastError = message;

  if (code === 'MODEL_NOT_FOUND') {
    entry.status = 'unavailable';
    entry.cooldownUntil = now + COOLDOWN_UNAVAILABLE_MS;
  } else if (code === 'RATE_LIMIT') {
    entry.status = 'cooldown';
    entry.cooldownUntil = now + COOLDOWN_RATE_LIMIT_MS;
  } else {
    entry.status = 'cooldown';
    entry.cooldownUntil = now + COOLDOWN_TRANSIENT_MS;
  }
}

export function getModelHealthSnapshots(): ModelHealthSnapshot[] {
  const now = Date.now();
  return AUTO_FAST_MODELS.map((model) => {
    const entry = getOrInitHealth(model);
    const remainingMs = Math.max(0, entry.cooldownUntil - now);
    const effectiveStatus =
      remainingMs === 0 && entry.status !== 'ready' ? 'ready' : entry.status;
    return {
      model,
      status: effectiveStatus,
      avgLatencyMs: entry.avgLatencyMs,
      cooldownRemainingSec: Math.ceil(remainingMs / 1000),
      lastError: remainingMs > 0 ? entry.lastError : undefined,
    };
  });
}

function getFastGenerationConfig(
  model: string
): { thinking_level: 'minimal' | 'low' } | undefined {
  const lower = model.toLowerCase();
  if (
    lower.startsWith('gemini-3.5-flash') ||
    lower.startsWith('gemini-3.1-flash') ||
    lower.startsWith('gemini-3.6-flash') ||
    lower.startsWith('gemini-3-flash')
  ) {
    return { thinking_level: 'minimal' };
  }
  if (lower.startsWith('gemini-4-')) {
    return { thinking_level: 'low' };
  }
  return undefined;
}

function resolveCandidateGeminiModels(
  requestedModel: string,
  autoFallback: boolean
): string[] {
  const now = Date.now();
  const normalized = requestedModel.trim() || AUTO_MODEL_ID;

  const healthyPool: string[] = [];
  const coolingPool: string[] = [];

  for (const model of AUTO_FAST_MODELS) {
    const health = getOrInitHealth(model);
    if (health.cooldownUntil <= now) {
      healthyPool.push(model);
    } else if (health.status !== 'unavailable') {
      coolingPool.push(model);
    }
  }

  const baseOrder = new Map(AUTO_FAST_MODELS.map((m, idx) => [m, idx]));
  healthyPool.sort((a, b) => {
    const ha = getOrInitHealth(a);
    const hb = getOrInitHealth(b);
    const latA = ha.avgLatencyMs;
    const latB = hb.avgLatencyMs;

    if (latA !== null && latB !== null) return latA - latB;
    if (latA !== null && latA <= 2800) return -1;
    if (latB !== null && latB <= 2800) return 1;
    if (latA !== null && latA > 2800) return 1;
    if (latB !== null && latB > 2800) return -1;

    return (baseOrder.get(a) ?? 99) - (baseOrder.get(b) ?? 99);
  });

  if (normalized === AUTO_MODEL_ID) {
    const combined = [...healthyPool, ...coolingPool];
    return combined.length > 0 ? combined : [...AUTO_FAST_MODELS];
  }

  if (!autoFallback) {
    return [normalized];
  }

  return Array.from(new Set<string>([normalized, ...healthyPool, ...coolingPool]));
}

function isProviderConfigured(
  provider: AIProviderId,
  settings: ExtensionSettings
): boolean {
  if (provider === 'gemini') {
    return Boolean(settings.apiKey.trim());
  }
  if (provider === 'ollama') {
    // Only include Ollama in automatic fallback if explicitly selected as primary
    return settings.aiProvider === 'ollama';
  }
  const cfg = settings.providerConfigs?.[provider];
  return Boolean(cfg?.apiKey?.trim());
}

function resolveAIProviderChain(settings: ExtensionSettings): AIProviderId[] {
  const primary = settings.aiProvider || 'gemini';
  const chain: AIProviderId[] = [];

  if (isProviderConfigured(primary, settings)) {
    chain.push(primary);
  }

  if (settings.crossProviderFallback) {
    for (const p of ALL_AI_PROVIDER_ORDER) {
      if (p === primary) continue;
      if (isProviderConfigured(p, settings)) {
        chain.push(p);
      }
    }
  }

  return chain;
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  model: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`TIMEOUT: ${model} 回應超過 ${Math.round(timeoutMs / 1000)} 秒`));
    }, timeoutMs);

    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function classifyError(err: unknown): {
  message: string;
  code: string;
  failover: boolean;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('timeout')) {
    return {
      message: '模型回應逾時，已嘗試自動切換更快的備援模型。',
      code: 'TIMEOUT',
      failover: true,
    };
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return {
      message: 'API Key 無效或權限不足，請確認金鑰設定是否正確。',
      code: 'INVALID_API_KEY',
      failover: false,
    };
  }

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      message: '免費 API 達速率上限，請稍候幾秒或設定備援免費 AI（如 Groq / OpenRouter）。',
      code: 'RATE_LIMIT',
      failover: true,
    };
  }

  if (lower.includes('404') || lower.includes('not found')) {
    return {
      message: '此模型目前無法存取，請改用自動模式或其他可用模型。',
      code: 'MODEL_NOT_FOUND',
      failover: true,
    };
  }

  if (lower.includes('503') || lower.includes('500') || lower.includes('unavailable')) {
    return {
      message: 'AI 服務暫時繁忙，請稍後再試。',
      code: 'SERVICE_UNAVAILABLE',
      failover: true,
    };
  }

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      message: '網路連線失敗，請檢查網路狀態或本機服務是否啟動。',
      code: 'NETWORK_ERROR',
      failover: true,
    };
  }

  return {
    message: `翻譯失敗：${raw}`,
    code: 'API_ERROR',
    failover: true,
  };
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new GeminiTranslationError(
      '尚未設定免費 AI API Key（Gemini / Groq / Cerebras / OpenRouter），請至「設定」填入，或使用免 Key 極速模式。',
      'NO_API_KEY'
    );
  }
  return new GoogleGenAI({ apiKey: trimmed });
}

function formatGlossary(glossary: string): string {
  const lines = glossary
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && (l.includes('=') || l.includes('->')));
  if (lines.length === 0) return '';
  return `Mandatory terminology glossary (always follow these mappings):\n${lines
    .slice(0, 60)
    .join('\n')}`;
}

function buildCompactSystemInstruction(
  sourceLangCode: string | undefined,
  targetLangCode: string,
  styleId: TranslationStyle,
  customPrompt: string,
  glossary: string,
  mode: 'single' | 'batch-stream'
): string {
  const targetLang = getLanguageByCode(targetLangCode);
  const style = getStyleById(styleId);
  const fromPart =
    sourceLangCode && sourceLangCode !== 'auto'
      ? `from ${getLanguageByCode(sourceLangCode).englishName} `
      : '';
  const glossaryBlock = formatGlossary(glossary);

  if (mode === 'batch-stream') {
    const base = [
      `Translate each numbered block ${fromPart}into ${targetLang.englishName} (${targetLang.nativeName}). ${style.instruction}`,
      `Format strictly as:`,
      `<<<ID>>>`,
      `<translated text>`,
      `Keep every exact <<<ID>>> tag. Output ONLY tagged translations, no commentary.`,
    ];
    if (glossaryBlock) base.push(glossaryBlock);
    if (customPrompt.trim()) base.push(`Extra: ${customPrompt.trim()}`);
    return base.join('\n');
  }

  const base = [
    `Translate ${fromPart}into ${targetLang.englishName} (${targetLang.nativeName}). ${style.instruction}`,
    `Preserve formatting, code, URLs, and brand names. Output ONLY the translation.`,
  ];
  if (glossaryBlock) base.push(glossaryBlock);
  if (customPrompt.trim()) base.push(`Extra: ${customPrompt.trim()}`);
  return base.join('\n');
}

// ==================== Fast Engine Router (Bing / Google / DeepL) ====================
async function runFastSingle(
  text: string,
  settings: ExtensionSettings,
  targetLang: string,
  sourceLang: string
): Promise<{ translated: string; usedModel: string; latencyMs: number }> {
  const order: Array<'deepl' | 'bing' | 'google'> = [];
  if (settings.fastEngine === 'deepl' && settings.deeplApiKey.trim()) {
    order.push('deepl', 'bing', 'google');
  } else if (settings.fastEngine === 'google') {
    order.push('google', 'bing');
  } else {
    // bing or chrome-builtin fallback
    order.push('bing', 'google');
  }

  let lastErr: unknown = null;
  for (const eng of order) {
    try {
      if (eng === 'deepl') {
        const r = await deeplTranslateText(
          text,
          settings.deeplApiKey,
          targetLang,
          sourceLang
        );
        return { ...r, usedModel: 'DeepL Free' };
      }
      if (eng === 'bing') {
        const r = await bingTranslateText(text, targetLang, sourceLang);
        return { ...r, usedModel: 'Microsoft Bing 免費' };
      }
      const r = await fastTranslateText(text, targetLang, sourceLang);
      return { ...r, usedModel: 'Google 極速免費' };
    } catch (err) {
      lastErr = err;
    }
  }

  throw new GeminiTranslationError(
    lastErr instanceof Error ? lastErr.message : '極速翻譯引擎連線失敗，請檢查網路。',
    'FAST_ENGINE_ERROR'
  );
}

async function runFastBatch(
  items: BatchTranslateItem[],
  settings: ExtensionSettings,
  targetLang: string,
  onItem?: (id: number, translated: string) => void
): Promise<{
  translations: Array<{ id: number; translated: string }>;
  usedModel: string;
  latencyMs: number;
}> {
  const order: Array<'deepl' | 'bing' | 'google'> = [];
  if (settings.fastEngine === 'deepl' && settings.deeplApiKey.trim()) {
    order.push('deepl', 'bing', 'google');
  } else if (settings.fastEngine === 'google') {
    order.push('google', 'bing');
  } else {
    order.push('bing', 'google');
  }

  let lastErr: unknown = null;
  for (const eng of order) {
    try {
      if (eng === 'deepl') {
        const r = await deeplTranslateBatch(
          items,
          settings.deeplApiKey,
          targetLang,
          onItem
        );
        return { ...r, usedModel: 'DeepL Free' };
      }
      if (eng === 'bing') {
        const r = await bingTranslateBatch(items, targetLang, onItem);
        return { ...r, usedModel: 'Microsoft Bing 免費' };
      }
      const r = await fastTranslateBatch(items, targetLang, onItem);
      return { ...r, usedModel: 'Google 極速免費' };
    } catch (err) {
      lastErr = err;
    }
  }

  throw new GeminiTranslationError(
    lastErr instanceof Error ? lastErr.message : '批次極速翻譯失敗，請檢查網路。',
    'FAST_ENGINE_ERROR'
  );
}

function shouldUseFastEngine(
  kind: 'single' | 'batch',
  settings: ExtensionSettings,
  forceEngine?: TranslationEngine
): boolean {
  const engine = forceEngine || settings.engine;
  if (engine === 'fast') return true;
  if (engine === 'gemini') return false;
  // hybrid:
  if (kind === 'batch') return true;
  // single text in hybrid mode uses AI if ANY AI provider is configured, otherwise seamless fast fallback!
  return resolveAIProviderChain(settings).length === 0;
}

// ==================== Single Gemini Streaming Helper ====================
async function streamViaGeminiModels(
  input: string,
  systemInstruction: string,
  settings: ExtensionSettings,
  callbacks: { onDelta: (chunk: string) => void; isAborted: () => boolean },
  timeoutMs = SINGLE_TIMEOUT_MS
): Promise<{ text: string; usedModel: string; latencyMs: number }> {
  const ai = createGeminiClient(settings.apiKey);
  const candidates = resolveCandidateGeminiModels(
    settings.model,
    settings.autoFallback
  );
  let lastError: { message: string; code: string } | null = null;

  for (const model of candidates) {
    if (callbacks.isAborted()) {
      return { text: '', usedModel: model, latencyMs: 0 };
    }
    const startedAt = Date.now();
    let streamedAny = false;
    let accumulated = '';

    try {
      const generationConfig = getFastGenerationConfig(model);
      const stream = await withTimeout(
        ai.interactions.create({
          model,
          input,
          system_instruction: systemInstruction,
          store: false,
          stream: true,
          ...(generationConfig ? { generation_config: generationConfig } : {}),
        }),
        timeoutMs,
        model
      );

      for await (const event of stream) {
        if (callbacks.isAborted()) break;
        if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
          const piece = event.delta.text ?? '';
          if (piece) {
            streamedAny = true;
            accumulated += piece;
            callbacks.onDelta(piece);
          }
        }
      }

      const finalText = accumulated.trim();
      if (!finalText && !callbacks.isAborted()) {
        throw new Error('模型未回傳有效文字內容');
      }

      const latencyMs = Date.now() - startedAt;
      recordModelSuccess(model, latencyMs);
      return { text: finalText, usedModel: model, latencyMs };
    } catch (err) {
      const classified = classifyError(err);
      lastError = { message: classified.message, code: classified.code };
      if (!classified.failover || streamedAny) {
        throw new GeminiTranslationError(classified.message, classified.code);
      }
      recordModelFailure(model, classified.code, classified.message);
    }
  }

  throw new GeminiTranslationError(
    lastError?.message || 'Gemini 模型目前均忙碌或無法連線。',
    lastError?.code || 'ALL_MODELS_FAILED'
  );
}

// ==================== Multi-Provider Streaming Single Text ====================
export async function translateTextStream(
  text: string,
  settings: ExtensionSettings,
  callbacks: {
    onDelta: (chunk: string) => void;
    isAborted: () => boolean;
  },
  overrides?: {
    sourceLang?: string;
    targetLang?: string;
    style?: TranslationStyle;
    forceEngine?: TranslationEngine;
  }
): Promise<TranslateTextResponseData> {
  await hydrateCache();
  const cleanText = text.trim();
  if (!cleanText) {
    return { translated: '', usedModel: settings.model, latencyMs: 0, cached: true };
  }

  const sourceLang = overrides?.sourceLang || 'auto';
  const targetLang = overrides?.targetLang || settings.targetLang;
  const style = overrides?.style || settings.style;
  const useFast = shouldUseFastEngine('single', settings, overrides?.forceEngine);
  const engineTag = useFast
    ? `fast:${settings.fastEngine}`
    : `ai:${settings.aiProvider}:${settings.aiProvider === 'gemini' ? settings.model : settings.providerConfigs[settings.aiProvider].model}`;

  const cacheKey = makeCacheKey(
    engineTag,
    cleanText,
    sourceLang,
    targetLang,
    style,
    useFast ? '' : `${settings.glossary}|${settings.customPrompt}`
  );
  const cached = translationCache.get(cacheKey);
  if (cached !== undefined) {
    callbacks.onDelta(cached.translated);
    return {
      translated: cached.translated,
      usedModel: cached.usedModel,
      latencyMs: 0,
      cached: true,
    };
  }

  if (useFast) {
    const res = await runFastSingle(cleanText, settings, targetLang, sourceLang);
    if (!callbacks.isAborted()) {
      callbacks.onDelta(res.translated);
    }
    setCache(cacheKey, { translated: res.translated, usedModel: res.usedModel });
    return { ...res, cached: false };
  }

  const providers = resolveAIProviderChain(settings);
  if (providers.length === 0) {
    throw new GeminiTranslationError(
      '尚未設定任何免費 AI API Key（支援 Gemini / Groq / Cerebras / OpenRouter / GitHub / Mistral / Ollama），請至設定頁填入。',
      'NO_API_KEY'
    );
  }

  const systemInstruction = buildCompactSystemInstruction(
    sourceLang,
    targetLang,
    style,
    settings.customPrompt,
    settings.glossary,
    'single'
  );

  let lastErr: unknown = null;
  for (const provider of providers) {
    if (callbacks.isAborted()) break;
    let emitted = false;
    try {
      const result =
        provider === 'gemini'
          ? await streamViaGeminiModels(cleanText, systemInstruction, settings, {
              onDelta: (c) => {
                emitted = true;
                callbacks.onDelta(c);
              },
              isAborted: callbacks.isAborted,
            })
          : await streamOpenAICompat(
              provider,
              settings.providerConfigs[provider],
              [
                { role: 'system', content: systemInstruction },
                { role: 'user', content: cleanText },
              ],
              {
                onDelta: (c) => {
                  emitted = true;
                  callbacks.onDelta(c);
                },
                isAborted: callbacks.isAborted,
              }
            );

      if (result.text) {
        setCache(cacheKey, {
          translated: result.text,
          usedModel: result.usedModel,
        });
      }
      return {
        translated: result.text,
        usedModel: result.usedModel,
        latencyMs: result.latencyMs,
        cached: false,
      };
    } catch (err) {
      lastErr = err;
      if (emitted) break;
    }
  }

  // Last-resort fast fallback in hybrid mode so user NEVER gets blocked!
  if ((overrides?.forceEngine || settings.engine) === 'hybrid' && !callbacks.isAborted()) {
    try {
      const fastRes = await runFastSingle(cleanText, settings, targetLang, sourceLang);
      callbacks.onDelta(fastRes.translated);
      return {
        translated: fastRes.translated,
        usedModel: `${fastRes.usedModel}（AI 備援）`,
        latencyMs: fastRes.latencyMs,
        cached: false,
      };
    } catch {
      // fall through to original AI error
    }
  }

  if (lastErr instanceof GeminiTranslationError) throw lastErr;
  const classified = classifyError(lastErr);
  throw new GeminiTranslationError(classified.message, classified.code);
}

export async function translateText(
  text: string,
  settings: ExtensionSettings,
  overrides?: {
    sourceLang?: string;
    targetLang?: string;
    style?: TranslationStyle;
    forceEngine?: TranslationEngine;
  }
): Promise<TranslateTextResponseData> {
  return translateTextStream(
    text,
    settings,
    { onDelta: () => {}, isAborted: () => false },
    overrides
  );
}

// ==================== AI Deep Word / Context Explanation ====================
export async function explainTextStream(
  text: string,
  settings: ExtensionSettings,
  callbacks: {
    onDelta: (chunk: string) => void;
    isAborted: () => boolean;
  },
  targetLangOverride?: string
): Promise<{ text: string; usedModel: string; latencyMs: number }> {
  const clean = text.trim();
  const targetLang = getLanguageByCode(targetLangOverride || settings.targetLang);
  const providers = resolveAIProviderChain(settings);

  if (providers.length === 0) {
    throw new GeminiTranslationError(
      'AI 詞彙／語境解析需要設定任一免費 AI API Key（Gemini / Groq / Cerebras / OpenRouter / GitHub / Mistral / Ollama）。',
      'NO_API_KEY'
    );
  }

  const isSingleWordOrShortPhrase = clean.length <= 45 && !clean.includes('\n');
  const systemInstruction = isSingleWordOrShortPhrase
    ? `You are a concise bilingual dictionary & language coach. Explain the user's word/phrase in ${targetLang.nativeName}. Include: 1) 發音/詞性 2) 核心釋義與語氣 3) 常見搭配或片語 4) 1 個自然雙語例句. Keep it crisp and structured with bullet points.`
    : `You are a sharp language & context tutor. Analyze the user's text in ${targetLang.nativeName}. Include: 1) 一句話核心大意 2) 2-4 個關鍵詞彙／片語解析 3) 語氣或文化背景補充（若有）. Keep it concise and easy to scan.`;

  let lastErr: unknown = null;
  for (const provider of providers) {
    if (callbacks.isAborted()) break;
    let emitted = false;
    try {
      return provider === 'gemini'
        ? await streamViaGeminiModels(
            clean,
            systemInstruction,
            settings,
            {
              onDelta: (c) => {
                emitted = true;
                callbacks.onDelta(c);
              },
              isAborted: callbacks.isAborted,
            },
            SINGLE_TIMEOUT_MS + 3000
          )
        : await streamOpenAICompat(
            provider,
            settings.providerConfigs[provider],
            [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: clean },
            ],
            {
              onDelta: (c) => {
                emitted = true;
                callbacks.onDelta(c);
              },
              isAborted: callbacks.isAborted,
            }
          );
    } catch (err) {
      lastErr = err;
      if (emitted) break;
    }
  }

  if (lastErr instanceof GeminiTranslationError) throw lastErr;
  const classified = classifyError(lastErr);
  throw new GeminiTranslationError(classified.message, classified.code);
}

// ==================== Multi-Provider Streaming Batch ====================
export async function translateBatchStream(
  items: BatchTranslateItem[],
  settings: ExtensionSettings,
  callbacks: {
    onItem: (id: number, translated: string) => void;
    isAborted: () => boolean;
  },
  overrides?: {
    targetLang?: string;
    style?: TranslationStyle;
    forceEngine?: TranslationEngine;
  }
): Promise<TranslateBatchResponseData> {
  await hydrateCache();
  if (items.length === 0) {
    return { translations: [], usedModel: settings.model, latencyMs: 0 };
  }

  const targetLang = overrides?.targetLang || settings.targetLang;
  const style = overrides?.style || settings.style;
  const useFast = shouldUseFastEngine('batch', settings, overrides?.forceEngine);
  const engineTag = useFast
    ? `fast:${settings.fastEngine}`
    : `ai:${settings.aiProvider}:${settings.aiProvider === 'gemini' ? settings.model : settings.providerConfigs[settings.aiProvider].model}`;

  const results = new Map<number, string>();
  const uncached: BatchTranslateItem[] = [];
  let usedModel: string = useFast ? settings.fastEngine : settings.aiProvider;
  let latencyMs = 0;

  for (const item of items) {
    const clean = item.text.trim();
    if (!clean) {
      results.set(item.id, '');
      continue;
    }
    const key = makeCacheKey(
      engineTag,
      clean,
      'auto',
      targetLang,
      style,
      useFast ? '' : `${settings.glossary}|${settings.customPrompt}`
    );
    const cached = translationCache.get(key);
    if (cached !== undefined) {
      results.set(item.id, cached.translated);
      usedModel = cached.usedModel;
      callbacks.onItem(item.id, cached.translated);
    } else {
      uncached.push({ id: item.id, text: clean });
    }
  }

  if (uncached.length === 0) {
    return {
      translations: items.map((item) => ({
        id: item.id,
        translated: results.get(item.id) ?? '',
      })),
      usedModel,
      latencyMs: 0,
    };
  }

  const sourceById = new Map(uncached.map((item) => [item.id, item.text]));

  if (useFast) {
    const fastRes = await runFastBatch(
      uncached,
      settings,
      targetLang,
      (id, translated) => {
        results.set(id, translated);
        if (!callbacks.isAborted()) {
          callbacks.onItem(id, translated);
        }
      }
    );

    for (const entry of fastRes.translations) {
      const src = sourceById.get(entry.id);
      if (src && entry.translated) {
        const key = makeCacheKey(engineTag, src, 'auto', targetLang, style, '');
        setCache(key, {
          translated: entry.translated,
          usedModel: fastRes.usedModel,
        });
      }
    }

    return {
      translations: items.map((item) => ({
        id: item.id,
        translated: results.get(item.id) ?? '',
      })),
      usedModel: fastRes.usedModel,
      latencyMs: fastRes.latencyMs,
    };
  }

  // Full AI Streaming Batch with Cross-Provider Failover
  const providers = resolveAIProviderChain(settings);
  if (providers.length === 0) {
    throw new GeminiTranslationError(
      '全 AI 串流模式需要設定任一免費 AI API Key（Gemini / Groq / Cerebras / OpenRouter / GitHub / Mistral / Ollama），或請切換至「AI 混合超速／免 Key 極速」。',
      'NO_API_KEY'
    );
  }

  const systemInstruction = buildCompactSystemInstruction(
    'auto',
    targetLang,
    style,
    settings.customPrompt,
    settings.glossary,
    'batch-stream'
  );

  let lastErr: unknown = null;

  for (const provider of providers) {
    if (callbacks.isAborted()) break;
    const emittedIds = new Set<number>();

    const handleItem = (id: number, translated: string, modelLabel: string) => {
      const cleaned = translated.trim();
      if (!cleaned) return;
      results.set(id, cleaned);
      emittedIds.add(id);
      if (!callbacks.isAborted()) {
        callbacks.onItem(id, cleaned);
      }
      const src = sourceById.get(id);
      if (src) {
        const key = makeCacheKey(
          engineTag,
          src,
          'auto',
          targetLang,
          style,
          `${settings.glossary}|${settings.customPrompt}`
        );
        setCache(key, { translated: cleaned, usedModel: modelLabel });
      }
    };

    try {
      if (provider === 'gemini') {
        const taggedInput = uncached
          .map((item) => `<<<${item.id}>>>\n${item.text}`)
          .join('\n\n');
        let buffer = '';
        let activeId: number | null = null;
        const tagRegex = /<<<(\d+)>>>/;

        const outcome = await streamViaGeminiModels(
          taggedInput,
          systemInstruction,
          settings,
          {
            onDelta: (piece) => {
              buffer += piece;
              while (true) {
                const match = tagRegex.exec(buffer);
                if (!match || match.index === undefined) break;
                const before = buffer.slice(0, match.index);
                if (activeId !== null && before.trim()) {
                  handleItem(activeId, before, 'Gemini AI');
                }
                activeId = Number(match[1]);
                buffer = buffer.slice(match.index + match[0].length);
              }
            },
            isAborted: callbacks.isAborted,
          },
          BATCH_TIMEOUT_MS
        );

        if (activeId !== null && buffer.trim()) {
          handleItem(activeId, buffer, outcome.usedModel);
        }

        usedModel = outcome.usedModel;
        latencyMs = outcome.latencyMs;
      } else {
        const outcome = await streamOpenAICompatBatch(
          provider,
          settings.providerConfigs[provider],
          uncached,
          systemInstruction,
          {
            onItem: (id, translated) => handleItem(id, translated, provider),
            isAborted: callbacks.isAborted,
          }
        );
        usedModel = outcome.usedModel;
        latencyMs = outcome.latencyMs;
      }

      return {
        translations: items.map((item) => ({
          id: item.id,
          translated: results.get(item.id) ?? '',
        })),
        usedModel,
        latencyMs,
      };
    } catch (err) {
      lastErr = err;
      if (emittedIds.size > 0) break;
    }
  }

  if (lastErr instanceof GeminiTranslationError) throw lastErr;
  const classified = classifyError(lastErr);
  throw new GeminiTranslationError(classified.message, classified.code);
}

export async function translateBatch(
  items: BatchTranslateItem[],
  settings: ExtensionSettings,
  overrides?: {
    targetLang?: string;
    style?: TranslationStyle;
    forceEngine?: TranslationEngine;
  }
): Promise<TranslateBatchResponseData> {
  return translateBatchStream(
    items,
    settings,
    { onItem: () => {}, isAborted: () => false },
    overrides
  );
}

// ==================== Gemini Test & Benchmark ====================
export async function testConnection(
  apiKey: string,
  model: string
): Promise<{ latencyMs: number; sample: string; usedModel: string }> {
  const ai = createGeminiClient(apiKey);
  const candidates = resolveCandidateGeminiModels(
    model.trim() || AUTO_MODEL_ID,
    true
  );

  let lastError: { message: string; code: string } | null = null;
  for (const candidate of candidates) {
    const startedAt = Date.now();
    try {
      const generationConfig = getFastGenerationConfig(candidate);
      const interaction = await withTimeout(
        ai.interactions.create({
          model: candidate,
          input: 'Translate "Hello, world!" into Traditional Chinese. Output only the translation.',
          store: false,
          ...(generationConfig ? { generation_config: generationConfig } : {}),
        }),
        PROBE_TIMEOUT_MS,
        candidate
      );
      const text = interaction.output_text?.trim();
      if (!text) throw new Error('連線成功但模型未回傳文字。');
      const latencyMs = Date.now() - startedAt;
      recordModelSuccess(candidate, latencyMs);
      return { latencyMs, sample: text, usedModel: candidate };
    } catch (err) {
      const classified = classifyError(err);
      lastError = { message: classified.message, code: classified.code };
      if (!classified.failover) {
        throw new GeminiTranslationError(classified.message, classified.code);
      }
      recordModelFailure(candidate, classified.code, classified.message);
    }
  }

  throw new GeminiTranslationError(
    lastError?.message || '所有模型測試皆失敗。',
    lastError?.code || 'ALL_MODELS_FAILED'
  );
}

export async function benchmarkFastModels(
  apiKey: string
): Promise<ModelProbeResult[]> {
  const ai = createGeminiClient(apiKey);

  const probes = AUTO_FAST_MODELS.map(async (model): Promise<ModelProbeResult> => {
    const startedAt = Date.now();
    try {
      const generationConfig = getFastGenerationConfig(model);
      const sample = await withTimeout(
        (async () => {
          const interaction = await ai.interactions.create({
            model,
            input: 'Translate "Good morning" into Traditional Chinese. Output only the translation.',
            store: false,
            ...(generationConfig ? { generation_config: generationConfig } : {}),
          });
          return interaction.output_text?.trim() || '';
        })(),
        PROBE_TIMEOUT_MS,
        model
      );

      if (!sample) throw new Error('模型未回傳內容');

      const latencyMs = Date.now() - startedAt;
      recordModelSuccess(model, latencyMs);
      return { model, ok: true, latencyMs, sample };
    } catch (err) {
      const classified = classifyError(err);
      recordModelFailure(model, classified.code, classified.message);
      return { model, ok: false, error: classified.message };
    }
  });

  const results = await Promise.all(probes);
  return results.sort((a, b) => {
    if (a.ok && !b.ok) return -1;
    if (!a.ok && b.ok) return 1;
    if (a.ok && b.ok) return (a.latencyMs ?? 99999) - (b.latencyMs ?? 99999);
    return 0;
  });
}

// ==================== AI Page TL;DR Summary & Auto-Glossary ====================
export async function summarizePageStream(
  title: string,
  url: string,
  content: string,
  settings: ExtensionSettings,
  callbacks: {
    onDelta: (chunk: string) => void;
    isAborted: () => boolean;
  },
  targetLangOverride?: string
): Promise<{ text: string; usedModel: string; latencyMs: number }> {
  const targetLang = getLanguageByCode(targetLangOverride || settings.targetLang);
  const providers = resolveAIProviderChain(settings);
  if (providers.length === 0) {
    throw new GeminiTranslationError(
      'AI 整頁重點摘要需要設定任一免費 AI API Key（Gemini / Groq / Cerebras / OpenRouter / GitHub / Mistral / Ollama）。',
      'NO_API_KEY'
    );
  }

  const clipped = content.trim().slice(0, 15000);
  const systemInstruction = [
    `You are an elite multilingual reading assistant.`,
    `Summarize the webpage in ${targetLang.nativeName} (${targetLang.englishName}).`,
    `Structure your response clearly with these sections:`,
    `📌 核心一句話結論`,
    `📝 重點摘要（3–5 條精簡列點）`,
    `📖 關鍵專有名詞（列出 3–6 個原文與譯名簡釋，若無則略過）`,
    `Be sharp, accurate, and easy to scan in 10 seconds.`,
  ].join('\n');

  const userPrompt = `Title: ${title}\nURL: ${url}\n\nArticle Content:\n${clipped}`;

  let lastErr: unknown = null;
  for (const provider of providers) {
    if (callbacks.isAborted()) break;
    let emitted = false;
    try {
      return provider === 'gemini'
        ? await streamViaGeminiModels(
            userPrompt,
            systemInstruction,
            settings,
            {
              onDelta: (c) => {
                emitted = true;
                callbacks.onDelta(c);
              },
              isAborted: callbacks.isAborted,
            },
            18_000
          )
        : await streamOpenAICompat(
            provider,
            settings.providerConfigs[provider],
            [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: userPrompt },
            ],
            {
              onDelta: (c) => {
                emitted = true;
                callbacks.onDelta(c);
              },
              isAborted: callbacks.isAborted,
            },
            18_000
          );
    } catch (err) {
      lastErr = err;
      if (emitted) break;
    }
  }

  if (lastErr instanceof GeminiTranslationError) throw lastErr;
  const classified = classifyError(lastErr);
  throw new GeminiTranslationError(classified.message, classified.code);
}

// ==================== Free AI Image / Manga / Screenshot OCR Translation ====================
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadImageAsBase64(
  imageUrl: string
): Promise<{ data: string; mimeType: string }> {
  if (imageUrl.startsWith('data:image/')) {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(imageUrl);
    if (!match) throw new Error('不支援的圖片資料格式。');
    return { mimeType: match[1], data: match[2] };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(imageUrl, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`無法下載圖片（HTTP ${res.status}），該網站可能限制圖片存取。`);
    }
    const contentType = (res.headers.get('content-type') || 'image/jpeg')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const mimeType = contentType.startsWith('image/')
      ? contentType
      : 'image/jpeg';
    const buf = await res.arrayBuffer();
    if (buf.byteLength > 10 * 1024 * 1024) {
      throw new Error('圖片檔案超過 10MB 上限。');
    }
    return {
      data: arrayBufferToBase64(buf),
      mimeType,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function translateImageStream(
  imageUrl: string,
  settings: ExtensionSettings,
  callbacks: {
    onDelta: (chunk: string) => void;
    isAborted: () => boolean;
  },
  targetLangOverride?: string
): Promise<{ text: string; usedModel: string; latencyMs: number }> {
  const apiKey = settings.apiKey.trim();
  if (!apiKey) {
    throw new GeminiTranslationError(
      '免費圖片／漫畫文字視覺翻譯使用 Google Gemini 多模態模型，請先至「設定頁」填入免費的 Google Gemini API Key。',
      'NO_API_KEY'
    );
  }

  const targetLang = getLanguageByCode(targetLangOverride || settings.targetLang);
  const { data: base64Data, mimeType } = await loadImageAsBase64(imageUrl);
  const ai = createGeminiClient(apiKey);

  // Use multimodal Gemini models (exclude text-only fallbacks)
  const visionModels = resolveCandidateGeminiModels(settings.model, true).filter(
    (m) => m.startsWith('gemini-')
  );
  const candidates =
    visionModels.length > 0
      ? visionModels
      : ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'];

  const prompt = [
    `Extract all visible text from this image (such as manga speech bubbles, UI labels, signs, memes, charts, or screenshots) in natural reading order and translate it into ${targetLang.nativeName} (${targetLang.englishName}).`,
    `Format cleanly as numbered items:`,
    `1. 「原文」 → 譯文`,
    `If there is visual context or a punchline/diagram meaning helpful to understand, add a short 1-2 line 「💡 畫面補充」 at the end.`,
    `If no readable text exists in the image, briefly describe what is in the image in ${targetLang.nativeName}.`,
  ].join('\n');

  let lastError: { message: string; code: string } | null = null;
  for (const model of candidates) {
    if (callbacks.isAborted()) {
      return { text: '', usedModel: model, latencyMs: 0 };
    }
    const startedAt = Date.now();
    let streamedAny = false;
    let accumulated = '';

    try {
      const generationConfig = getFastGenerationConfig(model);
      const stream = await withTimeout(
        ai.interactions.create({
          model,
          input: [
            { type: 'text', text: prompt },
            { type: 'image', data: base64Data, mime_type: mimeType },
          ],
          store: false,
          stream: true,
          ...(generationConfig ? { generation_config: generationConfig } : {}),
        }),
        18_000,
        model
      );

      for await (const event of stream) {
        if (callbacks.isAborted()) break;
        if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
          const piece = event.delta.text ?? '';
          if (piece) {
            streamedAny = true;
            accumulated += piece;
            callbacks.onDelta(piece);
          }
        }
      }

      const latencyMs = Date.now() - startedAt;
      recordModelSuccess(model, latencyMs);
      return { text: accumulated.trim(), usedModel: model, latencyMs };
    } catch (err) {
      const classified = classifyError(err);
      lastError = { message: classified.message, code: classified.code };
      if (!classified.failover || streamedAny) {
        throw new GeminiTranslationError(classified.message, classified.code);
      }
      recordModelFailure(model, classified.code, classified.message);
    }
  }

  throw new GeminiTranslationError(
    lastError?.message || '圖片視覺翻譯失敗，請稍後再試。',
    lastError?.code || 'IMAGE_TRANSLATE_FAILED'
  );
}

// ==================== Multi-Engine Parallel Comparison ====================
export async function compareTranslations(
  text: string,
  settings: ExtensionSettings,
  overrides?: {
    sourceLang?: string;
    targetLang?: string;
    style?: TranslationStyle;
  }
): Promise<CompareEngineResult[]> {
  const clean = text.trim();
  if (!clean) return [];

  const sourceLang = overrides?.sourceLang || 'auto';
  const targetLang = overrides?.targetLang || settings.targetLang;
  const style = overrides?.style || settings.style;

  const tasks: Array<Promise<CompareEngineResult>> = [];

  // 1. Active configured AI provider (if any)
  if (resolveAIProviderChain(settings).length > 0) {
    tasks.push(
      (async (): Promise<CompareEngineResult> => {
        const started = Date.now();
        try {
          const res = await translateText(clean, settings, {
            sourceLang,
            targetLang,
            style,
            forceEngine: 'gemini',
          });
          return {
            engineLabel: `✨ AI（${res.usedModel}）`,
            ok: true,
            translated: res.translated,
            latencyMs: res.latencyMs || Date.now() - started,
          };
        } catch (err) {
          return {
            engineLabel: `✨ AI（${settings.aiProvider}）`,
            ok: false,
            latencyMs: Date.now() - started,
            error: err instanceof Error ? err.message : '失敗',
          };
        }
      })()
    );
  }

  // 2. Microsoft Edge / Bing Free
  tasks.push(
    (async (): Promise<CompareEngineResult> => {
      const started = Date.now();
      try {
        const res = await bingTranslateText(clean, targetLang, sourceLang);
        return {
          engineLabel: 'Microsoft Bing 免費',
          ok: true,
          translated: res.translated,
          latencyMs: res.latencyMs,
        };
      } catch (err) {
        return {
          engineLabel: 'Microsoft Bing 免費',
          ok: false,
          latencyMs: Date.now() - started,
          error: err instanceof Error ? err.message : '失敗',
        };
      }
    })()
  );

  // 3. Google Fast Free
  tasks.push(
    (async (): Promise<CompareEngineResult> => {
      const started = Date.now();
      try {
        const res = await fastTranslateText(clean, targetLang, sourceLang);
        return {
          engineLabel: 'Google 極速免費',
          ok: true,
          translated: res.translated,
          latencyMs: res.latencyMs,
        };
      } catch (err) {
        return {
          engineLabel: 'Google 極速免費',
          ok: false,
          latencyMs: Date.now() - started,
          error: err instanceof Error ? err.message : '失敗',
        };
      }
    })()
  );

  // 4. DeepL Free (if configured)
  if (settings.deeplApiKey.trim()) {
    tasks.push(
      (async (): Promise<CompareEngineResult> => {
        const started = Date.now();
        try {
          const res = await deeplTranslateText(
            clean,
            settings.deeplApiKey,
            targetLang,
            sourceLang
          );
          return {
            engineLabel: 'DeepL Free',
            ok: true,
            translated: res.translated,
            latencyMs: res.latencyMs,
          };
        } catch (err) {
          return {
            engineLabel: 'DeepL Free',
            ok: false,
            latencyMs: Date.now() - started,
            error: err instanceof Error ? err.message : '失敗',
          };
        }
      })()
    );
  }

  return Promise.all(tasks);
}
