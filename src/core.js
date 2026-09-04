/* SnapNotes — core.js
 * Shared namespace, constants, logging and small utilities.
 * Loaded first; every other module hangs off window.SnapNotes.
 */
(function () {
  'use strict';

  const SN = (window.SnapNotes = window.SnapNotes || {});

  /* ---------------------------------------------------------- constants */

  SN.C = {
    SETTINGS_KEY: 'snapnotes:settings',          // chrome.storage (unchanged schema)
    OPEN_ON_LOAD_KEY: 'snapnotes:open-on-load',  // sessionStorage (unchanged)
    FRAMES_COLLAPSED_KEY: 'snapnotes:frames-collapsed', // localStorage (unchanged)
    DB_NAME: 'snapnotes',                        // IndexedDB (unchanged)
    HOST_ID: 'snapnotes-host',
    FLASH_ID: 'snapnotes-flash',
    CTA_ID: 'snapnotes-cta',
    OPEN_CLASS: 'snapnotes-open',
    OVERLAY_CLASS: 'snapnotes-overlay',
    RESIZING_CLASS: 'snapnotes-resizing',
    COMMAND_DEBOUNCE_MS: 350,
    PANEL_MIN_W: 360,
    PANEL_MAX_W: 700,
    PANEL_DEFAULT_W: 560,
    OVERLAY_BREAKPOINT: 700, // page too narrow -> overlay instead of dock
    MAX_WIDTHS: [640, 960, 1280, 1920],
    AUTO_INTERVALS: [5, 10, 15, 20, 30, 60],
    EXPORT_FORMATS: ['pdf', 'markdown', 'html', 'json'],
    COMMANDS: ['toggle-panel', 'take-snapshot', 'toggle-auto-capture'],
  };

  SN.DEFAULT_SETTINGS = {
    theme: 'system', // system | light | dark
    screenshotQuality: 0.85,
    screenshotMaxWidth: 1280,
    autoIntervalSec: 5,
    defaultExportFormat: 'pdf',
    captureFlash: true,
    panelWidth: SN.C.PANEL_DEFAULT_W,
  };

  /* ------------------------------------------------------------- logger */

  const TAG = '[SnapNotes]';
  SN.log = {
    debug() {},
    info() {},
    warn(...a) { console.warn(TAG, ...a); },
    error(...a) { console.error(TAG, ...a); },
  };

  /* ------------------------------------------------------------- helpers */

  SN.util = {
    clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); },

    /** 3674 -> "1:01:14", 83 -> "1:23" */
    fmtTime(t) {
      if (!Number.isFinite(t) || t < 0) return '0:00';
      const s = Math.floor(t);
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const ss = s % 60;
      const mm = String(m).padStart(2, '0');
      const sss = String(ss).padStart(2, '0');
      return h > 0 ? `${h}:${mm}:${sss}` : `${m}:${sss}`;
    },

    /** "1:01:14" / "12:05" / "83" -> seconds (null when unparsable) */
    parseTime(str) {
      if (typeof str !== 'string') return null;
      const parts = str.trim().split(':').map((p) => p.trim());
      if (!parts.length || parts.length > 3 || parts.some((p) => !/^\d{1,3}$/.test(p))) return null;
      const nums = parts.map(Number);
      let sec = 0;
      for (const n of nums) sec = sec * 60 + n;
      return Number.isFinite(sec) ? sec : null;
    },

    fmtDate(ts) {
      const d = new Date(ts);
      return d.toLocaleString(undefined, {
        year: 'numeric', month: 'short', day: 'numeric',
        hour: 'numeric', minute: '2-digit',
      });
    },

    fmtDateSlug(ts = Date.now()) {
      const d = new Date(ts);
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${d.getFullYear()}-${m}-${day}`;
    },

    uid() {
      return 'sn-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    },

    debounce(fn, ms) {
      let t = 0;
      const wrapped = (...args) => {
        clearTimeout(t);
        t = setTimeout(() => fn(...args), ms);
      };
      wrapped.cancel = () => clearTimeout(t);
      wrapped.flush = (...args) => { clearTimeout(t); fn(...args); };
      return wrapped;
    },

    escapeHtml(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
      ));
    },

    /** Safe-ish filename component (unchanged behaviour from v1). */
    fileSlug(title, max = 80) {
      const clean = String(title || '')
        .replace(/[\\/:*?"<>|#%&{}$!@+`=~\u0000-\u001f]/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[. ]+|[. ]+$/g, '')
        .trim();
      const base = clean.length ? clean : 'Untitled video';
      return base.length > max ? `${base.slice(0, max).trimEnd()}…` : base;
    },

    blobToDataURL(blob) {
      const attempt = (b) => new Promise((resolve, reject) => {
        try {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result));
          r.onerror = () => reject(r.error || new Error('Failed to read blob'));
          r.readAsDataURL(b);
        } catch (e) { reject(e); }
      });
      // IndexedDB blobs are realm-safe in Chrome; re-wrap defensively for
      // environments where a stored Blob comes back from another realm.
      return attempt(blob).catch(() =>
        attempt(new Blob([blob], { type: blob.type || 'image/jpeg' })));
    },

    runtimeAlive() {
      try { return typeof chrome !== 'undefined' && !!chrome.runtime?.id; }
      catch { return false; }
    },

    sleep(ms) { return new Promise((r) => setTimeout(r, ms)); },
  };

  /* ------------------------------------------------------ shared state */

  SN.state = { video: null, isOpen: false };

  /* ------------------------------------------------- tiny event emitter */

  SN.bus = (() => {
    const map = new Map();
    return {
      on(ev, fn) {
        if (!map.has(ev)) map.set(ev, new Set());
        map.get(ev).add(fn);
        return () => map.get(ev)?.delete(fn);
      },
      emit(ev, payload) {
        map.get(ev)?.forEach((fn) => {
          try { fn(payload); } catch (e) { SN.log.error(`bus handler for "${ev}" failed`, e); }
        });
      },
    };
  })();
})();
