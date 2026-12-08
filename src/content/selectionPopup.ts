import { openTranslationStream, sendRuntimeMessage } from '../shared/messaging';
import {
  getLanguageByCode,
  SUPPORTED_LANGUAGES,
  type CompareEngineResult,
  type ExtensionSettings,
} from '../shared/types';

interface Coords {
  x: number;
  y: number;
}

type PopupMode = 'translate' | 'explain' | 'compare';

export class SelectionPopupController {
  private readonly shadow: ShadowRoot;
  private settings: ExtensionSettings;
  private triggerEl: HTMLButtonElement | null = null;
  private cardEl: HTMLDivElement | null = null;
  private resultTextEl: HTMLDivElement | null = null;

  private currentText = '';
  private currentContextSentence = '';
  private currentTargetLang: string;
  private currentOutput = '';
  private currentMeta = '';
  private vocabSaved = false;
  private mode: PopupMode = 'translate';
  private lastCoords: Coords = { x: 24, y: 24 };
  private abortStream: (() => void) | null = null;

  constructor(shadow: ShadowRoot, settings: ExtensionSettings) {
    this.shadow = shadow;
    this.settings = settings;
    this.currentTargetLang = settings.targetLang;
    this.bindEvents();
  }

  public updateSettings(settings: ExtensionSettings): void {
    this.settings = settings;
    this.currentTargetLang = settings.targetLang;
    if (!settings.showSelectionButton) {
      this.removeTrigger();
    }
  }

  private bindEvents(): void {
    document.addEventListener('mouseup', (e) => {
      if (this.isInsideShadowHost(e.target)) return;
      window.setTimeout(() => {
        this.handleSelectionChange(e.clientX, e.clientY);
      }, 10);
    });

    document.addEventListener('mousedown', (e) => {
      if (this.isInsideShadowHost(e.target)) return;
      this.removeTrigger();
      if (this.cardEl) {
        this.closeCard();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.removeTrigger();
        this.closeCard();
      }
    });
  }

  private isInsideShadowHost(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false;
    return target === this.shadow.host || this.shadow.host.contains(target);
  }

  private isEditableTarget(node: Node | null): boolean {
    if (!node) return false;
    const el = node instanceof HTMLElement ? node : node.parentElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  private handleSelectionChange(clientX: number, clientY: number): void {
    if (!this.settings.showSelectionButton) return;

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      this.removeTrigger();
      return;
    }

    const text = selection.toString().trim();
    if (!text || text.length > 5000) {
      this.removeTrigger();
      return;
    }

    if (this.isEditableTarget(selection.anchorNode)) {
      this.removeTrigger();
      return;
    }

    const range = selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    const rect = range?.getBoundingClientRect();

    const x =
      rect && rect.width > 0 ? Math.min(rect.right, window.innerWidth - 88) : clientX;
    const y = rect && rect.height > 0 ? rect.bottom + 8 : clientY + 12;

    this.currentText = text;
    this.currentContextSentence = this.extractContextSentence(selection.anchorNode, text);
    this.lastCoords = {
      x: Math.max(12, Math.min(x, window.innerWidth - 96)),
      y: Math.max(12, Math.min(y, window.innerHeight - 44)),
    };
    this.showTrigger(this.lastCoords);
  }

  private showTrigger(coords: Coords): void {
    this.removeTrigger();
    const btn = document.createElement('button');
    btn.className = 'lumi-trigger';
    btn.type = 'button';
    btn.title = '使用 LumiTranslate AI 串流翻譯選取文字';
    btn.textContent = '✦ 翻譯';
    btn.style.left = `${coords.x}px`;
    btn.style.top = `${coords.y}px`;

    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.removeTrigger();
      void this.openAndRun(this.currentText, coords, 'translate');
    });

    this.shadow.appendChild(btn);
    this.triggerEl = btn;
  }

  private removeTrigger(): void {
    if (this.triggerEl) {
      this.triggerEl.remove();
      this.triggerEl = null;
    }
  }

  public closeCard(): void {
    this.abortStream?.();
    this.abortStream = null;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    if (this.cardEl) {
      this.cardEl.remove();
      this.cardEl = null;
      this.resultTextEl = null;
    }
  }

  public async translateCurrentSelection(explicitText?: string): Promise<void> {
    const selection = window.getSelection();
    const text = (explicitText || selection?.toString() || '').trim();
    if (!text) return;

    let coords = this.lastCoords;
    if (selection && selection.rangeCount > 0) {
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        coords = {
          x: Math.max(12, rect.left),
          y: Math.max(12, rect.bottom + 10),
        };
      }
    } else {
      coords = {
        x: Math.max(12, (window.innerWidth - 396) / 2),
        y: 80,
      };
    }

    this.removeTrigger();
    await this.openAndRun(text, coords, 'translate');
  }

  private speak(text: string, langCode?: string): void {
    if (!text.trim() || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      if (langCode) {
        utter.lang = getLanguageByCode(langCode).speechLang;
      }
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }

  private positionCard(card: HTMLDivElement, coords: Coords): void {
    const cardWidth = Math.min(396, window.innerWidth - 24);
    const estimatedHeight = card.offsetHeight || 240;

    let left = coords.x;
    if (left + cardWidth > window.innerWidth - 12) {
      left = window.innerWidth - cardWidth - 12;
    }
    left = Math.max(12, left);

    let top = coords.y;
    if (top + estimatedHeight > window.innerHeight - 12) {
      top = Math.max(12, coords.y - estimatedHeight - 28);
    }

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }

  private extractContextSentence(node: Node | null, fallback: string): string {
    const el = node instanceof HTMLElement ? node : node?.parentElement;
    const block = el?.closest('p, li, blockquote, h1, h2, h3, td, div');
    const raw = (block?.textContent || fallback).replace(/\s+/g, ' ').trim();
    return raw.slice(0, 320);
  }

  private async openAndRun(
    text: string,
    coords: Coords,
    mode: PopupMode
  ): Promise<void> {
    this.currentText = text;
    this.currentTargetLang = this.settings.targetLang;
    this.lastCoords = coords;
    this.mode = mode;
    this.vocabSaved = false;
    this.startStream();
  }

  private startStream(): void {
    this.abortStream?.();
    this.abortStream = null;
    this.currentOutput = '';
    this.currentMeta = '';

    if (this.mode === 'compare') {
      this.renderCard({ state: 'streaming', text: '' }, this.lastCoords);
      void sendRuntimeMessage<CompareEngineResult[]>({
        type: 'COMPARE_TRANSLATE',
        text: this.currentText,
        targetLang: this.currentTargetLang,
        style: this.settings.style,
      }).then((res) => {
        if (!this.cardEl || this.mode !== 'compare') return;
        if (res.ok) {
          this.renderCard({ state: 'compare', results: res.data }, this.lastCoords);
        } else {
          this.renderCard({ state: 'error', error: res.error, code: res.code }, this.lastCoords);
        }
      });
      return;
    }

    this.renderCard({ state: 'streaming', text: '' }, this.lastCoords);

    const req =
      this.mode === 'explain'
        ? ({
            type: 'STREAM_EXPLAIN_TEXT',
            text: this.currentText,
            targetLang: this.currentTargetLang,
          } as const)
        : ({
            type: 'STREAM_TRANSLATE_TEXT',
            text: this.currentText,
            targetLang: this.currentTargetLang,
            style: this.settings.style,
          } as const);

    this.abortStream = openTranslationStream(req, {
      onDelta: (_chunk, accumulated) => {
        this.currentOutput = accumulated;
        if (this.resultTextEl) {
          this.resultTextEl.textContent = accumulated;
          const cursor = document.createElement('span');
          cursor.className = 'lumi-cursor';
          this.resultTextEl.appendChild(cursor);
        } else {
          this.renderCard({ state: 'streaming', text: accumulated }, this.lastCoords);
        }
      },
      onDone: (meta) => {
        this.abortStream = null;
        this.currentOutput = (meta.text || this.currentOutput).trim();
        this.currentMeta = meta.cached
          ? `⚡ 快取 · ${meta.usedModel}`
          : `⚡ ${meta.usedModel} · ${meta.latencyMs}ms`;
        this.renderCard({ state: 'success', text: this.currentOutput }, this.lastCoords);
      },
      onError: (error, code) => {
        this.abortStream = null;
        this.renderCard({ state: 'error', error, code }, this.lastCoords);
      },
    });
  }

  private renderCard(
    view:
      | { state: 'streaming'; text: string }
      | { state: 'success'; text: string }
      | { state: 'compare'; results: CompareEngineResult[] }
      | { state: 'error'; error: string; code?: string },
    coords: Coords
  ): void {
    const existing = this.cardEl;
    const card = existing ?? document.createElement('div');
    card.className = 'lumi-card';
    card.textContent = '';

    // Header
    const header = document.createElement('div');
    header.className = 'lumi-card-header';

    const brand = document.createElement('div');
    brand.className = 'lumi-brand';
    const dot = document.createElement('span');
    dot.className = 'lumi-brand-dot';
    const title = document.createElement('span');
    title.textContent = 'LumiTranslate AI';
    brand.append(dot, title);

    const controls = document.createElement('div');
    controls.className = 'lumi-header-controls';

    const select = document.createElement('select');
    select.className = 'lumi-select';
    select.title = '切換目標語言';
    for (const lang of SUPPORTED_LANGUAGES) {
      const opt = document.createElement('option');
      opt.value = lang.code;
      opt.textContent = lang.label;
      if (lang.code === this.currentTargetLang) opt.selected = true;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      this.currentTargetLang = select.value;
      this.startStream();
    });

    const closeBtn = document.createElement('button');
    closeBtn.className = 'lumi-icon-btn';
    closeBtn.type = 'button';
    closeBtn.title = '關閉 (Esc)';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.closeCard());

    controls.append(select, closeBtn);
    header.append(brand, controls);

    // Mode tabs: 翻譯 vs ✨ AI 深度解析
    const tabs = document.createElement('div');
    tabs.className = 'lumi-tabs';

    const translateTab = document.createElement('button');
    translateTab.type = 'button';
    translateTab.className = `lumi-tab-btn${this.mode === 'translate' ? ' active' : ''}`;
    translateTab.textContent = '⚡ 即時翻譯';
    translateTab.addEventListener('click', () => {
      if (this.mode === 'translate') return;
      this.mode = 'translate';
      this.startStream();
    });

    const explainTab = document.createElement('button');
    explainTab.type = 'button';
    explainTab.className = `lumi-tab-btn${this.mode === 'explain' ? ' active' : ''}`;
    explainTab.textContent = '✨ AI 解析';
    explainTab.addEventListener('click', () => {
      if (this.mode === 'explain') return;
      this.mode = 'explain';
      this.startStream();
    });

    const compareTab = document.createElement('button');
    compareTab.type = 'button';
    compareTab.className = `lumi-tab-btn${this.mode === 'compare' ? ' active' : ''}`;
    compareTab.textContent = '⚖️ 多引擎對比';
    compareTab.addEventListener('click', () => {
      if (this.mode === 'compare') return;
      this.mode = 'compare';
      this.startStream();
    });

    tabs.append(translateTab, explainTab, compareTab);

    // Body
    const body = document.createElement('div');
    body.className = 'lumi-card-body';

    const sourceRow = document.createElement('div');
    sourceRow.className = 'lumi-source-row';
    const preview = document.createElement('div');
    preview.className = 'lumi-source-preview';
    preview.textContent = this.currentText;
    const speakSrcBtn = document.createElement('button');
    speakSrcBtn.type = 'button';
    speakSrcBtn.className = 'lumi-icon-btn';
    speakSrcBtn.title = '朗讀原文';
    speakSrcBtn.textContent = '🔊';
    speakSrcBtn.addEventListener('click', () => this.speak(this.currentText));
    sourceRow.append(preview, speakSrcBtn);
    body.appendChild(sourceRow);

    this.resultTextEl = null;

    if (view.state === 'streaming') {
      const resultEl = document.createElement('div');
      resultEl.className = 'lumi-result-text';
      if (view.text) {
        resultEl.textContent = view.text;
        const cursor = document.createElement('span');
        cursor.className = 'lumi-cursor';
        resultEl.appendChild(cursor);
      } else {
        const loading = document.createElement('div');
        loading.className = 'lumi-loading';
        const spinner = document.createElement('span');
        spinner.className = 'lumi-spinner';
        const label = document.createElement('span');
        label.textContent =
          this.mode === 'explain'
            ? 'AI 解析中...'
            : this.mode === 'compare'
              ? '並行對比多家免費引擎中...'
              : 'AI 串流翻譯中...';
        loading.append(spinner, label);
        resultEl.appendChild(loading);
      }
      this.resultTextEl = resultEl;
      body.appendChild(resultEl);
    } else if (view.state === 'success') {
      const resultEl = document.createElement('div');
      resultEl.className = 'lumi-result-text';
      resultEl.textContent = view.text;
      this.resultTextEl = resultEl;
      body.appendChild(resultEl);

      if (this.currentMeta) {
        const metaEl = document.createElement('div');
        metaEl.className = 'lumi-meta';
        metaEl.textContent = this.currentMeta;
        body.appendChild(metaEl);
      }
    } else if (view.state === 'compare') {
      const list = document.createElement('div');
      list.className = 'lumi-compare-list';
      for (const item of view.results) {
        const box = document.createElement('div');
        box.className = 'lumi-compare-card';

        const head = document.createElement('div');
        head.className = 'lumi-compare-head';
        const nameSpan = document.createElement('span');
        nameSpan.textContent = `${item.engineLabel} · ${item.latencyMs}ms`;
        head.appendChild(nameSpan);

        if (item.ok && item.translated) {
          const cp = document.createElement('button');
          cp.type = 'button';
          cp.className = 'lumi-action-btn';
          cp.style.padding = '2px 7px';
          cp.style.fontSize = '11px';
          cp.textContent = '複製';
          cp.addEventListener('click', async () => {
            await navigator.clipboard.writeText(item.translated || '');
            cp.textContent = '✓';
            window.setTimeout(() => {
              cp.textContent = '複製';
            }, 1200);
          });
          head.appendChild(cp);
        }

        const txt = document.createElement('div');
        txt.className = item.ok ? 'lumi-result-text' : 'lumi-error';
        txt.style.fontSize = '13px';
        txt.textContent = item.ok
          ? item.translated || ''
          : item.error || '無法取得譯文';

        box.append(head, txt);
        list.appendChild(box);
      }
      body.appendChild(list);
    } else {
      const errEl = document.createElement('div');
      errEl.className = 'lumi-error';
      errEl.textContent = view.error;
      body.appendChild(errEl);
    }

    // Footer
    const footer = document.createElement('div');
    footer.className = 'lumi-card-footer';

    const leftActions = document.createElement('div');
    leftActions.style.display = 'flex';
    leftActions.style.gap = '6px';

    if (view.state === 'success') {
      const copyBtn = document.createElement('button');
      copyBtn.className = 'lumi-action-btn primary';
      copyBtn.type = 'button';
      copyBtn.textContent = '複製';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(this.currentOutput);
          copyBtn.textContent = '已複製 ✓';
          window.setTimeout(() => {
            copyBtn.textContent = '複製';
          }, 1500);
        } catch {
          copyBtn.textContent = '複製失敗';
        }
      });
      leftActions.appendChild(copyBtn);

      if (this.mode === 'translate') {
        const speakDstBtn = document.createElement('button');
        speakDstBtn.className = 'lumi-action-btn';
        speakDstBtn.type = 'button';
        speakDstBtn.textContent = '🔊';
        speakDstBtn.title = '朗讀譯文';
        speakDstBtn.addEventListener('click', () =>
          this.speak(this.currentOutput, this.currentTargetLang)
        );
        leftActions.appendChild(speakDstBtn);

        const vocabBtn = document.createElement('button');
        vocabBtn.className = 'lumi-action-btn';
        vocabBtn.type = 'button';
        vocabBtn.textContent = this.vocabSaved ? '⭐ 已收生字本' : '☆ 收藏生字';
        vocabBtn.addEventListener('click', async () => {
          await sendRuntimeMessage({
            type: 'ADD_VOCAB',
            item: {
              word: this.currentText,
              translation: this.currentOutput,
              contextSentence: this.currentContextSentence || this.currentText,
              pageTitle: document.title || window.location.hostname,
              pageUrl: window.location.href,
              targetLang: this.currentTargetLang,
            },
          });
          this.vocabSaved = true;
          vocabBtn.textContent = '⭐ 已收生字本';
        });
        leftActions.appendChild(vocabBtn);
      }
    }

    if (view.state === 'error' && view.code === 'NO_API_KEY') {
      const openOptBtn = document.createElement('button');
      openOptBtn.className = 'lumi-action-btn primary';
      openOptBtn.type = 'button';
      openOptBtn.textContent = '設定免費 API Key';
      openOptBtn.addEventListener('click', () => {
        void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
        this.closeCard();
      });
      leftActions.appendChild(openOptBtn);
    } else if (view.state === 'error') {
      const retryBtn = document.createElement('button');
      retryBtn.className = 'lumi-action-btn';
      retryBtn.type = 'button';
      retryBtn.textContent = '重試';
      retryBtn.addEventListener('click', () => this.startStream());
      leftActions.appendChild(retryBtn);
    }

    const settingsBtn = document.createElement('button');
    settingsBtn.className = 'lumi-action-btn';
    settingsBtn.type = 'button';
    settingsBtn.textContent = '設定';
    settingsBtn.addEventListener('click', () => {
      void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
    });

    footer.append(leftActions, settingsBtn);
    card.append(header, tabs, body, footer);

    if (!existing) {
      this.shadow.appendChild(card);
      this.cardEl = card;
    }

    this.positionCard(card, coords);
  }
}
