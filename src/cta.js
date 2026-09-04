/* SnapNotes — cta.js
 * The "Take Notes" chip injected into YouTube's action bar, beside
 * Like / Dislike / Share. Observer-driven, SPA-safe, never duplicated.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { C, yt, log } = SN;

  const SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

  class Cta {
    constructor() {
      this.button = null;
      this._observer = null;
      this._raf = 0;
      this._disposed = false;
    }

    start() {
      this._ensure();
      // YouTube rebuilds the action bar on SPA navigation — watch the
      // subtree and re-inject if our chip disappears. Throttled to rAF.
      const target = document.querySelector('ytd-watch-flexy') || document.body;
      this._observer = new MutationObserver(() => {
        if (this._raf) return;
        this._raf = requestAnimationFrame(() => {
          this._raf = 0;
          this._ensure();
        });
      });
      this._observer.observe(target, { childList: true, subtree: true });
    }

    _ensure() {
      if (this._disposed) return;
      if (this.button?.isConnected) return;
      const bar = yt.actionsBar();
      if (!bar) return;
      if (bar.querySelector(`#${C.CTA_ID}`)) return; // defensive: never duplicate
      const btn = document.createElement('button');
      btn.id = C.CTA_ID;
      btn.type = 'button';
      btn.className = 'snapnotes-cta';
      btn.setAttribute('aria-label', 'Take notes with SnapNotes (Alt+N)');
      btn.setAttribute('aria-keyshortcuts', 'Alt+N');
      btn.title = 'Take Notes (Alt+N)';
      btn.innerHTML = `${SVG}<span>Take Notes</span><span class="snapnotes-cta-dot" aria-hidden="true"></span>`;
      btn.addEventListener('click', () => SN.main.togglePanel());
      bar.appendChild(btn);
      this.button = btn;
      this._sync();
    }

    _sync() {
      if (!this.button) return;
      this.button.dataset.active = String(!!SN.state.isOpen);
      this.button.dataset.auto = String(!!SN.autoTake?.enabled);
      this.button.title = SN.state.isOpen ? 'Close notes (Alt+N)' : 'Take Notes (Alt+N)';
    }

    setAutoIndicator(on) {
      if (this.button) this.button.dataset.auto = String(!!on);
    }

    setOpenState(open) {
      if (this.button) {
        this.button.dataset.active = String(!!open);
        this.button.title = open ? 'Close notes (Alt+N)' : 'Take Notes (Alt+N)';
      }
    }

    dispose() {
      this._disposed = true;
      this._observer?.disconnect();
      this._observer = null;
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = 0;
      this.button?.remove();
      this.button = null;
    }
  }

  SN.cta = new Cta();
})();
