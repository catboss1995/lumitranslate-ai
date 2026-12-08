export type TranslationStyle =
  | 'natural'
  | 'accurate'
  | 'concise'
  | 'academic'
  | 'casual'
  | 'business'
  | 'technical';

export type TranslationEngine = 'hybrid' | 'gemini' | 'fast';

export type FastEngineId = 'bing' | 'google' | 'chrome-builtin' | 'deepl';

export type AIProviderId =
  | 'gemini'
  | 'groq'
  | 'cerebras'
  | 'openrouter'
  | 'github'
  | 'mistral'
  | 'ollama'
  | 'custom';

export type BilingualTheme =
  | 'accent'
  | 'dashed'
  | 'highlight'
  | 'subtle'
  | 'pure'
  | 'replace';

export type HoverTriggerKey = 'Alt' | 'Control' | 'Shift' | 'off';

export const AUTO_MODEL_ID = 'auto';

export interface LanguageOption {
  code: string;
  googleCode: string;
  bingCode: string;
  deeplCode: string;
  speechLang: string;
  shortLabel: string;
  label: string;
  nativeName: string;
  englishName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'zh-TW', googleCode: 'zh-TW', bingCode: 'zh-Hant', deeplCode: 'ZH-HANT', speechLang: 'zh-TW', shortLabel: '繁中', label: '繁體中文', nativeName: '繁體中文（台灣）', englishName: 'Traditional Chinese (Taiwan)' },
  { code: 'zh-CN', googleCode: 'zh-CN', bingCode: 'zh-Hans', deeplCode: 'ZH-HANS', speechLang: 'zh-CN', shortLabel: '簡中', label: '簡體中文', nativeName: '简体中文', englishName: 'Simplified Chinese' },
  { code: 'en', googleCode: 'en', bingCode: 'en', deeplCode: 'EN-US', speechLang: 'en-US', shortLabel: 'EN', label: 'English', nativeName: 'English', englishName: 'English' },
  { code: 'ja', googleCode: 'ja', bingCode: 'ja', deeplCode: 'JA', speechLang: 'ja-JP', shortLabel: '日語', label: '日本語', nativeName: '日本語', englishName: 'Japanese' },
  { code: 'ko', googleCode: 'ko', bingCode: 'ko', deeplCode: 'KO', speechLang: 'ko-KR', shortLabel: '韓語', label: '한국어', nativeName: '한국어', englishName: 'Korean' },
  { code: 'fr', googleCode: 'fr', bingCode: 'fr', deeplCode: 'FR', speechLang: 'fr-FR', shortLabel: '法語', label: 'Français', nativeName: 'Français', englishName: 'French' },
  { code: 'de', googleCode: 'de', bingCode: 'de', deeplCode: 'DE', speechLang: 'de-DE', shortLabel: '德語', label: 'Deutsch', nativeName: 'Deutsch', englishName: 'German' },
  { code: 'es', googleCode: 'es', bingCode: 'es', deeplCode: 'ES', speechLang: 'es-ES', shortLabel: '西語', label: 'Español', nativeName: 'Español', englishName: 'Spanish' },
  { code: 'pt', googleCode: 'pt', bingCode: 'pt', deeplCode: 'PT-BR', speechLang: 'pt-BR', shortLabel: '葡語', label: 'Português', nativeName: 'Português', englishName: 'Portuguese' },
  { code: 'it', googleCode: 'it', bingCode: 'it', deeplCode: 'IT', speechLang: 'it-IT', shortLabel: '義語', label: 'Italiano', nativeName: 'Italiano', englishName: 'Italian' },
  { code: 'vi', googleCode: 'vi', bingCode: 'vi', deeplCode: 'EN-US', speechLang: 'vi-VN', shortLabel: '越語', label: 'Tiếng Việt', nativeName: 'Tiếng Việt', englishName: 'Vietnamese' },
  { code: 'th', googleCode: 'th', bingCode: 'th', deeplCode: 'EN-US', speechLang: 'th-TH', shortLabel: '泰語', label: 'ไทย', nativeName: 'ภาษาไทย', englishName: 'Thai' },
  { code: 'id', googleCode: 'id', bingCode: 'id', deeplCode: 'ID', speechLang: 'id-ID', shortLabel: '印尼', label: 'Bahasa Indonesia', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian' },
];

export const QUICK_FOREIGN_LANG_CODES = ['en', 'ja', 'ko', 'zh-TW'];

export interface EngineOption {
  id: TranslationEngine;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
}

export const ENGINE_OPTIONS: EngineOption[] = [
  {
    id: 'hybrid',
    label: 'AI 混合超速（推薦）',
    shortLabel: 'AI 混合超速',
    badge: '最推薦・秒開',
    description: '整頁與字幕使用免費極速引擎毫秒秒開（懸停可一鍵 AI 精譯），劃詞、輸入框翻外語與詞彙解析用免費 AI 串流',
  },
  {
    id: 'gemini',
    label: '全 AI 串流模式',
    shortLabel: '全 AI 串流',
    badge: '最高語意品質',
    description: '整頁、劃詞與輸入框全由你選的 AI 供應商（Gemini / Groq / Cerebras / OpenRouter / Ollama）逐段串流翻譯',
  },
  {
    id: 'fast',
    label: '免費極速專用引擎',
    shortLabel: '免 Key 極速',
    badge: '免 Key・150ms',
    description: '使用 Microsoft Bing / Google / Chrome 本機離線 AI，毫秒級回應、零配額煩惱',
  },
];

export interface FastEngineOption {
  id: FastEngineId;
  label: string;
  shortLabel: string;
  badge: string;
  requiresKey: boolean;
  description: string;
}

export const FAST_ENGINE_OPTIONS: FastEngineOption[] = [
  {
    id: 'bing',
    label: 'Microsoft Edge / Bing 翻譯',
    shortLabel: 'Bing 免費',
    badge: '推薦・免 Key',
    requiresKey: false,
    description: '沉浸式翻譯主力引擎，免 API Key、原生批次請求、中英日韓流暢穩定（~180ms）',
  },
  {
    id: 'google',
    label: 'Google 免費極速翻譯',
    shortLabel: 'Google 免費',
    badge: '免 Key・150ms',
    requiresKey: false,
    description: '免 API Key、支援語系最廣、反應極快，適合各類冷門語系與影片字幕',
  },
  {
    id: 'chrome-builtin',
    label: 'Chrome 內建離線 AI',
    shortLabel: 'Chrome 離線',
    badge: '本機 0 延遲',
    requiresKey: false,
    description: '呼叫新版 Chrome 內建本機端 Translator 模型，完全離線免費無上限（不支援時自動改用 Bing）',
  },
  {
    id: 'deepl',
    label: 'DeepL API Free',
    shortLabel: 'DeepL 免費',
    badge: '50 萬字/月',
    requiresKey: true,
    description: '每月 50 萬字元免費額度，歐美語系與日文翻譯品質極佳（需填入免費 :fx Key）',
  },
];

export interface AIProviderPreset {
  id: AIProviderId;
  label: string;
  shortLabel: string;
  badge: string;
  baseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  requiresKey: boolean;
  keyGuideUrl: string;
  keyGuideLabel: string;
  description: string;
}

export const AI_PROVIDER_PRESETS: AIProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    badge: '免費・自動快穩',
    baseUrl: 'https://generativelanguage.googleapis.com',
    defaultModel: AUTO_MODEL_ID,
    suggestedModels: [
      AUTO_MODEL_ID,
      'gemini-3.1-flash-lite',
      'gemini-3.5-flash-lite',
      'gemini-4-hydrogen',
      'gemini-4-argon',
      'gemma-4-26b-a4b-it',
    ],
    requiresKey: true,
    keyGuideUrl: 'https://aistudio.google.com/apikey',
    keyGuideLabel: '前往 Google AI Studio 免費申請',
    description: 'Google 官方免費層級（免綁卡），內建自動快穩模型切換與低延遲推理優化',
  },
  {
    id: 'groq',
    label: 'Groq（超高速 LPU）',
    shortLabel: 'Groq',
    badge: '怪獸級極速',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    suggestedModels: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'qwen/qwen3-32b',
      'openai/gpt-oss-20b',
    ],
    requiresKey: true,
    keyGuideUrl: 'https://console.groq.com/keys',
    keyGuideLabel: '前往 Groq Console 免費申請',
    description: '專用 LPU 推論晶片（300–800 字/秒），免綁卡免費額度大方，幾乎無等待感',
  },
  {
    id: 'cerebras',
    label: 'Cerebras（極速晶片）',
    shortLabel: 'Cerebras',
    badge: '千字/秒超快',
    baseUrl: 'https://api.cerebras.ai/v1',
    defaultModel: 'llama-3.3-70b',
    suggestedModels: ['llama-3.3-70b', 'llama3.1-8b', 'qwen-3-32b'],
    requiresKey: true,
    keyGuideUrl: 'https://cloud.cerebras.ai/',
    keyGuideLabel: '前往 Cerebras 免費申請',
    description: '超低首字延遲與爆發式生成速度，免綁卡每日免費 Token 額度高',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter（免費模型池）',
    shortLabel: 'OpenRouter',
    badge: '多模型 :free',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    suggestedModels: [
      'openrouter/free',
      'meta-llama/llama-3.3-70b-instruct:free',
      'qwen/qwen3-235b-a22b:free',
      'google/gemma-3-27b-it:free',
    ],
    requiresKey: true,
    keyGuideUrl: 'https://openrouter.ai/keys',
    keyGuideLabel: '前往 OpenRouter 免費申請',
    description: '單一免費 Key 聚合多家開源模型（:free 尾碼免費，openrouter/free 自動挑選可用免費模型）',
  },
  {
    id: 'github',
    label: 'GitHub Models',
    shortLabel: 'GitHub',
    badge: 'GitHub 帳號免費',
    baseUrl: 'https://models.inference.ai.azure.com',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4.1-mini', 'Llama-3.3-70B-Instruct'],
    requiresKey: true,
    keyGuideUrl: 'https://github.com/settings/tokens',
    keyGuideLabel: '前往 GitHub 建立 PAT Token',
    description: '用你的 GitHub Personal Access Token（需 models:read 權限）直接免費呼叫 GPT-4o-mini 等模型',
  },
  {
    id: 'mistral',
    label: 'Mistral AI（歐語強項）',
    shortLabel: 'Mistral',
    badge: '歐美語系極佳',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    suggestedModels: ['mistral-small-latest', 'open-mistral-nemo', 'ministral-8b-latest'],
    requiresKey: true,
    keyGuideUrl: 'https://console.mistral.ai/api-keys/',
    keyGuideLabel: '前往 Mistral 免費申請',
    description: '免綁卡免費層級，對英／法／德／西／義等歐洲語言翻譯特別道地自然',
  },
  {
    id: 'ollama',
    label: 'Ollama 本機 AI（離線無限）',
    shortLabel: 'Ollama',
    badge: '離線・0 費用',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    suggestedModels: ['qwen2.5:7b', 'gemma3:4b', 'llama3.2:3b', 'qwen3:8b'],
    requiresKey: false,
    keyGuideUrl: 'https://ollama.com/',
    keyGuideLabel: '下載 Ollama 本機執行',
    description: '在自己電腦上運行開源模型，完全免費、零配額限制、100% 離線隱私（需設定 OLLAMA_ORIGINS=*）',
  },
  {
    id: 'custom',
    label: '自訂 OpenAI 相容 API',
    shortLabel: '自訂 API',
    badge: '彈性擴充',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini'],
    requiresKey: true,
    keyGuideUrl: '',
    keyGuideLabel: '',
    description: '支援任何 OpenAI 相容端點（LM Studio、SiliconFlow、NVIDIA NIM、DeepSeek、自架代理等）',
  },
];

export interface OpenAIProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export type ProviderConfigsMap = Record<
  Exclude<AIProviderId, 'gemini'>,
  OpenAIProviderConfig
>;

export const DEFAULT_PROVIDER_CONFIGS: ProviderConfigsMap = {
  groq: {
    apiKey: '',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
  },
  cerebras: {
    apiKey: '',
    baseUrl: 'https://api.cerebras.ai/v1',
    model: 'llama-3.3-70b',
  },
  openrouter: {
    apiKey: '',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openrouter/free',
  },
  github: {
    apiKey: '',
    baseUrl: 'https://models.inference.ai.azure.com',
    model: 'gpt-4o-mini',
  },
  mistral: {
    apiKey: '',
    baseUrl: 'https://api.mistral.ai/v1',
    model: 'mistral-small-latest',
  },
  ollama: {
    apiKey: '',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:7b',
  },
  custom: {
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
};

export interface BilingualThemeOption {
  id: BilingualTheme;
  label: string;
  description: string;
}

export const BILINGUAL_THEMES: BilingualThemeOption[] = [
  { id: 'accent', label: '左側強調線', description: '經典藍色豎線，原文與譯文層次分明' },
  { id: 'dashed', label: '極簡虛線', description: '輕柔虛線底邊，長文閱讀零壓迫' },
  { id: 'highlight', label: '柔和底色塊', description: '淡色卡片高對比，快速掃讀最醒目' },
  { id: 'subtle', label: '淡雅弱化', description: '柔和透明度，以原文為主、譯文輔助' },
  { id: 'pure', label: '純淨無框', description: '自然融入網頁原字體排版' },
  { id: 'replace', label: '純譯文模式', description: '隱藏原文、僅顯示譯文（一鍵切換回雙語）' },
];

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
    instruction: 'Translate naturally and idiomatically for a native speaker while preserving meaning.',
  },
  {
    id: 'accurate',
    label: '精準直譯',
    description: '忠於原文結構與專有名詞',
    instruction: 'Translate faithfully and accurately, preserving original structure and technical terms.',
  },
  {
    id: 'concise',
    label: '精簡俐落',
    description: '簡明扼要，去除冗詞贅字',
    instruction: 'Translate clearly and concisely without redundancy.',
  },
  {
    id: 'academic',
    label: '專業學術',
    description: '適合論文、技術文件與正式報告',
    instruction: 'Translate in a formal, scholarly, technically precise register.',
  },
  {
    id: 'casual',
    label: '輕鬆口語',
    description: '適合社群貼文、論壇與日常對話',
    instruction: 'Translate in a friendly, natural, everyday conversational tone.',
  },
  {
    id: 'business',
    label: '商務禮貌',
    description: '適合商務信件、客戶回覆與日文敬語',
    instruction: 'Translate into polite, polished, professional business language (use proper keigo if Japanese, formal courteous tone if English/Korean).',
  },
  {
    id: 'technical',
    label: '技術精準',
    description: '適合 GitHub Issue、PR 與開發文件',
    instruction: 'Translate concisely and precisely for software engineering, GitHub issues, and technical documentation, keeping code and technical terms accurate.',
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
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    badge: '超低延遲',
    description: '首字速度最快、吞吐最高，最適合即時串流、劃詞與輸入框翻譯',
    fastPool: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    badge: '極速主力',
    description: 'minimal 低延遲模式，速度與語意準確度兼具、免費額度充裕',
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
    description: '高效率 MoE 模型，可作為免費額度分流備援',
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
  engine: TranslationEngine;
  fastEngine: FastEngineId;
  deeplApiKey: string;
  aiProvider: AIProviderId;
  providerConfigs: ProviderConfigsMap;
  crossProviderFallback: boolean;
  model: string;
  autoFallback: boolean;
  targetLang: string;
  inputTargetLang: string;
  style: TranslationStyle;
  bilingualTheme: BilingualTheme;
  glossary: string;
  customPrompt: string;
  showSelectionButton: boolean;
  showInputButton: boolean;
  enableTripleSpace: boolean;
  showFloatingBall: boolean;
  hoverTriggerKey: HoverTriggerKey;
  enableSubtitleTranslate: boolean;
  bilingualHighlight: boolean;
  alwaysTranslateDomains: string[];
  neverTranslateDomains: string[];
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  apiKey: '',
  engine: 'hybrid',
  fastEngine: 'bing',
  deeplApiKey: '',
  aiProvider: 'gemini',
  providerConfigs: DEFAULT_PROVIDER_CONFIGS,
  crossProviderFallback: true,
  model: AUTO_MODEL_ID,
  autoFallback: true,
  targetLang: 'zh-TW',
  inputTargetLang: 'en',
  style: 'natural',
  bilingualTheme: 'accent',
  glossary: '',
  customPrompt: '',
  showSelectionButton: true,
  showInputButton: true,
  enableTripleSpace: true,
  showFloatingBall: true,
  hoverTriggerKey: 'Alt',
  enableSubtitleTranslate: true,
  bilingualHighlight: true,
  alwaysTranslateDomains: [],
  neverTranslateDomains: [],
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

export interface TranslationHistoryItem {
  id: string;
  source: string;
  translated: string;
  targetLang: string;
  usedModel: string;
  createdAt: number;
}

export interface VocabItem {
  id: string;
  word: string;
  translation: string;
  contextSentence: string;
  pageTitle: string;
  pageUrl: string;
  targetLang: string;
  createdAt: number;
}

export interface CompareEngineResult {
  engineLabel: string;
  ok: boolean;
  translated?: string;
  latencyMs: number;
  error?: string;
}

export type PageTranslateState = 'idle' | 'translating' | 'translated' | 'hidden';

export interface PageTranslateStatus {
  state: PageTranslateState;
  completed: number;
  total: number;
  theme: BilingualTheme;
}

export type RuntimeRequest =
  | {
      type: 'TRANSLATE_TEXT';
      text: string;
      sourceLang?: string;
      targetLang?: string;
      style?: TranslationStyle;
      forceEngine?: TranslationEngine;
      saveHistory?: boolean;
    }
  | {
      type: 'TRANSLATE_BATCH';
      items: BatchTranslateItem[];
      targetLang?: string;
      style?: TranslationStyle;
      forceEngine?: TranslationEngine;
    }
  | {
      type: 'TEST_API_KEY';
      apiKey: string;
      model: string;
    }
  | {
      type: 'TEST_OPENAI_PROVIDER';
      provider: Exclude<AIProviderId, 'gemini'>;
      config: OpenAIProviderConfig;
    }
  | {
      type: 'TEST_DEEPL';
      apiKey: string;
    }
  | {
      type: 'BENCHMARK_MODELS';
      apiKey: string;
    }
  | {
      type: 'GET_MODEL_HEALTH';
    }
  | {
      type: 'COMPARE_TRANSLATE';
      text: string;
      sourceLang?: string;
      targetLang?: string;
      style?: TranslationStyle;
    }
  | {
      type: 'GET_VOCAB';
    }
  | {
      type: 'ADD_VOCAB';
      item: Omit<VocabItem, 'id' | 'createdAt'>;
    }
  | {
      type: 'DELETE_VOCAB';
      id: string;
    }
  | {
      type: 'CLEAR_VOCAB';
    }
  | {
      type: 'GET_HISTORY';
    }
  | {
      type: 'CLEAR_HISTORY';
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
    }
  | {
      type: 'OPEN_READER';
    };

export type StreamPortRequest =
  | {
      type: 'STREAM_TRANSLATE_TEXT';
      text: string;
      sourceLang?: string;
      targetLang?: string;
      style?: TranslationStyle;
      forceEngine?: TranslationEngine;
      saveHistory?: boolean;
    }
  | {
      type: 'STREAM_EXPLAIN_TEXT';
      text: string;
      targetLang?: string;
    }
  | {
      type: 'STREAM_SUMMARIZE_PAGE';
      title: string;
      url: string;
      content: string;
      targetLang?: string;
    }
  | {
      type: 'STREAM_TRANSLATE_IMAGE';
      imageUrl: string;
      targetLang?: string;
    }
  | {
      type: 'STREAM_TRANSLATE_BATCH';
      items: BatchTranslateItem[];
      targetLang?: string;
      style?: TranslationStyle;
      forceEngine?: TranslationEngine;
    };

export type StreamPortEvent =
  | { event: 'delta'; text: string }
  | { event: 'item'; id: number; translated: string }
  | {
      event: 'done';
      text?: string;
      usedModel: string;
      latencyMs: number;
      cached?: boolean;
    }
  | { event: 'error'; error: string; code?: string };

export type TabRequest =
  | {
      type: 'CONTENT_TRANSLATE_SELECTION';
      text?: string;
    }
  | {
      type: 'CONTENT_TRANSLATE_INPUT';
    }
  | {
      type: 'CONTENT_TRANSLATE_IMAGE';
      imageUrl: string;
    }
  | {
      type: 'CONTENT_SUMMARIZE_PAGE';
    }
  | {
      type: 'CONTENT_TOGGLE_PAGE_TRANSLATE';
    }
  | {
      type: 'CONTENT_SET_THEME';
      theme: BilingualTheme;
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

export function getAIProviderPreset(id: AIProviderId): AIProviderPreset {
  return (
    AI_PROVIDER_PRESETS.find((p) => p.id === id) ?? AI_PROVIDER_PRESETS[0]
  );
}

export function getFastEngineOption(id: FastEngineId): FastEngineOption {
  return (
    FAST_ENGINE_OPTIONS.find((e) => e.id === id) ?? FAST_ENGINE_OPTIONS[0]
  );
}
