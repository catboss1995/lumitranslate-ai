import { isLikelyTargetLanguage } from '../shared/langDetect';
import { sendRuntimeMessage } from '../shared/messaging';
import type { ExtensionSettings, TranslateTextResponseData } from '../shared/types';
import { BILINGUAL_PAGE_STYLES } from './styles';

const STYLE_TAG_ID = 'lumitranslate-bilingual-styles';

/**
 * Live Bilingual Subtitles for YouTube (and compatible HTML5 caption windows).
 * Uses the ultra-fast free engine + local cache so bilingual captions appear in ~120ms.
 */
export class SubtitleTranslatorController {
  private settings: ExtensionSettings;
  private observer: MutationObserver | null = null;
  private debounceTimer: number | null = null;
  private lastSourceLine = '';
  private subCache = new Map<string, string>();

  constructor(settings: ExtensionSettings) {
    this.settings = settings;
    this.syncState();
  }

  public updateSettings(settings: ExtensionSettings): void {
    this.settings = settings;
    this.syncState();
  }

  private isSupportedHost(): boolean {
    const host = window.location.hostname.toLowerCase();
    return (
      host.includes('youtube.com') ||
      host.includes('youtu.be') ||
      host.includes('coursera.org') ||
      host.includes('udemy.com')
    );
  }

  private ensureStyles(): void {
    if (document.getElementById(STYLE_TAG_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = BILINGUAL_PAGE_STYLES;
    (document.head || document.documentElement).appendChild(style);
  }

  private syncState(): void {
    if (!this.settings.enableSubtitleTranslate || !this.isSupportedHost()) {
      this.stop();
      return;
    }
    if (!this.observer) {
      this.start();
    }
  }

  private start(): void {
    this.ensureStyles();
    this.observer = new MutationObserver(() => {
      if (this.debounceTimer !== null) {
        window.clearTimeout(this.debounceTimer);
      }
      this.debounceTimer = window.setTimeout(() => {
        this.debounceTimer = null;
        void this.processYouTubeCaptions();
      }, 70);
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  private stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    document.querySelectorAll('.lumi-yt-sub').forEach((n) => n.remove());
  }

  private async processYouTubeCaptions(): Promise<void> {
    if (!this.settings.enableSubtitleTranslate) return;

    const captionWindows = document.querySelectorAll<HTMLElement>(
      '.caption-window, .ytp-caption-window-bottom, .ytp-caption-window-top'
    );
    if (captionWindows.length === 0) return;

    for (const win of Array.from(captionWindows)) {
      const segments = Array.from(
        win.querySelectorAll<HTMLElement>('.ytp-caption-segment')
      ).filter((seg) => !seg.classList.contains('lumi-yt-sub'));

      if (segments.length === 0) continue;

      const rawText = segments
        .map((s) => (s.textContent || '').trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!rawText || rawText.length < 2) continue;
      if (isLikelyTargetLanguage(rawText, this.settings.targetLang)) continue;

      const cacheKey = `${this.settings.targetLang}|${rawText}`;
      const existingSub = win.querySelector<HTMLElement>('.lumi-yt-sub');
      if (rawText === this.lastSourceLine && existingSub) continue;

      this.lastSourceLine = rawText;

      const cached = this.subCache.get(cacheKey);
      if (cached) {
        this.renderSubtitleNode(win, cached);
        continue;
      }

      const res = await sendRuntimeMessage<TranslateTextResponseData>({
        type: 'TRANSLATE_TEXT',
        text: rawText,
        targetLang: this.settings.targetLang,
        style: this.settings.style,
        forceEngine: this.settings.engine === 'gemini' ? 'gemini' : 'fast',
        saveHistory: false,
      });

      if (!res.ok || !res.data.translated) continue;

      if (this.subCache.size > 300) {
        const firstKey = this.subCache.keys().next().value;
        if (firstKey) this.subCache.delete(firstKey);
      }
      this.subCache.set(cacheKey, res.data.translated);

      // Only apply if subtitle line is still current
      if (this.lastSourceLine === rawText) {
        this.renderSubtitleNode(win, res.data.translated);
      }
    }
  }

  private renderSubtitleNode(win: HTMLElement, translated: string): void {
    let subEl = win.querySelector<HTMLSpanElement>('.lumi-yt-sub');
    if (!subEl) {
      subEl = document.createElement('span');
      subEl.className = 'lumi-yt-sub';
      const inner =
        win.querySelector<HTMLElement>('.captions-text') ||
        win.querySelector<HTMLElement>('.caption-visual-line') ||
        win;
      inner.appendChild(subEl);
    }
    subEl.textContent = translated;
  }
}
