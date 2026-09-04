/* SnapNotes — capture.js
 * Frame capture pipeline (canvas -> JPEG blob) and the Auto Take scheduler.
 * Semantics preserved from v1: ad-skip, quality clamp 0.5-0.95, max-width
 * downscale, time-bucket dedupe for auto capture, capture while playing only.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { C, util, log, yt, db, settings } = SN;

  class CaptureError extends Error {
    constructor(code, message) { super(message); this.code = code; this.name = 'CaptureError'; }
  }
  SN.CaptureError = CaptureError;

  /* --------------------------------------------------- frame capture ---- */

  let _canvas = null;
  function getCtx(w, h) {
    if (!_canvas) _canvas = document.createElement('canvas');
    if (_canvas.width !== w) _canvas.width = w;
    if (_canvas.height !== h) _canvas.height = h;
    const ctx = _canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new CaptureError('encode', 'Canvas 2D context unavailable');
    return ctx;
  }

  /** Capture the CURRENT <video> frame only. Never the page around it. */
  async function captureFrame({ quality, maxWidth }) {
    const v = yt.videoEl();
    if (!v) throw new CaptureError('no-video', 'No <video> element found');
    if (v.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || v.videoWidth === 0) {
      throw new CaptureError('not-ready', 'Video has no decoded frame yet');
    }
    const scale = Math.min(1, maxWidth / v.videoWidth);
    const w = Math.max(2, Math.round(v.videoWidth * scale));
    const h = Math.max(2, Math.round(v.videoHeight * scale));
    const timeSec = v.currentTime;
    const ctx = getCtx(w, h);
    try { ctx.drawImage(v, 0, 0, w, h); }
    catch { throw new CaptureError('tainted', 'drawImage rejected the video frame'); }
    const q = util.clamp(quality, 0.5, 0.95);
    const blob = await new Promise((res) => {
      try { _canvas.toBlob(res, 'image/jpeg', q); } catch { res(null); }
    });
    if (!blob) throw new CaptureError('tainted', 'Canvas is tainted or encoding failed');
    return { blob, width: w, height: h, timeSec };
  }

  /* -------------------------------------------------- capture service --- */

  let _inFlight = false;

  /**
   * Capture + persist a frame. origin: 'manual' | 'auto'.
   * Emits 'captured' with the stored record. Returns the record or false.
   */
  async function takeSnapshot(origin) {
    if (_inFlight) return false;
    const video = SN.state.video;
    if (!video) return false;
    if (yt.isAdPlaying()) {
      if (origin === 'manual') SN.bus.emit('toast', { kind: 'info', text: 'An ad is playing — capture skipped.' });
      return false;
    }
    _inFlight = true;
    if (origin === 'manual') SN.bus.emit('capturing', true);
    try {
      const s = settings.get();
      const shot = await captureFrame({ quality: s.screenshotQuality, maxWidth: s.screenshotMaxWidth });
      const rec = {
        id: util.uid(),
        videoId: video.videoId,
        blob: shot.blob,
        timeSec: shot.timeSec,
        label: util.fmtTime(shot.timeSec),
        capturedAt: Date.now(),
        width: shot.width,
        height: shot.height,
        bytes: shot.blob.size,
        origin,
        note: '',
      };
      await db.addSnapshot(rec);
      if (origin === 'manual') {
        try { SN.editor?.insertFrame(rec); } catch (e) { log.warn('editor insert failed', e); }
      }
      if (s.captureFlash) flashPlayer();
      SN.bus.emit('captured', rec);
      return rec;
    } catch (e) {
      if (e instanceof CaptureError) {
        SN.bus.emit('toast', { kind: 'error', text: friendlyCaptureError(e) });
      } else {
        log.error('capture failed', e);
        SN.bus.emit('toast', { kind: 'error', text: 'Capture failed — please try again.' });
      }
      return false;
    } finally {
      _inFlight = false;
      if (origin === 'manual') SN.bus.emit('capturing', false);
    }
  }

  function friendlyCaptureError(e) {
    switch (e.code) {
      case 'no-video': return 'No video element found on this page.';
      case 'not-ready': return 'Video frame not ready yet — wait a moment and retry.';
      case 'tainted': return 'This video cannot be captured (browser protected the frame).';
      default: return 'Capture failed — please try again.';
    }
  }

  /** White flash over the player as capture feedback. */
  function flashPlayer() {
    try {
      const host = document.getElementById(C.FLASH_ID) || (() => {
        const d = document.createElement('div');
        d.id = C.FLASH_ID;
        document.body.appendChild(d);
        return d;
      })();
      const player = yt.playerEl();
      if (!player) return;
      const r = player.getBoundingClientRect();
      host.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;background:#fff;opacity:.55;pointer-events:none;z-index:2400;transition:opacity 240ms ease-out;`;
      requestAnimationFrame(() => { host.style.opacity = '0'; });
      setTimeout(() => { host.style.cssText = 'display:none'; }, 300);
    } catch {}
  }

  /* ------------------------------------------------------ Auto Take ----- */

  class AutoTake {
    constructor() {
      this.enabled = false;
      this.timer = 0;
      this.bucket = -1;
      this.busy = false;
      this.dead = false;
      this._tick = this._tick.bind(this);
      this._onEnded = this._onEnded.bind(this);
      this._video = null;
    }

    start() {
      if (this.enabled) return;
      this.enabled = true;
      this.dead = false;
      this.bucket = -1;
      this._attachVideo();
      this._tick(); // immediate first capture attempt (bucket dedupe applies)
      this.timer = window.setInterval(this._tick, 500);
      SN.bus.emit('autotake', { enabled: true });
    }

    stop(silent = false) {
      if (!this.enabled) return;
      this.enabled = false;
      window.clearInterval(this.timer);
      this.timer = 0;
      this._detachVideo();
      if (!silent) SN.bus.emit('autotake', { enabled: false });
      else SN.bus.emit('autotake', { enabled: false });
    }

    destroy() { this.dead = true; this.stop(); }

    _attachVideo() {
      const v = yt.videoEl();
      if (v && v !== this._video) {
        this._detachVideo();
        this._video = v;
        v.addEventListener('ended', this._onEnded);
      }
    }

    _detachVideo() {
      if (this._video) {
        this._video.removeEventListener('ended', this._onEnded);
        this._video = null;
      }
    }

    _onEnded() {
      // Stop cleanly at end of video; keep no timers running pointlessly.
      this.stop();
      SN.bus.emit('toast', { kind: 'info', text: 'Video ended — Auto Take stopped.' });
    }

    async _tick() {
      if (this.dead || this.busy || !this.enabled) return;
      const v = yt.videoEl();
      if (!v) return;
      if (v !== this._video) this._attachVideo();
      // Only while actually playing.
      if (v.paused || v.ended || v.readyState < 2) return;
      if (yt.isAdPlaying()) return;
      const interval = settings.get().autoIntervalSec;
      const bucket = Math.floor(v.currentTime / interval);
      if (bucket === this.bucket) return;
      this.bucket = bucket;
      this.busy = true;
      try { await takeSnapshot('auto'); }
      finally { this.busy = false; }
    }
  }

  SN.capture = { takeSnapshot, captureFrame, flashPlayer };
  SN.autoTake = new AutoTake();
})();
