export type TranslationStyle =
  | 'natural'
  | 'accurate'
  | 'concise'
  | 'academic'
  | 'casual';

export const AUTO_MODEL_ID = 'auto';

export interface LanguageOption {
  code: string;
  shortLabel: string;
  label: string;
  nativeName: string;
  englishName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'zh-TW', shortLabel: '繁中', label: '繁體中文', nativeName: '繁體中文（台灣）', englishName: 'Traditional Chinese (Taiwan)' },
  { code: 'zh-CN', shortLabel: '簡中', label: '簡體中文', nativeName: '简体中文', englishName: 'Simplified Chinese' },
  { code: 'en', shortLabel: 'EN', label: 'English', nativeName: 'English', englishName: 'English' },
  { code: 'ja', shortLabel: '日語', label: '日本語', nativeName: '日本語', englishName: 'Japanese' },
  { code: 'ko', shortLabel: '韓語', label: '한국어', nativeName: '한국어', englishName: 'Korean' },
  { code: 'fr', shortLabel: '法語', label: 'Français', nativeName: 'Français', englishName: 'French' },
  { code: 'de', shortLabel: '德語', label: 'Deutsch', nativeName: 'Deutsch', englishName: 'German' },
  { code: 'es', shortLabel: '西語', label: 'Español', nativeName: 'Español', englishName: 'Spanish' },
  { code: 'pt', shortLabel: '葡語', label: 'Português', nativeName: 'Português', englishName: 'Portuguese' },
  { code: 'it', shortLabel: '義語', label: 'Italiano', nativeName: 'Italiano', englishName: 'Italian' },
  { code: 'vi', shortLabel: '越語', label: 'Tiếng Việt', nativeName: 'Tiếng Việt', englishName: 'Vietnamese' },
  { code: 'th', shortLabel: '泰語', label: 'ไทย', nativeName: 'ภาษาไทย', englishName: 'Thai' },
  { code: 'id', shortLabel: '印尼', label: 'Bahasa Indonesia', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian' },
];

export const QUICK_FOREIGN_LANG_CODES = ['en', 'ja', 'ko', 'zh-TW'];

export interface StyleOption {
  id: TranslationStyle;
  label: string;
  description: string;
  instruction: string;
}

export const TRANSLATION_STYLES: StyleOption[] = [
  {
    id: 'natural',
    label: '自然流暢',
    description: '貼近母語表達，讀起來最順暢',
    instruction: 'Translate naturally and idiomatically so it reads smoothly to a native speaker while preserving the original meaning.',
  },
  {
    id: 'accurate',
    label: '精準直譯',
    description: '忠於原文結構與專有名詞',
    instruction: 'Translate faithfully and accurately, staying close to the original structure, technical terms, and nuances.',
  },
  {
    id: 'concise',
    label: '精簡俐落',
    description: '簡明扼要，去除冗詞贅字',
    instruction: 'Translate clearly and concisely, eliminating redundancy while keeping all key information.',
  },
  {
    id: 'academic',
    label: '專業學術',
    description: '適合論文、技術文件與正式報告',
    instruction: 'Translate in a formal, scholarly, and technically precise register. Keep established technical terms accurate.',
  },
  {
    id: 'casual',
    label: '輕鬆口語',
    description: '適合社群貼文、論壇與日常對話',
    instruction: 'Translate in a friendly, conversational, everyday tone suitable for social media or casual reading.',
  },
];

export interface ModelOption {
  id: string;
  label: string;
  badge: string;
  description: string;
  fastPool?: boolean;
}

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: AUTO_MODEL_ID,
    label: '智慧自動切換（快又穩）',
    badge: '推薦・自動',
    description: '自動關閉多餘思考耗時、依即時延遲挑最快的可用模型，遇到逾時或限流立刻無縫切換備援',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    badge: '極速主力',
    description: 'minimal 低延遲模式，反應最快、免費額度最充裕',
    fastPool: true,
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    badge: '超輕量',
    description: '低延遲高吞吐，適合高頻率短句與輸入框即時翻譯',
    fastPool: true,
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    badge: '均衡穩定',
    description: '自動套用 low 思考等級兼顧速度與準確度，適合長文與技術文件',
    fastPool: true,
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon',
    badge: '進階備援',
    description: '細膩語境掌握，搭配低延遲模式保持流暢回應',
    fastPool: true,
  },
  {
    id: 'gemma-4-26b-a4b-it',
    label: 'Gemma 4 26B MoE',
    badge: '輕量備援',
    description: '高效率 MoE 開源權重模型，可作為免費額度分流備援',
    fastPool: true,
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    badge: '旗艦品質',
    description: '最高語意理解水準，追求極致翻譯品質時手動指定使用',
  },
];

export const AUTO_FAST_MODELS: string[] = MODEL_OPTIONS
  .filter((m) => m.fastPool)
  .map((m) => m.id);

export interface ExtensionSettings {
  apiKey: string;
  model: string;
  autoFallback: boolean;
  targetLang: string;
  inputTargetLang: string;
  style: TranslationStyle;
  customPrompt: string;
  showSelectionButton: boolean;
  showInputButton: boolean;
  bilingualHighlight: boolean;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  apiKey: '',
  model: AUTO_MODEL_ID,
  autoFallback: true,
  targetLang: 'zh-TW',
  inputTargetLang: 'en',
  style: 'natural',
  customPrompt: '',
  showSelectionButton: true,
  showInputButton: true,
  bilingualHighlight: true,
};

export interface BatchTranslateItem {
  id: number;
  text: string;
}

export interface BatchTranslateResult {
  id: number;
  translated: string;
}

export interface TranslateTextResponseData {
  translated: string;
  usedModel: string;
  latencyMs: number;
  cached?: boolean;
}

export interface TranslateBatchResponseData {
  translations: BatchTranslateResult[];
  usedModel: string;
  latencyMs: number;
}

export interface ModelProbeResult {
  model: string;
  ok: boolean;
  latencyMs?: number;
  sample?: string;
  error?: string;
}

export interface ModelHealthSnapshot {
  model: string;
  status: 'ready' | 'cooldown' | 'unavailable';
  avgLatencyMs: number | null;
  cooldownRemainingSec: number;
  lastError?: string;
}

export type PageTranslateState = 'idle' | 'translating' | 'translated' | 'hidden';

export interface PageTranslateStatus {
  state: PageTranslateState;
  completed: number;
  total: number;
}

export type RuntimeRequest =
  | {
      type: 'TRANSLATE_TEXT';
      text: string;
      sourceLang?: string;
      targetLang?: string;
      style?: TranslationStyle;
    }
  | {
      type: 'TRANSLATE_BATCH';
      items: BatchTranslateItem[];
      targetLang?: string;
      style?: TranslationStyle;
    }
  | {
      type: 'TEST_API_KEY';
      apiKey: string;
      model: string;
    }
  | {
      type: 'BENCHMARK_MODELS';
      apiKey: string;
    }
  | {
      type: 'GET_MODEL_HEALTH';
    }
  | {
      type: 'GET_SETTINGS';
    }
  | {
      type: 'SAVE_SETTINGS';
      settings: Partial<ExtensionSettings>;
    }
  | {
      type: 'OPEN_OPTIONS';
    };

export type TabRequest =
  | {
      type: 'CONTENT_TRANSLATE_SELECTION';
      text?: string;
    }
  | {
      type: 'CONTENT_TRANSLATE_INPUT';
    }
  | {
      type: 'CONTENT_TOGGLE_PAGE_TRANSLATE';
    }
  | {
      type: 'CONTENT_RESTORE_PAGE';
    }
  | {
      type: 'CONTENT_GET_PAGE_STATUS';
    };

export type ApiResponse<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string };

export function getLanguageByCode(code: string): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find((lang) => lang.code === code) ??
    SUPPORTED_LANGUAGES[0]
  );
}

export function getStyleById(id: TranslationStyle): StyleOption {
  return (
    TRANSLATION_STYLES.find((style) => style.id === id) ?? TRANSLATION_STYLES[0]
  );
}
