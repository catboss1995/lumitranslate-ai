import { openTranslationStream, sendRuntimeMessage } from '../shared/messaging';
import { SUPPORTED_LANGUAGES, type ExtensionSettings } from '../shared/types';

type DrawerMode =
  | { kind: 'summary' }
  | { kind: 'image'; imageUrl: string };

export class AIDrawerController {
  private readonly shadow: ShadowRoot;
  private settings: ExtensionSettings;

  private drawerEl: HTMLDivElement | null = null;
  private contentEl: HTMLDivElement | null = null;
  private currentTargetLang: string;
  private currentMode: DrawerMode | null = null;
  private currentOutput = '';
  private currentMeta = '';
  private abortStream: (() => void) | null = null;

  constructor(shadow: ShadowRoot, settings: ExtensionSettings) {
    this.shadow = shadow;
    this.settings = settings;
    this.currentTargetLang = settings.targetLang;

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.drawerEl) {
        this.close();
      }
    });
  }

  public updateSettings(settings: ExtensionSettings): void {
    this.settings = settings;
    this.currentTargetLang = settings.targetLang;
  }

  public close(): void {
    this.abortStream?.();
    this.abortStream = null;
    if (this.drawerEl) {
      this.drawerEl.remove();
      this.drawerEl = null;
      this.contentEl = null;
    }
  }

  public openPageSummary(): void {
    this.currentMode = { kind: 'summary' };
    this.currentTargetLang = this.settings.targetLang;
    this.startDrawerStream();
  }

  public openImageTranslation(imageUrl: string): void {
    this.currentMode = { kind: 'image', imageUrl };
    this.currentTargetLang = this.settings.targetLang;
    this.startDrawerStream();
  }

  private extractMainPageText(): string {
    const primary =
      document.querySelector<HTMLElement>('article') ||
      document.querySelector<HTMLElement>('main') ||
      document.body;
    if (!primary) return '';

    const blocks = Array.from(
      primary.querySelectorAll<HTMLElement>(
        'h1, h2, h3, h4, p, li, blockquote, td'
      )
    );
    const lines: string[] = [];
    let totalLen = 0;

    for (const el of blocks) {
      if (el.closest('nav, footer, script, style, .lumi-bilingual-block, #lumitranslate-shadow-host')) {
        continue;
      }
      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt.length < 12) continue;
      lines.push(txt);
      totalLen += txt.length;
      if (totalLen >= 15000) break;
    }

    if (lines.length === 0) {
      return (primary.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 15000);
    }
    return lines.join('\n\n');
  }

  private startDrawerStream(): void {
    if (!this.currentMode) return;
    this.abortStream?.();
    this.abortStream = null;
    this.currentOutput = '';
    this.currentMeta = '';

    this.render({ state: 'streaming', text: '' });

    if (this.currentMode.kind === 'summary') {
      const content = this.extractMainPageText();
      if (!content || content.length < 40) {
        this.render({
          state: 'error',
          error: '此網頁正文內容過少，無法產生重點摘要。',
        });
        return;
      }

      this.abortStream = openTranslationStream(
        {
          type: 'STREAM_SUMMARIZE_PAGE',
          title: document.title || window.location.hostname,
          url: window.location.href,
          content,
          targetLang: this.currentTargetLang,
        },
        {
          onDelta: (_chunk, accumulated) => {
            this.currentOutput = accumulated;
            if (this.contentEl) {
              this.contentEl.textContent = accumulated;
              const cursor = document.createElement('span');
              cursor.className = 'lumi-cursor';
              this.contentEl.appendChild(cursor);
            }
          },
          onDone: (meta) => {
            this.abortStream = null;
            this.currentOutput = (meta.text || this.currentOutput).trim();
            this.currentMeta = `⚡ ${meta.usedModel} · ${meta.latencyMs}ms`;
            this.render({ state: 'done', text: this.currentOutput });
          },
          onError: (error, code) => {
            this.abortStream = null;
            this.render({ state: 'error', error, code });
          },
        }
      );
      return;
    }

    // Image OCR translation
    this.abortStream = openTranslationStream(
      {
        type: 'STREAM_TRANSLATE_IMAGE',
        imageUrl: this.currentMode.imageUrl,
        targetLang: this.currentTargetLang,
      },
      {
        onDelta: (_chunk, accumulated) => {
          this.currentOutput = accumulated;
          if (this.contentEl) {
            this.contentEl.textContent = accumulated;
            const cursor = document.createElement('span');
            cursor.className = 'lumi-cursor';
            this.contentEl.appendChild(cursor);
          }
        },
        onDone: (meta) => {
          this.abortStream = null;
          this.currentOutput = (meta.text || this.currentOutput).trim();
          this.currentMeta = `⚡ Gemini Vision (${meta.usedModel}) · ${meta.latencyMs}ms`;
          this.render({ state: 'done', text: this.currentOutput });
        },
        onError: (error, code) => {
          this.abortStream = null;
          this.render({ state: 'error', error, code });
        },
      }
    );
  }

  private render(
    view:
      | { state: 'streaming'; text: string }
      | { state: 'done'; text: string }
      | { state: 'error'; error: string; code?: string }
  ): void {
    const existing = this.drawerEl;
    const drawer = existing ?? document.createElement('div');
    drawer.className = 'lumi-drawer';
    drawer.textContent = '';

    // Header
    const header = document.createElement('div');
    header.className = 'lumi-card-header';

    const brand = document.createElement('div');
    brand.className = 'lumi-brand';
    const dot = document.createElement('span');
    dot.className = 'lumi-brand-dot';
    const title = document.createElement('span');
    title.textContent =
      this.currentMode?.kind === 'image'
        ? '🖼️ 圖片／漫畫 AI 視覺翻譯'
        : '🧠 AI 整頁重點摘要';
    brand.append(dot, title);

    const controls = document.createElement('div');
    controls.className = 'lumi-header-controls';

    const select = document.createElement('select');
    select.className = 'lumi-select';
    for (const lang of SUPPORTED_LANGUAGES) {
      const opt = document.createElement('option');
      opt.value = lang.code;
      opt.textContent = lang.label;
      if (lang.code === this.currentTargetLang) opt.selected = true;
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      this.currentTargetLang = select.value;
      this.startDrawerStream();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lumi-icon-btn';
    closeBtn.title = '關閉 (Esc)';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.close());

    controls.append(select, closeBtn);
    header.append(brand, controls);

    // Body
    const body = document.createElement('div');
    body.className = 'lumi-drawer-body';

    if (this.currentMode?.kind === 'image') {
      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'lumi-drawer-thumb';
      const img = document.createElement('img');
      img.src = this.currentMode.imageUrl;
      img.alt = '待翻譯圖片';
      thumbWrap.appendChild(img);
      body.appendChild(thumbWrap);
    } else {
      const pageTitle = document.createElement('div');
      pageTitle.className = 'lumi-source-preview';
      pageTitle.style.marginBottom = '10px';
      pageTitle.textContent = `頁面：${document.title || window.location.hostname}`;
      body.appendChild(pageTitle);
    }

    this.contentEl = null;

    if (view.state === 'streaming') {
      const outEl = document.createElement('div');
      outEl.className = 'lumi-result-text';
      if (view.text) {
        outEl.textContent = view.text;
        const cursor = document.createElement('span');
        cursor.className = 'lumi-cursor';
        outEl.appendChild(cursor);
      } else {
        const loading = document.createElement('div');
        loading.className = 'lumi-loading';
        const spinner = document.createElement('span');
        spinner.className = 'lumi-spinner';
        const label = document.createElement('span');
        label.textContent =
          this.currentMode?.kind === 'image'
            ? 'Gemini Vision 辨識圖片文字並翻譯中...'
            : 'AI 正在閱讀全文並提煉重點...';
        loading.append(spinner, label);
        outEl.appendChild(loading);
      }
      this.contentEl = outEl;
      body.appendChild(outEl);
    } else if (view.state === 'done') {
      const outEl = document.createElement('div');
      outEl.className = 'lumi-result-text';
      outEl.textContent = view.text;
      this.contentEl = outEl;
      body.appendChild(outEl);

      if (this.currentMeta) {
        const metaEl = document.createElement('div');
        metaEl.className = 'lumi-meta';
        metaEl.textContent = this.currentMeta;
        body.appendChild(metaEl);
      }
    } else {
      const errEl = document.createElement('div');
      errEl.className = 'lumi-error';
      errEl.textContent = view.error;
      body.appendChild(errEl);
    }

    // Footer
    const footer = document.createElement('div');
    footer.className = 'lumi-card-footer';

    const left = document.createElement('div');
    left.style.display = 'flex';
    left.style.gap = '6px';

    if (view.state === 'done') {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'lumi-action-btn primary';
      copyBtn.textContent = '複製結果';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(this.currentOutput);
          copyBtn.textContent = '已複製 ✓';
          window.setTimeout(() => {
            copyBtn.textContent = '複製結果';
          }, 1500);
        } catch {
          copyBtn.textContent = '複製失敗';
        }
      });
      left.appendChild(copyBtn);
    } else if (view.state === 'error' && view.code === 'NO_API_KEY') {
      const optBtn = document.createElement('button');
      optBtn.type = 'button';
      optBtn.className = 'lumi-action-btn primary';
      optBtn.textContent = '前往設定免費 API Key';
      optBtn.addEventListener('click', () => {
        void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
        this.close();
      });
      left.appendChild(optBtn);
    } else if (view.state === 'error') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'lumi-action-btn';
      retryBtn.textContent = '重試';
      retryBtn.addEventListener('click', () => this.startDrawerStream());
      left.appendChild(retryBtn);
    }

    const regenBtn = document.createElement('button');
    regenBtn.type = 'button';
    regenBtn.className = 'lumi-action-btn';
    regenBtn.textContent = '重新產生';
    regenBtn.addEventListener('click', () => this.startDrawerStream());

    footer.append(left, regenBtn);
    drawer.append(header, body, footer);

    if (!existing) {
      this.shadow.appendChild(drawer);
      this.drawerEl = drawer;
    }
  }
}
