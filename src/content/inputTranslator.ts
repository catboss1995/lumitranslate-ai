import { sendRuntimeMessage } from '../shared/messaging';
import {
  getLanguageByCode,
  QUICK_FOREIGN_LANG_CODES,
  SUPPORTED_LANGUAGES,
  type ExtensionSettings,
  type TranslateTextResponseData,
} from '../shared/types';

type EditableElement = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

const TEXT_INPUT_TYPES = new Set(['', 'text', 'search', 'url', 'email']);

export class InputTranslatorController {
  private readonly shadow: ShadowRoot;
  private settings: ExtensionSettings;

  private activeTarget: EditableElement | null = null;
  private triggerEl: HTMLButtonElement | null = null;
  private cardEl: HTMLDivElement | null = null;

  private currentTargetLang: string;
  private currentSourceText = '';
  private currentTranslated = '';
  private currentMeta = '';
  private appliedOriginalText: string | null = null;
  private requestSeq = 0;

  constructor(shadow: ShadowRoot, settings: ExtensionSettings) {
    this.shadow = shadow;
    this.settings = settings;
    this.currentTargetLang = settings.inputTargetLang || 'en';
    this.bindEvents();
  }

  updateSettings(settings: ExtensionSettings): void {
    this.settings = settings;
    this.currentTargetLang = settings.inputTargetLang || 'en';
    if (!settings.showInputButton) {
      this.removeTrigger();
    } else if (this.activeTarget) {
      this.refreshTriggerForTarget(this.activeTarget);
    }
  }

  private bindEvents(): void {
    document.addEventListener(
      'focusin',
      (e) => {
        const editable = this.findEditableElement(e.target);
        if (editable) {
          this.activeTarget = editable;
          this.refreshTriggerForTarget(editable);
        }
      },
      true
    );

    document.addEventListener(
      'input',
      (e) => {
        const editable = this.findEditableElement(e.target);
        if (editable) {
          this.activeTarget = editable;
          this.appliedOriginalText = null;
          this.refreshTriggerForTarget(editable);
        }
      },
      true
    );

    document.addEventListener('mousedown', (e) => {
      if (this.isInsideShadowHost(e.target)) return;
      const editable = this.findEditableElement(e.target);
      if (!editable) {
        this.removeTrigger();
        this.closeCard();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.cardEl) {
        this.closeCard();
        return;
      }

      // Direct Alt+Q shortcut inside any editable box
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'q') {
        const editable =
          this.findEditableElement(document.activeElement) ?? this.activeTarget;
        if (editable) {
          e.preventDefault();
          e.stopPropagation();
          this.activeTarget = editable;
          void this.translateActiveInput();
        }
      }
    });

    window.addEventListener(
      'scroll',
      () => {
        if (this.triggerEl && this.activeTarget) {
          this.positionTrigger(this.triggerEl, this.activeTarget);
        }
      },
      true
    );

    window.addEventListener('resize', () => {
      if (this.triggerEl && this.activeTarget) {
        this.positionTrigger(this.triggerEl, this.activeTarget);
      }
    });
  }

  private isInsideShadowHost(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false;
    return target === this.shadow.host || this.shadow.host.contains(target);
  }

  private findEditableElement(target: EventTarget | null): EditableElement | null {
    if (!(target instanceof Element)) return null;
    if (this.isInsideShadowHost(target)) return null;

    if (target instanceof HTMLTextAreaElement) {
      if (target.readOnly || target.disabled) return null;
      return target;
    }

    if (target instanceof HTMLInputElement) {
      if (target.readOnly || target.disabled) return null;
      const type = (target.getAttribute('type') || 'text').toLowerCase();
      if (!TEXT_INPUT_TYPES.has(type)) return null;
      return target;
    }

    const htmlEl = target as HTMLElement;
    const ce = htmlEl.closest('[contenteditable="true"], [contenteditable=""]');
    if (ce instanceof HTMLElement && ce.isContentEditable) {
      return ce;
    }

    return null;
  }

  private readEditableValue(el: EditableElement): string {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      return el.value;
    }
    return el.innerText || el.textContent || '';
  }

  private writeEditableValue(el: EditableElement, value: string): void {
    el.focus();

    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const proto =
        el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (nativeSetter) {
        nativeSetter.call(el, value);
      } else {
        el.value = value;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    // ContentEditable (Gmail, X, Discord, Slack, Notion, YouTube, etc.)
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(el);
      selection.removeAllRanges();
      selection.addRange(range);
      const ok = document.execCommand('insertText', false, value);
      if (ok) {
        el.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
    }

    el.textContent = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  private refreshTriggerForTarget(el: EditableElement): void {
    if (!this.settings.showInputButton) {
      this.removeTrigger();
      return;
    }

    const text = this.readEditableValue(el).trim();
    if (text.length < 2) {
      this.removeTrigger();
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 20) {
      this.removeTrigger();
      return;
    }

    if (!this.triggerEl) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lumi-input-trigger';
      btn.title = '將輸入框內容翻譯成他國語言（快捷鍵 Alt+Q）';
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        void this.translateActiveInput();
      });
      this.shadow.appendChild(btn);
      this.triggerEl = btn;
    }

    const lang = getLanguageByCode(this.currentTargetLang);
    this.triggerEl.textContent = `✦ 譯→${lang.shortLabel}`;
    this.positionTrigger(this.triggerEl, el);
  }

  private positionTrigger(btn: HTMLButtonElement, el: EditableElement): void {
    const rect = el.getBoundingClientRect();
    if (
      rect.bottom < 0 ||
      rect.top > window.innerHeight ||
      rect.width === 0 ||
      rect.height === 0
    ) {
      btn.style.display = 'none';
      return;
    }
    btn.style.display = 'inline-flex';
    const width = btn.offsetWidth || 78;
    const left = Math.max(8, Math.min(rect.right - width - 6, window.innerWidth - width - 8));
    const top = Math.max(8, Math.min(rect.bottom - 30, window.innerHeight - 34));
    btn.style.left = `${left}px`;
    btn.style.top = `${top}px`;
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

  public async translateActiveInput(): Promise<void> {
    const target =
      this.findEditableElement(document.activeElement) ?? this.activeTarget;
    if (!target || !document.contains(target)) {
      return;
    }

    const text = this.readEditableValue(target).trim();
    if (!text) return;

    this.activeTarget = target;
    this.currentSourceText = text;
    this.currentTranslated = '';
    this.currentMeta = '';
    this.appliedOriginalText = null;
    this.removeTrigger();

    await this.executeTranslation();
  }

  private async executeTranslation(): Promise<void> {
    if (!this.activeTarget) return;

    const seq = ++this.requestSeq;
    this.renderCard({ state: 'loading' });

    const response = await sendRuntimeMessage<TranslateTextResponseData>({
      type: 'TRANSLATE_TEXT',
      text: this.currentSourceText,
      targetLang: this.currentTargetLang,
      style: this.settings.style,
    });

    if (seq !== this.requestSeq || !this.cardEl) return;

    if (response.ok) {
      this.currentTranslated = response.data.translated;
      this.currentMeta = response.data.cached
        ? `⚡ 快取 · ${response.data.usedModel}`
        : `⚡ ${response.data.usedModel} · ${response.data.latencyMs}ms`;
      this.renderCard({ state: 'success', translated: response.data.translated });
    } else {
      this.renderCard({
        state: 'error',
        error: response.error,
        code: response.code,
      });
    }
  }

  private positionCard(card: HTMLDivElement): void {
    const target = this.activeTarget;
    const cardWidth = Math.min(400, window.innerWidth - 24);
    const estimatedHeight = card.offsetHeight || 220;

    let left = Math.max(12, (window.innerWidth - cardWidth) / 2);
    let top = 80;

    if (target) {
      const rect = target.getBoundingClientRect();
      left = Math.max(12, Math.min(rect.left, window.innerWidth - cardWidth - 12));
      top = rect.bottom + 8;
      if (top + estimatedHeight > window.innerHeight - 12) {
        top = Math.max(12, rect.top - estimatedHeight - 8);
      }
    }

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }

  private renderCard(
    view:
      | { state: 'loading' }
      | { state: 'success'; translated: string }
      | { state: 'error'; error: string; code?: string }
  ): void {
    const existing = this.cardEl;
    const card = existing ?? document.createElement('div');
    card.className = 'lumi-card lumi-input-card';
    card.textContent = '';

    // Header
    const header = document.createElement('div');
    header.className = 'lumi-card-header';

    const brand = document.createElement('div');
    brand.className = 'lumi-brand';
    const dot = document.createElement('span');
    dot.className = 'lumi-brand-dot';
    const title = document.createElement('span');
    title.textContent = '輸入框翻譯 → 他國語言';
    brand.append(dot, title);

    const controls = document.createElement('div');
    controls.className = 'lumi-header-controls';

    const select = document.createElement('select');
    select.className = 'lumi-select';
    select.title = '選擇要翻譯成的目標語言';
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
      void sendRuntimeMessage({
        type: 'SAVE_SETTINGS',
        settings: { inputTargetLang: select.value },
      });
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

    // Quick foreign language pills
    const quickBar = document.createElement('div');
    quickBar.className = 'lumi-quick-langs';
    for (const code of QUICK_FOREIGN_LANG_CODES) {
      const lang = getLanguageByCode(code);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `lumi-lang-chip${
        code === this.currentTargetLang ? ' active' : ''
      }`;
      chip.textContent = lang.label;
      chip.addEventListener('click', () => {
        if (this.currentTargetLang === code) return;
        this.currentTargetLang = code;
        void sendRuntimeMessage({
          type: 'SAVE_SETTINGS',
          settings: { inputTargetLang: code },
        });
        void this.executeTranslation();
      });
      quickBar.appendChild(chip);
    }

    // Body
    const body = document.createElement('div');
    body.className = 'lumi-card-body';

    const preview = document.createElement('div');
    preview.className = 'lumi-source-preview';
    preview.textContent = `原文：${this.currentSourceText}`;
    body.appendChild(preview);

    if (view.state === 'loading') {
      const loading = document.createElement('div');
      loading.className = 'lumi-loading';
      const spinner = document.createElement('span');
      spinner.className = 'lumi-spinner';
      const label = document.createElement('span');
      label.textContent = '正在使用最快可用模型翻譯...';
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
      const applyBtn = document.createElement('button');
      applyBtn.className = 'lumi-action-btn primary';
      applyBtn.type = 'button';
      applyBtn.textContent = '套用替換輸入框';
      applyBtn.addEventListener('click', () => {
        if (!this.activeTarget) return;
        this.appliedOriginalText = this.currentSourceText;
        this.writeEditableValue(this.activeTarget, this.currentTranslated);
        applyBtn.textContent = '已套用 ✓';
        this.renderCard({ state: 'success', translated: this.currentTranslated });
      });
      leftActions.appendChild(applyBtn);

      if (this.appliedOriginalText !== null) {
        const undoBtn = document.createElement('button');
        undoBtn.className = 'lumi-action-btn';
        undoBtn.type = 'button';
        undoBtn.textContent = '還原原文';
        undoBtn.addEventListener('click', () => {
          if (!this.activeTarget || this.appliedOriginalText === null) return;
          this.writeEditableValue(this.activeTarget, this.appliedOriginalText);
          this.appliedOriginalText = null;
          this.renderCard({ state: 'success', translated: this.currentTranslated });
        });
        leftActions.appendChild(undoBtn);
      }

      const copyBtn = document.createElement('button');
      copyBtn.className = 'lumi-action-btn';
      copyBtn.type = 'button';
      copyBtn.textContent = '複製';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(this.currentTranslated);
          copyBtn.textContent = '已複製 ✓';
          window.setTimeout(() => {
            copyBtn.textContent = '複製';
          }, 1400);
        } catch {
          copyBtn.textContent = '複製失敗';
        }
      });
      leftActions.appendChild(copyBtn);
    } else if (view.state === 'error' && view.code === 'NO_API_KEY') {
      const openOptBtn = document.createElement('button');
      openOptBtn.className = 'lumi-action-btn primary';
      openOptBtn.type = 'button';
      openOptBtn.textContent = '前往設定 API Key';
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

    const hint = document.createElement('span');
    hint.className = 'lumi-footer-hint';
    hint.textContent = 'Alt+Q';

    footer.append(leftActions, hint);
    card.append(header, quickBar, body, footer);

    if (!existing) {
      this.shadow.appendChild(card);
      this.cardEl = card;
    }

    this.positionCard(card);
  }
}
