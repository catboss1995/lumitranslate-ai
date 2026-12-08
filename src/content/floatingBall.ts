import { sendRuntimeMessage } from '../shared/messaging';
import { normalizeDomain, toggleDomainRule } from '../shared/storage';
import {
  ENGINE_OPTIONS,
  type BilingualTheme,
  type ExtensionSettings,
  type PageTranslateStatus,
  type TranslationEngine,
} from '../shared/types';
import type { AIDrawerController } from './aiDrawer';
import type { PageTranslatorController } from './pageTranslator';

const QUICK_THEMES: Array<{ id: BilingualTheme; label: string }> = [
  { id: 'accent', label: '強調線' },
  { id: 'dashed', label: '虛線' },
  { id: 'highlight', label: '底色塊' },
  { id: 'replace', label: '純譯文' },
];

export class FloatingBallController {
  private readonly shadow: ShadowRoot;
  private readonly pageTranslator: PageTranslatorController;
  private readonly aiDrawer: AIDrawerController;
  private settings: ExtensionSettings;
  private status: PageTranslateStatus;

  private dockEl: HTMLDivElement | null = null;
  private dragging = false;
  private dragMoved = false;
  private dragStartY = 0;
  private dockStartTop = 0;

  constructor(
    shadow: ShadowRoot,
    pageTranslator: PageTranslatorController,
    aiDrawer: AIDrawerController,
    settings: ExtensionSettings
  ) {
    this.shadow = shadow;
    this.pageTranslator = pageTranslator;
    this.aiDrawer = aiDrawer;
    this.settings = settings;
    this.status = pageTranslator.getStatus();

    this.pageTranslator.onStatusChange((next) => {
      this.status = next;
      this.render();
    });

    this.render();
  }

  public updateSettings(settings: ExtensionSettings): void {
    this.settings = settings;
    this.render();
  }

  private isHiddenOnThisSite(): boolean {
    if (!this.settings.showFloatingBall) return true;
    const host = normalizeDomain(window.location.hostname);
    return Boolean(host && this.settings.neverTranslateDomains.includes(host));
  }

  private render(): void {
    if (this.isHiddenOnThisSite()) {
      this.dockEl?.remove();
      this.dockEl = null;
      return;
    }

    const host = normalizeDomain(window.location.hostname);
    const isAlways = Boolean(
      host && this.settings.alwaysTranslateDomains.includes(host)
    );
    const isActive =
      this.status.state === 'translated' || this.status.state === 'translating';

    const dock = this.dockEl ?? document.createElement('div');
    dock.className = `lumi-dock${isActive ? ' active-page' : ''}`;
    dock.textContent = '';

    // Draggable Floating Ball
    const ball = document.createElement('button');
    ball.type = 'button';
    ball.className = 'lumi-dock-ball';
    ball.title = 'LumiTranslate AI — 點擊切換整頁雙語翻譯（可上下拖曳）';
    ball.textContent = isActive ? '譯' : '文';

    ball.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.dragStartY = e.clientY;
      this.dockStartTop = dock.getBoundingClientRect().top;
      ball.setPointerCapture(e.pointerId);
    });

    ball.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dy = e.clientY - this.dragStartY;
      if (Math.abs(dy) > 5) {
        this.dragMoved = true;
        const nextTop = Math.max(
          48,
          Math.min(window.innerHeight - 80, this.dockStartTop + dy)
        );
        dock.style.top = `${nextTop}px`;
      }
    });

    ball.addEventListener('pointerup', (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      ball.releasePointerCapture(e.pointerId);
      if (!this.dragMoved) {
        void this.pageTranslator.toggle();
      }
    });

    // Hover Quick Menu
    const menu = document.createElement('div');
    menu.className = 'lumi-dock-menu';

    const title = document.createElement('div');
    title.className = 'lumi-dock-title';
    const titleLeft = document.createElement('span');
    titleLeft.textContent = '✦ LumiTranslate AI';
    const hideLink = document.createElement('button');
    hideLink.type = 'button';
    hideLink.className = 'lumi-icon-btn';
    hideLink.title = '隱藏懸浮球';
    hideLink.textContent = '✕';
    hideLink.addEventListener('click', () => {
      void sendRuntimeMessage({
        type: 'SAVE_SETTINGS',
        settings: { showFloatingBall: false },
      });
    });
    title.append(titleLeft, hideLink);

    // Primary toggle button
    const primaryBtn = document.createElement('button');
    primaryBtn.type = 'button';
    primaryBtn.className = 'lumi-dock-btn primary';
    primaryBtn.textContent =
      this.status.state === 'translating'
        ? `暫停翻譯 (${this.status.completed}/${this.status.total})`
        : this.status.state === 'translated'
          ? '隱藏雙語譯文 (Alt+T)'
          : this.status.state === 'hidden'
            ? '顯示雙語譯文 (Alt+T)'
            : '⚡ 整頁雙語對照翻譯 (Alt+T)';
    primaryBtn.addEventListener('click', () => {
      void this.pageTranslator.toggle();
    });

    // Engine switcher
    const engineWrap = document.createElement('div');
    const engineLabel = document.createElement('div');
    engineLabel.className = 'lumi-dock-section-label';
    engineLabel.textContent = '翻譯引擎';
    const engineSeg = document.createElement('div');
    engineSeg.className = 'lumi-dock-seg';

    for (const opt of ENGINE_OPTIONS) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `lumi-dock-chip${
        this.settings.engine === opt.id ? ' active' : ''
      }`;
      chip.textContent = opt.shortLabel.replace('AI ', '');
      chip.title = opt.description;
      chip.addEventListener('click', () => {
        void sendRuntimeMessage({
          type: 'SAVE_SETTINGS',
          settings: { engine: opt.id as TranslationEngine },
        });
      });
      engineSeg.appendChild(chip);
    }
    engineWrap.append(engineLabel, engineSeg);

    // Theme switcher
    const themeWrap = document.createElement('div');
    const themeLabel = document.createElement('div');
    themeLabel.className = 'lumi-dock-section-label';
    themeLabel.textContent = '譯文樣式';
    const themeSeg = document.createElement('div');
    themeSeg.className = 'lumi-dock-seg-2';

    for (const th of QUICK_THEMES) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `lumi-dock-chip${
        this.settings.bilingualTheme === th.id ? ' active' : ''
      }`;
      chip.textContent = th.label;
      chip.addEventListener('click', () => {
        this.pageTranslator.setTheme(th.id);
        void sendRuntimeMessage({
          type: 'SAVE_SETTINGS',
          settings: { bilingualTheme: th.id },
        });
      });
      themeSeg.appendChild(chip);
    }
    themeWrap.append(themeLabel, themeSeg);

    // Site rule & Tools
    const toolsWrap = document.createElement('div');
    toolsWrap.style.display = 'flex';
    toolsWrap.style.flexDirection = 'column';
    toolsWrap.style.gap = '4px';

    if (host) {
      const alwaysBtn = document.createElement('button');
      alwaysBtn.type = 'button';
      alwaysBtn.className = 'lumi-dock-btn';
      alwaysBtn.textContent = isAlways
        ? `✓ 已自動翻譯此站 (${host})`
        : `★ 總是自動翻譯此網站`;
      alwaysBtn.addEventListener('click', async () => {
        const next = await toggleDomainRule(host, 'always');
        this.updateSettings(next);
        if (next.alwaysTranslateDomains.includes(host) && this.status.state === 'idle') {
          void this.pageTranslator.toggle();
        }
      });
      toolsWrap.appendChild(alwaysBtn);

      const neverBtn = document.createElement('button');
      neverBtn.type = 'button';
      neverBtn.className = 'lumi-dock-btn';
      neverBtn.textContent = `✕ 此網站隱藏並永不自動翻譯`;
      neverBtn.addEventListener('click', async () => {
        const next = await toggleDomainRule(host, 'never');
        this.pageTranslator.restore();
        this.updateSettings(next);
      });
      toolsWrap.appendChild(neverBtn);
    }

    const summaryBtn = document.createElement('button');
    summaryBtn.type = 'button';
    summaryBtn.className = 'lumi-dock-btn';
    summaryBtn.textContent = '🧠 AI 整頁重點摘要';
    summaryBtn.addEventListener('click', () => {
      this.aiDrawer.openPageSummary();
    });
    toolsWrap.appendChild(summaryBtn);

    const readerBtn = document.createElement('button');
    readerBtn.type = 'button';
    readerBtn.className = 'lumi-dock-btn';
    readerBtn.textContent = '📄 雙語文件／SRT 字幕閱讀器';
    readerBtn.addEventListener('click', () => {
      void sendRuntimeMessage({ type: 'OPEN_READER' });
    });
    toolsWrap.appendChild(readerBtn);

    const optBtn = document.createElement('button');
    optBtn.type = 'button';
    optBtn.className = 'lumi-dock-btn';
    optBtn.textContent = '⚙ 偏好設定 ＆ 模型測速';
    optBtn.addEventListener('click', () => {
      void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
    });
    toolsWrap.appendChild(optBtn);

    menu.append(title, primaryBtn, engineWrap, themeWrap, toolsWrap);
    dock.append(ball, menu);

    if (!this.dockEl) {
      this.shadow.appendChild(dock);
      this.dockEl = dock;
    }
  }
}
