import { sendRuntimeMessage } from '../shared/messaging';
import type {
  BatchTranslateItem,
  BatchTranslateResult,
  ExtensionSettings,
  PageTranslateState,
  PageTranslateStatus,
} from '../shared/types';
import { BILINGUAL_PAGE_STYLES } from './styles';

const STYLE_TAG_ID = 'lumitranslate-bilingual-styles';
const TRANSLATED_ATTR = 'data-lumi-translated';
const BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, figcaption, dt, dd, td, th';
const SKIP_ANCESTOR_SELECTOR =
  'script, style, noscript, code, pre, kbd, samp, textarea, input, select, button, svg, math, nav, [contenteditable="true"], [aria-hidden="true"], .lumi-bilingual-block';

const MAX_BATCH_ITEMS = 10;
const MAX_BATCH_CHARS = 2600;
const CONCURRENCY = 2;

export class PageTranslatorController {
  private readonly shadow: ShadowRoot;
  private settings: ExtensionSettings;
  private state: PageTranslateState = 'idle';
  private completed = 0;
  private total = 0;
  private aborted = false;
  private runToken = 0;
  private pillEl: HTMLDivElement | null = null;
  private lastError = '';

  constructor(shadow: ShadowRoot, settings: ExtensionSettings) {
    this.shadow = shadow;
    this.settings = settings;
  }

  updateSettings(settings: ExtensionSettings): void {
    this.settings = settings;
    const blocks = document.querySelectorAll('.lumi-bilingual-block');
    blocks.forEach((el) => {
      el.classList.toggle('lumi-bilingual-accent', settings.bilingualHighlight);
    });
  }

  getStatus(): PageTranslateStatus {
    return {
      state: this.state,
      completed: this.completed,
      total: this.total,
    };
  }

  private ensurePageStyles(): void {
    if (document.getElementById(STYLE_TAG_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = BILINGUAL_PAGE_STYLES;
    (document.head || document.documentElement).appendChild(style);
  }

  public async toggle(): Promise<PageTranslateStatus> {
    if (this.state === 'translating') {
      this.stop();
      return this.getStatus();
    }

    if (this.state === 'translated') {
      document.documentElement.classList.add('lumi-bilingual-hidden');
      this.state = 'hidden';
      this.renderPill();
      return this.getStatus();
    }

    if (this.state === 'hidden') {
      document.documentElement.classList.remove('lumi-bilingual-hidden');
      this.state = 'translated';
      this.renderPill();
      return this.getStatus();
    }

    void this.startTranslation();
    return this.getStatus();
  }

  public restore(): PageTranslateStatus {
    this.aborted = true;
    this.runToken += 1;

    document.documentElement.classList.remove('lumi-bilingual-hidden');
    document.querySelectorAll('.lumi-bilingual-block').forEach((node) => node.remove());
    document.querySelectorAll(`[${TRANSLATED_ATTR}]`).forEach((el) => {
      el.removeAttribute(TRANSLATED_ATTR);
    });

    this.state = 'idle';
    this.completed = 0;
    this.total = 0;
    this.lastError = '';
    this.removePill();
    return this.getStatus();
  }

  private stop(): void {
    this.aborted = true;
    this.runToken += 1;
    // Remove pending loading placeholders
    document.querySelectorAll('.lumi-bilingual-loading').forEach((node) => {
      const parent = node.parentElement;
      node.remove();
      parent?.removeAttribute(TRANSLATED_ATTR);
    });

    const hasAnyTranslated = document.querySelector('.lumi-bilingual-block') !== null;
    this.state = hasAnyTranslated ? 'translated' : 'idle';
    if (!hasAnyTranslated) {
      this.removePill();
    } else {
      this.renderPill();
    }
  }

  private collectTranslatableElements(): HTMLElement[] {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(BLOCK_SELECTOR));
    const accepted: HTMLElement[] = [];
    const acceptedSet = new Set<HTMLElement>();

    for (const el of candidates) {
      if (el.hasAttribute(TRANSLATED_ATTR)) continue;
      if (el.closest(SKIP_ANCESTOR_SELECTOR)) continue;
      if (this.isHiddenElement(el)) continue;

      // Skip container if it contains nested candidate blocks (prefer inner paragraphs)
      const nestedBlock = el.querySelector(BLOCK_SELECTOR);
      if (nestedBlock && nestedBlock !== el) continue;

      // Skip if an ancestor is already accepted
      let parent = el.parentElement;
      let hasAcceptedAncestor = false;
      while (parent) {
        if (acceptedSet.has(parent)) {
          hasAcceptedAncestor = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (hasAcceptedAncestor) continue;

      const text = this.extractCleanText(el);
      if (!this.shouldTranslateText(text, el.tagName)) continue;

      accepted.push(el);
      acceptedSet.add(el);
    }

    // Prioritize blocks near the current viewport first for instant perceived speed
    const viewTop = window.scrollY;
    const viewBottom = viewTop + window.innerHeight;
    accepted.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const topA = ra.top + viewTop;
      const topB = rb.top + viewTop;
      const inViewA = topA >= viewTop - 200 && topA <= viewBottom + 400 ? 0 : 1;
      const inViewB = topB >= viewTop - 200 && topB <= viewBottom + 400 ? 0 : 1;
      if (inViewA !== inViewB) return inViewA - inViewB;
      return topA - topB;
    });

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
    return (el.innerText || el.textContent || '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private shouldTranslateText(text: string, tagName: string): boolean {
    if (!text) return false;
    // Skip pure numbers, symbols, timestamps, URLs
    if (/^[\d\s.,:%$€£¥+\-*/=<>()[\]{}|\\/_@#!?~^&]+$/.test(text)) return false;
    if (/^https?:\/\/\S+$/i.test(text)) return false;

    const isHeading = /^H[1-6]$/.test(tagName);
    const minLen = isHeading ? 2 : 6;
    return text.length >= minLen;
  }

  private createBatches(elements: HTMLElement[]): Array<{
    items: BatchTranslateItem[];
    placeholders: Map<number, HTMLSpanElement>;
    elements: Map<number, HTMLElement>;
  }> {
    const batches: Array<{
      items: BatchTranslateItem[];
      placeholders: Map<number, HTMLSpanElement>;
      elements: Map<number, HTMLElement>;
    }> = [];

    let currentItems: BatchTranslateItem[] = [];
    let currentPlaceholders = new Map<number, HTMLSpanElement>();
    let currentElements = new Map<number, HTMLElement>();
    let currentChars = 0;

    elements.forEach((el, idx) => {
      const text = this.extractCleanText(el);
      const placeholder = document.createElement('span');
      placeholder.className = `lumi-bilingual-block lumi-bilingual-loading${
        this.settings.bilingualHighlight ? ' lumi-bilingual-accent' : ''
      }`;
      placeholder.textContent = 'AI 翻譯中...';
      el.setAttribute(TRANSLATED_ATTR, '1');
      el.appendChild(placeholder);

      if (
        currentItems.length > 0 &&
        (currentItems.length >= MAX_BATCH_ITEMS || currentChars + text.length > MAX_BATCH_CHARS)
      ) {
        batches.push({
          items: currentItems,
          placeholders: currentPlaceholders,
          elements: currentElements,
        });
        currentItems = [];
        currentPlaceholders = new Map();
        currentElements = new Map();
        currentChars = 0;
      }

      currentItems.push({ id: idx, text });
      currentPlaceholders.set(idx, placeholder);
      currentElements.set(idx, el);
      currentChars += text.length;
    });

    if (currentItems.length > 0) {
      batches.push({
        items: currentItems,
        placeholders: currentPlaceholders,
        elements: currentElements,
      });
    }

    return batches;
  }

  private async startTranslation(): Promise<void> {
    this.ensurePageStyles();
    document.documentElement.classList.remove('lumi-bilingual-hidden');

    const elements = this.collectTranslatableElements();
    if (elements.length === 0) {
      this.lastError = '找不到可翻譯的段落文字。';
      this.renderPill();
      window.setTimeout(() => {
        if (this.state === 'idle') this.removePill();
      }, 2800);
      return;
    }

    const token = ++this.runToken;
    this.aborted = false;
    this.state = 'translating';
    this.completed = 0;
    this.total = elements.length;
    this.lastError = '';
    this.renderPill();

    const batches = this.createBatches(elements);
    let nextBatchIdx = 0;
    let fatalError = false;

    const worker = async () => {
      while (!this.aborted && !fatalError && nextBatchIdx < batches.length) {
        const batchIndex = nextBatchIdx++;
        const batch = batches[batchIndex];

        const response = await sendRuntimeMessage<{
          translations: BatchTranslateResult[];
        }>({
          type: 'TRANSLATE_BATCH',
          items: batch.items,
          targetLang: this.settings.targetLang,
          style: this.settings.style,
        });

        if (this.aborted || token !== this.runToken) return;

        if (!response.ok) {
          this.lastError = response.error;
          if (response.code === 'NO_API_KEY' || response.code === 'INVALID_API_KEY') {
            fatalError = true;
            this.aborted = true;
            // Clean up all loading nodes
            document.querySelectorAll('.lumi-bilingual-loading').forEach((n) => {
              const p = n.parentElement;
              n.remove();
              p?.removeAttribute(TRANSLATED_ATTR);
            });
            this.state = 'idle';
            this.renderPill(response.code === 'NO_API_KEY');
            return;
          }

          // Mark this batch as failed gracefully
          batch.placeholders.forEach((placeholder) => {
            placeholder.classList.remove('lumi-bilingual-loading');
            placeholder.classList.add('lumi-bilingual-error');
            placeholder.textContent = `（此段落翻譯失敗：${response.error}）`;
          });
          this.completed += batch.items.length;
          this.renderPill();
          continue;
        }

        const resultMap = new Map(
          response.data.translations.map((item) => [item.id, item.translated])
        );

        for (const item of batch.items) {
          const placeholder = batch.placeholders.get(item.id);
          const sourceEl = batch.elements.get(item.id);
          if (!placeholder) continue;

          const translated = (resultMap.get(item.id) ?? '').trim();
          placeholder.classList.remove('lumi-bilingual-loading');

          // If translated text is identical to original, remove redundant block
          if (!translated || translated === item.text.trim()) {
            placeholder.remove();
            sourceEl?.removeAttribute(TRANSLATED_ATTR);
          } else {
            placeholder.textContent = translated;
          }
        }

        this.completed += batch.items.length;
        this.renderPill();
      }
    };

    const workers = Array.from(
      { length: Math.min(CONCURRENCY, batches.length) },
      () => worker()
    );
    await Promise.all(workers);

    if (token !== this.runToken || fatalError) return;

    const hasBlocks = document.querySelector('.lumi-bilingual-block') !== null;
    this.state = hasBlocks ? 'translated' : 'idle';
    if (hasBlocks) {
      this.renderPill();
    } else {
      this.removePill();
    }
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
      text.textContent = `整頁翻譯中 ${this.completed}/${this.total}`;

      const stopBtn = document.createElement('button');
      stopBtn.className = 'lumi-pill-btn danger';
      stopBtn.type = 'button';
      stopBtn.textContent = '停止';
      stopBtn.addEventListener('click', () => this.stop());

      pill.append(spinner, text, stopBtn);
    } else if (this.state === 'translated' || this.state === 'hidden') {
      const label = document.createElement('span');
      label.textContent =
        this.state === 'translated' ? '✦ 雙語對照中' : '✦ 已隱藏譯文';

      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'lumi-pill-btn';
      toggleBtn.type = 'button';
      toggleBtn.textContent = this.state === 'translated' ? '隱藏譯文' : '顯示譯文';
      toggleBtn.addEventListener('click', () => {
        void this.toggle();
      });

      const restoreBtn = document.createElement('button');
      restoreBtn.className = 'lumi-pill-btn danger';
      restoreBtn.type = 'button';
      restoreBtn.textContent = '還原';
      restoreBtn.addEventListener('click', () => this.restore());

      pill.append(label, toggleBtn, restoreBtn);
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
    }

    if (!this.pillEl) {
      this.shadow.appendChild(pill);
      this.pillEl = pill;
    }
  }
}
