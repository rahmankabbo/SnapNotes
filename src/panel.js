/* SnapNotes — panel.js
 * The workspace UI: shadow-DOM glass panel docked to the right of the
 * YouTube watch page. Header, toolbar, format bar, editor, capture
 * timeline, lightbox, toasts, search, settings & export sheets, resize.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { C, util, log, yt, db, settings, exporter, capture } = SN;

  /* ------------------------------------------------------------ icons --- */

  const PATHS = {
    snap: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    auto: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    timestamp: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    export: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/>',
    bold: '<path d="M6 4h8a4 4 0 0 1 0 8H6zM6 12h9a4 4 0 0 1 0 8H6z"/>',
    italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
    underline: '<path d="M6 3v7a6 6 0 0 0 12 0V3"/><path d="M4 21h16"/>',
    strike: '<path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><path d="m4 12 16 0"/>',
    ul: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="0.5"/><circle cx="3.5" cy="12" r="0.5"/><circle cx="3.5" cy="18" r="0.5"/>',
    ol: '<path d="M10 6h11M10 12h11M10 18h11"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
    tasks: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    quote: '<path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/>',
    code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5a1.5 1.5 0 0 0-2 0L6 21"/>',
    divider: '<path d="M4 12h16"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    play: '<path d="m6 4 14 8-14 8z"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    spark: '<path d="M12 3v3"/><path d="M12 18v3"/><path d="M3 12h3"/><path d="M18 12h3"/><path d="m5.6 5.6 2.2 2.2"/><path d="m16.2 16.2 2.2 2.2"/><path d="m18.4 5.6-2.2 2.2"/><path d="m7.8 16.2-2.2 2.2"/>',
  };

  function icon(name, size) {
    const s = size || 16;
    return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;
  }
  SN.icon = icon;

  function h(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    return tpl.content.firstElementChild;
  }

  /* ------------------------------------------------------------ panel --- */

  class Panel {
    constructor() {
      this.isOpen = false;
      this._objectUrls = new Map();
      this._snapshots = [];
      this._popover = null;
      this._sheet = null;
      this._lightbox = null;
      this._pointerInside = false;
      this._view = 'notes';
      this._build();
      this._bindGlobal();
    }

    /* ------------------------------------------------------ scaffold ---- */

    _build() {
      this.host = document.getElementById(C.HOST_ID) || document.createElement('div');
      this.host.id = C.HOST_ID;
      if (!this.host.isConnected) document.body.appendChild(this.host);
      this.shadow = this.host.shadowRoot || this.host.attachShadow({ mode: 'open' });
      this.shadow.innerHTML = '';

      const style = document.createElement('style');
      style.textContent = SN.shadowCSS;
      this.shadow.appendChild(style);

      this.rootEl = h(`<div class="sn-panel-root"></div>`);
      this.shadow.appendChild(this.rootEl);

      this.resizeEl = h(`<div class="sn-resize" role="separator" aria-orientation="vertical"
        aria-label="Resize the notes panel (drag; double-click to reset)"
        title="Drag to resize · double-click to reset" tabindex="0"></div>`);

      this.panelEl = h(`<section class="sn-panel sn-closed" role="complementary" aria-label="SnapNotes workspace"></section>`);

      this.headerEl = h(`
        <header class="sn-header">
          <div class="sn-header-meta">
            <h1 class="sn-title" data-sn="title">SnapNotes</h1>
            <p class="sn-subtitle">
              <span data-sn="channel"></span>
              <span class="sn-save-dot" data-sn="save-dot" aria-hidden="true"></span>
              <span class="sn-save-label" data-sn="save-label">Saved</span>
            </p>
          </div>
        </header>`);

      this.toolbarEl = h(`
        <div class="sn-toolbar" role="toolbar" aria-label="SnapNotes actions">
          <button class="sn-tool sn-primary" data-sn-act="snap" aria-keyshortcuts="Alt+S">${icon('snap', 15)}<span>Snap</span></button>
          <button class="sn-tool" data-sn-act="auto" aria-pressed="false" aria-keyshortcuts="Alt+A">${icon('auto', 15)}<span>Auto Take</span></button>
          <button class="sn-tool" data-sn-act="timestamp">${icon('timestamp', 15)}<span>Timestamp</span></button>
          <span class="sn-toolbar-sep" aria-hidden="true"></span>
          <button class="sn-tool" data-sn-act="search">${icon('search', 15)}<span>Search</span></button>
          <span class="sn-toolbar-spacer"></span>
          <button class="sn-iconbtn" data-sn-act="export" aria-label="Export notes" title="Export">${icon('export', 16)}</button>
          <button class="sn-iconbtn" data-sn-act="settings" aria-label="Settings" title="Settings">${icon('settings', 16)}</button>
        </div>`);

      this.autoEl = h(`
        <div class="sn-autotake" data-sn="autotake" role="status">
          <span class="pulse" aria-hidden="true"></span>
          <span><strong>Auto Take</strong> · every <span data-sn="auto-interval">5</span>s</span>
          <span>·</span>
          <span><span class="count" data-sn="auto-count">0</span> frames</span>
          <span data-sn="auto-state"></span>
          <button type="button" data-sn-act="auto-pause">Pause</button>
        </div>`);

      this.closeBtn = h(`<button class="sn-iconbtn" data-sn-act="close" aria-label="Close notes (Alt+N)" title="Close (Alt+N)">${icon('close', 16)}</button>`);
      this.headerEl.appendChild(this.closeBtn);

      /* --- notes view --- */
      this.bodyEl = h(`<div class="sn-body" tabindex="-1"></div>`);

      this.fmtbarEl = this._buildFmtbar();

      this.editorEl = h(`<div class="sn-editor" contenteditable="true" spellcheck="true"
        data-placeholder="Start writing notes…"
        role="textbox" aria-multiline="true" aria-label="Notes editor"></div>`);
      const editorWrap = h(`<div class="sn-editor-wrap"></div>`);
      editorWrap.appendChild(this.editorEl);

      this.timelineEl = h(`
        <div class="sn-timeline">
          <div class="sn-timeline-head">
            <h2>Captured frames</h2>
            <span class="sn-timeline-count" data-sn="tl-count">0</span>
            <button class="sn-collapse-btn" data-sn-act="collapse" aria-label="Collapse frames" aria-expanded="true">${icon('chevron', 13)}</button>
          </div>
          <div class="sn-cards" data-sn="cards"></div>
        </div>`);

      this.emptyEl = h(`
        <div class="sn-empty" data-sn="empty">
          <div class="sn-empty-glyph">${icon('spark', 26)}</div>
          <h3>SnapNotes</h3>
          <p>Start capturing your learning moments — snap frames and take notes while you watch.</p>
          <div class="sn-empty-actions">
            <button class="sn-btn primary" data-sn-act="snap">${icon('snap', 14)}Snap a frame</button>
            <button class="sn-btn secondary" data-sn-act="focus-editor">Start writing</button>
          </div>
        </div>`);

      this.bodyEl.append(this.fmtbarEl, editorWrap, this.timelineEl, this.emptyEl);

      /* --- search view --- */
      this.searchEl = h(`
        <div class="sn-search-view" hidden>
          <div class="sn-search-box">
            ${icon('search', 14)}
            <input type="text" placeholder="Search notes, timestamps, videos…" aria-label="Search all notes" data-sn="search-input">
          </div>
          <div class="sn-search-results" data-sn="search-results"></div>
        </div>`);

      this.toastsEl = h(`<div class="sn-toasts" aria-live="polite" aria-atomic="false"></div>`);

      this.panelEl.append(this.headerEl, this.toolbarEl, this.autoEl, this.bodyEl, this.searchEl, this.toastsEl);
      this.rootEl.append(this.resizeEl, this.panelEl);

      SN.editor = new SN.RichEditor(this.editorEl);
      this._autosaveDebounced = util.debounce(() => this._autosave(), 800);
      SN.bus.on('editor-changed', () => this._autosaveDebounced());

      this._bindPanel();
      this._bindResize();
      this._bindScrollContainment();
      this._bindTimelineObserver();
    }

    _buildFmtbar() {
      const btn = (cmd, icn, label, arg) =>
        `<button class="sn-iconbtn" data-fmt="${cmd}" ${arg !== undefined ? `data-arg="${arg}"` : ''} aria-label="${label}" title="${label}" aria-pressed="false">${icon(icn, 15)}</button>`;
      const txt = (cmd, label, title) =>
        `<button class="sn-iconbtn" data-fmt="${cmd}" aria-label="${title}" title="${title}" aria-pressed="false"><span class="sn-fmt-label">${label}</span></button>`;
      return h(`
        <div class="sn-fmtbar" role="toolbar" aria-label="Formatting">
          ${btn('undo', 'undo', 'Undo (Ctrl+Z)')}
          ${btn('redo', 'redo', 'Redo (Ctrl+Y)')}
          <span class="sn-fmt-sep"></span>
          ${txt('h1', 'H1', 'Heading 1')}
          ${txt('h2', 'H2', 'Heading 2')}
          ${txt('h3', 'H3', 'Heading 3')}
          <span class="sn-fmt-sep"></span>
          ${btn('bold', 'bold', 'Bold (Ctrl+B)')}
          ${btn('italic', 'italic', 'Italic (Ctrl+I)')}
          ${btn('underline', 'underline', 'Underline (Ctrl+U)')}
          ${btn('strike', 'strike', 'Strikethrough')}
          <span class="sn-fmt-sep"></span>
          ${btn('ul', 'ul', 'Bullet list')}
          ${btn('ol', 'ol', 'Numbered list')}
          ${btn('tasks', 'tasks', 'Checklist')}
          <span class="sn-fmt-sep"></span>
          ${btn('quote', 'quote', 'Quote')}
          ${btn('code', 'code', 'Code block')}
          <span class="sn-fmt-sep"></span>
          ${btn('link', 'link', 'Insert link')}
          ${btn('image', 'image', 'Insert image from URL')}
          ${btn('divider', 'divider', 'Divider')}
        </div>`);
    }

    /* --------------------------------------------------- panel events --- */

    _bindPanel() {
      this.panelEl.addEventListener('click', (e) => {
        const act = e.target.closest('[data-sn-act]');
        if (act) { this._action(act.dataset.snAct, act, e); return; }
        const fmt = e.target.closest('[data-fmt]');
        if (fmt) { this._format(fmt.dataset.fmt, fmt); }
      });

      // Keep the editor's selection intact when using format buttons —
      // otherwise the click collapses it before the command runs.
      this.fmtbarEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('[data-fmt]')) {
          SN.editor.saveSelection();
          e.preventDefault();
        }
      });

      // Toolbar active-state sync with editor selection.
      let raf = 0;
      document.addEventListener('selectionchange', () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const sel = document.getSelection();
          if (sel?.anchorNode && this.editorEl.contains(sel.anchorNode)) this._syncFmtbar();
        });
      });

      // Overlays close on Escape.
      this.shadow.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (this._lightbox) { this.closeLightbox(); e.stopPropagation(); }
        else if (this._sheet) { this.closeSheet(); e.stopPropagation(); }
        else if (this._popover) { this.closePopover(); e.stopPropagation(); }
      });

      SN.bus.on('captured', (rec) => {
        this.refreshTimeline();
        this.setAutoCount();
        this.toast({ kind: 'success', text: 'Frame captured', ts: rec.label });
      });
      SN.bus.on('editor-changed', () => {
        if (this.emptyEl) {
          this.emptyEl.hidden = SN.editor.getPlainText().length > 0 || this._snapshots.length > 0;
        }
      });
      SN.bus.on('toast', (t) => this.toast(t));
      SN.bus.on('capturing', (on) => {
        const b = this.panelEl.querySelectorAll('[data-sn-act="snap"]');
        b.forEach((x) => { x.disabled = on; });
      });
      SN.bus.on('autotake', ({ enabled }) => this._syncAutoUI(enabled));
      SN.bus.on('open-lightbox', (d) => this.openLightbox(d.id));
      SN.bus.on('snapshots-changed', ({ videoId }) => {
        if (SN.state.video?.videoId === videoId) { this.refreshTimeline(); this.setAutoCount(); }
      });
      SN.bus.on('settings', () => { this._syncAutoUI(SN.autoTake.enabled); this.applyWidth(); this.applyTheme(); });
    }

    _action(act, el, e) {
      switch (act) {
        case 'snap': capture.takeSnapshot('manual'); break;
        case 'auto': this._toggleAutoMenu(el); break;
        case 'auto-pause': SN.autoTake.stop(); break;
        case 'timestamp': {
          SN.editor.insertTimestamp(yt.currentTime());
          this.toast({ kind: 'info', text: 'Timestamp inserted', ts: util.fmtTime(yt.currentTime()) });
          break;
        }
        case 'search': this.showSearch(); break;
        case 'export': this.openExportSheet(); break;
        case 'settings': this.openSettingsSheet(); break;
        case 'close': SN.main.closePanel(); break;
        case 'collapse': {
          const cards = this.timelineEl.querySelector('[data-sn="cards"]');
          const btn = el;
          const collapsed = cards.classList.toggle('collapsed');
          btn.classList.toggle('collapsed', collapsed);
          btn.setAttribute('aria-expanded', String(!collapsed));
          btn.setAttribute('aria-label', collapsed ? 'Expand frames' : 'Collapse frames');
          try { localStorage.setItem(C.FRAMES_COLLAPSED_KEY, collapsed ? '1' : '0'); } catch {}
          break;
        }
        case 'focus-editor': SN.editor.focus(); break;
        default: break;
      }
    }

    _format(cmd) {
      const ed = SN.editor;
      switch (cmd) {
        case 'undo': ed.exec('undo'); break;
        case 'redo': ed.exec('redo'); break;
        case 'bold': ed.exec('bold'); break;
        case 'italic': ed.exec('italic'); break;
        case 'underline': ed.exec('underline'); break;
        case 'strike': ed.exec('strikeThrough'); break;
        case 'h1': ed.toggleHeading(1); break;
        case 'h2': ed.toggleHeading(2); break;
        case 'h3': ed.toggleHeading(3); break;
        case 'ul': ed.exec('insertUnorderedList'); break;
        case 'ol': ed.exec('insertOrderedList'); break;
        case 'tasks': ed.insertChecklist(); break;
        case 'quote': ed.toggleQuote(); break;
        case 'code': ed.toggleCodeBlock(); break;
        case 'divider': ed.exec('insertHorizontalRule'); break;
        case 'link': this._promptPopover('link'); break;
        case 'image': this._promptPopover('image'); break;
        default: break;
      }
      this._syncFmtbar();
    }

    _syncFmtbar() {
      let st;
      try { st = SN.editor.commandStates(); } catch { return; }
      this.fmtbarEl.querySelectorAll('[data-fmt]').forEach((b) => {
        const k = b.dataset.fmt;
        if (k in st) b.setAttribute('aria-pressed', String(!!st[k]));
        if (k === 'strike') b.setAttribute('aria-pressed', String(!!st.strike));
      });
    }

    /* ------------------------------------------------- open / close ----- */

    open() {
      if (this.isOpen) return;
      this.isOpen = true;
      this.panelEl.classList.remove('sn-closed');
      requestAnimationFrame(() => this.panelEl.classList.add('sn-open'));
      document.documentElement.classList.add(C.OPEN_CLASS);
      this.applyWidth();
      SN.bus.emit('panel', { open: true });
    }

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.closePopover(); this.closeSheet(); this.closeLightbox();
      this.panelEl.classList.remove('sn-open');
      this.panelEl.classList.add('sn-closed');
      document.documentElement.classList.remove(C.OPEN_CLASS);
      SN.bus.emit('panel', { open: false });
    }

    toggle() { this.isOpen ? this.close() : this.open(); }

    applyTheme() {
      const t = settings.get().theme;
      const dark = t === 'dark' || (t === 'system' && yt.isDarkMode());
      this.host.classList.toggle('dark', dark);
    }

    /* ---------------------------------------------------------- width --- */

    applyWidth() {
      const s = settings.get();
      const maxByViewport = Math.max(C.PANEL_MIN_W, window.innerWidth - C.PANEL_MIN_W);
      const w = Math.round(util.clamp(s.panelWidth, C.PANEL_MIN_W, Math.min(C.PANEL_MAX_W, maxByViewport)));
      document.documentElement.style.setProperty('--snapnotes-w', `${w}px`);
      document.documentElement.classList.toggle(C.OVERLAY_CLASS, window.innerWidth - w < C.OVERLAY_BREAKPOINT);
    }

    _bindResize() {
      let startX = 0; let startW = 0;
      this.resizeEl.addEventListener('pointerdown', (e) => {
        if (!this.isOpen) return;
        e.preventDefault();
        this.resizeEl.setPointerCapture(e.pointerId);
        this.resizeEl.classList.add('dragging');
        startX = e.clientX;
        startW = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--snapnotes-w'), 10) || settings.get().panelWidth;
        document.documentElement.classList.add(C.RESIZING_CLASS);
        this.host.classList.add('resizing');
      });
      this.resizeEl.addEventListener('pointermove', (e) => {
        if (!this.resizeEl.classList.contains('dragging')) return;
        const maxByViewport = Math.max(C.PANEL_MIN_W, window.innerWidth - C.PANEL_MIN_W);
        const w = util.clamp(startW + (startX - e.clientX), C.PANEL_MIN_W, Math.min(C.PANEL_MAX_W, maxByViewport));
        document.documentElement.style.setProperty('--snapnotes-w', `${Math.round(w)}px`);
        document.documentElement.classList.toggle(C.OVERLAY_CLASS, window.innerWidth - w < C.OVERLAY_BREAKPOINT);
      });
      const end = (e) => {
        if (!this.resizeEl.classList.contains('dragging')) return;
        this.resizeEl.classList.remove('dragging');
        document.documentElement.classList.remove(C.RESIZING_CLASS);
        this.host.classList.remove('resizing');
        const w = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--snapnotes-w'), 10);
        if (Number.isFinite(w)) settings.update({ panelWidth: w });
      };
      this.resizeEl.addEventListener('pointerup', end);
      this.resizeEl.addEventListener('pointercancel', end);
      this.resizeEl.addEventListener('dblclick', () => {
        settings.update({ panelWidth: C.PANEL_DEFAULT_W });
        this.applyWidth();
      });
      this.resizeEl.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 48 : 16;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          const cur = settings.get().panelWidth;
          settings.update({ panelWidth: util.clamp(cur + (e.key === 'ArrowLeft' ? step : -step), C.PANEL_MIN_W, C.PANEL_MAX_W) });
          this.applyWidth();
        }
      });
      window.addEventListener('resize', util.debounce(() => this.applyWidth(), 120));
    }

    /* ----------------------------------------- scroll containment ------- */
    /* Pointer inside the panel: wheel/trackpad/keyboard scroll SnapNotes,
       never the YouTube page. Outside: untouched. */

    _bindScrollContainment() {
      this.host.addEventListener('pointerenter', () => { this._pointerInside = true; });
      this.host.addEventListener('pointerleave', () => { this._pointerInside = false; });

      this.host.addEventListener('wheel', (e) => {
        if (!this.isOpen) return;
        // Events reaching the host from inside the shadow root are
        // retargeted — composedPath() reveals the true target.
        const target = (e.composedPath && e.composedPath()[0]) || e.target;
        // Find the nearest scrollable ancestor of the event target.
        let sc = target instanceof Element ? target.closest('.sn-body, .sn-search-results, .sn-sheet-body') : null;
        if (!sc || !this.shadow.contains(sc)) {
          sc = this._view === 'search' ? this.searchEl.querySelector('.sn-search-results') : this.bodyEl;
        }
        if (!sc) return;
        const canUp = sc.scrollTop > 0;
        const canDown = sc.scrollTop + sc.clientHeight < sc.scrollHeight - 1;
        const goingUp = e.deltaY < 0;
        // Always swallow: at edges we intentionally do nothing so the
        // YouTube page never scrolls while the pointer is over SnapNotes.
        e.preventDefault();
        e.stopPropagation();
        if ((goingUp && canUp) || (!goingUp && canDown)) {
          sc.scrollTop += e.deltaY;
        }
      }, { passive: false, capture: true });

      this._bindKeyboardIsolation();
    }

    /* --------------------------------------- keyboard ownership ---------
     * SnapNotes lives in a shadow root. keydown is composed, so editing
     * keystrokes bubble out through the host (a plain <div>) to YouTube's
     * document-level hotkey listener — whose editable-target check sees
     * the retargeted host, not the real editor, and fires F/K/M/J/L.
     *
     * The host is the boundary between SnapNotes and the page, so we stop
     * SnapNotes-owned keyboard events there (bubble phase — after every
     * internal editor/control handler has already run). Isolation uses
     * stopPropagation() ONLY; preventDefault() is reserved for keys we
     * actually handle ourselves, so native typing/caret/control behavior
     * is never disturbed. Focus outside SnapNotes: nothing is stopped and
     * YouTube shortcuts behave normally.
     */

    static NON_TEXT_INPUT = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'color', 'file', 'image', 'reset']);

    /** Keys that act in BOTH worlds when a SnapNotes control is focused
     *  (Space/Enter activate the focused control AND would toggle YouTube
     *  playback; arrows drive sliders AND would seek). */
    static DOUBLE_ACTION_KEYS = new Set([' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

    /**
     * Classify a keyboard event by its composed path (shadow-safe; never
     * rely on document.activeElement alone).
     * Returns null when the event did not originate inside SnapNotes.
     */
    _eventContext(e) {
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (!path.length || !path.includes(this.host)) return null;
      for (const node of path) {
        if (node === this.host) break;
        if (!(node instanceof Element)) continue;
        const ce = node.getAttribute?.('contenteditable');
        if (node.isContentEditable || ce === 'true' || ce === '' || ce === 'plaintext-only') {
          return { kind: 'editable', target: path[0] };
        }
        const tag = node.tagName;
        if (tag === 'TEXTAREA' || tag === 'SELECT') return { kind: 'editable', target: path[0] };
        if (tag === 'INPUT' && !Panel.NON_TEXT_INPUT.has(node.type)) return { kind: 'editable', target: path[0] };
      }
      for (const node of path) {
        if (node === this.host) break;
        if (node instanceof Element &&
            node.matches('button, a[href], input, select, textarea, summary, [role="button"], [role="switch"], [role="menuitem"], [tabindex]:not([tabindex="-1"])')) {
          return { kind: 'interactive', target: path[0] };
        }
      }
      return { kind: 'panel', target: path[0] };
    }

    _bindKeyboardIsolation() {
      this.host.addEventListener('keydown', (e) => {
        if (!this.isOpen) return;
        const ctx = this._eventContext(e);
        if (!ctx) return;
        if (ctx.kind === 'editable') {
          // Typing/search/settings text fields: invisible to YouTube,
          // untouched for the browser. (Editor-internal key policy runs
          // deeper in the tree, before this boundary.)
          e.stopPropagation();
          return;
        }
        if (ctx.kind === 'interactive' && Panel.DOUBLE_ACTION_KEYS.has(e.key)) {
          // Let the focused button/switch/link/slider act natively;
          // keep YouTube from also reacting to the same key.
          e.stopPropagation();
          return;
        }
        // Non-editable panel surface: keyboard scrolling.
        if (this.handleKeyScroll(e)) { e.preventDefault(); e.stopPropagation(); }
      });

      // YouTube may act on keypress/keyup for some keys (e.g. Space
      // play/pause, button activation on keyup) — isolate those too.
      const quiet = (e) => {
        if (!this.isOpen) return;
        const ctx = this._eventContext(e);
        if (!ctx) return;
        if (ctx.kind === 'editable') e.stopPropagation();
        else if (ctx.kind === 'interactive' && Panel.DOUBLE_ACTION_KEYS.has(e.key)) e.stopPropagation();
      };
      this.host.addEventListener('keypress', quiet);
      this.host.addEventListener('keyup', quiet);
    }

    /**
     * Keyboard scrolling for the panel's scroll containers. Returns true
     * when the key was a scroll key (and the panel scrolled). Called by
     * the host boundary (focus on non-editable panel surface) and by the
     * main.js router (pointer inside panel, focus outside SnapNotes).
     */
    handleKeyScroll(e) {
      const sc = this._view === 'search'
        ? this.searchEl.querySelector('.sn-search-results')
        : this.bodyEl;
      if (!sc) return false;
      const page = sc.clientHeight * 0.9;
      switch (e.key) {
        case 'PageDown': sc.scrollBy({ top: page, behavior: 'smooth' }); return true;
        case 'PageUp': sc.scrollBy({ top: -page, behavior: 'smooth' }); return true;
        case ' ': sc.scrollBy({ top: e.shiftKey ? -page : page, behavior: 'smooth' }); return true;
        case 'Home': sc.scrollTo({ top: 0, behavior: 'smooth' }); return true;
        case 'End': sc.scrollTo({ top: sc.scrollHeight, behavior: 'smooth' }); return true;
        case 'ArrowDown': sc.scrollBy({ top: 48 }); return true;
        case 'ArrowUp': sc.scrollBy({ top: -48 }); return true;
        default: return false;
      }
    }

    /* --------------------------------------------------------- state ---- */

    async setVideo(info) {
      await this._saveNow(); // flush pending autosave of the previous video
      this._forVideo = info?.videoId ?? null;
      this._releaseUrls();
      this._snapshots = [];
      this._syncAutoUI(SN.autoTake.enabled);

      const titleEl = this.headerEl.querySelector('[data-sn="title"]');
      const chanEl = this.headerEl.querySelector('[data-sn="channel"]');
      if (!info) {
        titleEl.textContent = 'SnapNotes';
        chanEl.textContent = 'Open a YouTube video to take notes';
        SN.editor.setHTML('');
        this.refreshTimeline(null);
        return;
      }
      titleEl.textContent = info.title;
      chanEl.textContent = info.channel || 'YouTube';

      const nb = await db.getNotebook(info.videoId);
      // Guard against SPA navigation while the read was in flight.
      if (this._forVideo !== info.videoId) return;
      SN.editor.setHTML(nb ? db.docToHtml(nb.doc) : '');
      this.setSaveStatus('saved');
      await this.refreshTimeline(info.videoId);
      this._restoreCollapsed();
    }

    _restoreCollapsed() {
      let collapsed = false;
      try { collapsed = localStorage.getItem(C.FRAMES_COLLAPSED_KEY) === '1'; } catch {}
      const cards = this.timelineEl.querySelector('[data-sn="cards"]');
      const btn = this.timelineEl.querySelector('[data-sn-act="collapse"]');
      cards.classList.toggle('collapsed', collapsed);
      btn.classList.toggle('collapsed', collapsed);
      btn.setAttribute('aria-expanded', String(!collapsed));
    }

    setSaveStatus(st) {
      const dot = this.headerEl.querySelector('[data-sn="save-dot"]');
      const label = this.headerEl.querySelector('[data-sn="save-label"]');
      dot.classList.toggle('saving', st === 'saving');
      dot.classList.toggle('error', st === 'error');
      label.textContent = st === 'saving' ? 'Saving…' : st === 'error' ? 'Save failed' : 'Saved';
    }

    async _autosave() {
      const video = SN.state.video;
      if (!video) return;
      this.setSaveStatus('saving');
      try {
        await db.saveNotebook(video, SN.editor.getHTML());
        this.setSaveStatus('saved');
      } catch (e) {
        log.error('Auto-save failed', e);
        this.setSaveStatus('error');
        this.toast({ kind: 'error', text: 'Saving failed — your notes are kept in this tab.' });
      }
    }

    _saveNow() {
      if (!SN.state.video) return Promise.resolve();
      this._autosaveDebounced.cancel();
      return this._autosave();
    }

    /* ------------------------------------------------------- timeline --- */

    _bindTimelineObserver() {
      this._io = new IntersectionObserver((entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          const img = en.target;
          this._io.unobserve(img);
          const id = img.getAttribute('data-frame-img');
          this._frameUrl(id).then((url) => { if (url && img.isConnected) img.src = url; });
        }
      }, { root: this.bodyEl, rootMargin: '160px' });
    }

    async _frameUrl(id) {
      if (this._objectUrls.has(id)) return this._objectUrls.get(id);
      const rec = await db.getSnapshot(id);
      if (!rec?.blob) return null;
      const url = URL.createObjectURL(rec.blob);
      this._objectUrls.set(id, url);
      return url;
    }

    _releaseUrls() {
      this._objectUrls.forEach((u) => URL.revokeObjectURL(u));
      this._objectUrls.clear();
    }

    async refreshTimeline(videoId = SN.state.video?.videoId ?? null) {
      const cards = this.timelineEl.querySelector('[data-sn="cards"]');
      const countEl = this.timelineEl.querySelector('[data-sn="tl-count"]');
      if (!videoId) {
        cards.innerHTML = '';
        countEl.textContent = '0';
        this.emptyEl.hidden = true;
        this.timelineEl.hidden = true;
        return;
      }
      const snaps = await db.listSnapshots(videoId);
      if (this._forVideo && this._forVideo !== videoId) return; // navigated away
      this._snapshots = snaps;
      countEl.textContent = String(snaps.length);
      this.setAutoCount();

      cards.innerHTML = '';
      const hasNotes = SN.editor.getPlainText().length > 0;
      this.emptyEl.hidden = snaps.length > 0 || hasNotes;
      this.timelineEl.hidden = snaps.length === 0;

      for (const rec of snaps) {
        cards.appendChild(this._card(rec));
      }
      // Re-arm lazy loading.
      cards.querySelectorAll('img[data-frame-img]').forEach((img) => this._io.observe(img));
    }

    _card(rec) {
      const card = h(`
        <article class="sn-card" data-id="${util.escapeHtml(rec.id)}">
          <button class="sn-card-thumb" data-card-act="preview" aria-label="Preview frame at ${util.escapeHtml(rec.label)}">
            <img data-frame-img="${util.escapeHtml(rec.id)}" alt="Frame at ${util.escapeHtml(rec.label)}" loading="lazy">
          </button>
          ${rec.origin === 'auto' ? '<span class="sn-card-origin">Auto</span>' : ''}
          <button class="sn-card-del" data-card-act="delete" aria-label="Delete this frame">${icon('trash', 12)}</button>
          <div class="sn-card-body">
            <button class="sn-card-ts" data-card-act="seek" aria-label="Seek video to ${util.escapeHtml(rec.label)}">▶ ${util.escapeHtml(rec.label)}</button>
            <textarea class="sn-card-note" rows="1" placeholder="Add a note…" aria-label="Note for frame at ${util.escapeHtml(rec.label)}">${util.escapeHtml(rec.note || '')}</textarea>
          </div>
        </article>`);

      card.addEventListener('click', (e) => {
        const act = e.target.closest('[data-card-act]')?.dataset.cardAct;
        if (act === 'preview') this.openLightbox(rec.id);
        else if (act === 'seek') yt.seek(rec.timeSec);
        else if (act === 'delete') this._deleteFrame(rec.id, card);
      });

      const note = card.querySelector('.sn-card-note');
      note.addEventListener('input', util.debounce(() => {
        db.updateSnapshotNote(rec.id, note.value).catch((e) => log.error('note save failed', e));
      }, 500));

      return card;
    }

    async _deleteFrame(id, card) {
      card.style.transition = 'opacity 180ms ease, transform 180ms ease';
      card.style.opacity = '0';
      card.style.transform = 'scale(0.94)';
      setTimeout(async () => {
        await db.deleteSnapshot(id).catch((e) => log.error('delete failed', e));
        const url = this._objectUrls.get(id);
        if (url) { URL.revokeObjectURL(url); this._objectUrls.delete(id); }
        // Remove any editor figure referencing this frame.
        SN.editor.root.querySelectorAll(`figure.sn-frame[data-frame-id="${CSS.escape(id)}"]`).forEach((f) => f.remove());
        SN.editor._onChange();
        this.refreshTimeline();
      }, 170);
    }

    setAutoCount() {
      const n = this._snapshots.filter((s) => s.origin === 'auto').length;
      this.autoEl.querySelector('[data-sn="auto-count"]').textContent = String(n);
    }

    _syncAutoUI(enabled) {
      const bar = this.autoEl;
      bar.classList.toggle('visible', enabled);
      bar.querySelector('[data-sn="auto-interval"]').textContent = String(settings.get().autoIntervalSec);
      const toggleBtn = this.toolbarEl.querySelector('[data-sn-act="auto"]');
      toggleBtn.setAttribute('aria-pressed', String(enabled));
      toggleBtn.classList.toggle('sn-toggle-on', enabled);
      SN.cta?.setAutoIndicator(enabled);
      if (enabled) this._syncAutoPlaying();
    }

    _syncAutoPlaying() {
      const v = yt.videoEl();
      const playing = v && !v.paused && !v.ended;
      this.autoEl.classList.toggle('paused', !playing);
      this.autoEl.querySelector('[data-sn="auto-state"]').textContent = playing ? '' : '· waiting for playback';
    }

    _toggleAutoMenu(anchor) {
      if (SN.autoTake.enabled) {
        // Single click while running = pause (matches the status-bar button).
        SN.autoTake.stop();
        return;
      }
      const s = settings.get();
      const items = C.AUTO_INTERVALS.map((sec) => `
        <button class="sn-menuitem" role="menuitemradio" aria-checked="${sec === s.autoIntervalSec}" data-interval="${sec}">
          ${icon('auto', 15)}
          <span>Every ${sec} sec</span>
          ${sec === s.autoIntervalSec ? icon('check', 14).replace('<svg', '<svg class="check"') : ''}
        </button>`).join('');
      this.openPopover(anchor, `
        <p class="sn-pop-title">Auto Take interval</p>
        <div role="menu">${items}</div>
        <div class="sn-pop-row">
          <button class="sn-btn primary" data-start-auto style="width:100%;justify-content:center">${icon('play', 13)}Start Auto Take</button>
        </div>`, (pop) => {
        pop.addEventListener('click', (e) => {
          const it = e.target.closest('[data-interval]');
          if (it) {
            settings.update({ autoIntervalSec: Number(it.dataset.interval) });
            pop.querySelectorAll('[data-interval]').forEach((b) => {
              const on = b === it;
              b.setAttribute('aria-checked', String(on));
              b.querySelector('.check')?.remove();
              if (on) b.insertAdjacentHTML('beforeend', icon('check', 14).replace('<svg', '<svg class="check"'));
            });
            return;
          }
          if (e.target.closest('[data-start-auto]')) {
            this.closePopover();
            SN.autoTake.start();
          }
        });
      });
    }

    /* -------------------------------------------------------- toasts ---- */

    toast({ kind = 'info', text, ts }) {
      const icons = { success: 'check', error: 'alert', info: 'spark' };
      const el = h(`<div class="sn-toast ${kind}" role="status">${icon(icons[kind] || 'spark', 14)}<span>${util.escapeHtml(text)}</span>${ts ? `<span class="ts">${util.escapeHtml(ts)}</span>` : ''}</div>`);
      this.toastsEl.appendChild(el);
      while (this.toastsEl.children.length > 3) this.toastsEl.firstChild.remove();
      setTimeout(() => {
        el.classList.add('leaving');
        setTimeout(() => el.remove(), 220);
      }, 2600);
    }

    /* ------------------------------------------------------ lightbox ---- */

    async openLightbox(id) {
      this.closeLightbox();
      const rec = await db.getSnapshot(id);
      if (!rec?.blob) { this.toast({ kind: 'error', text: 'Screenshot missing from storage' }); return; }
      const url = await this._frameUrl(id);
      const lb = h(`
        <div class="sn-lightbox" role="dialog" aria-modal="true" aria-label="Frame preview at ${util.escapeHtml(rec.label)}">
          <img src="${url}" alt="Frame at ${util.escapeHtml(rec.label)}">
          <button class="sn-lightbox-close" aria-label="Close preview">${icon('close', 15)}</button>
          <div class="sn-lightbox-bar">
            <button data-lb="seek">${icon('play', 13)}Seek to ${util.escapeHtml(rec.label)}</button>
          </div>
        </div>`);
      lb.addEventListener('click', (e) => {
        if (e.target === lb || e.target.closest('.sn-lightbox-close')) this.closeLightbox();
        else if (e.target.closest('[data-lb="seek"]')) { yt.seek(rec.timeSec); this.closeLightbox(); }
      });
      // Lightbox lives at document level so it can cover the whole window.
      this.shadow.appendChild(lb);
      this._lightbox = lb;
      lb.querySelector('.sn-lightbox-close').focus();
    }

    closeLightbox() {
      if (!this._lightbox) return;
      this._lightbox.remove();
      this._lightbox = null;
    }

    /* ------------------------------------------------------ popovers ---- */

    openPopover(anchor, html, wire) {
      this.closePopover();
      const pop = h(`<div class="sn-pop" role="menu">${html}</div>`);
      const ar = anchor.getBoundingClientRect();
      const pr = this.panelEl.getBoundingClientRect();
      pop.style.top = `${ar.bottom - pr.top + 6}px`;
      pop.style.right = `${Math.max(8, pr.right - ar.right)}px`;
      this.panelEl.appendChild(pop);
      this._popover = pop;
      wire?.(pop);
      const onDown = (e) => {
        if (!pop.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) this.closePopover();
      };
      this.shadow.addEventListener('pointerdown', onDown, { capture: true });
      pop._cleanup = () => this.shadow.removeEventListener('pointerdown', onDown, { capture: true });
      pop.querySelector('button, input')?.focus();
    }

    closePopover() {
      if (!this._popover) return;
      this._popover._cleanup?.();
      this._popover.remove();
      this._popover = null;
    }

    _promptPopover(kind) {
      const isLink = kind === 'link';
      const anchor = this.fmtbarEl.querySelector(`[data-fmt="${kind}"]`);
      this.openPopover(anchor, `
        <p class="sn-pop-title">${isLink ? 'Insert link' : 'Insert image'}</p>
        <input type="url" placeholder="${isLink ? 'https://…' : 'Image URL (https://…)'}" aria-label="${isLink ? 'Link URL' : 'Image URL'}">
        <div class="sn-pop-row">
          <button class="sn-btn secondary" data-cancel>Cancel</button>
          <button class="sn-btn primary" data-ok>${isLink ? 'Add link' : 'Add image'}</button>
        </div>`, (pop) => {
        const input = pop.querySelector('input');
        const submit = () => {
          const ok = isLink ? SN.editor.insertLink(input.value.trim()) : SN.editor.insertImage(input.value.trim());
          if (ok) this.closePopover();
          else { input.style.borderColor = 'var(--sn-danger)'; input.focus(); }
        };
        pop.addEventListener('click', (e) => {
          if (e.target.closest('[data-ok]')) submit();
          if (e.target.closest('[data-cancel]')) this.closePopover();
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); submit(); }
        });
        input.focus();
      });
    }

    /* -------------------------------------------------------- sheets ---- */

    _openSheet(title, bodyHtml, wire) {
      this.closeSheet();
      const scrim = h(`
        <div class="sn-scrim">
          <div class="sn-sheet" role="dialog" aria-modal="true" aria-label="${util.escapeHtml(title)}">
            <div class="sn-sheet-head">
              <h2>${util.escapeHtml(title)}</h2>
              <button class="sn-iconbtn" data-sheet-close aria-label="Close">${icon('close', 15)}</button>
            </div>
            <div class="sn-sheet-body">${bodyHtml}</div>
          </div>
        </div>`);
      scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) this.closeSheet(); });
      scrim.querySelector('[data-sheet-close]').addEventListener('click', () => this.closeSheet());
      this.panelEl.appendChild(scrim);
      this._sheet = scrim;
      wire?.(scrim.querySelector('.sn-sheet-body'), scrim);
      scrim.querySelector('.sn-sheet').querySelector('button, input, select')?.focus();
      return scrim;
    }

    closeSheet() {
      if (!this._sheet) return;
      this._sheet.remove();
      this._sheet = null;
    }

    /* -------------------------------------------------- settings sheet -- */

    openSettingsSheet() {
      const s = settings.get();
      const seg = (name, options, current) => `
        <div class="sn-seg" role="group" data-setting="${name}">
          ${options.map(([v, l]) => `<button type="button" data-val="${v}" aria-pressed="${v === current}">${l}</button>`).join('')}
        </div>`;
      this._openSheet('Settings', `
        <div class="sn-field" data-auth-section style="padding-bottom:12px;border-bottom:1px solid var(--sn-border,rgba(128,128,128,0.18))">
          <div class="sn-field-label">SnapNotes Account <span class="sn-field-hint">Notes &amp; screenshots stay 100% local</span></div>
          <div data-auth-body style="margin-top:6px;font-size:12.5px;opacity:0.85">Checking account status…</div>
        </div>
        <div class="sn-field">
          <div class="sn-field-label">Appearance <span class="sn-field-hint">Follow YouTube or override</span></div>
          ${seg('theme', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], s.theme)}
        </div>
        <div class="sn-field">
          <div class="sn-field-label">Screenshot quality <span class="sn-field-hint" data-q-label>JPEG ${Math.round(s.screenshotQuality * 100)}%</span></div>
          <input class="sn-range" type="range" min="0.5" max="0.95" step="0.05" value="${s.screenshotQuality}" data-setting="screenshotQuality" aria-label="Screenshot quality">
        </div>
        <div class="sn-field">
          <div class="sn-field-label">Screenshot max width <span class="sn-field-hint">Larger = sharper, more storage</span></div>
          <select class="sn-select" data-setting="screenshotMaxWidth" aria-label="Screenshot max width">
            ${C.MAX_WIDTHS.map((w) => `<option value="${w}"${w === s.screenshotMaxWidth ? ' selected' : ''}>${w}px</option>`).join('')}
          </select>
        </div>
        <div class="sn-field">
          <div class="sn-field-label">Auto Take interval</div>
          <select class="sn-select" data-setting="autoIntervalSec" aria-label="Auto Take interval">
            ${C.AUTO_INTERVALS.map((i) => `<option value="${i}"${i === s.autoIntervalSec ? ' selected' : ''}>Every ${i} seconds</option>`).join('')}
          </select>
        </div>
        <div class="sn-field">
          <div class="sn-field-label">Default export format <span class="sn-field-hint">Shown first in Export</span></div>
          <select class="sn-select" data-setting="defaultExportFormat" aria-label="Default export format">
            ${C.EXPORT_FORMATS.map((f) => `<option value="${f}"${f === s.defaultExportFormat ? ' selected' : ''}>${exporter.FORMAT_LABELS[f]}</option>`).join('')}
          </select>
        </div>
        <div class="sn-field sn-switch-row">
          <span>Capture flash <span class="sn-field-hint" style="display:block">Brief white flash on the player when snapping</span></span>
          <button class="sn-switch" role="switch" aria-checked="${s.captureFlash}" data-setting="captureFlash" aria-label="Capture flash"></button>
        </div>
        <div class="sn-danger-zone">
          <button class="sn-danger-btn" data-danger>Delete all notes &amp; screenshots</button>
        </div>`, (body) => {
        const authBody = body.querySelector('[data-auth-body]');
        const renderAuthState = (st) => {
          if (!authBody || !authBody.isConnected) return;
          if (st?.authenticated) {
            authBody.innerHTML = `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <div>
                  <div style="font-weight:600">${util.escapeHtml(st.email || 'Signed in')}</div>
                  <div class="sn-field-hint">${st.verified ? 'Verified account · Local-first storage' : 'Connected'}</div>
                </div>
                <button type="button" class="sn-btn secondary" data-auth-act="logout">Log out</button>
              </div>`;
          } else {
            authBody.innerHTML = `
              <div style="display:flex;flex-direction:column;gap:8px">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                  <span class="sn-field-hint">Sign in to activate your free account.</span>
                  <button type="button" class="sn-btn primary" data-auth-act="signin">Sign in</button>
                </div>
                <div data-auth-code-row hidden style="display:flex;gap:6px;margin-top:4px">
                  <input type="text" data-auth-code-input placeholder="Paste 1-time code…" aria-label="One-time pairing code" style="flex:1;min-width:0;padding:5px 8px;border-radius:6px;border:1px solid var(--sn-border,rgba(128,128,128,0.25));background:transparent;color:inherit;font-size:12px">
                  <button type="button" class="sn-btn primary" data-auth-act="submit-code">Connect</button>
                </div>
              </div>`;
          }
        };

        if (SN.auth) {
          renderAuthState(SN.auth.getCachedStatus());
          SN.auth.getStatus().then(renderAuthState).catch(() => {});
        } else if (authBody) {
          authBody.textContent = 'Account sign-in unavailable.';
        }

        body.addEventListener('click', (e) => {
          const authAct = e.target.closest('[data-auth-act]')?.dataset.authAct;
          if (authAct === 'signin' && SN.auth) {
            const btn = e.target.closest('[data-auth-act]');
            btn.disabled = true;
            btn.textContent = 'Opening…';
            SN.auth.signIn().then((res) => {
              if (res?.ok && res.status?.authenticated) {
                renderAuthState(res.status);
                this.toast({ kind: 'success', text: 'SnapNotes account connected' });
              } else if (res?.pendingTab) {
                btn.disabled = false;
                btn.textContent = 'Sign in';
                const row = body.querySelector('[data-auth-code-row]');
                if (row) row.hidden = false;
                this.toast({ kind: 'info', text: 'Finish sign-in in the opened tab' });
              } else {
                btn.disabled = false;
                btn.textContent = 'Sign in';
                if (!res?.cancelled) {
                  this.toast({ kind: 'error', text: res?.error || 'Sign-in could not be completed' });
                }
              }
            });
            return;
          }
          if (authAct === 'submit-code' && SN.auth) {
            const input = body.querySelector('[data-auth-code-input]');
            const code = input?.value?.trim();
            if (!code) return;
            const btn = e.target.closest('[data-auth-act]');
            btn.disabled = true;
            btn.textContent = 'Connecting…';
            SN.auth.completeWithCode(code).then((res) => {
              if (res?.ok && res.status?.authenticated) {
                renderAuthState(res.status);
                this.toast({ kind: 'success', text: 'SnapNotes account connected' });
              } else {
                btn.disabled = false;
                btn.textContent = 'Connect';
                this.toast({ kind: 'error', text: res?.error || 'Invalid or expired code' });
              }
            });
            return;
          }
          if (authAct === 'logout' && SN.auth) {
            const btn = e.target.closest('[data-auth-act]');
            btn.disabled = true;
            btn.textContent = 'Logging out…';
            SN.auth.logout().then((res) => {
              renderAuthState(res?.status);
              this.toast({ kind: 'info', text: 'Signed out — local notes remain intact' });
            });
            return;
          }
          const segBtn = e.target.closest('.sn-seg button');
          if (segBtn) {
            const group = segBtn.closest('.sn-seg');
            group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === segBtn)));
            settings.update({ [group.dataset.setting]: segBtn.dataset.val });
            return;
          }
          const sw = e.target.closest('.sn-switch');
          if (sw) {
            const next = sw.getAttribute('aria-checked') !== 'true';
            sw.setAttribute('aria-checked', String(next));
            settings.update({ [sw.dataset.setting]: next });
            return;
          }
          const danger = e.target.closest('[data-danger]');
          if (danger) {
            if (danger.classList.contains('armed')) {
              danger.disabled = true;
              danger.textContent = 'Deleting…';
              db.clearAll()
                .then(() => { this.toast({ kind: 'success', text: 'All SnapNotes data deleted' }); this.closeSheet(); this.setVideo(SN.state.video); })
                .catch((err) => { log.error('clearAll failed', err); this.toast({ kind: 'error', text: 'Delete failed — please try again.' }); danger.disabled = false; danger.textContent = 'Delete all notes & screenshots'; danger.classList.remove('armed'); });
            } else {
              danger.classList.add('armed');
              danger.textContent = 'Click again to delete everything';
              setTimeout(() => { if (danger.isConnected) { danger.classList.remove('armed'); danger.textContent = 'Delete all notes & screenshots'; } }, 4000);
            }
          }
        });
        body.addEventListener('input', (e) => {
          const el = e.target;
          if (el.matches('[data-setting="screenshotQuality"]')) {
            settings.update({ screenshotQuality: Number(el.value) });
            body.querySelector('[data-q-label]').textContent = `JPEG ${Math.round(Number(el.value) * 100)}%`;
          }
        });
        body.addEventListener('change', (e) => {
          const el = e.target;
          if (!el.matches('select[data-setting]')) return;
          const key = el.dataset.setting;
          if (key === 'defaultExportFormat') settings.update({ [key]: el.value });
          else settings.update({ [key]: Number(el.value) });
        });
      });
    }

    /* ---------------------------------------------------- export sheet -- */

    openExportSheet() {
      const video = SN.state.video;
      if (!video) { this.toast({ kind: 'error', text: 'No video on this page yet.' }); return; }
      const preferred = settings.get().defaultExportFormat;
      const formats = [...C.EXPORT_FORMATS].sort((a, b) => Number(b === preferred) - Number(a === preferred));
      this._openSheet('Export notes', `
        <p class="sn-pop-title" style="padding-left:2px">Format</p>
        <div class="sn-export-formats">
          ${formats.map((f) => `
            <button class="sn-menuitem" data-format="${f}">
              ${icon(f === 'pdf' ? 'export' : f === 'markdown' ? 'code' : f === 'html' ? 'image' : 'settings', 15)}
              <span>${exporter.FORMAT_LABELS[f]}<span class="hint">${exporter.FORMAT_HINTS[f]}</span></span>
            </button>`).join('')}
        </div>
        <div data-pdf-opts style="margin-top:14px">
          <p class="sn-pop-title" style="padding-left:2px">PDF options</p>
          <div class="sn-opt"><span>Include screenshots</span><button class="sn-switch" role="switch" aria-checked="true" data-opt="includeScreenshots" aria-label="Include screenshots"></button></div>
          <div class="sn-opt"><span>Include timestamps</span><button class="sn-switch" role="switch" aria-checked="true" data-opt="includeTimestamps" aria-label="Include timestamps"></button></div>
          <div class="sn-opt"><span>Include notes</span><button class="sn-switch" role="switch" aria-checked="true" data-opt="includeNotes" aria-label="Include notes"></button></div>
          <div class="sn-field" style="margin-top:12px">
            <div class="sn-field-label">Image quality <span class="sn-field-hint" data-pdfq-label>80%</span></div>
            <input class="sn-range" type="range" min="0.3" max="0.95" step="0.05" value="0.8" data-opt-range="imageQuality" aria-label="PDF image quality">
          </div>
        </div>`, (body, scrim) => {
        const opts = { includeScreenshots: true, includeTimestamps: true, includeNotes: true, imageQuality: 0.8 };
        let busy = false;
        body.addEventListener('click', async (e) => {
          const sw = e.target.closest('.sn-switch');
          if (sw) {
            const next = sw.getAttribute('aria-checked') !== 'true';
            sw.setAttribute('aria-checked', String(next));
            opts[sw.dataset.opt] = next;
            return;
          }
          const btn = e.target.closest('[data-format]');
          if (!btn || busy) return;
          busy = true;
          const original = btn.innerHTML;
          btn.innerHTML = `<span class="sn-spinner" aria-hidden="true"></span><span>Preparing ${exporter.FORMAT_LABELS[btn.dataset.format]}…</span>`;
          body.querySelectorAll('[data-format]').forEach((b) => { b.disabled = true; });
          try {
            await exporter.export(video.videoId, btn.dataset.format, opts);
            this.toast({ kind: 'success', text: `${exporter.FORMAT_LABELS[btn.dataset.format]} export ready` });
            this.closeSheet();
          } catch (err) {
            log.error('Export failed', err);
            this.toast({ kind: 'error', text: err instanceof exporter.ExportError ? err.message : 'Export failed — please try again.' });
            btn.innerHTML = original;
            body.querySelectorAll('[data-format]').forEach((b) => { b.disabled = false; });
          } finally {
            busy = false;
          }
        });
        body.addEventListener('input', (e) => {
          if (e.target.matches('[data-opt-range="imageQuality"]')) {
            opts.imageQuality = Number(e.target.value);
            body.querySelector('[data-pdfq-label]').textContent = `${Math.round(opts.imageQuality * 100)}%`;
          }
        });
      });
    }

    /* -------------------------------------------------------- search ---- */

    showSearch() {
      if (this._view === 'search') { this.showNotes(); return; }
      this._view = 'search';
      this.bodyEl.hidden = true;
      this.searchEl.hidden = false;
      const input = this.searchEl.querySelector('[data-sn="search-input"]');
      input.value = '';
      this._renderSearchResults([], true);
      input.focus();
      if (!this._searchBound) {
        this._searchBound = true;
        const run = util.debounce((q) => this._runSearch(q), 160);
        input.addEventListener('input', () => run(input.value));
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') { e.stopPropagation(); this.showNotes(); }
        });
        this.searchEl.querySelector('.sn-search-results').addEventListener('click', (e) => {
          const btn = e.target.closest('[data-video-target]');
          if (!btn) return;
          const id = btn.dataset.videoTarget;
          if (id === SN.state.video?.videoId) { this.showNotes(); return; }
          try { sessionStorage.setItem(C.OPEN_ON_LOAD_KEY, '1'); } catch {}
          window.location.assign(yt.watchUrl(id));
        });
      }
      // A second click on the toolbar Search button toggles back — handled in _action via showSearch.
    }

    showNotes() {
      this._view = 'notes';
      this.searchEl.hidden = true;
      this.bodyEl.hidden = false;
    }

    async _runSearch(q) {
      const query = q.trim().toLowerCase();
      if (!query) { this._renderSearchResults([], true); return; }
      const resultsEl = this.searchEl.querySelector('[data-sn="search-results"]');
      resultsEl.innerHTML = `<div class="sn-empty" style="padding:26px"><span class="sn-spinner"></span></div>`;
      try {
        const notebooks = await db.listNotebooks();
        const out = [];
        for (const nb of notebooks) {
          const title = nb.title || 'YouTube video';
          const text = (nb.plainText || '').toLowerCase();
          const titleMatch = title.toLowerCase().includes(query);
          const idx = text.indexOf(query);
          if (!titleMatch && idx === -1) continue;
          const snippet = idx >= 0
            ? (nb.plainText || '').slice(Math.max(0, idx - 60), idx + query.length + 90)
            : (nb.plainText || '').slice(0, 140);
          out.push({ nb, titleMatch, snippet, idx });
        }
        out.sort((a, b) => Number(b.titleMatch) - Number(a.titleMatch) || b.nb.updatedAt - a.nb.updatedAt);
        this._renderSearchResults(out.slice(0, 30), false, query);
      } catch (e) {
        log.error('Search failed', e);
        this.toast({ kind: 'error', text: 'Search failed — please try again.' });
        this._renderSearchResults([], true);
      }
    }

    _renderSearchResults(results, idle, query = '') {
      const el = this.searchEl.querySelector('[data-sn="search-results"]');
      if (idle) {
        el.innerHTML = `<div class="sn-empty" style="padding:34px 24px">
          <div class="sn-empty-glyph">${icon('search', 24)}</div>
          <h3>Search your notes</h3>
          <p>Find notes and captured frames across every video you have studied.</p>
        </div>`;
        return;
      }
      if (!results.length) {
        el.innerHTML = `<div class="sn-empty" style="padding:34px 24px">
          <h3>No matches</h3>
          <p>Nothing in your notebooks matches “${util.escapeHtml(query)}”.</p>
        </div>`;
        return;
      }
      const mark = (text) => {
        const esc = util.escapeHtml(text);
        if (!query) return esc;
        const q = util.escapeHtml(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return esc.replace(new RegExp(`(${q})`, 'ig'), '<mark>$1</mark>');
      };
      el.innerHTML = results.map(({ nb, snippet }) => `
        <button class="sn-result" data-video-target="${util.escapeHtml(nb.videoId)}">
          <div class="sn-result-title">${mark(nb.title || 'YouTube video')}</div>
          <div class="sn-result-meta">
            ${nb.channel ? `<span>${util.escapeHtml(nb.channel)}</span>` : ''}
            <span>${nb.snapshotCount || 0} frames</span>
            <span>${util.fmtDate(nb.updatedAt || Date.now())}</span>
          </div>
          ${snippet ? `<div class="sn-result-snippet">${mark(snippet)}…</div>` : ''}
        </button>`).join('');
    }

    /* --------------------------------------------------- global bits ---- */

    _bindGlobal() {
      // Keep the dark/light appearance in sync with YouTube's own theme.
      this._themeObserver = new MutationObserver(util.debounce(() => this.applyTheme(), 150));
      this._themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['dark'] });
      // Auto-take status line follows playback state.
      setInterval(() => { if (SN.autoTake?.enabled) this._syncAutoPlaying(); }, 1000);
    }

    destroy() {
      this._themeObserver?.disconnect();
      this._io?.disconnect();
      this._releaseUrls();
    }
  }

  SN.Panel = Panel;
})();
