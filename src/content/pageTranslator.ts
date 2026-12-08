import { tryChromeBuiltinTranslate } from '../shared/chromeBuiltinTranslator';
import { isLikelyTargetLanguage } from '../shared/langDetect';
import { openTranslationStream, sendRuntimeMessage } from '../shared/messaging';
import { normalizeDomain } from '../shared/storage';
import type {
  BatchTranslateItem,
  BilingualTheme,
  ExtensionSettings,
  PageTranslateState,
  PageTranslateStatus,
} from '../shared/types';
import { BILINGUAL_PAGE_STYLES } from './styles';

const STYLE_TAG_ID = 'lumitranslate-bilingual-styles';
const TRANSLATED_ATTR = 'data-lumi-translated';
const OBSERVED_ATTR = 'data-lumi-observed';

const BLOCK_SELECTOR =
  'p, h1, h2, h3, h4, h5, h6, li, blockquote, figcaption, dt, dd, td, th';
const SKIP_ANCESTOR_SELECTOR =
  'script, style, noscript, code, pre, kbd, samp, textarea, input, select, button, svg, math, nav, [contenteditable="true"], [aria-hidden="true"], .lumi-bilingual-block, #lumitranslate-shadow-host';

const FIRST_WAVE_BATCH_SIZE = 4;
const NORMAL_BATCH_SIZE = 8;
const MAX_BATCH_CHARS = 2400;
const MAX_CONCURRENT_STREAMS = 4;

interface PendingParagraph {
  id: number;
  el: HTMLElement;
  text: string;
  placeholder: HTMLSpanElement;
}

export class PageTranslatorController {
  private readonly shadow: ShadowRoot;
  private settings: ExtensionSettings;
  private state: PageTranslateState = 'idle';
  private completed = 0;
  private total = 0;
  private runToken = 0;

  private intersectionObserver: IntersectionObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private nextItemId = 1;

  private visibleQueue: PendingParagraph[] = [];
  private flushTimer: number | null = null;
  private activeStreams = 0;
  private activeAborts = new Set<() => void>();
  private firstWaveSent = false;

  private pillEl: HTMLDivElement | null = null;
  private lastError = '';
  private statusListeners = new Set<(status: PageTranslateStatus) => void>();

  // Hover-to-translate state
  private modifierPressed = false;
  private lastHoveredEl: HTMLElement | null = null;

  constructor(shadow: ShadowRoot, settings: ExtensionSettings) {
    this.shadow = shadow;
    this.settings = settings;
    this.applyThemeAttribute(settings.bilingualTheme);
    this.bindHoverTranslator();
    this.checkAutoTranslateDomain();
  }

  public onStatusChange(cb: (status: PageTranslateStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  private emitStatus(): void {
    const status = this.getStatus();
    this.statusListeners.forEach((cb) => cb(status));
  }

  public updateSettings(settings: ExtensionSettings): void {
    const prevTheme = this.settings.bilingualTheme;
    this.settings = settings;
    if (prevTheme !== settings.bilingualTheme) {
      this.applyThemeAttribute(settings.bilingualTheme);
      this.emitStatus();
    }
  }

  public setTheme(theme: BilingualTheme): PageTranslateStatus {
    this.settings = { ...this.settings, bilingualTheme: theme };
    this.applyThemeAttribute(theme);
    this.emitStatus();
    return this.getStatus();
  }

  private applyThemeAttribute(theme: BilingualTheme): void {
    document.documentElement.setAttribute('data-lumi-theme', theme);
  }

  public getStatus(): PageTranslateStatus {
    return {
      state: this.state,
      completed: this.completed,
      total: this.total,
      theme: this.settings.bilingualTheme,
    };
  }

  private ensurePageStyles(): void {
    if (document.getElementById(STYLE_TAG_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = BILINGUAL_PAGE_STYLES;
    (document.head || document.documentElement).appendChild(style);
    this.applyThemeAttribute(this.settings.bilingualTheme);
  }

  private checkAutoTranslateDomain(): void {
    const host = normalizeDomain(window.location.hostname);
    if (!host) return;
    if (this.settings.neverTranslateDomains.includes(host)) return;
    if (this.settings.alwaysTranslateDomains.includes(host)) {
      window.setTimeout(() => {
        if (this.state === 'idle') {
          void this.startViewportTranslation();
        }
      }, 450);
    }
  }

  // ==================== Hover-to-Translate (Alt/Ctrl/Shift + Hover) ====================
  private bindHoverTranslator(): void {
    const matchesKey = (key: string) => {
      const target = this.settings.hoverTriggerKey;
      if (target === 'off') return false;
      return key === target;
    };

    document.addEventListener('keydown', (e) => {
      if (matchesKey(e.key)) {
        this.modifierPressed = true;
        if (this.lastHoveredEl) {
          this.lastHoveredEl.classList.add('lumi-hover-target-hint');
          void this.toggleSingleParagraph(this.lastHoveredEl);
        }
      }
    });

    document.addEventListener('keyup', (e) => {
      if (matchesKey(e.key)) {
        this.modifierPressed = false;
        this.clearHoverHint();
      }
    });

    window.addEventListener('blur', () => {
      this.modifierPressed = false;
      this.clearHoverHint();
    });

    document.addEventListener(
      'mousemove',
      (e) => {
        if (this.settings.hoverTriggerKey === 'off') return;

        const target = e.target instanceof Element ? e.target : null;
        if (!target || target.closest(SKIP_ANCESTOR_SELECTOR)) {
          this.clearHoverHint();
          this.lastHoveredEl = null;
          return;
        }

        const block = target.closest<HTMLElement>(BLOCK_SELECTOR);
        if (!block || block.closest(SKIP_ANCESTOR_SELECTOR)) {
          this.clearHoverHint();
          this.lastHoveredEl = null;
          return;
        }

        if (block === this.lastHoveredEl) return;
        this.clearHoverHint();
        this.lastHoveredEl = block;

        const isHeld =
          this.modifierPressed ||
          (this.settings.hoverTriggerKey === 'Alt' && e.altKey) ||
          (this.settings.hoverTriggerKey === 'Control' && e.ctrlKey) ||
          (this.settings.hoverTriggerKey === 'Shift' && e.shiftKey);

        if (isHeld) {
          block.classList.add('lumi-hover-target-hint');
          void this.toggleSingleParagraph(block);
        }
      },
      { passive: true }
    );
  }

  private clearHoverHint(): void {
    if (this.lastHoveredEl) {
      this.lastHoveredEl.classList.remove('lumi-hover-target-hint');
    }
  }

  private async toggleSingleParagraph(el: HTMLElement): Promise<void> {
    this.ensurePageStyles();
    const existing = el.querySelector<HTMLSpanElement>(':scope > .lumi-bilingual-block');
    if (existing) {
      existing.remove();
      el.removeAttribute(TRANSLATED_ATTR);
      return;
    }

    const text = this.extractCleanText(el);
    if (!this.shouldTranslateText(text, el.tagName, false)) return;

    const block = document.createElement('span');
    block.className = 'lumi-bilingual-block lumi-bilingual-loading';
    block.textContent = '✦ 翻譯中...';
    el.setAttribute(TRANSLATED_ATTR, '1');
    el.appendChild(block);

    openTranslationStream(
      {
        type: 'STREAM_TRANSLATE_TEXT',
        text,
        targetLang: this.settings.targetLang,
        style: this.settings.style,
        saveHistory: false,
      },
      {
        onDelta: (_chunk, accumulated) => {
          block.classList.remove('lumi-bilingual-loading');
          block.textContent = accumulated;
        },
        onDone: (meta) => {
          block.classList.remove('lumi-bilingual-loading');
          const finalText = (meta.text || block.textContent || '').trim();
          if (!finalText) {
            block.remove();
            el.removeAttribute(TRANSLATED_ATTR);
            return;
          }
          this.renderTranslatedBlock(block, finalText, text, meta.usedModel);
        },
        onError: (err) => {
          block.classList.remove('lumi-bilingual-loading');
          block.classList.add('lumi-bilingual-error');
          block.textContent = `（翻譯失敗：${err}）`;
        },
      }
    );
  }

  // ==================== Full-Page Viewport-First Streaming ====================
  public async toggle(): Promise<PageTranslateStatus> {
    if (this.state === 'translating') {
      this.pauseTranslation();
      return this.getStatus();
    }

    if (this.state === 'translated') {
      document.documentElement.classList.add('lumi-bilingual-hidden');
      this.state = 'hidden';
      this.renderPill();
      this.emitStatus();
      return this.getStatus();
    }

    if (this.state === 'hidden') {
      document.documentElement.classList.remove('lumi-bilingual-hidden');
      this.state = 'translated';
      this.renderPill();
      this.emitStatus();
      return this.getStatus();
    }

    void this.startViewportTranslation();
    return this.getStatus();
  }

  public restore(): PageTranslateStatus {
    this.teardownObserversAndStreams();
    document.documentElement.classList.remove('lumi-bilingual-hidden');
    document.querySelectorAll('.lumi-bilingual-block').forEach((n) => n.remove());
    document.querySelectorAll(`[${TRANSLATED_ATTR}]`).forEach((el) => {
      el.removeAttribute(TRANSLATED_ATTR);
    });
    document.querySelectorAll(`[${OBSERVED_ATTR}]`).forEach((el) => {
      el.removeAttribute(OBSERVED_ATTR);
    });

    this.state = 'idle';
    this.completed = 0;
    this.total = 0;
    this.lastError = '';
    this.removePill();
    this.emitStatus();
    return this.getStatus();
  }

  private pauseTranslation(): void {
    this.teardownObserversAndStreams();
    document.querySelectorAll('.lumi-bilingual-loading').forEach((node) => {
      const parent = node.parentElement;
      node.remove();
      parent?.removeAttribute(TRANSLATED_ATTR);
    });

    const hasAny = document.querySelector('.lumi-bilingual-block') !== null;
    this.state = hasAny ? 'translated' : 'idle';
    if (!hasAny) {
      this.removePill();
    } else {
      this.renderPill();
    }
    this.emitStatus();
  }

  private teardownObserversAndStreams(): void {
    this.runToken += 1;
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;
    this.activeAborts.forEach((abort) => abort());
    this.activeAborts.clear();
    this.visibleQueue = [];
    this.activeStreams = 0;
  }

  private startViewportTranslation(): void {
    this.ensurePageStyles();
    document.documentElement.classList.remove('lumi-bilingual-hidden');

    this.teardownObserversAndStreams();
    const token = ++this.runToken;
    this.firstWaveSent = false;
    this.completed = 0;
    this.total = 0;
    this.lastError = '';
    this.state = 'translating';

    const candidates = this.scanElements(document.body);
    if (candidates.length === 0) {
      this.state = 'idle';
      this.lastError = '此頁面目前沒有需要翻譯的外文段落。';
      this.renderPill();
      this.emitStatus();
      window.setTimeout(() => {
        if (this.state === 'idle') this.removePill();
      }, 2600);
      return;
    }

    this.total = candidates.length;
    this.renderPill();
    this.emitStatus();

    // IntersectionObserver: translate ONLY what's in or near the viewport!
    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        if (token !== this.runToken) return;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          this.intersectionObserver?.unobserve(el);
          this.enqueueElement(el, token);
        }
      },
      {
        rootMargin: '450px 0px 550px 0px',
        threshold: 0.01,
      }
    );

    for (const el of candidates) {
      el.setAttribute(OBSERVED_ATTR, '1');
      this.intersectionObserver.observe(el);
    }

    // MutationObserver: automatically translate newly loaded content (X, Reddit, GitHub, etc.)
    this.mutationObserver = new MutationObserver((mutations) => {
      if (token !== this.runToken || this.state === 'hidden') return;
      for (const m of mutations) {
        for (const node of Array.from(m.addedNodes)) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.closest(SKIP_ANCESTOR_SELECTOR)) continue;
          const fresh = this.scanElements(node);
          for (const el of fresh) {
            el.setAttribute(OBSERVED_ATTR, '1');
            this.total += 1;
            this.intersectionObserver?.observe(el);
          }
        }
      }
    });

    this.mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  private scanElements(root: HTMLElement): HTMLElement[] {
    const raw: HTMLElement[] = [];
    if (root.matches?.(BLOCK_SELECTOR)) {
      raw.push(root);
    }
    raw.push(...Array.from(root.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)));

    const accepted: HTMLElement[] = [];
    const acceptedSet = new Set<HTMLElement>();

    for (const el of raw) {
      if (el.hasAttribute(TRANSLATED_ATTR) || el.hasAttribute(OBSERVED_ATTR)) continue;
      if (el.closest(SKIP_ANCESTOR_SELECTOR)) continue;
      if (this.isHiddenElement(el)) continue;

      const nested = el.querySelector(BLOCK_SELECTOR);
      if (nested && nested !== el) continue;

      let parent = el.parentElement;
      let ancestorAccepted = false;
      while (parent) {
        if (acceptedSet.has(parent)) {
          ancestorAccepted = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (ancestorAccepted) continue;

      const text = this.extractCleanText(el);
      if (!this.shouldTranslateText(text, el.tagName, true)) continue;

      accepted.push(el);
      acceptedSet.add(el);
    }

    return accepted;
  }

  private isHiddenElement(el: HTMLElement): boolean {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return true;
    }
    const rect = el.getBoundingClientRect();
    return rect.width === 0 || rect.height === 0;
  }

  private extractCleanText(el: HTMLElement): string {
    return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  private shouldTranslateText(
    text: string,
    tagName: string,
    skipTargetLang: boolean
  ): boolean {
    if (!text) return false;
    if (/^[\d\s.,:%$€£¥+\-*/=<>()[\]{}|\\/_@#!?~^&]+$/.test(text)) return false;
    if (/^https?:\/\/\S+$/i.test(text)) return false;
    if (skipTargetLang && isLikelyTargetLanguage(text, this.settings.targetLang)) {
      return false;
    }
    const isHeading = /^H[1-6]$/.test(tagName);
    return text.length >= (isHeading ? 2 : 5);
  }

  private enqueueElement(el: HTMLElement, token: number): void {
    if (token !== this.runToken) return;
    if (el.hasAttribute(TRANSLATED_ATTR)) return;

    const text = this.extractCleanText(el);
    if (!this.shouldTranslateText(text, el.tagName, true)) return;

    const placeholder = document.createElement('span');
    placeholder.className = 'lumi-bilingual-block lumi-bilingual-loading';
    placeholder.textContent = '✦ 翻譯中...';
    el.setAttribute(TRANSLATED_ATTR, '1');
    el.appendChild(placeholder);

    this.visibleQueue.push({
      id: this.nextItemId++,
      el,
      text,
      placeholder,
    });

    this.scheduleFlush(token);
  }

  private scheduleFlush(token: number): void {
    if (this.flushTimer !== null) return;
    const delay = this.firstWaveSent ? 90 : 35;
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      this.pumpQueue(token);
    }, delay);
  }

  private pumpQueue(token: number): void {
    if (token !== this.runToken) return;

    while (this.visibleQueue.length > 0 && this.activeStreams < MAX_CONCURRENT_STREAMS) {
      const maxCount = this.firstWaveSent ? NORMAL_BATCH_SIZE : FIRST_WAVE_BATCH_SIZE;
      this.firstWaveSent = true;

      const batch: PendingParagraph[] = [];
      let chars = 0;

      while (this.visibleQueue.length > 0 && batch.length < maxCount) {
        const next = this.visibleQueue[0];
        if (batch.length > 0 && chars + next.text.length > MAX_BATCH_CHARS) break;
        batch.push(this.visibleQueue.shift()!);
        chars += next.text.length;
      }

      if (batch.length > 0) {
        this.dispatchStreamingBatch(batch, token);
      }
    }

    if (this.visibleQueue.length === 0 && this.activeStreams === 0 && this.state === 'translating') {
      this.state = 'translated';
      this.renderPill();
      this.emitStatus();
    }
  }

  private dispatchStreamingBatch(batch: PendingParagraph[], token: number): void {
    // Ultra-fast 0ms local Chrome Built-in Translator path when selected!
    if (
      this.settings.fastEngine === 'chrome-builtin' &&
      this.settings.engine !== 'gemini'
    ) {
      void this.dispatchChromeBuiltinBatch(batch, token);
      return;
    }

    this.dispatchRemoteStreamingBatch(batch, token);
  }

  private async dispatchChromeBuiltinBatch(
    batch: PendingParagraph[],
    token: number
  ): Promise<void> {
    this.activeStreams += 1;
    const fallbackItems: PendingParagraph[] = [];

    for (const entry of batch) {
      if (token !== this.runToken) {
        this.activeStreams = Math.max(0, this.activeStreams - 1);
        return;
      }
      const res = await tryChromeBuiltinTranslate(
        entry.text,
        this.settings.targetLang
      );
      if (token !== this.runToken) {
        this.activeStreams = Math.max(0, this.activeStreams - 1);
        return;
      }
      if (res && res.translated) {
        entry.placeholder.classList.remove('lumi-bilingual-loading');
        this.renderTranslatedBlock(
          entry.placeholder,
          res.translated,
          entry.text,
          'Chrome 本機離線（極速）'
        );
        this.completed += 1;
        this.renderPill();
      } else {
        fallbackItems.push(entry);
      }
    }

    this.activeStreams = Math.max(0, this.activeStreams - 1);
    if (fallbackItems.length > 0 && token === this.runToken) {
      this.dispatchRemoteStreamingBatch(fallbackItems, token);
    } else {
      this.pumpQueue(token);
    }
  }

  private dispatchRemoteStreamingBatch(batch: PendingParagraph[], token: number): void {
    this.activeStreams += 1;
    const byId = new Map(batch.map((b) => [b.id, b]));
    const resolvedIds = new Set<number>();
    const items: BatchTranslateItem[] = batch.map((b) => ({ id: b.id, text: b.text }));

    const abort = openTranslationStream(
      {
        type: 'STREAM_TRANSLATE_BATCH',
        items,
        targetLang: this.settings.targetLang,
        style: this.settings.style,
      },
      {
        onItem: (id, translated) => {
          if (token !== this.runToken) return;
          const entry = byId.get(id);
          if (!entry || resolvedIds.has(id)) return;
          resolvedIds.add(id);

          const clean = translated.trim();
          entry.placeholder.classList.remove('lumi-bilingual-loading');
          if (!clean || clean === entry.text) {
            entry.placeholder.remove();
            entry.el.removeAttribute(TRANSLATED_ATTR);
          } else {
            this.renderTranslatedBlock(
              entry.placeholder,
              clean,
              entry.text,
              this.settings.engine === 'gemini' ? 'Gemini AI' : 'Google 極速引擎'
            );
          }

          this.completed += 1;
          this.renderPill();
        },

        onDone: (meta) => {
          this.activeAborts.delete(abort);
          this.activeStreams = Math.max(0, this.activeStreams - 1);
          if (token !== this.runToken) return;

          // Clean up any items that didn't emit
          for (const entry of batch) {
            if (!resolvedIds.has(entry.id)) {
              entry.placeholder.remove();
              entry.el.removeAttribute(TRANSLATED_ATTR);
              this.completed += 1;
            } else {
              // Update model label on refine button if it was already Gemini
              const refineBtn = entry.placeholder.querySelector('.lumi-ai-refine-btn');
              if (refineBtn && !meta.usedModel.includes('極速')) {
                refineBtn.textContent = '✨ 重譯';
              }
            }
          }

          this.renderPill();
          this.pumpQueue(token);
        },

        onError: (error, code) => {
          this.activeAborts.delete(abort);
          this.activeStreams = Math.max(0, this.activeStreams - 1);
          if (token !== this.runToken) return;

          this.lastError = error;
          if (code === 'NO_API_KEY' || code === 'INVALID_API_KEY') {
            this.pauseTranslation();
            this.renderPill(code === 'NO_API_KEY');
            return;
          }

          for (const entry of batch) {
            if (!resolvedIds.has(entry.id)) {
              entry.placeholder.classList.remove('lumi-bilingual-loading');
              entry.placeholder.classList.add('lumi-bilingual-error');
              entry.placeholder.textContent = `（翻譯失敗：${error}）`;
              this.completed += 1;
            }
          }

          this.renderPill();
          this.pumpQueue(token);
        },
      }
    );

    this.activeAborts.add(abort);
  }

  private renderTranslatedBlock(
    container: HTMLSpanElement,
    translated: string,
    sourceText: string,
    usedModel: string
  ): void {
    container.textContent = translated;

    // Add hover "✨ AI 精譯" upgrade button (surpasses Immersive Translate!)
    const refineBtn = document.createElement('button');
    refineBtn.type = 'button';
    refineBtn.className = 'lumi-ai-refine-btn';
    const isFast = usedModel.includes('極速');
    refineBtn.textContent = isFast ? '✨ AI 精譯' : '✨ AI 重譯';
    refineBtn.title = '使用 Gemini AI 重新高精準度串流翻譯此段';

    refineBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      container.classList.add('lumi-bilingual-loading');
      container.textContent = '✨ Gemini AI 精譯中...';

      openTranslationStream(
        {
          type: 'STREAM_TRANSLATE_TEXT',
          text: sourceText,
          targetLang: this.settings.targetLang,
          style: this.settings.style,
          forceEngine: 'gemini',
          saveHistory: false,
        },
        {
          onDelta: (_chunk, acc) => {
            container.classList.remove('lumi-bilingual-loading');
            container.textContent = acc;
          },
          onDone: (meta) => {
            container.classList.remove('lumi-bilingual-loading');
            this.renderTranslatedBlock(
              container,
              (meta.text || container.textContent || '').trim(),
              sourceText,
              meta.usedModel
            );
          },
          onError: (err) => {
            container.classList.remove('lumi-bilingual-loading');
            container.classList.add('lumi-bilingual-error');
            container.textContent = `（AI 精譯失敗：${err}）`;
          },
        }
      );
    });

    container.appendChild(refineBtn);
  }

  private removePill(): void {
    if (this.pillEl) {
      this.pillEl.remove();
      this.pillEl = null;
    }
  }

  private renderPill(showOpenOptions = false): void {
    const pill = this.pillEl ?? document.createElement('div');
    pill.className = 'lumi-pill';
    pill.textContent = '';

    if (this.state === 'translating') {
      const spinner = document.createElement('span');
      spinner.className = 'lumi-spinner';

      const text = document.createElement('span');
      text.textContent = `翻譯中 ${this.completed}/${this.total}`;

      const stopBtn = document.createElement('button');
      stopBtn.className = 'lumi-pill-btn danger';
      stopBtn.type = 'button';
      stopBtn.textContent = '暫停';
      stopBtn.addEventListener('click', () => this.pauseTranslation());

      pill.append(spinner, text, stopBtn);
    } else if (this.state === 'translated' || this.state === 'hidden') {
      const label = document.createElement('span');
      label.textContent =
        this.state === 'hidden'
          ? '✦ 已隱藏譯文'
          : this.settings.bilingualTheme === 'replace'
            ? '✦ 純譯文模式'
            : '✦ 雙語對照中';

      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'lumi-pill-btn';
      toggleBtn.type = 'button';
      toggleBtn.textContent = this.state === 'translated' ? '隱藏譯文' : '顯示譯文';
      toggleBtn.addEventListener('click', () => void this.toggle());

      const modeBtn = document.createElement('button');
      modeBtn.className = 'lumi-pill-btn';
      modeBtn.type = 'button';
      modeBtn.textContent =
        this.settings.bilingualTheme === 'replace' ? '改雙語' : '純譯文';
      modeBtn.addEventListener('click', () => {
        const nextTheme: BilingualTheme =
          this.settings.bilingualTheme === 'replace' ? 'accent' : 'replace';
        this.setTheme(nextTheme);
        void sendRuntimeMessage({
          type: 'SAVE_SETTINGS',
          settings: { bilingualTheme: nextTheme },
        });
        this.renderPill();
      });

      const restoreBtn = document.createElement('button');
      restoreBtn.className = 'lumi-pill-btn danger';
      restoreBtn.type = 'button';
      restoreBtn.textContent = '還原';
      restoreBtn.addEventListener('click', () => this.restore());

      pill.append(label, toggleBtn, modeBtn, restoreBtn);
    } else if (this.lastError) {
      const errText = document.createElement('span');
      errText.textContent = this.lastError;
      pill.appendChild(errText);

      if (showOpenOptions) {
        const optBtn = document.createElement('button');
        optBtn.className = 'lumi-pill-btn';
        optBtn.type = 'button';
        optBtn.textContent = '前往設定';
        optBtn.addEventListener('click', () => {
          void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
          this.removePill();
        });
        pill.appendChild(optBtn);
      }

      const closeBtn = document.createElement('button');
      closeBtn.className = 'lumi-pill-btn';
      closeBtn.type = 'button';
      closeBtn.textContent = '✕';
      closeBtn.addEventListener('click', () => this.removePill());
      pill.appendChild(closeBtn);
    } else {
      this.removePill();
      return;
    }

    if (!this.pillEl) {
      this.shadow.appendChild(pill);
      this.pillEl = pill;
    }
  }
}
