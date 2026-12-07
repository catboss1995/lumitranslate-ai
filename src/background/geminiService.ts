import { GoogleGenAI } from '@google/genai';
import {
  AUTO_FAST_MODELS,
  AUTO_MODEL_ID,
  getLanguageByCode,
  getStyleById,
  type BatchTranslateItem,
  type BatchTranslateResult,
  type ExtensionSettings,
  type ModelHealthSnapshot,
  type ModelProbeResult,
  type TranslateBatchResponseData,
  type TranslateTextResponseData,
  type TranslationStyle,
} from '../shared/types';

const MAX_CACHE_ENTRIES = 500;
const SINGLE_TIMEOUT_MS = 7500;
const BATCH_TIMEOUT_MS = 16000;
const PROBE_TIMEOUT_MS = 7000;

const COOLDOWN_TRANSIENT_MS = 60_000;
const COOLDOWN_RATE_LIMIT_MS = 75_000;
const COOLDOWN_UNAVAILABLE_MS = 10 * 60_000;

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

export class GeminiTranslationError extends Error {
  readonly code: string;

  constructor(message: string, code = 'UNKNOWN') {
    super(message);
    this.name = 'GeminiTranslationError';
    this.code = code;
  }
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

function resolveCandidateModels(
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

  // Sort healthy models: measured fast models win; untested models keep priority order
  const baseOrder = new Map(AUTO_FAST_MODELS.map((m, idx) => [m, idx]));
  healthyPool.sort((a, b) => {
    const ha = getOrInitHealth(a);
    const hb = getOrInitHealth(b);
    const latA = ha.avgLatencyMs;
    const latB = hb.avgLatencyMs;

    if (latA !== null && latB !== null) {
      return latA - latB;
    }
    if (latA !== null && latA <= 3000) return -1;
    if (latB !== null && latB <= 3000) return 1;
    if (latA !== null && latA > 3000) return 1;
    if (latB !== null && latB > 3000) return -1;

    return (baseOrder.get(a) ?? 99) - (baseOrder.get(b) ?? 99);
  });

  if (normalized === AUTO_MODEL_ID) {
    const combined = [...healthyPool, ...coolingPool];
    return combined.length > 0 ? combined : [...AUTO_FAST_MODELS];
  }

  if (!autoFallback) {
    return [normalized];
  }

  const dedup = new Set<string>([normalized, ...healthyPool, ...coolingPool]);
  return Array.from(dedup);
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
}

function makeCacheKey(
  text: string,
  model: string,
  sourceLang: string,
  targetLang: string,
  style: TranslationStyle,
  customPrompt: string
): string {
  return `${model}|${sourceLang}|${targetLang}|${style}|${customPrompt.trim()}|${text}`;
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
      message: '模型回應逾時，已嘗試自動切換更快的模型。',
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
      message: 'API Key 無效或權限不足，請確認已正確貼上 Google AI Studio 免費金鑰。',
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
      message: '免費 API 達速率上限，請稍候幾秒再試（建議開啟自動切換快穩模型）。',
      code: 'RATE_LIMIT',
      failover: true,
    };
  }

  if (lower.includes('404') || lower.includes('not found')) {
    return {
      message: '此模型目前無法存取，請改用「智慧自動切換」或更換其他可用模型。',
      code: 'MODEL_NOT_FOUND',
      failover: true,
    };
  }

  if (lower.includes('503') || lower.includes('500') || lower.includes('unavailable')) {
    return {
      message: 'Google Gemini 服務暫時繁忙，請稍後再試。',
      code: 'SERVICE_UNAVAILABLE',
      failover: true,
    };
  }

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      message: '網路連線失敗，請檢查網路狀態或確認未阻擋 generativelanguage.googleapis.com。',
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

function buildSystemInstruction(
  sourceLangCode: string | undefined,
  targetLangCode: string,
  styleId: TranslationStyle,
  customPrompt: string,
  isBatch: boolean
): string {
  const targetLang = getLanguageByCode(targetLangCode);
  const style = getStyleById(styleId);
  const sourceClause =
    sourceLangCode && sourceLangCode !== 'auto'
      ? `from ${getLanguageByCode(sourceLangCode).englishName} `
      : '';

  const lines = [
    `You are a fast, accurate AI translator.`,
    `Translate the user's content ${sourceClause}into ${targetLang.englishName} (${targetLang.nativeName}).`,
    style.instruction,
    `Rules:`,
    `- Preserve line breaks, Markdown formatting, numbers, URLs, code snippets, and brand/product names when appropriate.`,
    `- If the text is already completely in ${targetLang.englishName}, polish it minimally or return it as-is without extra notes.`,
  ];

  if (isBatch) {
    lines.push(
      `- You will receive a JSON array: [{ "id": number, "text": string }].`,
      `- Return ONLY a valid JSON object matching { "translations": [{ "id": number, "translated": string }] }, keeping every exact "id".`
    );
  } else {
    lines.push(
      `- Output ONLY the translated text itself. Never include explanations, quotes, prefixes, or commentary.`
    );
  }

  if (customPrompt.trim()) {
    lines.push(`Additional user preferences:\n${customPrompt.trim()}`);
  }

  return lines.join('\n');
}

function createClient(apiKey: string): GoogleGenAI {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new GeminiTranslationError(
      '尚未設定 Google Gemini API Key，請先點擊右上角「設定」填入免費 API Key。',
      'NO_API_KEY'
    );
  }
  return new GoogleGenAI({ apiKey: trimmed });
}

async function runWithModelFailover<T>(
  candidates: string[],
  timeoutMs: number,
  executor: (model: string) => Promise<T>
): Promise<{ result: T; usedModel: string; latencyMs: number }> {
  let lastError: { message: string; code: string } | null = null;

  for (const model of candidates) {
    const startedAt = Date.now();
    try {
      const result = await withTimeout(executor(model), timeoutMs, model);
      const latencyMs = Date.now() - startedAt;
      recordModelSuccess(model, latencyMs);
      return { result, usedModel: model, latencyMs };
    } catch (err) {
      const classified = classifyError(err);
      lastError = { message: classified.message, code: classified.code };

      if (!classified.failover) {
        throw new GeminiTranslationError(classified.message, classified.code);
      }
      recordModelFailure(model, classified.code, classified.message);
    }
  }

  throw new GeminiTranslationError(
    lastError?.message || '所有備援模型目前均忙碌或無法連線，請稍後再試。',
    lastError?.code || 'ALL_MODELS_FAILED'
  );
}

export async function translateText(
  text: string,
  settings: ExtensionSettings,
  overrides?: {
    sourceLang?: string;
    targetLang?: string;
    style?: TranslationStyle;
  }
): Promise<TranslateTextResponseData> {
  const cleanText = text.trim();
  if (!cleanText) {
    return { translated: '', usedModel: settings.model, latencyMs: 0, cached: true };
  }

  const sourceLang = overrides?.sourceLang || 'auto';
  const targetLang = overrides?.targetLang || settings.targetLang;
  const style = overrides?.style || settings.style;
  const requestedModel = settings.model.trim() || AUTO_MODEL_ID;

  const cacheKey = makeCacheKey(
    cleanText,
    requestedModel,
    sourceLang,
    targetLang,
    style,
    settings.customPrompt
  );
  const cached = translationCache.get(cacheKey);
  if (cached !== undefined) {
    return {
      translated: cached.translated,
      usedModel: cached.usedModel,
      latencyMs: 0,
      cached: true,
    };
  }

  const ai = createClient(settings.apiKey);
  const systemInstruction = buildSystemInstruction(
    sourceLang,
    targetLang,
    style,
    settings.customPrompt,
    false
  );
  const candidates = resolveCandidateModels(requestedModel, settings.autoFallback);

  const { result: translated, usedModel, latencyMs } = await runWithModelFailover(
    candidates,
    SINGLE_TIMEOUT_MS,
    async (model) => {
      const generationConfig = getFastGenerationConfig(model);
      const interaction = await ai.interactions.create({
        model,
        input: cleanText,
        system_instruction: systemInstruction,
        store: false,
        ...(generationConfig ? { generation_config: generationConfig } : {}),
      });
      const out = interaction.output_text?.trim();
      if (!out) {
        throw new Error('模型未回傳有效翻譯內容');
      }
      return out;
    }
  );

  setCache(cacheKey, { translated, usedModel });
  return { translated, usedModel, latencyMs, cached: false };
}

function parseBatchJson(raw: string): BatchTranslateResult[] {
  const trimmed = raw.trim();
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as {
    translations?: Array<{ id?: unknown; translated?: unknown }>;
  };

  if (!parsed || !Array.isArray(parsed.translations)) {
    throw new Error('批次翻譯回傳格式不符');
  }

  return parsed.translations
    .filter(
      (entry): entry is { id: number; translated: string } =>
        typeof entry.id === 'number' && typeof entry.translated === 'string'
    )
    .map((entry) => ({
      id: entry.id,
      translated: entry.translated.trim(),
    }));
}

export async function translateBatch(
  items: BatchTranslateItem[],
  settings: ExtensionSettings,
  overrides?: { targetLang?: string; style?: TranslationStyle }
): Promise<TranslateBatchResponseData> {
  if (items.length === 0) {
    return { translations: [], usedModel: settings.model, latencyMs: 0 };
  }

  const targetLang = overrides?.targetLang || settings.targetLang;
  const style = overrides?.style || settings.style;
  const requestedModel = settings.model.trim() || AUTO_MODEL_ID;

  const results = new Map<number, string>();
  const uncached: BatchTranslateItem[] = [];
  let usedModel = requestedModel;
  let latencyMs = 0;

  for (const item of items) {
    const clean = item.text.trim();
    if (!clean) {
      results.set(item.id, '');
      continue;
    }
    const key = makeCacheKey(
      clean,
      requestedModel,
      'auto',
      targetLang,
      style,
      settings.customPrompt
    );
    const cached = translationCache.get(key);
    if (cached !== undefined) {
      results.set(item.id, cached.translated);
      usedModel = cached.usedModel;
    } else {
      uncached.push({ id: item.id, text: clean });
    }
  }

  if (uncached.length > 0) {
    const ai = createClient(settings.apiKey);
    const systemInstruction = buildSystemInstruction(
      'auto',
      targetLang,
      style,
      settings.customPrompt,
      true
    );
    const candidates = resolveCandidateModels(requestedModel, settings.autoFallback);

    const outcome = await runWithModelFailover(
      candidates,
      BATCH_TIMEOUT_MS,
      async (model) => {
        const generationConfig = getFastGenerationConfig(model);
        const interaction = await ai.interactions.create({
          model,
          input: JSON.stringify(uncached),
          system_instruction: systemInstruction,
          store: false,
          ...(generationConfig ? { generation_config: generationConfig } : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                translations: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'integer' },
                      translated: { type: 'string' },
                    },
                    required: ['id', 'translated'],
                  },
                },
              },
              required: ['translations'],
            },
          },
        });

        const raw = interaction.output_text;
        if (!raw) {
          throw new Error('模型未回傳批次翻譯結果');
        }
        return parseBatchJson(raw);
      }
    );

    usedModel = outcome.usedModel;
    latencyMs = outcome.latencyMs;

    const sourceById = new Map(uncached.map((item) => [item.id, item.text]));
    for (const entry of outcome.result) {
      results.set(entry.id, entry.translated);
      const sourceText = sourceById.get(entry.id);
      if (sourceText && entry.translated) {
        const key = makeCacheKey(
          sourceText,
          requestedModel,
          'auto',
          targetLang,
          style,
          settings.customPrompt
        );
        setCache(key, { translated: entry.translated, usedModel });
      }
    }
  }

  return {
    translations: items.map((item) => ({
      id: item.id,
      translated: results.get(item.id) ?? '',
    })),
    usedModel,
    latencyMs,
  };
}

export async function testConnection(
  apiKey: string,
  model: string
): Promise<{ latencyMs: number; sample: string; usedModel: string }> {
  const ai = createClient(apiKey);
  const candidates = resolveCandidateModels(model.trim() || AUTO_MODEL_ID, true);

  const outcome = await runWithModelFailover(
    candidates,
    PROBE_TIMEOUT_MS,
    async (candidate) => {
      const generationConfig = getFastGenerationConfig(candidate);
      const interaction = await ai.interactions.create({
        model: candidate,
        input: 'Translate "Hello, world!" into Traditional Chinese. Output only the translation.',
        store: false,
        ...(generationConfig ? { generation_config: generationConfig } : {}),
      });
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error('連線成功但模型未回傳文字。');
      }
      return text;
    }
  );

  return {
    latencyMs: outcome.latencyMs,
    sample: outcome.result,
    usedModel: outcome.usedModel,
  };
}

export async function benchmarkFastModels(
  apiKey: string
): Promise<ModelProbeResult[]> {
  const ai = createClient(apiKey);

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

      if (!sample) {
        throw new Error('模型未回傳內容');
      }

      const latencyMs = Date.now() - startedAt;
      recordModelSuccess(model, latencyMs);
      return { model, ok: true, latencyMs, sample };
    } catch (err) {
      const classified = classifyError(err);
      recordModelFailure(model, classified.code, classified.message);
      return {
        model,
        ok: false,
        error: classified.message,
      };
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
