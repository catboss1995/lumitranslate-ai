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

.lumi-footer-hint {
  font-size: 11px;
  color: #94a3b8;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.lumi-card {
  position: fixed;
  z-index: 2147483647;
  width: 372px;
  max-width: calc(100vw - 24px);
  border-radius: 14px;
  background: #ffffff;
  color: #0f172a;
  border: 1px solid rgba(15, 23, 42, 0.1);
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.2), 0 4px 12px rgba(15, 23, 42, 0.08);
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
  padding: 10px 12px;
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
  gap: 6px;
}

.lumi-select {
  appearance: auto;
  height: 26px;
  padding: 0 6px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.35);
  background: rgba(255, 255, 255, 0.85);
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
  font-size: 14px;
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

.lumi-card-body {
  padding: 12px 14px;
  max-height: 300px;
  overflow-y: auto;
}

.lumi-source-preview {
  font-size: 12px;
  color: #64748b;
  padding-bottom: 8px;
  margin-bottom: 10px;
  border-bottom: 1px dashed rgba(148, 163, 184, 0.25);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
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

.lumi-loading {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  color: #64748b;
  font-size: 13px;
}

.lumi-spinner {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid rgba(59, 82, 235, 0.2);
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
  gap: 5px;
  padding: 5px 10px;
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

.lumi-pill {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 2147483646;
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

@keyframes lumi-spin {
  to { transform: rotate(360deg); }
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
  display: block;
  margin-top: 0.38em;
  margin-bottom: 0.18em;
  font-size: 0.94em;
  line-height: 1.65;
  font-weight: 400;
  color: inherit;
  opacity: 0.9;
  white-space: pre-wrap;
  word-break: break-word;
}

.lumi-bilingual-block.lumi-bilingual-accent {
  padding-left: 0.68em;
  border-left: 2.5px solid #3b82f6;
}

.lumi-bilingual-block.lumi-bilingual-loading {
  opacity: 0.55;
  font-size: 0.85em;
  font-style: italic;
}

.lumi-bilingual-block.lumi-bilingual-error {
  color: #ef4444;
  border-left-color: #ef4444;
  font-size: 0.85em;
}

.lumi-bilingual-hidden .lumi-bilingual-block {
  display: none !important;
}
`;
