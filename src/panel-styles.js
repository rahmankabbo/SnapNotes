/* SnapNotes — panel-styles.js
 * All styles for the shadow-DOM workspace. Design language: quiet Apple-like
 * glass — translucent layered surfaces, hairline borders, restrained accent,
 * system type, motion between 150-350ms with reduced-motion support.
 */
(function () {
  'use strict';
  window.SnapNotes = window.SnapNotes || {};

  window.SnapNotes.shadowCSS = `
/* ------------------------------------------------------------ tokens -- */

:host {
  --sn-font: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  --sn-mono: ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, monospace;
  --sn-radius-lg: 18px;
  --sn-radius-md: 12px;
  --sn-radius-sm: 9px;
  --sn-ease: cubic-bezier(0.32, 0.72, 0, 1);
  --sn-dur: 220ms;

  --sn-accent: #0a84ff;
  --sn-accent-text: #0066d6;
  --sn-accent-soft: rgba(10, 132, 255, 0.14);
  --sn-danger: #ff453a;

  /* light defaults */
  --sn-bg: rgba(250, 250, 252, 0.78);
  --sn-bg-solid: #fbfbfd;
  --sn-surface: rgba(255, 255, 255, 0.66);
  --sn-surface-2: rgba(255, 255, 255, 0.5);
  --sn-surface-hover: rgba(255, 255, 255, 0.85);
  --sn-border: rgba(0, 0, 0, 0.07);
  --sn-border-strong: rgba(0, 0, 0, 0.12);
  --sn-text: #1d1d1f;
  --sn-text-2: rgba(60, 60, 67, 0.62);
  --sn-text-3: rgba(60, 60, 67, 0.4);
  --sn-fill: rgba(120, 120, 128, 0.12);
  --sn-fill-hover: rgba(120, 120, 128, 0.18);
  --sn-shadow-pop: 0 10px 32px rgba(0, 0, 0, 0.14), 0 2px 8px rgba(0, 0, 0, 0.06);
  --sn-shadow-panel: -24px 0 64px rgba(0, 0, 0, 0.12);
  --sn-chip: rgba(10, 132, 255, 0.1);
  --sn-backdrop: rgba(245, 245, 247, 0.4);
}

:host(.dark) {
  --sn-accent: #0a84ff;
  --sn-accent-text: #66a6ff;
  --sn-accent-soft: rgba(10, 132, 255, 0.22);
  --sn-danger: #ff6961;

  --sn-bg: rgba(22, 22, 24, 0.72);
  --sn-bg-solid: #1b1b1d;
  --sn-surface: rgba(38, 38, 42, 0.55);
  --sn-surface-2: rgba(44, 44, 48, 0.45);
  --sn-surface-hover: rgba(56, 56, 60, 0.6);
  --sn-border: rgba(255, 255, 255, 0.09);
  --sn-border-strong: rgba(255, 255, 255, 0.16);
  --sn-text: #f5f5f7;
  --sn-text-2: rgba(235, 235, 245, 0.6);
  --sn-text-3: rgba(235, 235, 245, 0.38);
  --sn-fill: rgba(120, 120, 128, 0.2);
  --sn-fill-hover: rgba(120, 120, 128, 0.28);
  --sn-shadow-pop: 0 12px 40px rgba(0, 0, 0, 0.5), 0 2px 8px rgba(0, 0, 0, 0.3);
  --sn-shadow-panel: -24px 0 64px rgba(0, 0, 0, 0.45);
  --sn-chip: rgba(10, 132, 255, 0.18);
  --sn-backdrop: rgba(10, 10, 12, 0.35);
}

/* ------------------------------------------------------------- base --- */

:host, :host * { box-sizing: border-box; }

:host {
  all: initial;
  display: block;
  height: 100%;
  font-family: var(--sn-font);
  -webkit-font-smoothing: antialiased;
}

.sn-panel-root {
  position: absolute;
  inset: 0;
  display: flex;
  pointer-events: none;
  font-family: var(--sn-font);
  color: var(--sn-text);
}

/* The visible panel — slides in from the right. */
.sn-panel {
  pointer-events: auto;
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  margin: 10px 10px 10px 0;
  border-radius: var(--sn-radius-lg);
  border: 1px solid var(--sn-border);
  background: var(--sn-bg);
  backdrop-filter: blur(28px) saturate(1.6);
  -webkit-backdrop-filter: blur(28px) saturate(1.6);
  box-shadow: var(--sn-shadow-panel), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  overflow: hidden;
  transform: translateX(24px);
  opacity: 0;
  transition: transform 300ms var(--sn-ease), opacity 240ms ease-out;
}

.sn-panel.sn-open { transform: translateX(0); opacity: 1; }
.sn-panel.sn-closed { pointer-events: none; visibility: hidden; }

:host(.resizing) .sn-panel { transition: none; }

/* ----------------------------------------------------------- resize --- */

.sn-resize {
  pointer-events: auto;
  flex: 0 0 14px;
  margin-left: -4px;
  cursor: col-resize;
  position: relative;
  z-index: 5;
  touch-action: none;
}

.sn-resize::after {
  content: '';
  position: absolute;
  top: 50%; left: 50%;
  width: 4px; height: 44px;
  border-radius: 2px;
  background: var(--sn-text-3);
  opacity: 0;
  transform: translate(-50%, -50%);
  transition: opacity 150ms ease;
}

.sn-resize:hover::after, .sn-resize[aria-activedescendant], .sn-resize.dragging::after { opacity: 0.9; }

/* ----------------------------------------------------------- header --- */

.sn-header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px 12px;
  border-bottom: 1px solid var(--sn-border);
}

.sn-header-meta { min-width: 0; flex: 1; }

.sn-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sn-subtitle {
  margin: 3px 0 0;
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--sn-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sn-save-dot {
  width: 6px; height: 6px;
  border-radius: 50%;
  background: #30d158;
  flex: none;
  transition: background 200ms ease;
}

.sn-save-dot.saving { background: #ffd60a; }
.sn-save-dot.error { background: var(--sn-danger); }

.sn-save-label { color: var(--sn-text-3); font-size: 11.5px; }

/* -------------------------------------------------------- icon button - */

.sn-iconbtn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px; height: 30px;
  border: none;
  border-radius: var(--sn-radius-sm);
  background: transparent;
  color: var(--sn-text-2);
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease, transform 100ms ease;
  -webkit-tap-highlight-color: transparent;
}

.sn-iconbtn:hover { background: var(--sn-fill); color: var(--sn-text); }
.sn-iconbtn:active { transform: scale(0.92); }
.sn-iconbtn[aria-pressed='true'], .sn-iconbtn.active {
  background: var(--sn-accent-soft);
  color: var(--sn-accent-text);
}
.sn-iconbtn:disabled { opacity: 0.38; cursor: default; background: transparent; color: var(--sn-text-2); }
.sn-iconbtn:focus-visible { outline: 2px solid var(--sn-accent); outline-offset: 1px; }
.sn-iconbtn svg { width: 17px; height: 17px; }

/* ---------------------------------------------------------- toolbar --- */

.sn-toolbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--sn-border);
  overflow-x: auto;
  scrollbar-width: none;
}

.sn-toolbar::-webkit-scrollbar { display: none; }

.sn-tool {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border: none;
  border-radius: var(--sn-radius-sm);
  background: transparent;
  color: var(--sn-text-2);
  font-family: var(--sn-font);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease, transform 100ms ease;
  white-space: nowrap;
}

.sn-tool:hover { background: var(--sn-fill); color: var(--sn-text); }
.sn-tool:active { transform: scale(0.96); }
.sn-tool:disabled { opacity: 0.38; cursor: default; }
.sn-tool:focus-visible { outline: 2px solid var(--sn-accent); outline-offset: 1px; }
.sn-tool svg { width: 15px; height: 15px; }

.sn-tool.sn-primary {
  background: var(--sn-accent);
  color: #fff;
}

.sn-tool.sn-primary:hover { filter: brightness(1.08); background: var(--sn-accent); }
.sn-tool.sn-primary:disabled { background: var(--sn-fill); color: var(--sn-text-3); filter: none; }

.sn-tool.sn-toggle-on {
  background: var(--sn-accent-soft);
  color: var(--sn-accent-text);
}

.sn-toolbar-spacer { flex: 1; }

.sn-toolbar-sep { width: 1px; height: 18px; background: var(--sn-border); margin: 0 4px; flex: none; }

/* ------------------------------------------------------ auto-take ----- */

.sn-autotake {
  display: none;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--sn-border);
  background: var(--sn-accent-soft);
  font-size: 12px;
  color: var(--sn-text-2);
}

.sn-autotake.visible { display: flex; animation: sn-fadein 200ms ease-out; }

.sn-autotake .pulse {
  width: 7px; height: 7px; border-radius: 50%;
  background: var(--sn-accent);
  animation: sn-pulse 1.4s ease-in-out infinite;
  flex: none;
}

.sn-autotake.paused .pulse { animation: none; background: var(--sn-text-3); }

.sn-autotake .count { font-variant-numeric: tabular-nums; color: var(--sn-text); font-weight: 600; }

.sn-autotake button {
  margin-left: auto;
  border: 1px solid var(--sn-border-strong);
  background: var(--sn-surface);
  color: var(--sn-text);
  border-radius: 999px;
  font-family: var(--sn-font);
  font-size: 11.5px;
  font-weight: 600;
  padding: 4px 12px;
  cursor: pointer;
  transition: background 140ms ease;
}

.sn-autotake button:hover { background: var(--sn-surface-hover); }

@keyframes sn-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.35; transform: scale(0.72); }
}

@keyframes sn-fadein {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: none; }
}

/* -------------------------------------------------------- scroll body - */

.sn-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--sn-text-3) transparent;
}

.sn-body::-webkit-scrollbar { width: 9px; }
.sn-body::-webkit-scrollbar-thumb {
  background: var(--sn-text-3);
  border-radius: 5px;
  border: 2.5px solid transparent;
  background-clip: padding-box;
}
.sn-body::-webkit-scrollbar-track { background: transparent; }

/* ----------------------------------------------------- format toolbar - */

.sn-fmtbar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 2px;
  flex-wrap: wrap;
  padding: 7px 14px;
  background: var(--sn-bg);
  backdrop-filter: blur(28px) saturate(1.6);
  -webkit-backdrop-filter: blur(28px) saturate(1.6);
  border-bottom: 1px solid var(--sn-border);
}

.sn-fmtbar .sn-iconbtn { width: 28px; height: 28px; border-radius: 8px; }
.sn-fmtbar .sn-iconbtn svg { width: 15px; height: 15px; }

.sn-fmt-sep { width: 1px; height: 16px; background: var(--sn-border); margin: 0 5px; flex: none; }

.sn-fmt-label {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--sn-text-3);
  padding: 0 4px;
  flex: none;
}

/* ------------------------------------------------------------ editor -- */

.sn-editor-wrap { padding: 4px 18px 28px; }

.sn-editor {
  outline: none;
  min-height: 220px;
  font-size: 14px;
  line-height: 1.62;
  letter-spacing: -0.003em;
  color: var(--sn-text);
  caret-color: var(--sn-accent);
  word-wrap: break-word;
}

.sn-editor:empty::before {
  content: attr(data-placeholder);
  color: var(--sn-text-3);
  pointer-events: none;
}

.sn-editor h1 { font-size: 21px; font-weight: 700; letter-spacing: -0.02em; margin: 20px 0 6px; line-height: 1.3; }
.sn-editor h2 { font-size: 17.5px; font-weight: 650; letter-spacing: -0.015em; margin: 18px 0 5px; line-height: 1.35; }
.sn-editor h3 { font-size: 15px; font-weight: 650; margin: 15px 0 4px; }
.sn-editor p { margin: 7px 0; }
.sn-editor a { color: var(--sn-accent-text); text-decoration: none; border-bottom: 1px solid transparent; }
.sn-editor a:hover { border-bottom-color: var(--sn-accent-text); }

.sn-editor blockquote {
  margin: 10px 0;
  padding: 2px 0 2px 14px;
  border-left: 3px solid var(--sn-border-strong);
  color: var(--sn-text-2);
  font-style: italic;
}

.sn-editor pre {
  margin: 10px 0;
  padding: 12px 14px;
  background: var(--sn-fill);
  border: 1px solid var(--sn-border);
  border-radius: var(--sn-radius-sm);
  overflow-x: auto;
  font-family: var(--sn-mono);
  font-size: 12.5px;
  line-height: 1.55;
}

.sn-editor code {
  font-family: var(--sn-mono);
  font-size: 0.9em;
  background: var(--sn-fill);
  padding: 1.5px 5px;
  border-radius: 5px;
}

.sn-editor pre code { background: none; padding: 0; }

.sn-editor ul, .sn-editor ol { margin: 7px 0; padding-left: 24px; }
.sn-editor li { margin: 3px 0; }
.sn-editor ul.sn-tasks { list-style: none; padding-left: 2px; }
.sn-editor ul.sn-tasks li { display: flex; align-items: baseline; gap: 8px; }
.sn-editor ul.sn-tasks input[type='checkbox'] {
  appearance: none;
  width: 15px; height: 15px;
  border: 1.5px solid var(--sn-text-3);
  border-radius: 5px;
  margin: 0;
  position: relative;
  top: 2px;
  cursor: pointer;
  flex: none;
  transition: background 140ms ease, border-color 140ms ease;
}
.sn-editor ul.sn-tasks input[type='checkbox']:checked {
  background: var(--sn-accent);
  border-color: var(--sn-accent);
}
.sn-editor ul.sn-tasks input[type='checkbox']:checked::after {
  content: '';
  position: absolute;
  left: 4px; top: 1px;
  width: 4px; height: 8px;
  border: solid #fff;
  border-width: 0 2px 2px 0;
  transform: rotate(42deg);
}
.sn-editor ul.sn-tasks input[type='checkbox']:checked + span { color: var(--sn-text-2); text-decoration: line-through; }

.sn-editor hr { border: none; border-top: 1px solid var(--sn-border-strong); margin: 18px 48px; }

.sn-editor img { max-width: 100%; border-radius: var(--sn-radius-sm); }

/* timestamp chip */
.sn-ts {
  display: inline-flex;
  align-items: center;
  padding: 0.5px 8px;
  margin: 0 1px;
  border-radius: 999px;
  background: var(--sn-chip);
  color: var(--sn-accent-text);
  font-family: var(--sn-mono);
  font-size: 0.82em;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  user-select: none;
  transition: background 140ms ease, transform 100ms ease;
}
.sn-ts:hover { background: var(--sn-accent); color: #fff; }
.sn-ts:active { transform: scale(0.95); }
.sn-ts:focus-visible { outline: 2px solid var(--sn-accent); outline-offset: 1px; }

/* embedded frame figure */
.sn-frame {
  margin: 14px 0;
  border: 1px solid var(--sn-border);
  border-radius: var(--sn-radius-md);
  background: var(--sn-surface-2);
  overflow: hidden;
}
.sn-frame img { display: block; width: 100%; border-radius: 0; cursor: zoom-in; }
.sn-frame figcaption {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
}
.sn-frame-missing { padding: 12px; }
.sn-frame-missing-note { font-size: 12px; color: var(--sn-text-3); font-style: italic; }

/* ----------------------------------------------------- timeline -------- */

.sn-timeline { padding: 4px 16px 26px; }

.sn-timeline-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 2px 10px;
}

.sn-timeline-head h2 {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--sn-text-2);
  flex: 1;
}

.sn-timeline-count {
  font-family: var(--sn-mono);
  font-size: 11px;
  color: var(--sn-text-3);
  background: var(--sn-fill);
  border-radius: 999px;
  padding: 1px 8px;
}

.sn-collapse-btn {
  border: none;
  background: transparent;
  color: var(--sn-text-3);
  cursor: pointer;
  border-radius: 6px;
  padding: 3px;
  display: inline-flex;
  transition: color 140ms ease, transform 200ms var(--sn-ease);
}
.sn-collapse-btn:hover { color: var(--sn-text); }
.sn-collapse-btn.collapsed { transform: rotate(-90deg); }
.sn-collapse-btn svg { width: 13px; height: 13px; }

.sn-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
}

.sn-cards.collapsed { display: none; }

.sn-card {
  position: relative;
  border: 1px solid var(--sn-border);
  border-radius: var(--sn-radius-md);
  background: var(--sn-surface-2);
  overflow: hidden;
  transition: border-color 160ms ease, box-shadow 200ms ease, transform 200ms var(--sn-ease);
  animation: sn-card-in 260ms var(--sn-ease);
}

@keyframes sn-card-in {
  from { opacity: 0; transform: translateY(10px) scale(0.97); }
  to { opacity: 1; transform: none; }
}

.sn-card:hover {
  border-color: var(--sn-border-strong);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.1);
  transform: translateY(-1px);
}

.sn-card-thumb {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  background: var(--sn-fill);
  cursor: zoom-in;
  border: none;
  padding: 0;
}

.sn-card-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }

.sn-card-thumb.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--sn-text-3);
  font-size: 11px;
}

.sn-card-body { padding: 8px 10px 10px; }

.sn-card-ts {
  display: inline-flex;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--sn-chip);
  color: var(--sn-accent-text);
  border: none;
  font-family: var(--sn-mono);
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: background 140ms ease, color 140ms ease;
}

.sn-card-ts:hover { background: var(--sn-accent); color: #fff; }
.sn-card-ts:focus-visible { outline: 2px solid var(--sn-accent); outline-offset: 1px; }

.sn-card-note {
  margin-top: 7px;
  width: 100%;
  border: none;
  background: transparent;
  resize: none;
  font-family: var(--sn-font);
  font-size: 12px;
  line-height: 1.45;
  color: var(--sn-text);
  border-radius: 7px;
  padding: 4px 6px;
  margin-left: -6px;
  transition: background 140ms ease;
  field-sizing: content;
}

.sn-card-note::placeholder { color: var(--sn-text-3); }
.sn-card-note:hover { background: var(--sn-fill); }
.sn-card-note:focus { background: var(--sn-fill); outline: none; }

.sn-card-del {
  position: absolute;
  top: 6px; right: 6px;
  width: 24px; height: 24px;
  border: none;
  border-radius: 50%;
  background: rgba(20, 20, 22, 0.55);
  color: #fff;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transform: scale(0.85);
  transition: opacity 150ms ease, transform 150ms ease, background 150ms ease;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.sn-card:hover .sn-card-del, .sn-card-del:focus-visible { opacity: 1; transform: scale(1); }
.sn-card-del:hover { background: var(--sn-danger); }
.sn-card-del svg { width: 12px; height: 12px; }

.sn-card-origin {
  position: absolute;
  top: 6px; left: 6px;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(20, 20, 22, 0.5);
  color: rgba(255, 255, 255, 0.92);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  pointer-events: none;
}

/* ----------------------------------------------------- empty state ----- */

.sn-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 44px 30px 30px;
  animation: sn-fadein 300ms ease-out;
}

.sn-empty-glyph {
  width: 58px; height: 58px;
  border-radius: 18px;
  background: linear-gradient(145deg, var(--sn-accent-soft), transparent);
  border: 1px solid var(--sn-border);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--sn-accent-text);
  margin-bottom: 16px;
}

.sn-empty-glyph svg { width: 26px; height: 26px; }

.sn-empty h3 { margin: 0 0 5px; font-size: 15.5px; font-weight: 650; letter-spacing: -0.01em; }
.sn-empty p { margin: 0 0 18px; font-size: 12.5px; color: var(--sn-text-2); max-width: 260px; line-height: 1.5; }

.sn-empty-actions { display: flex; gap: 8px; }

.sn-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 15px;
  border: none;
  border-radius: 999px;
  font-family: var(--sn-font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: filter 140ms ease, transform 100ms ease, background 140ms ease;
}

.sn-btn svg { width: 14px; height: 14px; }
.sn-btn:active { transform: scale(0.96); }
.sn-btn:focus-visible { outline: 2px solid var(--sn-accent); outline-offset: 2px; }

.sn-btn.primary { background: var(--sn-accent); color: #fff; }
.sn-btn.primary:hover { filter: brightness(1.08); }
.sn-btn.secondary { background: var(--sn-fill); color: var(--sn-text); }
.sn-btn.secondary:hover { background: var(--sn-fill-hover); }

/* -------------------------------------------------------- popovers ---- */

.sn-pop {
  position: absolute;
  z-index: 40;
  min-width: 220px;
  border-radius: 14px;
  border: 1px solid var(--sn-border);
  background: var(--sn-bg-solid);
  box-shadow: var(--sn-shadow-pop);
  padding: 6px;
  animation: sn-pop-in 160ms var(--sn-ease);
}

@keyframes sn-pop-in {
  from { opacity: 0; transform: translateY(-5px) scale(0.98); }
  to { opacity: 1; transform: none; }
}

.sn-pop-title {
  padding: 5px 9px 3px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--sn-text-3);
}

.sn-menuitem {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 9px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--sn-text);
  font-family: var(--sn-font);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background 120ms ease;
}

.sn-menuitem:hover, .sn-menuitem.focused { background: var(--sn-fill); }
.sn-menuitem:disabled { opacity: 0.45; cursor: default; }
.sn-menuitem:focus-visible { outline: 2px solid var(--sn-accent); outline-offset: -2px; }
.sn-menuitem svg { width: 15px; height: 15px; color: var(--sn-text-2); flex: none; }

.sn-menuitem .hint { display: block; font-size: 11px; color: var(--sn-text-3); margin-top: 1px; }
.sn-menuitem .check { margin-left: auto; color: var(--sn-accent-text); width: 14px; height: 14px; }

.sn-pop input[type='text'], .sn-pop input[type='url'] {
  width: 100%;
  height: 32px;
  border: 1px solid var(--sn-border-strong);
  border-radius: 9px;
  background: var(--sn-surface);
  color: var(--sn-text);
  font-family: var(--sn-font);
  font-size: 13px;
  padding: 0 10px;
  outline: none;
  margin: 4px 0 6px;
}

.sn-pop input[type='text']:focus, .sn-pop input[type='url']:focus { border-color: var(--sn-accent); }

.sn-pop-row { display: flex; justify-content: flex-end; gap: 6px; padding: 2px 0; }

/* -------------------------------------------------------- sheets ------ */

.sn-scrim {
  position: absolute;
  inset: 0;
  z-index: 50;
  background: var(--sn-backdrop);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  animation: sn-fadein 180ms ease-out;
}

.sn-sheet {
  width: calc(100% - 24px);
  max-height: calc(100% - 40px);
  margin-bottom: 12px;
  display: flex;
  flex-direction: column;
  border-radius: var(--sn-radius-lg);
  border: 1px solid var(--sn-border);
  background: var(--sn-bg-solid);
  box-shadow: var(--sn-shadow-pop);
  animation: sn-sheet-in 280ms var(--sn-ease);
  overflow: hidden;
}

@keyframes sn-sheet-in {
  from { opacity: 0; transform: translateY(26px) scale(0.98); }
  to { opacity: 1; transform: none; }
}

.sn-sheet-head {
  flex: none;
  display: flex;
  align-items: center;
  padding: 14px 16px 10px;
  border-bottom: 1px solid var(--sn-border);
}

.sn-sheet-head h2 { margin: 0; font-size: 14.5px; font-weight: 650; flex: 1; letter-spacing: -0.01em; }

.sn-sheet-body {
  padding: 12px 16px 18px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--sn-text-3) transparent;
}

.sn-field { margin-bottom: 14px; }

.sn-field-label { display: flex; justify-content: space-between; align-items: baseline; font-size: 12.5px; font-weight: 600; margin-bottom: 5px; }
.sn-field-hint { font-size: 11px; color: var(--sn-text-3); font-weight: 400; }

.sn-seg {
  display: flex;
  background: var(--sn-fill);
  border-radius: 10px;
  padding: 2px;
  gap: 2px;
}

.sn-seg button {
  flex: 1;
  border: none;
  background: transparent;
  border-radius: 8px;
  padding: 5px 0;
  font-family: var(--sn-font);
  font-size: 12px;
  font-weight: 550;
  color: var(--sn-text-2);
  cursor: pointer;
  transition: background 150ms ease, color 150ms ease, box-shadow 150ms ease;
}

.sn-seg button[aria-pressed='true'] {
  background: var(--sn-bg-solid);
  color: var(--sn-text);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
}

.sn-select {
  width: 100%;
  height: 32px;
  border: 1px solid var(--sn-border-strong);
  border-radius: 9px;
  background: var(--sn-surface);
  color: var(--sn-text);
  font-family: var(--sn-font);
  font-size: 12.5px;
  padding: 0 9px;
  outline: none;
}

.sn-range { width: 100%; accent-color: var(--sn-accent); }

.sn-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12.5px;
  font-weight: 600;
}

.sn-switch {
  position: relative;
  width: 40px; height: 24px;
  border-radius: 999px;
  border: none;
  background: var(--sn-fill-hover);
  cursor: pointer;
  transition: background 180ms ease;
  flex: none;
  padding: 0;
}

.sn-switch::after {
  content: '';
  position: absolute;
  top: 2px; left: 2px;
  width: 20px; height: 20px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  transition: transform 200ms var(--sn-ease);
}

.sn-switch[aria-checked='true'] { background: #30d158; }
.sn-switch[aria-checked='true']::after { transform: translateX(16px); }
.sn-switch:focus-visible { outline: 2px solid var(--sn-accent); outline-offset: 2px; }

.sn-danger-zone { margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--sn-border); }

.sn-danger-btn {
  width: 100%;
  padding: 8px 0;
  border-radius: 10px;
  border: 1px solid var(--sn-danger);
  background: transparent;
  color: var(--sn-danger);
  font-family: var(--sn-font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background 150ms ease, color 150ms ease;
}

.sn-danger-btn:hover { background: rgba(255, 69, 58, 0.08); }
.sn-danger-btn.armed { background: var(--sn-danger); color: #fff; }

/* export dialog option rows */
.sn-opt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 0;
  font-size: 12.5px;
  font-weight: 550;
  border-bottom: 1px solid var(--sn-border);
}
.sn-opt:last-child { border-bottom: none; }

/* -------------------------------------------------------- lightbox ---- */

.sn-lightbox {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  animation: sn-fadein 180ms ease-out;
  pointer-events: auto;
}

.sn-lightbox img {
  max-width: min(92vw, 1100px);
  max-height: 82vh;
  border-radius: var(--sn-radius-md);
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.55);
  animation: sn-zoom-in 240ms var(--sn-ease);
}

@keyframes sn-zoom-in {
  from { opacity: 0; transform: scale(0.94); }
  to { opacity: 1; transform: none; }
}

.sn-lightbox-bar {
  position: absolute;
  bottom: 26px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  border-radius: 999px;
  background: rgba(28, 28, 30, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

.sn-lightbox-bar button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  color: #f5f5f7;
  font-family: var(--sn-font);
  font-size: 12.5px;
  font-weight: 600;
  padding: 6px 14px;
  cursor: pointer;
  transition: background 140ms ease;
}

.sn-lightbox-bar button:hover { background: rgba(255, 255, 255, 0.22); }

.sn-lightbox-close {
  position: absolute;
  top: 18px; right: 18px;
  width: 34px; height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(28, 28, 30, 0.6);
  color: #f5f5f7;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.sn-lightbox-close svg { width: 15px; height: 15px; }

/* --------------------------------------------------------- toasts ----- */

.sn-toasts {
  position: absolute;
  left: 0; right: 0; bottom: 16px;
  z-index: 80;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}

.sn-toast {
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: calc(100% - 48px);
  padding: 9px 15px;
  border-radius: 999px;
  border: 1px solid var(--sn-border);
  background: var(--sn-bg-solid);
  box-shadow: var(--sn-shadow-pop);
  font-size: 12.5px;
  font-weight: 550;
  color: var(--sn-text);
  animation: sn-toast-in 260ms var(--sn-ease);
}

.sn-toast.leaving { animation: sn-toast-out 200ms ease-in forwards; }

@keyframes sn-toast-in {
  from { opacity: 0; transform: translateY(12px) scale(0.96); }
  to { opacity: 1; transform: none; }
}

@keyframes sn-toast-out {
  to { opacity: 0; transform: translateY(8px) scale(0.97); }
}

.sn-toast .ts { font-family: var(--sn-mono); font-size: 11px; color: var(--sn-accent-text); font-weight: 600; }
.sn-toast.error { color: var(--sn-danger); }
.sn-toast svg { width: 14px; height: 14px; flex: none; }
.sn-toast.success svg { color: #30d158; }
.sn-toast.error svg { color: var(--sn-danger); }
.sn-toast.info svg { color: var(--sn-accent); }

/* --------------------------------------------------------- search ----- */

.sn-search-view { display: flex; flex-direction: column; min-height: 0; flex: 1; }

.sn-search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 14px 8px;
  padding: 0 12px;
  height: 36px;
  border-radius: 999px;
  border: 1px solid var(--sn-border);
  background: var(--sn-surface-2);
  transition: border-color 150ms ease;
}

.sn-search-box:focus-within { border-color: var(--sn-accent); }
.sn-search-box svg { width: 14px; height: 14px; color: var(--sn-text-3); flex: none; }

.sn-search-box input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  outline: none;
  color: var(--sn-text);
  font-family: var(--sn-font);
  font-size: 13px;
}

.sn-search-box input::placeholder { color: var(--sn-text-3); }

.sn-search-results { flex: 1; overflow-y: auto; padding: 4px 10px 20px; overscroll-behavior: contain; }

.sn-result {
  display: block;
  width: 100%;
  text-align: left;
  border: 1px solid transparent;
  border-radius: var(--sn-radius-md);
  background: transparent;
  padding: 10px 12px;
  cursor: pointer;
  font-family: var(--sn-font);
  color: var(--sn-text);
  transition: background 130ms ease, border-color 130ms ease;
}

.sn-result:hover { background: var(--sn-surface-2); border-color: var(--sn-border); }

.sn-result-title { font-size: 13px; font-weight: 600; margin-bottom: 2px; }

.sn-result-meta { font-size: 11px; color: var(--sn-text-3); display: flex; gap: 8px; }

.sn-result-snippet { font-size: 12px; color: var(--sn-text-2); margin-top: 3px; line-height: 1.45; }

.sn-result-snippet mark { background: var(--sn-accent-soft); color: var(--sn-accent-text); border-radius: 3px; padding: 0 1px; }

/* ------------------------------------------------------ misc ---------- */

.sn-spinner {
  width: 14px; height: 14px;
  border-radius: 50%;
  border: 2px solid var(--sn-fill-hover);
  border-top-color: var(--sn-accent);
  animation: sn-spin 0.7s linear infinite;
}

@keyframes sn-spin { to { transform: rotate(360deg); } }

.sr-only {
  position: absolute;
  width: 1px; height: 1px;
  padding: 0; margin: -1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;
})();
