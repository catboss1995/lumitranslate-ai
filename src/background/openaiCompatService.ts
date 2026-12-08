import {
  getAIProviderPreset,
  type AIProviderId,
  type BatchTranslateItem,
  type BatchTranslateResult,
  type OpenAIProviderConfig,
} from '../shared/types';

const STREAM_TIMEOUT_MS = 12_000;

function normalizeCompletionsUrl(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  if (cleaned.endsWith('/chat/completions')) return cleaned;
  return `${cleaned}/chat/completions`;
}

function buildHeaders(
  provider: Exclude<AIProviderId, 'gemini'>,
  apiKey: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const key = apiKey.trim();
  if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://github.com/catboss1995/lumitranslate-ai';
    headers['X-Title'] = 'LumiTranslate AI';
  }
  return headers;
}

function formatOpenAIError(
  providerLabel: string,
  status: number,
  bodyText: string
): string {
  const lower = bodyText.toLowerCase();
  if (status === 401 || status === 403) {
    return `${providerLabel} API Key 無效或權限不足，請檢查金鑰設定。`;
  }
  if (status === 429 || lower.includes('rate limit') || lower.includes('quota')) {
    return `${providerLabel} 已達免費速率上限，將自動切換備援引擎或請稍後再試。`;
  }
  if (status === 404) {
    return `${providerLabel} 找不到指定模型，請確認模型名稱是否正確。`;
  }
  return `${providerLabel} HTTP ${status}：${bodyText.slice(0, 180)}`;
}

/**
 * Streams an OpenAI-compatible Chat Completions SSE response token-by-token.
 * Works with Groq, Cerebras, OpenRouter, GitHub Models, Mistral, Ollama, and Custom endpoints.
 */
export async function streamOpenAICompat(
  provider: Exclude<AIProviderId, 'gemini'>,
  config: OpenAIProviderConfig,
  messages: Array<{ role: 'system' | 'user'; content: string }>,
  callbacks: {
    onDelta: (chunk: string) => void;
    isAborted: () => boolean;
  },
  timeoutMs = STREAM_TIMEOUT_MS
): Promise<{ text: string; usedModel: string; latencyMs: number }> {
  const preset = getAIProviderPreset(provider);
  const baseUrl = config.baseUrl.trim() || preset.baseUrl;
  const model = config.model.trim() || preset.defaultModel;
  const apiKey = config.apiKey.trim();

  if (preset.requiresKey && !apiKey) {
    throw new Error(`尚未設定 ${preset.shortLabel} API Key，請至設定頁填入免費金鑰。`);
  }

  const url = normalizeCompletionsUrl(baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: buildHeaders(provider, apiKey),
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.2,
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(formatOpenAIError(preset.shortLabel, res.status, errText));
    }

    const contentType = res.headers.get('content-type') || '';

    // Fallback if an endpoint returns non-stream JSON
    if (!res.body || contentType.includes('application/json')) {
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const full = (data.choices?.[0]?.message?.content ?? '').trim();
      if (full && !callbacks.isAborted()) {
        callbacks.onDelta(full);
      }
      return {
        text: full,
        usedModel: `${preset.shortLabel}/${model}`,
        latencyMs: Date.now() - startedAt,
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let sseBuffer = '';
    let accumulated = '';

    while (true) {
      if (callbacks.isAborted()) {
        controller.abort();
        break;
      }

      const { value, done } = await reader.read();
      if (done) break;

      sseBuffer += decoder.decode(value, { stream: true });
      const lines = sseBuffer.split(/\r?\n/);
      sseBuffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;

        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const piece = parsed.choices?.[0]?.delta?.content;
          if (typeof piece === 'string' && piece.length > 0) {
            accumulated += piece;
            callbacks.onDelta(piece);
          }
        } catch {
          // Ignore partial or non-JSON keepalive comments
        }
      }
    }

    const finalText = accumulated.trim();
    if (!finalText && !callbacks.isAborted()) {
      throw new Error(`${preset.shortLabel} 未回傳有效文字內容`);
    }

    return {
      text: finalText,
      usedModel: `${preset.shortLabel}/${model}`,
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`${preset.shortLabel} 回應逾時`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Streams tagged <<<ID>>> multi-paragraph translations via any OpenAI-compatible provider.
 */
export async function streamOpenAICompatBatch(
  provider: Exclude<AIProviderId, 'gemini'>,
  config: OpenAIProviderConfig,
  items: BatchTranslateItem[],
  systemInstruction: string,
  callbacks: {
    onItem: (id: number, translated: string) => void;
    isAborted: () => boolean;
  }
): Promise<{
  translations: BatchTranslateResult[];
  usedModel: string;
  latencyMs: number;
}> {
  const taggedInput = items
    .map((item) => `<<<${item.id}>>>\n${item.text}`)
    .join('\n\n');

  const results = new Map<number, string>();
  let buffer = '';
  let activeId: number | null = null;
  const tagRegex = /<<<(\d+)>>>/;

  const flushBlock = (id: number, content: string) => {
    const cleaned = content.trim();
    if (!cleaned) return;
    results.set(id, cleaned);
    if (!callbacks.isAborted()) {
      callbacks.onItem(id, cleaned);
    }
  };

  const outcome = await streamOpenAICompat(
    provider,
    config,
    [
      { role: 'system', content: systemInstruction },
      { role: 'user', content: taggedInput },
    ],
    {
      onDelta: (piece) => {
        buffer += piece;
        while (true) {
          const match = tagRegex.exec(buffer);
          if (!match || match.index === undefined) break;
          const before = buffer.slice(0, match.index);
          if (activeId !== null && before.trim()) {
            flushBlock(activeId, before);
          }
          activeId = Number(match[1]);
          buffer = buffer.slice(match.index + match[0].length);
        }
      },
      isAborted: callbacks.isAborted,
    },
    18_000
  );

  if (activeId !== null && buffer.trim()) {
    flushBlock(activeId, buffer);
  }

  return {
    translations: items.map((item) => ({
      id: item.id,
      translated: results.get(item.id) ?? '',
    })),
    usedModel: outcome.usedModel,
    latencyMs: outcome.latencyMs,
  };
}

export async function testOpenAICompatConnection(
  provider: Exclude<AIProviderId, 'gemini'>,
  config: OpenAIProviderConfig
): Promise<{ latencyMs: number; sample: string; usedModel: string }> {
  const res = await streamOpenAICompat(
    provider,
    config,
    [
      {
        role: 'system',
        content: 'Translate into Traditional Chinese. Output only the translation.',
      },
      { role: 'user', content: 'Hello, world!' },
    ],
    {
      onDelta: () => {},
      isAborted: () => false,
    },
    9000
  );

  return {
    latencyMs: res.latencyMs,
    sample: res.text,
    usedModel: res.usedModel,
  };
}
