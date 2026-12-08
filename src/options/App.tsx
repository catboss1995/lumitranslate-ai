import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  Globe,
  KeyRound,
  Languages,
  Loader2,
  Palette,
  Plus,
  Rocket,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { isChromeBuiltinSupported } from '../shared/chromeBuiltinTranslator';
import { sendRuntimeMessage } from '../shared/messaging';
import { getSettings, normalizeDomain, saveSettings } from '../shared/storage';
import {
  AI_PROVIDER_PRESETS,
  AUTO_MODEL_ID,
  BILINGUAL_THEMES,
  DEFAULT_SETTINGS,
  ENGINE_OPTIONS,
  FAST_ENGINE_OPTIONS,
  getAIProviderPreset,
  MODEL_OPTIONS,
  SUPPORTED_LANGUAGES,
  TRANSLATION_STYLES,
  type AIProviderId,
  type BilingualTheme,
  type ExtensionSettings,
  type FastEngineId,
  type HoverTriggerKey,
  type ModelHealthSnapshot,
  type ModelProbeResult,
  type OpenAIProviderConfig,
  type TranslationEngine,
  type TranslationStyle,
} from '../shared/types';

export function App(): React.ReactElement {
  const [form, setForm] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [showKey, setShowKey] = useState(false);
  const [showDeeplKey, setShowDeeplKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<
    | { ok: true; message: string }
    | { ok: false; message: string }
    | null
  >(null);

  const [testingDeepl, setTestingDeepl] = useState(false);
  const [deeplTestResult, setDeeplTestResult] = useState<
    | { ok: true; message: string }
    | { ok: false; message: string }
    | null
  >(null);

  const [benchmarking, setBenchmarking] = useState(false);
  const [probeMap, setProbeMap] = useState<Record<string, ModelProbeResult>>({});
  const [benchmarkSummary, setBenchmarkSummary] = useState<string>('');

  const [newAlwaysDomain, setNewAlwaysDomain] = useState('');
  const [newNeverDomain, setNewNeverDomain] = useState('');
  const [backupNotice, setBackupNotice] = useState('');

  const handleExportSettings = (includeKeys: boolean) => {
    const cloned: ExtensionSettings = JSON.parse(JSON.stringify(form));
    if (!includeKeys) {
      cloned.apiKey = '';
      cloned.deeplApiKey = '';
      for (const k of Object.keys(cloned.providerConfigs) as Array<
        keyof typeof cloned.providerConfigs
      >) {
        cloned.providerConfigs[k].apiKey = '';
      }
    }
    const blob = new Blob([JSON.stringify(cloned, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = includeKeys
      ? 'LumiTranslate-settings-full.json'
      : 'LumiTranslate-settings-safe.json';
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice(
      includeKeys
        ? '已匯出完整備份檔（含金鑰，請妥善保管）。'
        : '已匯出安全設定檔（已自動清空所有 API Key，可安心分享）。'
    );
  };

  const handleImportSettings = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<ExtensionSettings>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('JSON 格式無效');
      }
      // Preserve existing API keys if imported file has blank keys
      const merged: Partial<ExtensionSettings> = {
        ...parsed,
        apiKey: parsed.apiKey || form.apiKey,
        deeplApiKey: parsed.deeplApiKey || form.deeplApiKey,
      };
      const updated = await saveSettings(merged);
      setForm(updated);
      setBackupNotice('設定已匯入並立即生效！');
    } catch (err) {
      setBackupNotice(
        `匯入失敗：${err instanceof Error ? err.message : '檔案格式不正確'}`
      );
    }
  };

  const chromeBuiltinAvailable = isChromeBuiltinSupported();

  useEffect(() => {
    void (async () => {
      const loaded = await getSettings();
      setForm(loaded);

      const healthRes = await sendRuntimeMessage<ModelHealthSnapshot[]>({
        type: 'GET_MODEL_HEALTH',
      });
      if (healthRes.ok) {
        const nextMap: Record<string, ModelProbeResult> = {};
        for (const item of healthRes.data) {
          if (item.avgLatencyMs !== null) {
            nextMap[item.model] = {
              model: item.model,
              ok: item.status === 'ready',
              latencyMs: item.avgLatencyMs,
              error: item.lastError,
            };
          }
        }
        setProbeMap(nextMap);
      }
    })();
  }, []);

  const activeProviderPreset = getAIProviderPreset(form.aiProvider);
  const autoOption = MODEL_OPTIONS.find((m) => m.id === AUTO_MODEL_ID)!;
  const concreteModels = MODEL_OPTIONS.filter((m) => m.id !== AUTO_MODEL_ID);
  const isPresetGeminiModel = MODEL_OPTIONS.some((m) => m.id === form.model);

  const isProviderReady = (id: AIProviderId): boolean => {
    if (id === 'gemini') return Boolean(form.apiKey.trim());
    if (id === 'ollama') return true;
    return Boolean(form.providerConfigs[id]?.apiKey?.trim());
  };

  const updateOpenAIConfig = (
    provider: Exclude<AIProviderId, 'gemini'>,
    patch: Partial<OpenAIProviderConfig>
  ) => {
    setForm((prev) => ({
      ...prev,
      providerConfigs: {
        ...prev.providerConfigs,
        [provider]: {
          ...prev.providerConfigs[provider],
          ...patch,
        },
      },
    }));
    setTestResult(null);
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      const cleaned: ExtensionSettings = {
        ...form,
        apiKey: form.apiKey.trim(),
        deeplApiKey: form.deeplApiKey.trim(),
        model: form.model.trim() || AUTO_MODEL_ID,
      };
      await saveSettings(cleaned);
      setForm(cleaned);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2600);
    } finally {
      setSaving(false);
    }
  };

  const handleTestActiveAI = async () => {
    setTesting(true);
    setTestResult(null);

    if (form.aiProvider === 'gemini') {
      const res = await sendRuntimeMessage<{
        latencyMs: number;
        sample: string;
        usedModel: string;
      }>({
        type: 'TEST_API_KEY',
        apiKey: form.apiKey.trim(),
        model: form.model.trim() || AUTO_MODEL_ID,
      });
      setTesting(false);
      if (res.ok) {
        setTestResult({
          ok: true,
          message: `連線成功！回應模型：${res.data.usedModel}（延遲 ${res.data.latencyMs} ms，測試譯文：「${res.data.sample}」）`,
        });
      } else {
        setTestResult({ ok: false, message: res.error });
      }
      return;
    }

    const res = await sendRuntimeMessage<{
      latencyMs: number;
      sample: string;
      usedModel: string;
    }>({
      type: 'TEST_OPENAI_PROVIDER',
      provider: form.aiProvider,
      config: form.providerConfigs[form.aiProvider],
    });
    setTesting(false);
    if (res.ok) {
      setTestResult({
        ok: true,
        message: `連線成功！回應模型：${res.data.usedModel}（延遲 ${res.data.latencyMs} ms，測試譯文：「${res.data.sample}」）`,
      });
    } else {
      setTestResult({ ok: false, message: res.error });
    }
  };

  const handleTestDeepL = async () => {
    setTestingDeepl(true);
    setDeeplTestResult(null);
    const res = await sendRuntimeMessage<{ latencyMs: number; sample: string }>({
      type: 'TEST_DEEPL',
      apiKey: form.deeplApiKey.trim(),
    });
    setTestingDeepl(false);
    if (res.ok) {
      setDeeplTestResult({
        ok: true,
        message: `DeepL 連線成功！延遲 ${res.data.latencyMs} ms（測試譯文：「${res.data.sample}」）`,
      });
    } else {
      setDeeplTestResult({ ok: false, message: res.error });
    }
  };

  const handleBenchmarkGemini = async () => {
    if (!form.apiKey.trim()) {
      setBenchmarkSummary('請先填入 Google Gemini API Key 再進行測速。');
      return;
    }
    setBenchmarking(true);
    setBenchmarkSummary('');
    const res = await sendRuntimeMessage<ModelProbeResult[]>({
      type: 'BENCHMARK_MODELS',
      apiKey: form.apiKey.trim(),
    });
    setBenchmarking(false);

    if (!res.ok) {
      setBenchmarkSummary(res.error);
      return;
    }

    const nextMap: Record<string, ModelProbeResult> = {};
    for (const item of res.data) {
      nextMap[item.model] = item;
    }
    setProbeMap(nextMap);

    const fastest = res.data.find((r) => r.ok);
    if (fastest) {
      setBenchmarkSummary(
        `測速完成！目前最快穩定模型為 ${fastest.model}（${fastest.latencyMs} ms），自動模式已優先採用。`
      );
    } else {
      setBenchmarkSummary('目前所有模型皆無法連線，請確認 API Key 或網路狀態。');
    }
  };

  const addDomain = (listType: 'always' | 'never') => {
    const raw = listType === 'always' ? newAlwaysDomain : newNeverDomain;
    const clean = normalizeDomain(raw);
    if (!clean) return;

    if (listType === 'always') {
      setForm((prev) => ({
        ...prev,
        alwaysTranslateDomains: Array.from(
          new Set([...prev.alwaysTranslateDomains, clean])
        ),
        neverTranslateDomains: prev.neverTranslateDomains.filter((d) => d !== clean),
      }));
      setNewAlwaysDomain('');
    } else {
      setForm((prev) => ({
        ...prev,
        neverTranslateDomains: Array.from(
          new Set([...prev.neverTranslateDomains, clean])
        ),
        alwaysTranslateDomains: prev.alwaysTranslateDomains.filter((d) => d !== clean),
      }));
      setNewNeverDomain('');
    }
  };

  const openAIConfig =
    form.aiProvider !== 'gemini' ? form.providerConfigs[form.aiProvider] : null;

  return (
    <form className="options-page" onSubmit={(e) => void handleSave(e)}>
      <header className="options-hero">
        <div className="hero-brand">
          <div className="hero-logo">文</div>
          <div>
            <h1 className="hero-title">LumiTranslate AI v3.0 設定</h1>
            <p className="hero-subtitle">
              多免費引擎樞紐：Bing / Google / Chrome 離線 AI / DeepL + Gemini / Groq / Cerebras / OpenRouter / GitHub / Mistral / Ollama
            </p>
          </div>
        </div>
        <button
          type="button"
          className="btn-lg compact"
          onClick={() => void sendRuntimeMessage({ type: 'OPEN_READER' })}
        >
          <BookOpen size={15} />
          雙語文件閱讀器
        </button>
      </header>

      <div className="options-stack">
        {/* 1. Translation Mode */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <Zap size={18} />
            1. 運作模式
          </h2>
          <p className="opt-card-desc">
            預設「AI 混合超速」讓你同時享受 150ms 整頁秒開 ＋ 免費 AI 串流精譯與詞彙解析。
          </p>

          <div className="model-grid">
            {ENGINE_OPTIONS.map((eng) => (
              <button
                key={eng.id}
                type="button"
                className={`model-card ${form.engine === eng.id ? 'active' : ''}`}
                onClick={() =>
                  setForm({ ...form, engine: eng.id as TranslationEngine })
                }
              >
                <div className="model-card-top">
                  <span className="model-name">{eng.label}</span>
                  <span className="model-badge">{eng.badge}</span>
                </div>
                <div className="model-desc" style={{ marginTop: 4 }}>
                  {eng.description}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 2. Fast Free Engines (Bing / Google / Chrome Built-in / DeepL) */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <Rocket size={18} />
            2. 免費極速引擎（整頁雙語 ＆ 影片字幕專用）
          </h2>
          <p className="opt-card-desc">
            免 Key 即可直接使用的毫秒級翻譯引擎，並內建自動備援（Bing ⇄ Google 互相兜底）。
          </p>

          <div className="model-grid">
            {FAST_ENGINE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`model-card ${form.fastEngine === opt.id ? 'active' : ''}`}
                onClick={() =>
                  setForm({ ...form, fastEngine: opt.id as FastEngineId })
                }
              >
                <div className="model-card-top">
                  <span className="model-name">{opt.label}</span>
                  <span className="model-badge">{opt.badge}</span>
                </div>
                <div className="model-desc">{opt.description}</div>
                {opt.id === 'chrome-builtin' && (
                  <div
                    className={`probe-pill ${
                      chromeBuiltinAvailable ? 'ok' : 'fail'
                    }`}
                  >
                    {chromeBuiltinAvailable
                      ? '✓ 此瀏覽器支援離線 AI'
                      : '此瀏覽器未啟用（將自動改用 Bing）'}
                  </div>
                )}
              </button>
            ))}
          </div>

          {form.fastEngine === 'deepl' && (
            <div className="provider-panel" style={{ marginTop: 12 }}>
              <div className="guide-box-title">
                <span>DeepL API Free 金鑰（每月 50 萬字元免費）</span>
                <a
                  href="https://www.deepl.com/pro-api"
                  target="_blank"
                  rel="noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  前往申請 DeepL Free
                  <ExternalLink size={13} />
                </a>
              </div>
              <div className="key-row">
                <div className="key-input-wrap">
                  <input
                    type={showDeeplKey ? 'text' : 'password'}
                    className="text-input"
                    placeholder="貼上 DeepL Free API Key（結尾通常為 :fx）"
                    value={form.deeplApiKey}
                    onChange={(e) => {
                      setForm({ ...form, deeplApiKey: e.target.value });
                      setDeeplTestResult(null);
                    }}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="eye-btn"
                    onClick={() => setShowDeeplKey((p) => !p)}
                  >
                    {showDeeplKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <button
                  type="button"
                  className="btn-lg"
                  disabled={testingDeepl || !form.deeplApiKey.trim()}
                  onClick={() => void handleTestDeepL()}
                >
                  {testingDeepl ? (
                    <>
                      <Loader2 size={15} className="spin" />
                      測試中...
                    </>
                  ) : (
                    <>
                      <Zap size={15} />
                      測試 DeepL
                    </>
                  )}
                </button>
              </div>
              {deeplTestResult && (
                <div
                  className={`status-banner ${
                    deeplTestResult.ok ? 'success' : 'error'
                  }`}
                >
                  {deeplTestResult.ok ? (
                    <CheckCircle2 size={17} />
                  ) : (
                    <AlertCircle size={17} />
                  )}
                  <span>{deeplTestResult.message}</span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 3. Multi-Provider Free AI Hub */}
        <section className="opt-card">
          <div className="opt-card-header-row">
            <div>
              <h2 className="opt-card-title">
                <Cpu size={18} />
                3. 免費 AI 供應商樞紐（劃詞／輸入翻外語／AI 精譯／詞彙解析）
              </h2>
              <p className="opt-card-desc">
                每個供應商各自獨立儲存金鑰。同時填入多個免費 Key（例如 Gemini ＋ Groq）即可開啟跨供應商自動無縫備援！
              </p>
            </div>
            {form.aiProvider === 'gemini' && (
              <button
                type="button"
                className="btn-lg compact"
                disabled={benchmarking || !form.apiKey.trim()}
                onClick={() => void handleBenchmarkGemini()}
              >
                {benchmarking ? (
                  <>
                    <Loader2 size={14} className="spin" />
                    測速中...
                  </>
                ) : (
                  <>
                    <Gauge size={14} />
                    一鍵測速 Gemini
                  </>
                )}
              </button>
            )}
          </div>

          <div className="provider-pills">
            {AI_PROVIDER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`provider-pill ${
                  form.aiProvider === preset.id ? 'active' : ''
                }`}
                onClick={() => {
                  setForm({ ...form, aiProvider: preset.id });
                  setTestResult(null);
                }}
              >
                {isProviderReady(preset.id) && (
                  <span className="ready-dot" title="已設定金鑰／可用" />
                )}
                <span>{preset.shortLabel}</span>
              </button>
            ))}
          </div>

          {/* Active Provider Configuration Panel */}
          <div className="provider-panel">
            <div className="guide-box-title" style={{ marginBottom: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <KeyRound size={15} />
                {activeProviderPreset.label}
                <span className="model-badge">{activeProviderPreset.badge}</span>
              </span>
              {activeProviderPreset.keyGuideUrl && (
                <a
                  href={activeProviderPreset.keyGuideUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5 }}
                >
                  {activeProviderPreset.keyGuideLabel}
                  <ExternalLink size={13} />
                </a>
              )}
            </div>
            <p className="opt-card-desc" style={{ marginBottom: 12 }}>
              {activeProviderPreset.description}
            </p>

            {form.aiProvider === 'gemini' ? (
              <>
                <div className="key-row">
                  <div className="key-input-wrap">
                    <input
                      type={showKey ? 'text' : 'password'}
                      className="text-input"
                      placeholder="貼上 Google Gemini 免費 API Key（例如 AIzaSy...）"
                      value={form.apiKey}
                      onChange={(e) => {
                        setForm({ ...form, apiKey: e.target.value });
                        setTestResult(null);
                      }}
                      autoComplete="off"
                      spellCheck={false}
                    />
                    <button
                      type="button"
                      className="eye-btn"
                      onClick={() => setShowKey((prev) => !prev)}
                    >
                      {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn-lg"
                    disabled={testing || !form.apiKey.trim()}
                    onClick={() => void handleTestActiveAI()}
                  >
                    {testing ? (
                      <>
                        <Loader2 size={15} className="spin" />
                        測試中...
                      </>
                    ) : (
                      <>
                        <Zap size={15} />
                        測試連線
                      </>
                    )}
                  </button>
                </div>

                {testResult && (
                  <div className={`status-banner ${testResult.ok ? 'success' : 'error'}`}>
                    {testResult.ok ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
                    <span>{testResult.message}</span>
                  </div>
                )}

                {benchmarkSummary && (
                  <div
                    className={`status-banner ${
                      benchmarkSummary.includes('最快') ? 'success' : 'error'
                    }`}
                  >
                    <Activity size={16} />
                    <span>{benchmarkSummary}</span>
                  </div>
                )}

                <div style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className={`auto-model-banner ${
                      form.model === AUTO_MODEL_ID ? 'active' : ''
                    }`}
                    onClick={() => setForm({ ...form, model: AUTO_MODEL_ID })}
                  >
                    <div className="model-card-top">
                      <span className="model-name">⚡ {autoOption.label}</span>
                      <span className="model-badge">{autoOption.badge}</span>
                    </div>
                    <div className="model-desc">{autoOption.description}</div>
                  </button>

                  <div className="model-grid">
                    {concreteModels.map((model) => {
                      const probe = probeMap[model.id];
                      return (
                        <button
                          key={model.id}
                          type="button"
                          className={`model-card ${form.model === model.id ? 'active' : ''}`}
                          onClick={() => setForm({ ...form, model: model.id })}
                        >
                          <div className="model-card-top">
                            <span className="model-name">{model.label}</span>
                            <span className="model-badge">{model.badge}</span>
                          </div>
                          <div className="model-id">{model.id}</div>
                          <div className="model-desc">{model.description}</div>
                          {probe && (
                            <div className={`probe-pill ${probe.ok ? 'ok' : 'fail'}`}>
                              {probe.ok
                                ? `⚡ ${probe.latencyMs} ms・可用`
                                : '暫時不可用／限流'}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="custom-model-row">
                    <label className="field-label" htmlFor="custom-gemini-model">
                      或手動輸入 Gemini 模型 ID
                    </label>
                    <input
                      id="custom-gemini-model"
                      type="text"
                      className="text-input"
                      placeholder="auto 或指定模型 ID"
                      value={form.model}
                      onChange={(e) => setForm({ ...form, model: e.target.value })}
                    />
                    {!isPresetGeminiModel && (
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        目前使用自訂模型：{form.model}
                      </span>
                    )}
                  </div>
                </div>
              </>
            ) : (
              openAIConfig && (
                <>
                  {activeProviderPreset.requiresKey && (
                    <div className="key-row" style={{ marginBottom: 12 }}>
                      <div className="key-input-wrap">
                        <input
                          type={showKey ? 'text' : 'password'}
                          className="text-input"
                          placeholder={`貼上 ${activeProviderPreset.shortLabel} 免費 API Key`}
                          value={openAIConfig.apiKey}
                          onChange={(e) =>
                            updateOpenAIConfig(form.aiProvider as Exclude<AIProviderId, 'gemini'>, {
                              apiKey: e.target.value,
                            })
                          }
                          autoComplete="off"
                          spellCheck={false}
                        />
                        <button
                          type="button"
                          className="eye-btn"
                          onClick={() => setShowKey((p) => !p)}
                        >
                          {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>

                      <button
                        type="button"
                        className="btn-lg"
                        disabled={testing || !openAIConfig.apiKey.trim()}
                        onClick={() => void handleTestActiveAI()}
                      >
                        {testing ? (
                          <>
                            <Loader2 size={15} className="spin" />
                            測試中...
                          </>
                        ) : (
                          <>
                            <Zap size={15} />
                            測試連線
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {!activeProviderPreset.requiresKey && (
                    <div style={{ marginBottom: 12 }}>
                      <button
                        type="button"
                        className="btn-lg"
                        disabled={testing}
                        onClick={() => void handleTestActiveAI()}
                      >
                        {testing ? (
                          <>
                            <Loader2 size={15} className="spin" />
                            測試本機連線中...
                          </>
                        ) : (
                          <>
                            <Zap size={15} />
                            測試 Ollama 本機連線
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {testResult && (
                    <div
                      className={`status-banner ${
                        testResult.ok ? 'success' : 'error'
                      }`}
                      style={{ marginBottom: 12 }}
                    >
                      {testResult.ok ? (
                        <CheckCircle2 size={17} />
                      ) : (
                        <AlertCircle size={17} />
                      )}
                      <span>{testResult.message}</span>
                    </div>
                  )}

                  <div className="pref-grid" style={{ marginBottom: 0 }}>
                    <div>
                      <label className="field-label">模型名稱（Model ID）</label>
                      <input
                        type="text"
                        className="text-input"
                        value={openAIConfig.model}
                        onChange={(e) =>
                          updateOpenAIConfig(form.aiProvider as Exclude<AIProviderId, 'gemini'>, {
                            model: e.target.value,
                          })
                        }
                      />
                      <div className="suggested-chips">
                        {activeProviderPreset.suggestedModels.map((m) => (
                          <button
                            key={m}
                            type="button"
                            className={`suggested-chip ${
                              openAIConfig.model === m ? 'active' : ''
                            }`}
                            onClick={() =>
                              updateOpenAIConfig(
                                form.aiProvider as Exclude<AIProviderId, 'gemini'>,
                                { model: m }
                              )
                            }
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="field-label">API Base URL</label>
                      <input
                        type="text"
                        className="text-input"
                        value={openAIConfig.baseUrl}
                        onChange={(e) =>
                          updateOpenAIConfig(form.aiProvider as Exclude<AIProviderId, 'gemini'>, {
                            baseUrl: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                </>
              )
            )}
          </div>

          <div className="toggle-list" style={{ marginTop: 12 }}>
            <label className="toggle-item">
              <div>
                <strong>跨供應商自動故障轉移（超強防卡頓！）</strong>
                <span>主 AI 供應商遇到免費額度限流（429）或逾時，自動秒切其他已填入 Key 的免費 AI（例如 Gemini ⇄ Groq ⇄ OpenRouter）！</span>
              </div>
              <input
                type="checkbox"
                className="toggle-checkbox"
                checked={form.crossProviderFallback}
                onChange={(e) =>
                  setForm({ ...form, crossProviderFallback: e.target.checked })
                }
              />
            </label>

            <label className="toggle-item">
              <div>
                <strong>Gemini 內部自動切換備援快穩模型</strong>
                <span>單次請求逾時或達速率上限時，自動換成其他健康的低延遲 Gemini 模型。</span>
              </div>
              <input
                type="checkbox"
                className="toggle-checkbox"
                checked={form.autoFallback}
                onChange={(e) =>
                  setForm({ ...form, autoFallback: e.target.checked })
                }
              />
            </label>
          </div>
        </section>

        {/* 4. Bilingual Themes */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <Palette size={18} />
            4. 沉浸式雙語顯示樣式（6 種主題）
          </h2>
          <p className="opt-card-desc">
            自由切換雙語排版風格，亦可隨時切換為「純譯文模式」隱藏原文。
          </p>

          <div className="model-grid">
            {BILINGUAL_THEMES.map((th) => (
              <button
                key={th.id}
                type="button"
                className={`model-card ${
                  form.bilingualTheme === th.id ? 'active' : ''
                }`}
                onClick={() =>
                  setForm({ ...form, bilingualTheme: th.id as BilingualTheme })
                }
              >
                <div className="model-card-top">
                  <span className="model-name">{th.label}</span>
                </div>
                <div className="model-desc">{th.description}</div>
              </button>
            ))}
          </div>
        </section>

        {/* 5. Languages & Style */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <Languages size={18} />
            5. 閱讀翻譯 ＆ 輸入翻成他國語言設定
          </h2>
          <p className="opt-card-desc">
            分別設定看外文網頁翻成母語、與打字輸出翻成他國語言的預設目標。
          </p>

          <div className="pref-grid">
            <div>
              <label className="field-label" htmlFor="opt-lang">
                網頁閱讀目標語言（整頁／劃詞／懸停／字幕）
              </label>
              <select
                id="opt-lang"
                className="select-lg"
                value={form.targetLang}
                onChange={(e) => setForm({ ...form, targetLang: e.target.value })}
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label} — {lang.nativeName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label" htmlFor="opt-input-lang">
                輸入翻譯目標語言（輸入框／三連空白鍵／彈窗）
              </label>
              <select
                id="opt-input-lang"
                className="select-lg"
                value={form.inputTargetLang}
                onChange={(e) =>
                  setForm({ ...form, inputTargetLang: e.target.value })
                }
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label} — {lang.nativeName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pref-grid">
            <div>
              <label className="field-label" htmlFor="opt-style">
                AI 翻譯風格
              </label>
              <select
                id="opt-style"
                className="select-lg"
                value={form.style}
                onChange={(e) =>
                  setForm({ ...form, style: e.target.value as TranslationStyle })
                }
              >
                {TRANSLATION_STYLES.map((style) => (
                  <option key={style.id} value={style.id}>
                    {style.label}（{style.description}）
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label" htmlFor="opt-hover-key">
                滑鼠懸停單段翻譯快捷鍵
              </label>
              <select
                id="opt-hover-key"
                className="select-lg"
                value={form.hoverTriggerKey}
                onChange={(e) =>
                  setForm({
                    ...form,
                    hoverTriggerKey: e.target.value as HoverTriggerKey,
                  })
                }
              >
                <option value="Alt">按住 Alt + 滑鼠指到段落（推薦）</option>
                <option value="Control">按住 Ctrl + 滑鼠指到段落</option>
                <option value="Shift">按住 Shift + 滑鼠指到段落</option>
                <option value="off">關閉懸停翻譯</option>
              </select>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label className="field-label" htmlFor="opt-glossary">
              專屬雙語術語對照表（每行一組 原文=譯文，強制 AI 一致套用）
            </label>
            <textarea
              id="opt-glossary"
              className="textarea-lg"
              rows={3}
              placeholder={'Agent=代理程式\nPrompt=提示詞\nLLM=大型語言模型'}
              value={form.glossary}
              onChange={(e) => setForm({ ...form, glossary: e.target.value })}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="opt-prompt">
              自訂翻譯指示（選填，套用於所有 AI 供應商）
            </label>
            <textarea
              id="opt-prompt"
              className="textarea-lg"
              rows={3}
              placeholder="例如：保留程式專有名詞（如 React、TypeScript、API）不翻譯，並使用台灣慣用語。"
              value={form.customPrompt}
              onChange={(e) => setForm({ ...form, customPrompt: e.target.value })}
            />
          </div>
        </section>

        {/* 6. Interactive Features */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <Sliders size={18} />
            6. 沉浸式互動功能開關
          </h2>
          <p className="opt-card-desc">
            自由啟用或關閉各項互動功能，打造最順手的閱讀與跨語言打字體驗。
          </p>

          <div className="toggle-list">
            <label className="toggle-item">
              <div>
                <strong>網頁右側懸浮快速球（可上下拖曳）</strong>
                <span>貼齊視窗右側，點擊一鍵切換整頁雙語翻譯，懸停展開引擎／樣式／網站規則選單。</span>
              </div>
              <input
                type="checkbox"
                className="toggle-checkbox"
                checked={form.showFloatingBall}
                onChange={(e) =>
                  setForm({ ...form, showFloatingBall: e.target.checked })
                }
              />
            </label>

            <label className="toggle-item">
              <div>
                <strong>輸入框連按 3 次空白鍵（Space × 3）即時翻成他國語言並替換</strong>
                <span>在 Gmail、Discord、GitHub、X、Slack 等任意輸入框打完中文後連按三下空白鍵，秒翻成外語並支援一鍵還原。</span>
              </div>
              <input
                type="checkbox"
                className="toggle-checkbox"
                checked={form.enableTripleSpace}
                onChange={(e) =>
                  setForm({ ...form, enableTripleSpace: e.target.checked })
                }
              />
            </label>

            <label className="toggle-item">
              <div>
                <strong>YouTube / 線上課程影片即時雙語字幕</strong>
                <span>開啟影片 CC 字幕時，自動於下方疊加雙語對照翻譯字幕。</span>
              </div>
              <input
                type="checkbox"
                className="toggle-checkbox"
                checked={form.enableSubtitleTranslate}
                onChange={(e) =>
                  setForm({ ...form, enableSubtitleTranslate: e.target.checked })
                }
              />
            </label>

            <label className="toggle-item">
              <div>
                <strong>反白選取文字時顯示「✦ 翻譯」浮動按鈕</strong>
                <span>點擊展開串流翻譯卡片，支援 TTS 語音朗讀與 ✨ AI 詞彙／語境深度解析。</span>
              </div>
              <input
                type="checkbox"
                className="toggle-checkbox"
                checked={form.showSelectionButton}
                onChange={(e) =>
                  setForm({ ...form, showSelectionButton: e.target.checked })
                }
              />
            </label>

            <label className="toggle-item">
              <div>
                <strong>在網頁輸入框打字時顯示右下角「✦ 譯→外語」浮動按鈕</strong>
                <span>除了連按空白鍵與 Alt+Q 外，也可直接點擊輸入框右下角迷你按鈕。</span>
              </div>
              <input
                type="checkbox"
                className="toggle-checkbox"
                checked={form.showInputButton}
                onChange={(e) =>
                  setForm({ ...form, showInputButton: e.target.checked })
                }
              />
            </label>
          </div>
        </section>

        {/* 7. Domain Rules */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <Globe size={18} />
            7. 網站自動翻譯 ＆ 排除規則
          </h2>
          <p className="opt-card-desc">
            管理總是自動開啟雙語翻譯的網站（如英文文件站）與永不翻譯／隱藏懸浮球的網站。
          </p>

          <div className="pref-grid">
            <div>
              <label className="field-label">總是自動翻譯的網站</label>
              <div className="key-row" style={{ marginBottom: 8 }}>
                <input
                  type="text"
                  className="text-input"
                  placeholder="例如 docs.python.org"
                  value={newAlwaysDomain}
                  onChange={(e) => setNewAlwaysDomain(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-lg compact"
                  onClick={() => addDomain('always')}
                >
                  <Plus size={14} />
                  新增
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {form.alwaysTranslateDomains.map((d) => (
                  <span
                    key={d}
                    className="probe-pill ok"
                    style={{ cursor: 'pointer' }}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        alwaysTranslateDomains: prev.alwaysTranslateDomains.filter(
                          (x) => x !== d
                        ),
                      }))
                    }
                    title="點擊移除"
                  >
                    {d} <Trash2 size={11} />
                  </span>
                ))}
              </div>
            </div>

            <div>
              <label className="field-label">永不翻譯／隱藏懸浮球</label>
              <div className="key-row" style={{ marginBottom: 8 }}>
                <input
                  type="text"
                  className="text-input"
                  placeholder="例如 localhost"
                  value={newNeverDomain}
                  onChange={(e) => setNewNeverDomain(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-lg compact"
                  onClick={() => addDomain('never')}
                >
                  <Plus size={14} />
                  新增
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {form.neverTranslateDomains.map((d) => (
                  <span
                    key={d}
                    className="probe-pill fail"
                    style={{ cursor: 'pointer' }}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        neverTranslateDomains: prev.neverTranslateDomains.filter(
                          (x) => x !== d
                        ),
                      }))
                    }
                    title="點擊移除"
                  >
                    {d} <Trash2 size={11} />
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 8. Settings Export / Import */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <ShieldCheck size={18} />
            8. 設定備份與跨瀏覽器同步（Chrome ⇄ Edge ⇄ Firefox）
          </h2>
          <p className="opt-card-desc">
            一鍵匯出或匯入你的所有語言偏好、雙語樣式、網站規則與術語對照表（安全匯出模式會自動清空 API Key）。
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              className="btn-lg compact"
              onClick={() => handleExportSettings(false)}
            >
              <Download size={14} />
              安全匯出設定（不含 API Key）
            </button>

            <button
              type="button"
              className="btn-lg compact"
              onClick={() => handleExportSettings(true)}
            >
              <Download size={14} />
              完整備份（含 API Key）
            </button>

            <label className="btn-lg compact" style={{ cursor: 'pointer' }}>
              <Upload size={14} />
              匯入設定 JSON
              <input
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportSettings(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {backupNotice && (
            <div className="status-banner success" style={{ marginTop: 10 }}>
              <CheckCircle2 size={16} />
              <span>{backupNotice}</span>
            </div>
          )}
        </section>
      </div>

      <div className="save-bar">
        <div className={`save-hint ${savedNotice ? 'saved' : ''}`}>
          {savedNotice ? (
            <>
              <CheckCircle2 size={16} />
              設定已儲存並立即生效！
            </>
          ) : (
            <>
              <ShieldCheck size={16} />
              所有 API Key 僅安全儲存在本機瀏覽器中
            </>
          )}
        </div>

        <button type="submit" className="btn-lg primary" disabled={saving}>
          {saving ? (
            <>
              <Loader2 size={15} className="spin" />
              儲存中...
            </>
          ) : (
            <>
              <Save size={15} />
              儲存設定
            </>
          )}
        </button>
      </div>

      <footer className="options-footer">
        <span>© 2026 LIEN HSI CHEN. All rights reserved.</span>
        <span>·</span>
        <a href="mailto:catboss.tw@gmail.com">catboss.tw@gmail.com</a>
      </footer>
    </form>
  );
}
