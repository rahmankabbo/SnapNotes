/* SnapNotes — settings.js
 * chrome.storage.sync with local fallback. Schema identical to v1 so
 * existing users keep their settings.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { C, DEFAULT_SETTINGS, util, log } = SN;

  function sanitize(raw) {
    const s = { ...DEFAULT_SETTINGS, ...(raw || {}) };
    const q = Number(s.screenshotQuality);
    const w = Math.round(Number(s.panelWidth));
    return {
      theme: s.theme === 'light' || s.theme === 'dark' ? s.theme : 'system',
      screenshotQuality: Number.isFinite(q) ? util.clamp(q, 0.5, 0.95) : DEFAULT_SETTINGS.screenshotQuality,
      screenshotMaxWidth: C.MAX_WIDTHS.includes(s.screenshotMaxWidth) ? s.screenshotMaxWidth : DEFAULT_SETTINGS.screenshotMaxWidth,
      autoIntervalSec: C.AUTO_INTERVALS.includes(s.autoIntervalSec) ? s.autoIntervalSec : DEFAULT_SETTINGS.autoIntervalSec,
      defaultExportFormat: C.EXPORT_FORMATS.includes(s.defaultExportFormat) ? s.defaultExportFormat : 'pdf',
      captureFlash: s.captureFlash !== false,
      panelWidth: Number.isFinite(w) ? util.clamp(w, C.PANEL_MIN_W, C.PANEL_MAX_W) : DEFAULT_SETTINGS.panelWidth,
    };
  }

  class SettingsStore {
    constructor() {
      this._settings = { ...DEFAULT_SETTINGS };
      this._ready = null;
      this._listeners = new Set();
      this._persist = util.debounce(() => this._write(), 300);
    }

    get() { return this._settings; }

    async load() {
      if (this._ready) return this._ready;
      this._ready = (async () => {
        try {
          const got = await chrome.storage.sync.get(C.SETTINGS_KEY);
          if (got[C.SETTINGS_KEY]) return sanitize(got[C.SETTINGS_KEY]);
        } catch (e) {
          log.warn('storage.sync unavailable, falling back to local', e);
        }
        try {
          const got = await chrome.storage.local.get(C.SETTINGS_KEY);
          if (got[C.SETTINGS_KEY]) return sanitize(got[C.SETTINGS_KEY]);
        } catch (e) {
          log.warn('storage.local unavailable', e);
        }
        return { ...DEFAULT_SETTINGS };
      })();
      this._settings = await this._ready;
      this._listenExternal();
      return this._settings;
    }

    update(patch) {
      this._settings = sanitize({ ...this._settings, ...patch });
      this._persist();
      this._listeners.forEach((fn) => { try { fn(this._settings); } catch {} });
      SN.bus.emit('settings', this._settings);
    }

    onChange(fn) { this._listeners.add(fn); return () => this._listeners.delete(fn); }

    async _write() {
      const payload = { [C.SETTINGS_KEY]: this._settings };
      try { await chrome.storage.sync.set(payload); }
      catch (e) {
        log.warn('storage.sync write failed, using local', e);
        try { await chrome.storage.local.set(payload); }
        catch (e2) { log.error('Failed to persist settings', e2); }
      }
    }

    _listenExternal() {
      try {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area !== 'sync' && area !== 'local') return;
          const change = changes[C.SETTINGS_KEY];
          if (!change?.newValue) return;
          const next = sanitize(change.newValue);
          if (JSON.stringify(next) === JSON.stringify(this._settings)) return;
          this._settings = next;
          this._listeners.forEach((fn) => { try { fn(next); } catch {} });
          SN.bus.emit('settings', next);
        });
      } catch {}
    }
  }

  SN.settings = new SettingsStore();
})();
