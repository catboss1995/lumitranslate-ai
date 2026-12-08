import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Download,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Rows2,
  Sparkles,
  Square,
  Star,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { openTranslationStream, sendRuntimeMessage } from '../shared/messaging';
import { exportVocabToAnkiCsv, getSettings } from '../shared/storage';
import {
  DEFAULT_SETTINGS,
  ENGINE_OPTIONS,
  SUPPORTED_LANGUAGES,
  type BatchTranslateItem,
  type ExtensionSettings,
  type TranslationEngine,
  type VocabItem,
} from '../shared/types';

interface DocBlock {
  id: number;
  srtIndex?: string;
  srtTime?: string;
  source: string;
  translated: string;
  status: 'idle' | 'loading' | 'done' | 'error';
}

function parseSrtBlocks(raw: string): DocBlock[] | null {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  const srtPattern =
    /^\d+\n\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/;
  if (!srtPattern.test(normalized)) return null;

  const chunks = normalized.split(/\n{2,}/);
  const blocks: DocBlock[] = [];
  let id = 1;

  for (const chunk of chunks) {
    const lines = chunk.split('\n');
    if (lines.length < 3) continue;
    const srtIndex = lines[0].trim();
    const srtTime = lines[1].trim();
    const source = lines.slice(2).join('\n').trim();
    if (!source) continue;
    blocks.push({
      id: id++,
      srtIndex,
      srtTime,
      source,
      translated: '',
      status: 'idle',
    });
  }

  return blocks.length > 0 ? blocks : null;
}

function parseDocumentBlocks(raw: string): { isSrt: boolean; blocks: DocBlock[] } {
  const srt = parseSrtBlocks(raw);
  if (srt) return { isSrt: true, blocks: srt };

  const paragraphs = raw
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return {
    isSrt: false,
    blocks: paragraphs.map((source, idx) => ({
      id: idx + 1,
      source,
      translated: '',
      status: 'idle',
    })),
  };
}

function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App(): React.ReactElement {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [pageMode, setPageMode] = useState<'reader' | 'vocab'>('reader');
  const [vocabList, setVocabList] = useState<VocabItem[]>([]);
  const [vocabQuery, setVocabQuery] = useState('');
  const [hideAnswers, setHideAnswers] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [rawInput, setRawInput] = useState('');
  const [fileName, setFileName] = useState('document');
  const [targetLang, setTargetLang] = useState('zh-TW');
  const [engine, setEngine] = useState<TranslationEngine>('hybrid');
  const [layout, setLayout] = useState<'side' | 'stacked'>('side');
  const [isSrt, setIsSrt] = useState(false);
  const [blocks, setBlocks] = useState<DocBlock[]>([]);
  const [running, setRunning] = useState(false);
  const [dragover, setDragover] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<Array<() => void>>([]);
  const cancelledRef = useRef(false);

  useEffect(() => {
    void getSettings().then((loaded) => {
      setSettings(loaded);
      setTargetLang(loaded.targetLang);
      setEngine(loaded.engine);
    });
    void sendRuntimeMessage<VocabItem[]>({ type: 'GET_VOCAB' }).then((res) => {
      if (res.ok) setVocabList(res.data);
    });
  }, []);

  const speakWord = (text: string) => {
    if (!text.trim() || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    } catch {
      // ignore
    }
  };

  const filteredVocab = vocabList.filter((item) => {
    const q = vocabQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.word.toLowerCase().includes(q) ||
      item.translation.toLowerCase().includes(q) ||
      item.contextSentence.toLowerCase().includes(q)
    );
  });

  const loadContent = (text: string, name: string) => {
    setRawInput(text);
    setFileName(name.replace(/\.[^.]+$/, '') || 'document');
    const parsed = parseDocumentBlocks(text);
    setIsSrt(parsed.isSrt);
    setBlocks(parsed.blocks);
    setErrorMsg('');
  };

  const handleFilePick = async (file: File) => {
    const text = await file.text();
    loadContent(text, file.name);
  };

  const stopTranslation = () => {
    cancelledRef.current = true;
    abortRef.current.forEach((fn) => fn());
    abortRef.current = [];
    setRunning(false);
  };

  const startTranslation = async () => {
    const parsed = blocks.length > 0 ? { isSrt, blocks } : parseDocumentBlocks(rawInput);
    if (parsed.blocks.length === 0) return;

    const initialBlocks = parsed.blocks.map((b) => ({
      ...b,
      status: 'loading' as const,
      translated: '',
    }));
    setIsSrt(parsed.isSrt);
    setBlocks(initialBlocks);
    setErrorMsg('');
    setRunning(true);
    cancelledRef.current = false;
    abortRef.current = [];

    const BATCH_SIZE = 8;
    const batches: BatchTranslateItem[][] = [];
    for (let i = 0; i < initialBlocks.length; i += BATCH_SIZE) {
      batches.push(
        initialBlocks.slice(i, i + BATCH_SIZE).map((b) => ({
          id: b.id,
          text: b.source,
        }))
      );
    }

    let cursor = 0;
    const runWorker = async () => {
      while (!cancelledRef.current && cursor < batches.length) {
        const currentBatch = batches[cursor++];
        await new Promise<void>((resolve) => {
          const abort = openTranslationStream(
            {
              type: 'STREAM_TRANSLATE_BATCH',
              items: currentBatch,
              targetLang,
              style: settings.style,
              forceEngine: engine,
            },
            {
              onItem: (id, translated) => {
                setBlocks((prev) =>
                  prev.map((b) =>
                    b.id === id ? { ...b, translated, status: 'done' } : b
                  )
                );
              },
              onDone: () => resolve(),
              onError: (err) => {
                setErrorMsg(err);
                setBlocks((prev) =>
                  prev.map((b) =>
                    currentBatch.some((item) => item.id === b.id) &&
                    b.status === 'loading'
                      ? { ...b, status: 'error' }
                      : b
                  )
                );
                resolve();
              },
            }
          );
          abortRef.current.push(abort);
        });
      }
    };

    await Promise.all([runWorker(), runWorker(), runWorker()]);
    setRunning(false);
  };

  const refineSingleBlock = (block: DocBlock) => {
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === block.id ? { ...b, status: 'loading', translated: '' } : b
      )
    );
    openTranslationStream(
      {
        type: 'STREAM_TRANSLATE_TEXT',
        text: block.source,
        targetLang,
        style: settings.style,
        forceEngine: 'gemini',
        saveHistory: false,
      },
      {
        onDelta: (_chunk, acc) => {
          setBlocks((prev) =>
            prev.map((b) =>
              b.id === block.id ? { ...b, translated: acc, status: 'loading' } : b
            )
          );
        },
        onDone: (meta) => {
          setBlocks((prev) =>
            prev.map((b) =>
              b.id === block.id
                ? { ...b, translated: meta.text || b.translated, status: 'done' }
                : b
            )
          );
        },
        onError: (err) => {
          setErrorMsg(err);
          setBlocks((prev) =>
            prev.map((b) => (b.id === block.id ? { ...b, status: 'error' } : b))
          );
        },
      }
    );
  };

  const handleExport = (format: 'md' | 'html' | 'srt') => {
    if (blocks.length === 0) return;

    if (format === 'srt') {
      const content = blocks
        .map((b, idx) => {
          const index = b.srtIndex || String(idx + 1);
          const time = b.srtTime || '00:00:00,000 --> 00:00:03,000';
          return `${index}\n${time}\n${b.source}\n${b.translated}`.trim();
        })
        .join('\n\n');
      downloadFile(`${fileName}-bilingual.srt`, content, 'text/plain;charset=utf-8');
      return;
    }

    if (format === 'md') {
      const content = blocks
        .map((b) => `${b.source}\n\n> ${b.translated.replace(/\n/g, '\n> ')}`)
        .join('\n\n---\n\n');
      downloadFile(`${fileName}-bilingual.md`, content, 'text/markdown;charset=utf-8');
      return;
    }

    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const htmlRows = blocks
      .map(
        (b) =>
          `<div class="pair"><p class="src">${escapeHtml(b.source)}</p><p class="dst">${escapeHtml(b.translated)}</p></div>`
      )
      .join('\n');
    const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><title>${escapeHtml(fileName)} — 雙語對照</title><style>body{max-width:860px;margin:32px auto;padding:0 20px;font-family:-apple-system,BlinkMacSystemFont,"Noto Sans TC",sans-serif;line-height:1.75;color:#0f172a}.pair{margin-bottom:20px;padding-bottom:14px;border-bottom:1px solid #e2e8f0}.src{margin:0 0 8px}.dst{margin:0;padding-left:12px;border-left:3px solid #3b52eb;color:#1e293b}footer{margin-top:32px;font-size:12px;color:#64748b;text-align:center}</style></head><body>${htmlRows}<footer>Generated by LumiTranslate AI · © 2026 LIEN HSI CHEN</footer></body></html>`;
    downloadFile(`${fileName}-bilingual.html`, html, 'text/html;charset=utf-8');
  };

  const completedCount = blocks.filter((b) => b.status === 'done').length;

  return (
    <div className="reader-shell">
      <header className="reader-header">
        <div className="reader-brand">
          <div className="reader-logo">文</div>
          <div>
            <h1 className="reader-title">LumiTranslate 雙語文件 ＆ 生字本工作台</h1>
            <p className="reader-sub">
              長文／SRT 雙語翻譯匯出 ＋ 個人雙語生字記憶卡（支援 Anki CSV）
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`r-btn ${pageMode === 'reader' ? 'primary' : ''}`}
            onClick={() => setPageMode('reader')}
          >
            <FileText size={15} />
            文件／SRT 翻譯
          </button>
          <button
            type="button"
            className={`r-btn ${pageMode === 'vocab' ? 'primary' : ''}`}
            onClick={() => {
              setPageMode('vocab');
              void sendRuntimeMessage<VocabItem[]>({ type: 'GET_VOCAB' }).then(
                (res) => {
                  if (res.ok) setVocabList(res.data);
                }
              );
            }}
          >
            <Star size={15} />
            生字本複習（{vocabList.length}）
          </button>
        </div>
      </header>

      {pageMode === 'vocab' ? (
        <div>
          <div className="reader-toolbar">
            <input
              type="text"
              className="r-select"
              style={{ flex: 1, minWidth: 200 }}
              placeholder="搜尋生字、譯文或原句..."
              value={vocabQuery}
              onChange={(e) => setVocabQuery(e.target.value)}
            />
            <button
              type="button"
              className="r-btn"
              onClick={() => {
                setHideAnswers((prev) => !prev);
                setRevealedIds({});
              }}
            >
              {hideAnswers ? <Eye size={14} /> : <EyeOff size={14} />}
              {hideAnswers ? '顯示全部解答' : '閃卡測驗模式（遮蔽譯文）'}
            </button>
            <button
              type="button"
              className="r-btn primary"
              disabled={vocabList.length === 0}
              onClick={() =>
                downloadFile(
                  'LumiTranslate-Vocab-Anki.csv',
                  exportVocabToAnkiCsv(vocabList),
                  'text/csv;charset=utf-8'
                )
              }
            >
              <Download size={14} />
              匯出 Anki / Quizlet CSV
            </button>
          </div>

          {filteredVocab.length === 0 ? (
            <div className="bilingual-row" style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
              尚無符合的生字卡片。在任何網頁反白文字並點選「☆ 收藏生字」即可自動收錄！
            </div>
          ) : (
            <div className="bilingual-list">
              {filteredVocab.map((item) => {
                const isRevealed = !hideAnswers || revealedIds[item.id];
                return (
                  <div key={item.id} className="bilingual-row side">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <strong style={{ fontSize: 17 }}>{item.word}</strong>
                        <button
                          type="button"
                          className="r-btn"
                          style={{ height: 26, padding: '0 8px' }}
                          onClick={() => speakWord(item.word)}
                        >
                          <Volume2 size={13} />
                        </button>
                      </div>
                      {item.contextSentence && (
                        <div className="srt-time" style={{ fontSize: 12.5, fontFamily: 'inherit' }}>
                          原句：{item.contextSentence}
                        </div>
                      )}
                      {item.pageUrl && (
                        <a href={item.pageUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                          來源：{item.pageTitle || item.pageUrl}
                        </a>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div
                        className="row-translated"
                        style={{
                          cursor: hideAnswers ? 'pointer' : 'default',
                          filter: isRevealed ? 'none' : 'blur(6px)',
                        }}
                        onClick={() =>
                          hideAnswers &&
                          setRevealedIds((p) => ({ ...p, [item.id]: !p[item.id] }))
                        }
                        title={hideAnswers ? '點擊揭曉譯文' : undefined}
                      >
                        {item.translation}
                      </div>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="r-btn"
                          style={{ height: 26, fontSize: 11.5, padding: '0 9px' }}
                          onClick={async () => {
                            const res = await sendRuntimeMessage<VocabItem[]>({
                              type: 'DELETE_VOCAB',
                              id: item.id,
                            });
                            if (res.ok) setVocabList(res.data);
                          }}
                        >
                          <Trash2 size={12} />
                          移除
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>

      <div className="reader-toolbar">
        <select
          className="r-select"
          value={engine}
          onChange={(e) => setEngine(e.target.value as TranslationEngine)}
          title="翻譯引擎"
        >
          {ENGINE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              引擎：{opt.shortLabel}
            </option>
          ))}
        </select>

        <select
          className="r-select"
          value={targetLang}
          onChange={(e) => setTargetLang(e.target.value)}
          title="目標語言"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              翻成：{lang.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="r-btn"
          onClick={() => setLayout((l) => (l === 'side' ? 'stacked' : 'side'))}
        >
          {layout === 'side' ? <Rows2 size={15} /> : <Columns2 size={15} />}
          {layout === 'side' ? '切換上下對照' : '切換左右並排'}
        </button>

        {running ? (
          <button type="button" className="r-btn" onClick={stopTranslation}>
            <Square size={14} />
            停止（{completedCount}/{blocks.length}）
          </button>
        ) : (
          <button
            type="button"
            className="r-btn primary"
            disabled={!rawInput.trim()}
            onClick={() => void startTranslation()}
          >
            <Sparkles size={15} />
            開始雙語翻譯
          </button>
        )}

        {completedCount > 0 && (
          <>
            {isSrt && (
              <button
                type="button"
                className="r-btn"
                onClick={() => handleExport('srt')}
              >
                <Download size={14} />
                匯出雙語 SRT
              </button>
            )}
            <button
              type="button"
              className="r-btn"
              onClick={() => handleExport('md')}
            >
              <Download size={14} />
              匯出 Markdown
            </button>
            <button
              type="button"
              className="r-btn"
              onClick={() => handleExport('html')}
            >
              <Download size={14} />
              匯出雙語 HTML
            </button>
          </>
        )}
      </div>

      <div
        className={`dropzone ${dragover ? 'dragover' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragover(true);
        }}
        onDragLeave={() => setDragover(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragover(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFilePick(file);
        }}
      >
        <div className="dropzone-top">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <FileText size={16} />
            貼上長文／PDF 文字，或拖曳檔案至此（支援 .txt / .md / .srt）
          </span>
          <button
            type="button"
            className="r-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} />
            選擇檔案
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.srt,.vtt,.html"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFilePick(file);
            }}
          />
        </div>

        <textarea
          className="r-textarea"
          placeholder="在此貼上英文／日文文章、論文段落或 SRT 字幕內容..."
          value={rawInput}
          onChange={(e) => loadContent(e.target.value, fileName)}
        />
      </div>

      {errorMsg && (
        <div
          className="progress-bar-wrap"
          style={{ color: 'var(--danger)', borderColor: 'rgba(220,38,38,0.35)' }}
        >
          <span>{errorMsg}</span>
        </div>
      )}

      {blocks.length > 0 && (
        <div className="progress-bar-wrap">
          <span>
            {isSrt ? '🎬 偵測為 SRT 字幕格式' : '📄 文件段落模式'} · 共{' '}
            <strong>{blocks.length}</strong> 段（已完成 {completedCount} 段）
          </span>
          {running && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Loader2 size={14} className="spin" />
              高速串流翻譯中...
            </span>
          )}
        </div>
      )}

      <div className="bilingual-list">
        {blocks.map((block) => (
          <div key={block.id} className={`bilingual-row ${layout}`}>
            <div>
              {block.srtTime && (
                <div className="srt-time">
                  #{block.srtIndex} · {block.srtTime}
                </div>
              )}
              <div className="row-source">{block.source}</div>
            </div>

            <div>
              <div
                className={`row-translated ${
                  block.status === 'loading' ? 'pending' : ''
                }`}
              >
                {block.translated ||
                  (block.status === 'loading'
                    ? '翻譯中...'
                    : '點擊上方「開始雙語翻譯」')}
              </div>
              {block.status === 'done' && (
                <div className="row-actions">
                  <button
                    type="button"
                    className="r-btn"
                    style={{ height: 26, fontSize: 11.5, padding: '0 9px' }}
                    onClick={() => refineSingleBlock(block)}
                  >
                    <Sparkles size={12} />
                    Gemini AI 精譯此段
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
        </>
      )}

      <footer className="reader-footer">
        © 2026 LIEN HSI CHEN ·{' '}
        <a href="mailto:catboss.tw@gmail.com">catboss.tw@gmail.com</a>
      </footer>
    </div>
  );
}
