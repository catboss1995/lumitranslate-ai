import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Brain,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  EyeOff,
  Globe,
  History,
  Languages,
  Loader2,
  RotateCcw,
  Scale,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  getActiveTab,
  openTranslationStream,
  sendRuntimeMessage,
  sendTabMessage,
} from '../shared/messaging';
import {
  exportVocabToAnkiCsv,
  getSettings,
  normalizeDomain,
  saveSettings,
  toggleDomainRule,
} from '../shared/storage';
import {
  AI_PROVIDER_PRESETS,
  DEFAULT_SETTINGS,
  ENGINE_OPTIONS,
  FAST_ENGINE_OPTIONS,
  getAIProviderPreset,
  getFastEngineOption,
  getLanguageByCode,
  QUICK_FOREIGN_LANG_CODES,
  SUPPORTED_LANGUAGES,
  TRANSLATION_STYLES,
  type AIProviderId,
  type BilingualTheme,
  type CompareEngineResult,
  type ExtensionSettings,
  type FastEngineId,
  type PageTranslateStatus,
  type TranslationEngine,
  type TranslationHistoryItem,
  type TranslationStyle,
  type VocabItem,
} from '../shared/types';

const QUICK_THEMES: Array<{ id: BilingualTheme; label: string }> = [
  { id: 'accent', label: '強調線' },
  { id: 'dashed', label: '虛線' },
  { id: 'highlight', label: '底色塊' },
  { id: 'replace', label: '純譯文' },
];

export function App(): React.ReactElement {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const [activeTabView, setActiveTabView] = useState<
    'translate' | 'vocab' | 'history'
  >('translate');
  const [historyItems, setHistoryItems] = useState<TranslationHistoryItem[]>([]);
  const [vocabItems, setVocabItems] = useState<VocabItem[]>([]);
  const [compareResults, setCompareResults] = useState<CompareEngineResult[]>([]);
  const [comparing, setComparing] = useState(false);

  const [sourceLang, setSourceLang] = useState<string>('auto');
  const [inputTargetLang, setInputTargetLang] = useState<string>(
    DEFAULT_SETTINGS.inputTargetLang
  );
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [translateMeta, setTranslateMeta] = useState('');
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState('');
  const [copied, setCopied] = useState(false);

  const [activeHost, setActiveHost] = useState('');
  const [pageStatus, setPageStatus] = useState<PageTranslateStatus>({
    state: 'idle',
    completed: 0,
    total: 0,
    theme: 'accent',
  });
  const [pageNote, setPageNote] = useState('');
  const [pageBusy, setPageBusy] = useState(false);

  const abortStreamRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    void (async () => {
      const loaded = await getSettings();
      setSettings(loaded);
      setInputTargetLang(loaded.inputTargetLang || 'en');
      setSettingsLoaded(true);

      const tab = await getActiveTab();
      if (tab?.url) {
        setActiveHost(normalizeDomain(tab.url));
      }
      if (tab?.id) {
        const res = await sendTabMessage<PageTranslateStatus>(tab.id, {
          type: 'CONTENT_GET_PAGE_STATUS',
        });
        if (res.ok) {
          setPageStatus(res.data);
        }
      }
    })();

    return () => {
      abortStreamRef.current?.();
    };
  }, []);

  const loadHistory = async () => {
    const res = await sendRuntimeMessage<TranslationHistoryItem[]>({
      type: 'GET_HISTORY',
    });
    if (res.ok) {
      setHistoryItems(res.data);
    }
  };

  const loadVocab = async () => {
    const res = await sendRuntimeMessage<VocabItem[]>({ type: 'GET_VOCAB' });
    if (res.ok) setVocabItems(res.data);
  };

  const handleSummarizePage = async () => {
    setPageNote('');
    const tab = await getActiveTab();
    if (!tab?.id) {
      setPageNote('找不到目前分頁。');
      return;
    }
    const res = await sendTabMessage(tab.id, { type: 'CONTENT_SUMMARIZE_PAGE' });
    if (!res.ok) {
      setPageNote(res.error);
    } else {
      window.close();
    }
  };

  const handleCompare = async () => {
    const text = sourceText.trim();
    if (!text) return;
    setComparing(true);
    setTranslateError('');
    setCompareResults([]);
    const res = await sendRuntimeMessage<CompareEngineResult[]>({
      type: 'COMPARE_TRANSLATE',
      text,
      sourceLang,
      targetLang: inputTargetLang,
      style: settings.style,
    });
    setComparing(false);
    if (res.ok) {
      setCompareResults(res.data);
    } else {
      setTranslateError(res.error);
    }
  };

  const handleExportVocabCsv = () => {
    if (vocabItems.length === 0) return;
    const csv = exportVocabToAnkiCsv(vocabItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'LumiTranslate-Vocab-Anki.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const updatePreference = async (partial: Partial<ExtensionSettings>) => {
    const next = await saveSettings(partial);
    setSettings(next);
  };

  const openOptions = () => {
    void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
  };

  const openReader = () => {
    void sendRuntimeMessage({ type: 'OPEN_READER' });
  };

  const handleTogglePageTranslate = async () => {
    setPageNote('');
    setPageBusy(true);
    try {
      const tab = await getActiveTab();
      if (!tab?.id) {
        setPageNote('找不到目前使用中的分頁。');
        return;
      }
      const res = await sendTabMessage<PageTranslateStatus>(tab.id, {
        type: 'CONTENT_TOGGLE_PAGE_TRANSLATE',
      });
      if (res.ok) {
        setPageStatus(res.data);
      } else {
        setPageNote(res.error);
      }
    } finally {
      setPageBusy(false);
    }
  };

  const handleSetTheme = async (theme: BilingualTheme) => {
    await updatePreference({ bilingualTheme: theme });
    const tab = await getActiveTab();
    if (tab?.id) {
      const res = await sendTabMessage<PageTranslateStatus>(tab.id, {
        type: 'CONTENT_SET_THEME',
        theme,
      });
      if (res.ok) setPageStatus(res.data);
    }
  };

  const handleRestorePage = async () => {
    setPageNote('');
    const tab = await getActiveTab();
    if (!tab?.id) return;
    const res = await sendTabMessage<PageTranslateStatus>(tab.id, {
      type: 'CONTENT_RESTORE_PAGE',
    });
    if (res.ok) {
      setPageStatus(res.data);
    } else {
      setPageNote(res.error);
    }
  };

  const handleToggleDomain = async (rule: 'always' | 'never') => {
    if (!activeHost) return;
    const next = await toggleDomainRule(activeHost, rule);
    setSettings(next);
  };

  const runTranslation = (
    textToTranslate: string,
    targetCode: string,
    sourceCode = sourceLang
  ) => {
    const text = textToTranslate.trim();
    if (!text) return;

    abortStreamRef.current?.();
    setTranslating(true);
    setTranslateError('');
    setTranslatedText('');
    setTranslateMeta('');
    setCopied(false);

    abortStreamRef.current = openTranslationStream(
      {
        type: 'STREAM_TRANSLATE_TEXT',
        text,
        sourceLang: sourceCode,
        targetLang: targetCode,
        style: settings.style,
      },
      {
        onDelta: (_chunk, accumulated) => {
          setTranslatedText(accumulated);
        },
        onDone: (meta) => {
          abortStreamRef.current = null;
          setTranslating(false);
          if (meta.text) setTranslatedText(meta.text);
          setTranslateMeta(
            meta.cached
              ? `快取 · ${meta.usedModel}`
              : `${meta.usedModel} · ${meta.latencyMs}ms`
          );
        },
        onError: (err) => {
          abortStreamRef.current = null;
          setTranslating(false);
          setTranslateError(err);
        },
      }
    );
  };

  const handleSelectInputTarget = (code: string) => {
    setInputTargetLang(code);
    void updatePreference({ inputTargetLang: code });
    if (sourceText.trim()) {
      runTranslation(sourceText, code);
    }
  };

  const handleSwapDirection = () => {
    const prevTarget = inputTargetLang;
    const nextTarget =
      sourceLang !== 'auto'
        ? sourceLang
        : prevTarget === 'zh-TW'
          ? 'en'
          : 'zh-TW';
    const nextSource = prevTarget;

    setSourceLang(nextSource);
    setInputTargetLang(nextTarget);
    void updatePreference({ inputTargetLang: nextTarget });

    if (translatedText.trim()) {
      const nextInput = translatedText;
      setSourceText(nextInput);
      runTranslation(nextInput, nextTarget, nextSource);
    }
  };

  const speak = (text: string, langCode?: string) => {
    if (!text.trim() || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      if (langCode) u.lang = getLanguageByCode(langCode).speechLang;
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setSourceText(text);
        setTranslateError('');
      }
    } catch {
      setTranslateError('無法讀取剪貼簿，請直接於輸入框按 Ctrl+V 貼上。');
    }
  };

  const handleCopy = async (text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setTranslateError('複製失敗，請手動選取譯文複製。');
    }
  };

  const isAlwaysSite = Boolean(
    activeHost && settings.alwaysTranslateDomains.includes(activeHost)
  );
  const isNeverSite = Boolean(
    activeHost && settings.neverTranslateDomains.includes(activeHost)
  );

  const renderPageButtonLabel = () => {
    switch (pageStatus.state) {
      case 'translating':
        return (
          <>
            <Loader2 size={15} className="spin" />
            暫停翻譯（{pageStatus.completed}/{pageStatus.total}）
          </>
        );
      case 'translated':
        return (
          <>
            <EyeOff size={15} />
            隱藏雙語譯文
          </>
        );
      case 'hidden':
        return (
          <>
            <Eye size={15} />
            顯示雙語譯文
          </>
        );
      default:
        return (
          <>
            <Globe size={15} />
            整頁雙語對照（→ {getLanguageByCode(settings.targetLang).shortLabel}）
          </>
        );
    }
  };

  const hasAnyAIKey =
    Boolean(settings.apiKey.trim()) ||
    settings.aiProvider === 'ollama' ||
    Object.values(settings.providerConfigs).some((c) => Boolean(c.apiKey.trim()));

  const subtitleLabel =
    settings.engine === 'fast'
      ? `${getFastEngineOption(settings.fastEngine).shortLabel}`
      : settings.engine === 'hybrid'
        ? `${getFastEngineOption(settings.fastEngine).shortLabel} ＋ ${getAIProviderPreset(settings.aiProvider).shortLabel}`
        : `${getAIProviderPreset(settings.aiProvider).shortLabel} 串流`;

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div className="popup-brand">
          <div className="popup-logo">文</div>
          <div>
            <h1 className="popup-title">LumiTranslate AI</h1>
            <div className="popup-model-tag">
              <Zap size={11} />
              {subtitleLabel}
            </div>
          </div>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="icon-btn"
            title="開啟雙語文件／SRT 字幕閱讀器"
            onClick={openReader}
          >
            <BookOpen size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="開啟設定頁"
            onClick={openOptions}
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      {/* 3-Mode Speed / Engine Switcher */}
      <div className="engine-bar" role="group" aria-label="翻譯引擎">
        {ENGINE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`engine-pill ${settings.engine === opt.id ? 'active' : ''}`}
            title={opt.description}
            onClick={() =>
              void updatePreference({ engine: opt.id as TranslationEngine })
            }
          >
            {opt.shortLabel}
          </button>
        ))}
      </div>

      {/* Quick Fast Engine + Free AI Provider Selectors */}
      <div className="provider-quick-row">
        <select
          aria-label="極速引擎"
          className="provider-quick-select"
          value={settings.fastEngine}
          onChange={(e) =>
            void updatePreference({ fastEngine: e.target.value as FastEngineId })
          }
          title="整頁與字幕使用的免費極速引擎"
        >
          {FAST_ENGINE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              極速：{opt.shortLabel}
            </option>
          ))}
        </select>

        <select
          aria-label="AI 供應商"
          className="provider-quick-select"
          value={settings.aiProvider}
          onChange={(e) =>
            void updatePreference({ aiProvider: e.target.value as AIProviderId })
          }
          title="劃詞、輸入框、AI 精譯與詞彙解析使用的免費 AI 供應商"
        >
          {AI_PROVIDER_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              AI：{p.shortLabel}
            </option>
          ))}
        </select>
      </div>

      {settingsLoaded && !hasAnyAIKey && settings.engine === 'gemini' && (
        <div className="setup-banner">
          <div>
            <strong>全 AI 模式需先填任一免費 AI Key</strong>
            <span>支援 Gemini / Groq / Cerebras / OpenRouter / Ollama，或切換「免 Key 極速」。</span>
          </div>
          <button
            type="button"
            className="setup-banner-btn"
            onClick={openOptions}
          >
            設定
          </button>
        </div>
      )}

      {/* Full-Page Bilingual Card */}
      <section className="card">
        <div className="page-card-head">
          <span className="section-label">
            <Globe size={14} />
            目前網頁沉浸式翻譯
          </span>
          <span className="kbd-hint">Alt+T · 懸停 Alt</span>
        </div>

        <div className="page-actions">
          <button
            type="button"
            className="btn btn-primary btn-flex"
            disabled={pageBusy}
            onClick={() => void handleTogglePageTranslate()}
          >
            {renderPageButtonLabel()}
          </button>

          {pageStatus.state !== 'idle' && (
            <button
              type="button"
              className="btn"
              title="還原原文並清除譯文"
              onClick={() => void handleRestorePage()}
            >
              <RotateCcw size={14} />
              還原
            </button>
          )}

          <button
            type="button"
            className="btn"
            title="AI 3 秒提煉目前網頁重點摘要與關鍵術語"
            onClick={() => void handleSummarizePage()}
          >
            <Brain size={14} />
            摘要
          </button>
        </div>

        <div className="theme-strip">
          {QUICK_THEMES.map((th) => (
            <button
              key={th.id}
              type="button"
              className={`theme-mini ${
                settings.bilingualTheme === th.id ? 'active' : ''
              }`}
              onClick={() => void handleSetTheme(th.id)}
            >
              {th.label}
            </button>
          ))}
        </div>

        {activeHost && (
          <div className="site-rule-row">
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              網站：{activeHost}
            </span>
            <div className="site-rule-actions">
              <button
                type="button"
                className={`mini-link-btn ${isAlwaysSite ? 'active' : ''}`}
                onClick={() => void handleToggleDomain('always')}
              >
                {isAlwaysSite ? '✓ 自動翻譯' : '自動翻譯此站'}
              </button>
              <button
                type="button"
                className={`mini-link-btn ${isNeverSite ? 'active' : ''}`}
                onClick={() => void handleToggleDomain('never')}
              >
                {isNeverSite ? '✓ 已排除' : '永不翻譯'}
              </button>
            </div>
          </div>
        )}

        {pageNote && <div className="page-note">{pageNote}</div>}
      </section>

      {/* Input Translate / Vocab / History Tabs */}
      <section className="card">
        <div className="popup-tabs">
          <button
            type="button"
            className={`popup-tab ${activeTabView === 'translate' ? 'active' : ''}`}
            onClick={() => setActiveTabView('translate')}
          >
            <Languages size={13} />
            輸入翻外語
          </button>
          <button
            type="button"
            className={`popup-tab ${activeTabView === 'vocab' ? 'active' : ''}`}
            onClick={() => {
              setActiveTabView('vocab');
              void loadVocab();
            }}
          >
            <Star size={13} />
            生字本
          </button>
          <button
            type="button"
            className={`popup-tab ${activeTabView === 'history' ? 'active' : ''}`}
            onClick={() => {
              setActiveTabView('history');
              void loadHistory();
            }}
          >
            <History size={13} />
            紀錄
          </button>
        </div>

        {activeTabView === 'translate' ? (
          <>
            <div className="lang-direction-row">
              <select
                aria-label="來源語言"
                className="select-input"
                value={sourceLang}
                onChange={(e) => setSourceLang(e.target.value)}
              >
                <option value="auto">自動偵測來源</option>
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="swap-btn"
                title="互換語言與譯文"
                onClick={handleSwapDirection}
              >
                <ArrowLeftRight size={14} />
              </button>

              <select
                aria-label="目標語言"
                className="select-input"
                value={inputTargetLang}
                onChange={(e) => handleSelectInputTarget(e.target.value)}
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    翻成：{lang.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="quick-chips-row">
              <div className="quick-chips">
                {QUICK_FOREIGN_LANG_CODES.map((code) => {
                  const lang = getLanguageByCode(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      className={`lang-chip ${
                        inputTargetLang === code ? 'active' : ''
                      }`}
                      onClick={() => handleSelectInputTarget(code)}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>

              <select
                aria-label="翻譯風格"
                className="style-select-compact"
                value={settings.style}
                onChange={(e) =>
                  void updatePreference({
                    style: e.target.value as TranslationStyle,
                  })
                }
              >
                {TRANSLATION_STYLES.map((style) => (
                  <option key={style.id} value={style.id}>
                    {style.label}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              className="textarea-input"
              placeholder={`輸入中文或任意文字翻成 ${getLanguageByCode(inputTargetLang).label}…（Ctrl+Enter 串流翻譯；網頁輸入框連按 3 次空白鍵可即時替換）`}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  runTranslation(sourceText, inputTargetLang);
                }
              }}
            />

            <div className="textarea-toolbar">
              <div className="toolbar-left">
                <button
                  type="button"
                  className="btn btn-sm"
                  title="從剪貼簿貼上"
                  onClick={() => void handlePaste()}
                >
                  <ClipboardPaste size={12} />
                  貼上
                </button>
                {sourceText && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    title="清除"
                    onClick={() => {
                      abortStreamRef.current?.();
                      setSourceText('');
                      setTranslatedText('');
                      setTranslateMeta('');
                      setTranslateError('');
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
                <span className="char-count">{sourceText.length} 字</span>
              </div>

              <div style={{ display: 'flex', gap: 5 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  title="同時用 Bing / Google / AI 多引擎並排比較譯文"
                  disabled={comparing || !sourceText.trim()}
                  onClick={() => void handleCompare()}
                >
                  {comparing ? (
                    <Loader2 size={12} className="spin" />
                  ) : (
                    <Scale size={12} />
                  )}
                  對比
                </button>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={translating || !sourceText.trim()}
                  onClick={() => {
                    setCompareResults([]);
                    runTranslation(sourceText, inputTargetLang);
                  }}
                >
                  {translating ? (
                    <>
                      <Loader2 size={12} className="spin" />
                      串流中...
                    </>
                  ) : (
                    <>
                      <Sparkles size={12} />
                      翻成 {getLanguageByCode(inputTargetLang).shortLabel}
                    </>
                  )}
                </button>
              </div>
            </div>

            {translateError && <div className="error-box">{translateError}</div>}

            {compareResults.length > 0 && (
              <div className="compare-stack">
                {compareResults.map((item) => (
                  <div key={item.engineLabel} className="compare-row">
                    <div className="compare-row-head">
                      <span>
                        {item.engineLabel} · {item.latencyMs}ms
                      </span>
                      {item.ok && item.translated && (
                        <button
                          type="button"
                          className="mini-link-btn"
                          onClick={() => void handleCopy(item.translated || '')}
                        >
                          複製
                        </button>
                      )}
                    </div>
                    <div className="compare-row-body">
                      {item.ok ? item.translated : item.error}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {translatedText && (
              <div className="result-box">
                <div className="result-head">
                  <div>
                    <span>譯文（{getLanguageByCode(inputTargetLang).label}）</span>
                    {translateMeta && (
                      <div className="result-meta">⚡ {translateMeta}</div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      title="朗讀譯文"
                      onClick={() => speak(translatedText, inputTargetLang)}
                    >
                      <Volume2 size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void handleCopy(translatedText)}
                    >
                      {copied ? (
                        <>
                          <Check size={12} />
                          已複製
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          複製
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <div className="result-content">{translatedText}</div>
              </div>
            )}
          </>
        ) : activeTabView === 'vocab' ? (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
                fontSize: 12,
                color: 'var(--text-muted)',
              }}
            >
              <span>已收藏 {vocabItems.length} 個生字／片語</span>
              <div style={{ display: 'flex', gap: 5 }}>
                {vocabItems.length > 0 && (
                  <button
                    type="button"
                    className="mini-link-btn active"
                    onClick={handleExportVocabCsv}
                  >
                    <Download size={11} style={{ marginRight: 3, verticalAlign: -1 }} />
                    匯出 Anki CSV
                  </button>
                )}
                <button
                  type="button"
                  className="mini-link-btn"
                  onClick={openReader}
                >
                  大畫面複習
                </button>
              </div>
            </div>

            {vocabItems.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '22px 8px',
                  color: 'var(--text-muted)',
                  fontSize: 12.5,
                }}
              >
                在網頁反白單字並點「☆ 收藏生字」，就會記住原句與網址出處！
              </div>
            ) : (
              <div className="history-list">
                {vocabItems.map((item) => (
                  <div key={item.id} className="history-item">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 6,
                        marginBottom: 3,
                      }}
                    >
                      <strong style={{ fontSize: 13 }}>{item.word}</strong>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="mini-link-btn"
                          title="朗讀"
                          onClick={() => speak(item.word)}
                        >
                          🔊
                        </button>
                        <button
                          type="button"
                          className="mini-link-btn"
                          title="刪除"
                          onClick={async () => {
                            const res = await sendRuntimeMessage<VocabItem[]>({
                              type: 'DELETE_VOCAB',
                              id: item.id,
                            });
                            if (res.ok) setVocabItems(res.data);
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    <div className="history-dst">{item.translation}</div>
                    {item.contextSentence &&
                      item.contextSentence !== item.word && (
                        <div className="history-src" style={{ marginTop: 4 }}>
                          原句：{item.contextSentence}
                        </div>
                      )}
                    {item.pageUrl && (
                      <div className="history-foot">
                        <a
                          href={item.pageUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            maxWidth: 260,
                          }}
                        >
                          出處：{item.pageTitle || item.pageUrl}
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
                fontSize: 12,
                color: 'var(--text-muted)',
              }}
            >
              <span>最近 {historyItems.length} 筆本機紀錄</span>
              {historyItems.length > 0 && (
                <button
                  type="button"
                  className="mini-link-btn"
                  onClick={async () => {
                    await sendRuntimeMessage({ type: 'CLEAR_HISTORY' });
                    setHistoryItems([]);
                  }}
                >
                  清空全部
                </button>
              )}
            </div>

            {historyItems.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '24px 8px',
                  color: 'var(--text-muted)',
                  fontSize: 12.5,
                }}
              >
                尚無翻譯紀錄
              </div>
            ) : (
              <div className="history-list">
                {historyItems.map((item) => (
                  <div key={item.id} className="history-item">
                    <div className="history-src">{item.source}</div>
                    <div className="history-dst">{item.translated}</div>
                    <div className="history-foot">
                      <span>
                        → {getLanguageByCode(item.targetLang).shortLabel} ·{' '}
                        {item.usedModel}
                      </span>
                      <button
                        type="button"
                        className="mini-link-btn"
                        onClick={() => void handleCopy(item.translated)}
                      >
                        複製
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <footer className="popup-footer">
        <span>© 2026 LIEN HSI CHEN</span>
        <a href="mailto:catboss.tw@gmail.com">catboss.tw@gmail.com</a>
      </footer>
    </div>
  );
}
