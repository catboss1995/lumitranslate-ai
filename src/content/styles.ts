export const SHADOW_STYLES = `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif;
  color-scheme: light dark;
}

* {
  box-sizing: border-box;
}

.lumi-trigger {
  position: fixed;
  z-index: 2147483646;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid rgba(99, 102, 241, 0.35);
  border-radius: 999px;
  background: linear-gradient(135deg, #3b52eb 0%, #0ea5e9 100%);
  color: #ffffff;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  cursor: pointer;
  box-shadow: 0 6px 20px rgba(37, 99, 235, 0.35), 0 1px 3px rgba(0, 0, 0, 0.16);
  transition: transform 0.14s ease, box-shadow 0.14s ease, opacity 0.14s ease;
  user-select: none;
  animation: lumi-pop 0.15s cubic-bezier(0.2, 0.9, 0.3, 1.1);
}

.lumi-trigger:hover {
  transform: translateY(-1px) scale(1.03);
  box-shadow: 0 8px 24px rgba(37, 99, 235, 0.45);
}

.lumi-input-trigger {
  position: fixed;
  z-index: 2147483645;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border: 1px solid rgba(14, 165, 233, 0.42);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.86);
  color: #f8fafc;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(6px);
  transition: transform 0.12s ease, background 0.12s ease;
  user-select: none;
}

.lumi-input-trigger:hover {
  transform: scale(1.04);
  background: linear-gradient(135deg, #3b52eb 0%, #0ea5e9 100%);
  border-color: transparent;
}

.lumi-card {
  position: fixed;
  z-index: 2147483647;
  width: 396px;
  max-width: calc(100vw - 24px);
  border-radius: 14px;
  background: #ffffff;
  color: #0f172a;
  border: 1px solid rgba(15, 23, 42, 0.1);
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.22), 0 4px 12px rgba(15, 23, 42, 0.08);
  overflow: hidden;
  animation: lumi-pop 0.16s cubic-bezier(0.16, 1, 0.3, 1);
  font-size: 14px;
  line-height: 1.55;
}

@media (prefers-color-scheme: dark) {
  .lumi-card {
    background: #141926;
    color: #f1f5f9;
    border-color: rgba(148, 163, 184, 0.22);
    box-shadow: 0 20px 56px rgba(0, 0, 0, 0.55);
  }
}

.lumi-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  background: linear-gradient(135deg, rgba(59, 82, 235, 0.08), rgba(14, 165, 233, 0.08));
  border-bottom: 1px solid rgba(148, 163, 184, 0.18);
}

.lumi-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #3b52eb;
  white-space: nowrap;
}

@media (prefers-color-scheme: dark) {
  .lumi-brand {
    color: #60a5fa;
  }
}

.lumi-brand-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(135deg, #3b52eb, #0ea5e9);
}

.lumi-header-controls {
  display: flex;
  align-items: center;
  gap: 5px;
}

.lumi-select {
  appearance: auto;
  height: 26px;
  padding: 0 6px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(255, 255, 255, 0.88);
  color: #0f172a;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
}

@media (prefers-color-scheme: dark) {
  .lumi-select {
    background: #1e293b;
    color: #f1f5f9;
    border-color: rgba(148, 163, 184, 0.3);
  }
}

.lumi-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: #64748b;
  cursor: pointer;
  font-size: 13px;
  transition: background 0.12s ease, color 0.12s ease;
}

.lumi-icon-btn:hover {
  background: rgba(148, 163, 184, 0.18);
  color: #0f172a;
}

@media (prefers-color-scheme: dark) {
  .lumi-icon-btn {
    color: #94a3b8;
  }
  .lumi-icon-btn:hover {
    color: #f8fafc;
  }
}

.lumi-tabs {
  display: flex;
  gap: 6px;
  padding: 7px 12px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.15);
  background: rgba(148, 163, 184, 0.04);
}

.lumi-tab-btn {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: transparent;
  color: inherit;
  font-size: 11.5px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: all 0.12s ease;
}

.lumi-tab-btn.active {
  background: linear-gradient(135deg, #3b52eb 0%, #0ea5e9 100%);
  color: #ffffff;
  border-color: transparent;
}

.lumi-quick-langs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  padding: 7px 12px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.15);
  background: rgba(148, 163, 184, 0.04);
}

.lumi-lang-chip {
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: transparent;
  color: inherit;
  font-size: 11.5px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition: all 0.12s ease;
}

.lumi-lang-chip:hover {
  border-color: #3b52eb;
  color: #3b52eb;
}

.lumi-lang-chip.active {
  background: linear-gradient(135deg, #3b52eb 0%, #0ea5e9 100%);
  color: #ffffff;
  border-color: transparent;
}

.lumi-card-body {
  padding: 12px 14px;
  max-height: 320px;
  overflow-y: auto;
}

.lumi-source-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  margin-bottom: 10px;
  border-bottom: 1px dashed rgba(148, 163, 184, 0.25);
}

.lumi-source-preview {
  font-size: 12px;
  color: #64748b;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
  flex: 1;
}

@media (prefers-color-scheme: dark) {
  .lumi-source-preview {
    color: #94a3b8;
  }
}

.lumi-result-text {
  font-size: 14.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

.lumi-cursor {
  display: inline-block;
  width: 2px;
  height: 14px;
  margin-left: 2px;
  vertical-align: text-bottom;
  background: #3b52eb;
  animation: lumi-blink 0.8s steps(2, start) infinite;
}

.lumi-meta {
  margin-top: 8px;
  font-size: 11px;
  color: #64748b;
}

@media (prefers-color-scheme: dark) {
  .lumi-meta {
    color: #94a3b8;
  }
}

.lumi-loading {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  color: #64748b;
  font-size: 13px;
}

.lumi-spinner {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: 2px solid rgba(59, 82, 235, 0.22);
  border-top-color: #3b52eb;
  animation: lumi-spin 0.7s linear infinite;
  flex-shrink: 0;
}

.lumi-error {
  padding: 10px 12px;
  border-radius: 9px;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.28);
  color: #dc2626;
  font-size: 13px;
  line-height: 1.5;
}

@media (prefers-color-scheme: dark) {
  .lumi-error {
    color: #fca5a5;
  }
}

.lumi-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(148, 163, 184, 0.05);
}

.lumi-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 9px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: transparent;
  color: inherit;
  font-size: 12px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.12s ease, border-color 0.12s ease;
}

.lumi-action-btn:hover {
  background: rgba(59, 82, 235, 0.1);
  border-color: rgba(59, 82, 235, 0.4);
}

.lumi-action-btn.primary {
  background: linear-gradient(135deg, #3b52eb 0%, #0ea5e9 100%);
  color: #ffffff;
  border-color: transparent;
}

.lumi-action-btn.primary:hover {
  opacity: 0.92;
}

.lumi-footer-hint {
  font-size: 11px;
  color: #94a3b8;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

/* Bottom status pill */
.lumi-pill {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 2147483645;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.92);
  color: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.28);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(10px);
  font-size: 12.5px;
  line-height: 1.2;
  animation: lumi-pop 0.18s ease;
}

.lumi-pill-btn {
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  font-size: 11.5px;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.12s ease;
}

.lumi-pill-btn:hover {
  background: rgba(255, 255, 255, 0.18);
}

.lumi-pill-btn.danger:hover {
  background: rgba(239, 68, 68, 0.35);
  border-color: rgba(248, 113, 113, 0.6);
}

/* Triple-space toast */
.lumi-toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 2147483647;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.94);
  color: #f8fafc;
  border: 1px solid rgba(96, 165, 250, 0.38);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.32);
  font-size: 12.5px;
  animation: lumi-pop 0.16s ease;
}

/* Right-edge Floating Quick Ball (Immersive Translate signature!) */
.lumi-dock {
  position: fixed;
  right: 0;
  top: 52%;
  z-index: 2147483645;
  display: flex;
  align-items: center;
  flex-direction: row-reverse;
  pointer-events: auto;
  user-select: none;
}

.lumi-dock-ball {
  width: 38px;
  height: 38px;
  margin-right: -14px;
  border-radius: 999px 0 0 999px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-right: none;
  background: linear-gradient(135deg, #3b52eb 0%, #0ea5e9 100%);
  color: #ffffff;
  font-size: 15px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding-left: 9px;
  cursor: pointer;
  box-shadow: -4px 4px 18px rgba(37, 99, 235, 0.36);
  transition: margin-right 0.18s ease, width 0.18s ease, box-shadow 0.18s ease;
}

.lumi-dock:hover .lumi-dock-ball,
.lumi-dock.expanded .lumi-dock-ball,
.lumi-dock.active-page .lumi-dock-ball {
  margin-right: 0;
  width: 42px;
  padding-left: 11px;
  box-shadow: -6px 6px 24px rgba(37, 99, 235, 0.48);
}

.lumi-dock.active-page .lumi-dock-ball {
  background: linear-gradient(135deg, #059669 0%, #0ea5e9 100%);
}

.lumi-dock-menu {
  display: none;
  flex-direction: column;
  gap: 8px;
  width: 232px;
  margin-right: 8px;
  padding: 11px;
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.96);
  color: #0f172a;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.22);
  backdrop-filter: blur(12px);
  font-size: 12px;
}

@media (prefers-color-scheme: dark) {
  .lumi-dock-menu {
    background: rgba(20, 25, 38, 0.96);
    color: #f1f5f9;
    border-color: rgba(148, 163, 184, 0.24);
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.55);
  }
}

.lumi-dock:hover .lumi-dock-menu,
.lumi-dock.expanded .lumi-dock-menu {
  display: flex;
  animation: lumi-pop 0.14s ease;
}

.lumi-dock-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 700;
  font-size: 12px;
  color: #3b52eb;
}

@media (prefers-color-scheme: dark) {
  .lumi-dock-title {
    color: #60a5fa;
  }
}

.lumi-dock-section-label {
  font-size: 10.5px;
  color: #64748b;
  font-weight: 600;
  margin-bottom: 3px;
}

.lumi-dock-seg {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
}

.lumi-dock-seg-2 {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
}

.lumi-dock-chip {
  padding: 4px 6px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: transparent;
  color: inherit;
  font-size: 11px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  text-align: center;
  transition: all 0.12s ease;
}

.lumi-dock-chip:hover {
  border-color: #3b52eb;
  color: #3b52eb;
}

.lumi-dock-chip.active {
  background: linear-gradient(135deg, #3b52eb 0%, #0ea5e9 100%);
  color: #ffffff;
  border-color: transparent;
}

.lumi-dock-btn {
  width: 100%;
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: transparent;
  color: inherit;
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: space-between;
  transition: background 0.12s ease;
}

.lumi-dock-btn:hover {
  background: rgba(59, 82, 235, 0.1);
}

.lumi-dock-btn.primary {
  background: linear-gradient(135deg, #3b52eb 0%, #0ea5e9 100%);
  color: #ffffff;
  border-color: transparent;
  justify-content: center;
}

/* Right-side AI Drawer (Page Summary & Image OCR) */
.lumi-drawer {
  position: fixed;
  top: 14px;
  right: 14px;
  bottom: 14px;
  width: 410px;
  max-width: calc(100vw - 28px);
  z-index: 2147483647;
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  background: #ffffff;
  color: #0f172a;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.28);
  overflow: hidden;
  animation: lumi-pop 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  font-size: 14px;
  line-height: 1.65;
}

@media (prefers-color-scheme: dark) {
  .lumi-drawer {
    background: #141926;
    color: #f1f5f9;
    border-color: rgba(148, 163, 184, 0.24);
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
  }
}

.lumi-drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px;
}

.lumi-drawer-thumb {
  margin-bottom: 12px;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.25);
  background: rgba(148, 163, 184, 0.08);
  max-height: 190px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.lumi-drawer-thumb img {
  max-width: 100%;
  max-height: 190px;
  object-fit: contain;
  display: block;
}

.lumi-compare-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lumi-compare-card {
  padding: 9px 11px;
  border-radius: 9px;
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid rgba(148, 163, 184, 0.22);
}

.lumi-compare-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 700;
  color: #3b52eb;
  margin-bottom: 4px;
}

@media (prefers-color-scheme: dark) {
  .lumi-compare-head {
    color: #60a5fa;
  }
}

.lumi-tone-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  padding: 6px 12px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(59, 82, 235, 0.03);
}

.lumi-tone-label {
  font-size: 11px;
  color: #64748b;
  margin-right: 2px;
}

@keyframes lumi-spin {
  to { transform: rotate(360deg); }
}

@keyframes lumi-blink {
  50% { opacity: 0; }
}

@keyframes lumi-pop {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
`;

export const BILINGUAL_PAGE_STYLES = `
.lumi-bilingual-block {
  position: relative;
  display: block;
  margin-top: 0.42em;
  margin-bottom: 0.22em;
  font-size: 0.94em;
  line-height: 1.65;
  font-weight: 400;
  color: inherit;
  white-space: pre-wrap;
  word-break: break-word;
  transition: opacity 0.18s ease;
}

/* Theme 1: Accent bar */
html[data-lumi-theme="accent"] .lumi-bilingual-block,
html:not([data-lumi-theme]) .lumi-bilingual-block {
  padding-left: 0.72em;
  border-left: 2.5px solid #3b82f6;
  opacity: 0.92;
}

/* Theme 2: Dashed underline */
html[data-lumi-theme="dashed"] .lumi-bilingual-block {
  padding-bottom: 0.18em;
  border-bottom: 1.5px dashed rgba(59, 130, 246, 0.55);
  opacity: 0.92;
}

/* Theme 3: Highlight tint box */
html[data-lumi-theme="highlight"] .lumi-bilingual-block {
  padding: 0.42em 0.68em;
  border-radius: 7px;
  background: rgba(59, 130, 246, 0.09);
  border: 1px solid rgba(59, 130, 246, 0.22);
  opacity: 0.98;
}

/* Theme 4: Subtle secondary */
html[data-lumi-theme="subtle"] .lumi-bilingual-block {
  opacity: 0.72;
  font-size: 0.9em;
}

/* Theme 5: Pure seamless */
html[data-lumi-theme="pure"] .lumi-bilingual-block {
  opacity: 0.95;
}

/* Theme 6: Replace (Translation-Only Mode) */
html[data-lumi-theme="replace"] [data-lumi-translated="1"] {
  font-size: 0 !important;
  line-height: 0 !important;
}

html[data-lumi-theme="replace"] [data-lumi-translated="1"] > :not(.lumi-bilingual-block) {
  display: none !important;
}

html[data-lumi-theme="replace"] [data-lumi-translated="1"] > .lumi-bilingual-block {
  font-size: 1rem !important;
  line-height: 1.65 !important;
  margin-top: 0;
  margin-bottom: 0;
  opacity: 1;
}

/* Loading & error states */
.lumi-bilingual-block.lumi-bilingual-loading {
  opacity: 0.52 !important;
  font-size: 0.85em !important;
  font-style: italic;
}

.lumi-bilingual-block.lumi-bilingual-error {
  color: #ef4444 !important;
  border-left-color: #ef4444 !important;
  font-size: 0.85em !important;
}

.lumi-bilingual-hidden .lumi-bilingual-block {
  display: none !important;
}

/* Per-paragraph AI Refine badge on hover */
.lumi-ai-refine-btn {
  display: none;
  margin-left: 8px;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid rgba(59, 82, 235, 0.35);
  background: rgba(59, 82, 235, 0.1);
  color: #3b52eb;
  font-size: 11px;
  font-style: normal;
  font-weight: 600;
  line-height: 1.5;
  cursor: pointer;
  vertical-align: middle;
}

.lumi-bilingual-block:hover .lumi-ai-refine-btn {
  display: inline-block;
}

.lumi-ai-refine-btn:hover {
  background: #3b52eb;
  color: #ffffff;
}

/* Hover-translated highlight hint */
.lumi-hover-target-hint {
  outline: 1.5px dashed rgba(59, 130, 246, 0.55) !important;
  outline-offset: 2px;
}

/* YouTube Bilingual Subtitle Overlay */
.lumi-yt-sub {
  display: block;
  margin-top: 3px;
  color: #ffe866;
  font-size: 0.92em;
  line-height: 1.35;
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.95), 0 0 2px rgba(0, 0, 0, 0.9);
  pointer-events: none;
}
`;
