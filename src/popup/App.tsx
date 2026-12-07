import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Keyboard,
  Languages,
  Loader2,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { getActiveTab, sendRuntimeMessage, sendTabMessage } from '../shared/messaging';
import { getSettings, saveSettings } from '../shared/storage';
import {
  AUTO_MODEL_ID,
  DEFAULT_SETTINGS,
  getLanguageByCode,
  QUICK_FOREIGN_LANG_CODES,
  SUPPORTED_LANGUAGES,
  TRANSLATION_STYLES,
  type ExtensionSettings,
  type PageTranslateStatus,
  type TranslateTextResponseData,
  type TranslationStyle,
} from '../shared/types';

export function App(): React.ReactElement {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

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

  const [pageStatus, setPageStatus] = useState<PageTranslateStatus>({
    state: 'idle',
    completed: 0,
    total: 0,
  });
  const [pageNote, setPageNote] = useState('');
  const [pageBusy, setPageBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const loaded = await getSettings();
      setSettings(loaded);
      setInputTargetLang(loaded.inputTargetLang || 'en');
      setSettingsLoaded(true);

      const tab = await getActiveTab();
      if (tab?.id) {
        const res = await sendTabMessage<PageTranslateStatus>(tab.id, {
          type: 'CONTENT_GET_PAGE_STATUS',
        });
        if (res.ok) {
          setPageStatus(res.data);
        }
      }
    })();
  }, []);

  const updatePreference = async (partial: Partial<ExtensionSettings>) => {
    const next = await saveSettings(partial);
    setSettings(next);
  };

  const openOptions = () => {
    void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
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

  const runTranslation = async (
    textToTranslate: string,
    targetCode: string,
    sourceCode = sourceLang
  ) => {
    const text = textToTranslate.trim();
    if (!text) return;

    setTranslating(true);
    setTranslateError('');
    setCopied(false);

    const res = await sendRuntimeMessage<TranslateTextResponseData>({
      type: 'TRANSLATE_TEXT',
      text,
      sourceLang: sourceCode,
      targetLang: targetCode,
      style: settings.style,
    });

    setTranslating(false);
    if (res.ok) {
      setTranslatedText(res.data.translated);
      setTranslateMeta(
        res.data.cached
          ? `快取 · ${res.data.usedModel}`
          : `${res.data.usedModel} · ${res.data.latencyMs}ms`
      );
    } else {
      setTranslateError(res.error);
    }
  };

  const handleSelectInputTarget = (code: string) => {
    setInputTargetLang(code);
    void updatePreference({ inputTargetLang: code });
    if (sourceText.trim()) {
      void runTranslation(sourceText, code);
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
      setTranslatedText('');
      setTranslateMeta('');
      void runTranslation(nextInput, nextTarget, nextSource);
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

  const handleCopy = async () => {
    if (!translatedText) return;
    try {
      await navigator.clipboard.writeText(translatedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setTranslateError('複製失敗，請手動選取譯文複製。');
    }
  };

  const renderPageButtonLabel = () => {
    switch (pageStatus.state) {
      case 'translating':
        return (
          <>
            <Loader2 size={15} className="spin" />
            停止翻譯（{pageStatus.completed}/{pageStatus.total}）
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

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div className="popup-brand">
          <div className="popup-logo">文</div>
          <div>
            <h1 className="popup-title">LumiTranslate AI</h1>
            <div className="popup-model-tag">
              <Zap size={11} />
              {settings.model === AUTO_MODEL_ID
                ? '自動切換快穩模型'
                : settings.model}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          title="開啟設定頁"
          onClick={openOptions}
        >
          <Settings size={17} />
        </button>
      </header>

      {settingsLoaded && !settings.apiKey.trim() && (
        <div className="setup-banner">
          <div>
            <strong>尚未設定免費 Google API Key</strong>
            <span>前往設定填入 Google AI Studio 免費金鑰即可開始使用。</span>
          </div>
          <button
            type="button"
            className="setup-banner-btn"
            onClick={openOptions}
          >
            立即設定
          </button>
        </div>
      )}

      <section className="card">
        <div className="page-card-head">
          <span className="section-label">
            <Globe size={14} />
            目前網頁雙語翻譯
          </span>
          <span className="kbd-hint">Alt+T</span>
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
              <RotateCcw size={15} />
              還原
            </button>
          )}
        </div>

        <div className="tip-line">
          <Keyboard size={12} />
          <span>在任意網頁輸入框打字後按 Alt+Q 或點右下角按鈕，可直接翻成他國語言</span>
        </div>

        {pageNote && <div className="page-note error">{pageNote}</div>}
      </section>

      <section className="card">
        <div className="page-card-head">
          <span className="section-label">
            <Languages size={14} />
            輸入翻譯成他國語言
          </span>
          <select
            aria-label="翻譯風格"
            className="style-select-compact"
            value={settings.style}
            onChange={(e) =>
              void updatePreference({ style: e.target.value as TranslationStyle })
            }
          >
            {TRANSLATION_STYLES.map((style) => (
              <option key={style.id} value={style.id}>
                風格：{style.label}
              </option>
            ))}
          </select>
        </div>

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
                  className={`lang-chip ${inputTargetLang === code ? 'active' : ''}`}
                  onClick={() => handleSelectInputTarget(code)}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="textarea-wrap">
          <textarea
            className="textarea-input"
            placeholder={`輸入中文或任意文字，立即翻譯成 ${getLanguageByCode(inputTargetLang).label}...（Ctrl + Enter 送出）`}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void runTranslation(sourceText, inputTargetLang);
              }
            }}
          />
        </div>

        <div className="textarea-toolbar">
          <div className="toolbar-left">
            <button
              type="button"
              className="btn btn-sm"
              title="從剪貼簿貼上"
              onClick={() => void handlePaste()}
            >
              <ClipboardPaste size={13} />
              貼上
            </button>
            {sourceText && (
              <button
                type="button"
                className="btn btn-sm"
                title="清除內容"
                onClick={() => {
                  setSourceText('');
                  setTranslatedText('');
                  setTranslateMeta('');
                  setTranslateError('');
                }}
              >
                <Trash2 size={13} />
              </button>
            )}
            <span className="char-count">{sourceText.length} 字</span>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={translating || !sourceText.trim()}
            onClick={() => void runTranslation(sourceText, inputTargetLang)}
          >
            {translating ? (
              <>
                <Loader2 size={13} className="spin" />
                翻譯中...
              </>
            ) : (
              <>
                <Sparkles size={13} />
                翻成 {getLanguageByCode(inputTargetLang).shortLabel}
              </>
            )}
          </button>
        </div>

        {translateError && <div className="error-box">{translateError}</div>}

        {translatedText && (
          <div className="result-box">
            <div className="result-head">
              <div>
                <span>譯文（{getLanguageByCode(inputTargetLang).label}）</span>
                {translateMeta && (
                  <div className="result-meta">⚡ {translateMeta}</div>
                )}
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void handleCopy()}
              >
                {copied ? (
                  <>
                    <Check size={13} />
                    已複製
                  </>
                ) : (
                  <>
                    <Copy size={13} />
                    複製
                  </>
                )}
              </button>
            </div>
            <div className="result-content">{translatedText}</div>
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
