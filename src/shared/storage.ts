import {
  DEFAULT_PROVIDER_CONFIGS,
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type ProviderConfigsMap,
  type TranslationHistoryItem,
  type VocabItem,
} from './types';

const STORAGE_KEY = 'lumitranslate_settings';
const HISTORY_KEY = 'lumitranslate_history';
const VOCAB_KEY = 'lumitranslate_vocab';
const MAX_HISTORY = 50;
const MAX_VOCAB = 500;

function mergeProviderConfigs(
  stored?: Partial<ProviderConfigsMap>
): ProviderConfigsMap {
  return {
    groq: { ...DEFAULT_PROVIDER_CONFIGS.groq, ...(stored?.groq ?? {}) },
    cerebras: { ...DEFAULT_PROVIDER_CONFIGS.cerebras, ...(stored?.cerebras ?? {}) },
    openrouter: { ...DEFAULT_PROVIDER_CONFIGS.openrouter, ...(stored?.openrouter ?? {}) },
    github: { ...DEFAULT_PROVIDER_CONFIGS.github, ...(stored?.github ?? {}) },
    mistral: { ...DEFAULT_PROVIDER_CONFIGS.mistral, ...(stored?.mistral ?? {}) },
    ollama: { ...DEFAULT_PROVIDER_CONFIGS.ollama, ...(stored?.ollama ?? {}) },
    custom: { ...DEFAULT_PROVIDER_CONFIGS.custom, ...(stored?.custom ?? {}) },
  };
}

function hydrateSettings(
  stored?: Partial<ExtensionSettings>
): ExtensionSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...(stored ?? {}),
    providerConfigs: mergeProviderConfigs(stored?.providerConfigs),
    alwaysTranslateDomains: Array.isArray(stored?.alwaysTranslateDomains)
      ? stored.alwaysTranslateDomains
      : [],
    neverTranslateDomains: Array.isArray(stored?.neverTranslateDomains)
      ? stored.neverTranslateDomains
      : [],
  };
}

export async function getSettings(): Promise<ExtensionSettings> {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      if (chrome.runtime.lastError) {
        resolve(hydrateSettings());
        return;
      }
      const stored = result[STORAGE_KEY] as Partial<ExtensionSettings> | undefined;
      resolve(hydrateSettings(stored));
    });
  });
}

export async function saveSettings(
  partial: Partial<ExtensionSettings>
): Promise<ExtensionSettings> {
  const current = await getSettings();
  const next: ExtensionSettings = hydrateSettings({
    ...current,
    ...partial,
    providerConfigs: partial.providerConfigs
      ? mergeProviderConfigs({
          ...current.providerConfigs,
          ...partial.providerConfigs,
        })
      : current.providerConfigs,
  });
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ [STORAGE_KEY]: next }, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(next);
    });
  });
}

export function onSettingsChanged(
  callback: (settings: ExtensionSettings) => void
): () => void {
  const listener = (
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string
  ) => {
    if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
    const next = changes[STORAGE_KEY].newValue as Partial<ExtensionSettings> | undefined;
    callback(hydrateSettings(next));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

export async function getHistory(): Promise<TranslationHistoryItem[]> {
  return new Promise((resolve) => {
    chrome.storage.local.get(HISTORY_KEY, (result) => {
      if (chrome.runtime.lastError) {
        resolve([]);
        return;
      }
      const items = result[HISTORY_KEY] as TranslationHistoryItem[] | undefined;
      resolve(Array.isArray(items) ? items : []);
    });
  });
}

export async function addHistoryItem(
  entry: Omit<TranslationHistoryItem, 'id' | 'createdAt'>
): Promise<void> {
  const source = entry.source.trim();
  const translated = entry.translated.trim();
  if (!source || !translated) return;

  const list = await getHistory();
  const filtered = list.filter(
    (item) => !(item.source === source && item.targetLang === entry.targetLang)
  );
  const next: TranslationHistoryItem[] = [
    {
      ...entry,
      source: source.slice(0, 800),
      translated: translated.slice(0, 1200),
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
    },
    ...filtered,
  ].slice(0, MAX_HISTORY);

  await new Promise<void>((resolve) => {
    chrome.storage.local.set({ [HISTORY_KEY]: next }, () => resolve());
  });
}

export async function clearHistory(): Promise<void> {
  await new Promise<void>((resolve) => {
    chrome.storage.local.set({ [HISTORY_KEY]: [] }, () => resolve());
  });
}

export async function getVocabList(): Promise<VocabItem[]> {
  return new Promise((resolve) => {
    chrome.storage.local.get(VOCAB_KEY, (result) => {
      if (chrome.runtime.lastError) {
        resolve([]);
        return;
      }
      const items = result[VOCAB_KEY] as VocabItem[] | undefined;
      resolve(Array.isArray(items) ? items : []);
    });
  });
}

export async function addVocabItem(
  entry: Omit<VocabItem, 'id' | 'createdAt'>
): Promise<VocabItem[]> {
  const word = entry.word.trim();
  const translation = entry.translation.trim();
  if (!word || !translation) return getVocabList();

  const list = await getVocabList();
  const filtered = list.filter(
    (item) =>
      !(
        item.word.toLowerCase() === word.toLowerCase() &&
        item.targetLang === entry.targetLang
      )
  );

  const next: VocabItem[] = [
    {
      ...entry,
      word: word.slice(0, 300),
      translation: translation.slice(0, 600),
      contextSentence: entry.contextSentence.trim().slice(0, 500),
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
    },
    ...filtered,
  ].slice(0, MAX_VOCAB);

  await new Promise<void>((resolve) => {
    chrome.storage.local.set({ [VOCAB_KEY]: next }, () => resolve());
  });
  return next;
}

export async function deleteVocabItem(id: string): Promise<VocabItem[]> {
  const list = await getVocabList();
  const next = list.filter((item) => item.id !== id);
  await new Promise<void>((resolve) => {
    chrome.storage.local.set({ [VOCAB_KEY]: next }, () => resolve());
  });
  return next;
}

export async function clearVocabList(): Promise<void> {
  await new Promise<void>((resolve) => {
    chrome.storage.local.set({ [VOCAB_KEY]: [] }, () => resolve());
  });
}

export function exportVocabToAnkiCsv(items: VocabItem[]): string {
  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const header = ['Word', 'Translation', 'Context', 'SourceTitle', 'SourceURL']
    .map(escapeCsv)
    .join(',');
  const rows = items.map((item) =>
    [
      item.word,
      item.translation,
      item.contextSentence,
      item.pageTitle,
      item.pageUrl,
    ]
      .map(escapeCsv)
      .join(',')
  );
  return '\uFEFF' + [header, ...rows].join('\r\n');
}

export function normalizeDomain(hostOrUrl: string): string {
  const trimmed = hostOrUrl.trim().toLowerCase();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://')) {
      return new URL(trimmed).hostname.replace(/^www\./, '');
    }
    return trimmed.replace(/^www\./, '').split('/')[0];
  } catch {
    return trimmed.replace(/^www\./, '').split('/')[0];
  }
}

export async function toggleDomainRule(
  domain: string,
  rule: 'always' | 'never'
): Promise<ExtensionSettings> {
  const clean = normalizeDomain(domain);
  const settings = await getSettings();
  if (!clean) return settings;

  const always = new Set(settings.alwaysTranslateDomains);
  const never = new Set(settings.neverTranslateDomains);

  if (rule === 'always') {
    if (always.has(clean)) {
      always.delete(clean);
    } else {
      always.add(clean);
      never.delete(clean);
    }
  } else {
    if (never.has(clean)) {
      never.delete(clean);
    } else {
      never.add(clean);
      always.delete(clean);
    }
  }

  return saveSettings({
    alwaysTranslateDomains: Array.from(always),
    neverTranslateDomains: Array.from(never),
  });
}
