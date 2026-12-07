import { sendRuntimeMessage } from '../shared/messaging';
import {
  SUPPORTED_LANGUAGES,
  type ExtensionSettings,
  type TranslateTextResponseData,
} from '../shared/types';

interface Coords {
  x: number;
  y: number;
}

export class SelectionPopupController {
  private readonly shadow: ShadowRoot;
  private settings: ExtensionSettings;
  private triggerEl: HTMLButtonElement | null = null;
  private cardEl: HTMLDivElement | null = null;
  private currentText = '';
  private currentTargetLang: string;
  private currentTranslation = '';
  private currentMeta = '';
  private lastCoords: Coords = { x: 24, y: 24 };
  private requestSeq = 0;

  constructor(shadow: ShadowRoot, settings: ExtensionSettings) {
    this.shadow = shadow;
    this.settings = settings;
    this.currentTargetLang = settings.targetLang;
    this.bindEvents();
  }

  updateSettings(settings: ExtensionSettings): void {
    this.settings = settings;
    this.currentTargetLang = settings.targetLang;
    if (!settings.showSelectionButton) {
      this.removeTrigger();
    }
  }

  private bindEvents(): void {
    document.addEventListener('mouseup', (e) => {
      // Ignore interactions inside our own Shadow DOM host
      if (this.isInsideShadowHost(e.target)) return;

      // Delay slightly so browser finalizes selection range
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

    const x = rect && rect.width > 0 ? Math.min(rect.right, window.innerWidth - 88) : clientX;
    const y = rect && rect.height > 0 ? rect.bottom + 8 : clientY + 12;

    this.currentText = text;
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
    btn.title = '使用 LumiTranslate AI 翻譯選取文字';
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
      void this.openAndTranslate(this.currentText, coords);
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
    if (this.cardEl) {
      this.cardEl.remove();
      this.cardEl = null;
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
        x: Math.max(12, (window.innerWidth - 372) / 2),
        y: 80,
      };
    }

    this.removeTrigger();
    await this.openAndTranslate(text, coords);
  }

  private positionCard(card: HTMLDivElement, coords: Coords): void {
    const cardWidth = Math.min(372, window.innerWidth - 24);
    const estimatedHeight = card.offsetHeight || 220;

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

  private async openAndTranslate(text: string, coords: Coords): Promise<void> {
    this.currentText = text;
    this.currentTranslation = '';
    this.currentTargetLang = this.settings.targetLang;
    this.lastCoords = coords;

    this.renderCard({ state: 'loading' }, coords);
    await this.executeTranslation();
  }

  private async executeTranslation(): Promise<void> {
    const seq = ++this.requestSeq;
    this.renderCard({ state: 'loading' }, this.lastCoords);

    const response = await sendRuntimeMessage<TranslateTextResponseData>({
      type: 'TRANSLATE_TEXT',
      text: this.currentText,
      targetLang: this.currentTargetLang,
      style: this.settings.style,
    });

    if (seq !== this.requestSeq || !this.cardEl) return;

    if (response.ok) {
      this.currentTranslation = response.data.translated;
      this.currentMeta = response.data.cached
        ? `⚡ 快取 · ${response.data.usedModel}`
        : `⚡ ${response.data.usedModel} · ${response.data.latencyMs}ms`;
      this.renderCard({ state: 'success', translated: response.data.translated }, this.lastCoords);
    } else {
      this.renderCard(
        { state: 'error', error: response.error, code: response.code },
        this.lastCoords
      );
    }
  }

  private renderCard(
    view:
      | { state: 'loading' }
      | { state: 'success'; translated: string }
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
      if (lang.code === this.currentTargetLang) {
        opt.selected = true;
      }
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      this.currentTargetLang = select.value;
      void this.executeTranslation();
    });

    const closeBtn = document.createElement('button');
    closeBtn.className = 'lumi-icon-btn';
    closeBtn.type = 'button';
    closeBtn.title = '關閉 (Esc)';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.closeCard());

    controls.append(select, closeBtn);
    header.append(brand, controls);

    // Body
    const body = document.createElement('div');
    body.className = 'lumi-card-body';

    const preview = document.createElement('div');
    preview.className = 'lumi-source-preview';
    preview.textContent = this.currentText;
    body.appendChild(preview);

    if (view.state === 'loading') {
      const loading = document.createElement('div');
      loading.className = 'lumi-loading';
      const spinner = document.createElement('span');
      spinner.className = 'lumi-spinner';
      const label = document.createElement('span');
      label.textContent = 'Gemini AI 翻譯中...';
      loading.append(spinner, label);
      body.appendChild(loading);
    } else if (view.state === 'success') {
      const resultEl = document.createElement('div');
      resultEl.className = 'lumi-result-text';
      resultEl.textContent = view.translated;
      body.appendChild(resultEl);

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

    const leftActions = document.createElement('div');
    leftActions.style.display = 'flex';
    leftActions.style.gap = '6px';

    if (view.state === 'success') {
      const copyBtn = document.createElement('button');
      copyBtn.className = 'lumi-action-btn primary';
      copyBtn.type = 'button';
      copyBtn.textContent = '複製譯文';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(this.currentTranslation);
          copyBtn.textContent = '已複製 ✓';
          window.setTimeout(() => {
            copyBtn.textContent = '複製譯文';
          }, 1500);
        } catch {
          copyBtn.textContent = '複製失敗';
        }
      });
      leftActions.appendChild(copyBtn);
    }

    if (view.state === 'error' && view.code === 'NO_API_KEY') {
      const openOptBtn = document.createElement('button');
      openOptBtn.className = 'lumi-action-btn primary';
      openOptBtn.type = 'button';
      openOptBtn.textContent = '前往設定免費 API Key';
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
      retryBtn.addEventListener('click', () => {
        void this.executeTranslation();
      });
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
    card.append(header, body, footer);

    if (!existing) {
      this.shadow.appendChild(card);
      this.cardEl = card;
    }

    this.positionCard(card, coords);
  }
}
