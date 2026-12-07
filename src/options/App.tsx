import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Languages,
  Loader2,
  Save,
  ShieldCheck,
  Sliders,
  Zap,
} from 'lucide-react';
import { sendRuntimeMessage } from '../shared/messaging';
import { getSettings, saveSettings } from '../shared/storage';
import {
  AUTO_MODEL_ID,
  DEFAULT_SETTINGS,
  MODEL_OPTIONS,
  SUPPORTED_LANGUAGES,
  TRANSLATION_STYLES,
  type ExtensionSettings,
  type ModelHealthSnapshot,
  type ModelProbeResult,
  type TranslationStyle,
} from '../shared/types';

export function App(): React.ReactElement {
  const [form, setForm] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<
    | { ok: true; message: string }
    | { ok: false; message: string }
    | null
  >(null);

  const [benchmarking, setBenchmarking] = useState(false);
  const [probeMap, setProbeMap] = useState<Record<string, ModelProbeResult>>({});
  const [benchmarkSummary, setBenchmarkSummary] = useState<string>('');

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

  const autoOption = MODEL_OPTIONS.find((m) => m.id === AUTO_MODEL_ID)!;
  const concreteModels = MODEL_OPTIONS.filter((m) => m.id !== AUTO_MODEL_ID);
  const isPresetModel = MODEL_OPTIONS.some((m) => m.id === form.model);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      const cleaned: ExtensionSettings = {
        ...form,
        apiKey: form.apiKey.trim(),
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

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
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
      setTestResult({
        ok: false,
        message: res.error,
      });
    }
  };

  const handleBenchmark = async () => {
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

  return (
    <form className="options-page" onSubmit={(e) => void handleSave(e)}>
      <header className="options-hero">
        <div className="hero-brand">
          <div className="hero-logo">文</div>
          <div>
            <h1 className="hero-title">LumiTranslate AI 設定</h1>
            <p className="hero-subtitle">
              智慧自動切換快穩 Google Gemini 模型，支援劃詞、整頁雙語與輸入框翻成他國語言
            </p>
          </div>
        </div>
      </header>

      <div className="options-stack">
        {/* 1. API Key */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <KeyRound size={18} />
            Google Gemini API Key（免費方案）
          </h2>
          <p className="opt-card-desc">
            金鑰僅安全儲存在你本機瀏覽器的擴充功能儲存空間（storage.local），只會直接傳送至 Google 官方 Gemini API。
          </p>

          <div className="key-row">
            <div className="key-input-wrap">
              <input
                type={showKey ? 'text' : 'password'}
                className="text-input"
                placeholder="貼上你的 Gemini API Key（例如 AIzaSy...）"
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
                title={showKey ? '隱藏金鑰' : '顯示金鑰'}
                onClick={() => setShowKey((prev) => !prev)}
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <button
              type="button"
              className="btn-lg"
              disabled={testing || !form.apiKey.trim()}
              onClick={() => void handleTestConnection()}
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

          <div className="guide-box">
            <div className="guide-box-title">
              <span>如何免費取得 Google Gemini API Key？</span>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                前往 Google AI Studio
                <ExternalLink size={13} />
              </a>
            </div>
            <ol className="guide-steps">
              <li>點擊右上角連結登入你的 Google 帳號（Google AI Studio 免費層級免綁定信用卡）。</li>
              <li>點擊 <strong>Create API key</strong> 產生一組免費金鑰並複製。</li>
              <li>貼回上方欄位，點擊「測試連線」或下方「一鍵測速」後按「儲存設定」即可使用。</li>
            </ol>
          </div>
        </section>

        {/* 2. Model Selection with Auto Fast-Stable Mode */}
        <section className="opt-card">
          <div className="opt-card-header-row">
            <div>
              <h2 className="opt-card-title">
                <Cpu size={18} />
                AI 模型與自動快穩切換
              </h2>
              <p className="opt-card-desc">
                已內建低延遲推理優化（minimal / low），並自動偵測逾時與免費額度限流（429），免去漫長等待。
              </p>
            </div>
            <button
              type="button"
              className="btn-lg compact"
              disabled={benchmarking || !form.apiKey.trim()}
              onClick={() => void handleBenchmark()}
            >
              {benchmarking ? (
                <>
                  <Loader2 size={14} className="spin" />
                  測速中...
                </>
              ) : (
                <>
                  <Gauge size={14} />
                  一鍵測速快穩模型
                </>
              )}
            </button>
          </div>

          {benchmarkSummary && (
            <div
              className={`status-banner ${
                benchmarkSummary.includes('最快') ? 'success' : 'error'
              }`}
              style={{ marginTop: 0, marginBottom: 12 }}
            >
              <Activity size={16} />
              <span>{benchmarkSummary}</span>
            </div>
          )}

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

          <div style={{ marginTop: 12 }}>
            <label className="toggle-item">
              <div>
                <strong>手動指定模型時，遇逾時或限流自動切換備援快穩模型</strong>
                <span>單次請求超過 7.5 秒無回應或達 429 速率上限時，立即改由其他高速模型完成翻譯。</span>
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

          <div className="custom-model-row">
            <label className="field-label" htmlFor="custom-model">
              或手動輸入自訂模型 ID
            </label>
            <input
              id="custom-model"
              type="text"
              className="text-input"
              placeholder="輸入 auto 或指定模型 ID（例如 gemini-3.5-flash-lite）"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
            />
            {!isPresetModel && (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                目前使用自訂模型：{form.model}
              </span>
            )}
          </div>
        </section>

        {/* 3. Translation Preferences */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <Languages size={18} />
            閱讀翻譯 ＆ 輸入翻成他國語言設定
          </h2>
          <p className="opt-card-desc">
            可分別設定「看外文網頁翻成母語」與「輸入中文翻成他國語言」的預設語言，雙向使用不互相干擾。
          </p>

          <div className="pref-grid">
            <div>
              <label className="field-label" htmlFor="opt-lang">
                網頁閱讀目標語言（劃詞／整頁雙語）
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
                輸入翻譯目標語言（輸入框／彈窗翻外語）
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

          <div style={{ marginBottom: 14 }}>
            <label className="field-label" htmlFor="opt-style">
              預設翻譯風格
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
            <label className="field-label" htmlFor="opt-prompt">
              自訂翻譯指示 / 術語表（選填）
            </label>
            <textarea
              id="opt-prompt"
              className="textarea-lg"
              rows={3}
              placeholder="例如：保留程式專有名詞（如 React、TypeScript、API）不翻譯，並使用自然道地的語氣。"
              value={form.customPrompt}
              onChange={(e) => setForm({ ...form, customPrompt: e.target.value })}
            />
          </div>
        </section>

        {/* 4. Interaction Behavior */}
        <section className="opt-card">
          <h2 className="opt-card-title">
            <Sliders size={18} />
            網頁互動與顯示設定
          </h2>
          <p className="opt-card-desc">調整劃詞按鈕、輸入框外語翻譯按鈕與雙語對照顯示方式。</p>

          <div className="toggle-list">
            <label className="toggle-item">
              <div>
                <strong>反白選取文字時顯示「✦ 翻譯」浮動按鈕</strong>
                <span>關閉後仍可透過滑鼠右鍵選單進行選取翻譯。</span>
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
                <strong>在網頁輸入框打字時顯示「✦ 譯→外語」浮動按鈕</strong>
                <span>在 Gmail、GitHub、Discord、社群留言等輸入框右下角顯示快捷按鈕（任何時候亦可按 Alt+Q 或右鍵觸發）。</span>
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

            <label className="toggle-item">
              <div>
                <strong>整頁雙語譯文加上左側藍色強調線</strong>
                <span>讓原文與 AI 譯文層次更清楚，閱讀長文時更好對照。</span>
              </div>
              <input
                type="checkbox"
                className="toggle-checkbox"
                checked={form.bilingualHighlight}
                onChange={(e) =>
                  setForm({ ...form, bilingualHighlight: e.target.checked })
                }
              />
            </label>
          </div>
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
              設定僅儲存在本機瀏覽器中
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
