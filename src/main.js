/* SnapNotes — main.js
 * Bootstrap, command routing and YouTube SPA navigation.
 *
 * Shortcut reliability (the v1 Alt+S bug): v1 gated its keydown handler
 * behind a `window.__SNAPNOTES_OWNER__` identity token; after a silent
 * re-injection (extension reload, bfcache restore, background re-inject)
 * the registered listener belonged to a dead owner and Alt+S silently
 * stopped working. v2 instead:
 *   1. registers exactly ONE window keydown listener, guarded by a single
 *      global flag — re-injection can never duplicate or orphan it;
 *   2. every handler first checks the extension context is still alive,
 *      and a dead instance removes its own listener instead of
 *      silently swallowing keys;
 *   3. keeps the Manifest V3 `commands` path as a fully independent
 *      second channel (background relays `snapnotes/command`), with a
 *      350ms per-command dedupe so a double delivery can never cause a
 *      double capture.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { C, util, log, yt, db, settings } = SN;

  /* --------------------------------------------------- command dispatch */

  const lastFired = new Map();

  function dispatch(command) {
    if (!C.COMMANDS.includes(command)) return;
    const now = Date.now();
    if (now - (lastFired.get(command) ?? 0) < C.COMMAND_DEBOUNCE_MS) return;
    lastFired.set(command, now);
    if (!yt.isWatchPage()) return;
    ensureUi().then(() => {
      switch (command) {
        case 'toggle-panel': SN.main.togglePanel(); break;
        case 'take-snapshot': SN.capture.takeSnapshot('manual'); break;
        case 'toggle-auto-capture':
          SN.autoTake.enabled ? SN.autoTake.stop() : SN.autoTake.start();
          break;
        default: break;
      }
    });
  }

  /* --------------------------------------------------- keyboard router ---
   *
   * ONE keyboard ownership model for the whole extension:
   *
   * 1. Window capture-phase router (this listener, the ONLY window-level
   *    key listener) owns:
   *      - SnapNotes shortcuts Alt+N / Alt+S / Alt+A on watch pages
   *        (Alt+letter types no character, so firing them while the user
   *        is editing can never corrupt text);
   *      - keyboard scrolling of the panel when the pointer is inside it
   *        but keyboard focus is outside SnapNotes;
   *      - context-death self-euthanasia (extension reload / re-inject).
   *
   * 2. Host-boundary isolation (panel.js, bubble phase on the host for
   *    keydown/keypress/keyup): any event whose composedPath() contains
   *    the SnapNotes host is classified (editable / interactive / panel)
   *    and stopped AT THE BOUNDARY with stopPropagation() — YouTube's
   *    document-level hotkey handlers never see editing keystrokes.
   *    preventDefault() is NEVER used for isolation, so the browser's
   *    native text editing, caret movement and control activation all
   *    proceed normally.
   *
   * 3. Editor-internal key policy (editor.js) and control-level handlers
   *    (resize arrows, search Escape, popover Enter) live INSIDE the
   *    boundary: they are deeper in the tree than the host, so they run
   *    first during bubbling and are unaffected by the isolation.
   */

  const KEYMAP = { KeyN: 'toggle-panel', KeyS: 'take-snapshot', KeyA: 'toggle-auto-capture' };
  const KEY_FLAG = '__snapnotesKeyHandlerV2__';

  function installKeyboard() {
    if (window[KEY_FLAG]) return; // exactly one listener, ever
    window[KEY_FLAG] = true;
    keyHandler = function (e) {
      // Self-euthanise if this content-script instance is a stale re-inject
      // whose extension context died (reload/update).
      if (!util.runtimeAlive()) {
        window.removeEventListener('keydown', keyHandler, true);
        window[KEY_FLAG] = false;
        keyHandler = null;
        return;
      }

      // SnapNotes shortcuts — anywhere on the watch page, including while
      // editing (Alt+letter inserts no text, so this is unambiguous).
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.repeat) {
        const command = KEYMAP[e.code];
        if (command && yt.isWatchPage()) {
          e.preventDefault();
          e.stopPropagation();
          dispatch(command);
          return;
        }
      }

      // Pointer-inside-panel keyboard scrolling, only when keyboard focus
      // is OUTSIDE SnapNotes (events originating inside the panel are the
      // host boundary's job — it owns those keys).
      if (panel?.isOpen && panel._pointerInside && !panel._eventContext(e)) {
        if (panel.handleKeyScroll(e)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };
    window.addEventListener('keydown', keyHandler, true);
  }

  /* ------------------------------------------------ message channel ----- */

  function installMessages() {
    try {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (!msg || typeof msg !== 'object') return undefined;
        if (msg.kind === 'snapnotes/ping') { sendResponse({ ok: true }); return undefined; }
        if (msg.kind === 'snapnotes/command' && C.COMMANDS.includes(msg.command)) {
          dispatch(msg.command);
          sendResponse({ ok: true });
          return undefined;
        }
        return undefined;
      });
    } catch (e) { log.warn('message channel unavailable', e); }
  }

  /* ---------------------------------------------------------- UI ------- */

  let panel = null;
  let uiPromise = null;
  let keyHandler = null;

  function ensureUi() {
    if (uiPromise) return uiPromise;
    uiPromise = (async () => {
      if (!panel) {
        panel = new SN.Panel();
        SN.panel = panel;
        panel.applyTheme();
      }
      if (!panel.host.isConnected) document.body.appendChild(panel.host);
      SN.cta.start();
      return panel;
    })();
    return uiPromise;
  }

  /* ------------------------------------------------------ SPA routing --- */

  let currentVideoId = null;

  async function handleNavigation(openOnLoad = false) {
    const id = yt.videoId();
    if (!id) {
      currentVideoId = null;
      SN.autoTake.stop(true);
      if (panel?.isOpen) panel.close();
      if (panel) await panel.setVideo(null); // flushes pending autosave first
      SN.state.video = null;
      return;
    }
    if (id === currentVideoId) {
      ensureUi();
      SN.cta._ensure?.();
      return;
    }
    currentVideoId = id; // claim synchronously: concurrent nav events no-op
    SN.autoTake.stop(true);
    const p = await ensureUi();
    SN.cta._ensure?.();
    const fresh = yt.videoInfo(id);
    // Flush + load the notebook BEFORE switching state, so the pending
    // autosave still lands on the previous video.
    await p.setVideo(fresh);
    if (currentVideoId !== id) return;
    SN.state.video = fresh;
    // Metadata (title/channel/duration) settles asynchronously.
    const settled = await yt.videoInfoSettled(id, () => currentVideoId !== id);
    if (currentVideoId !== id) return;
    SN.state.video = settled;
    const titleEl = p.headerEl.querySelector('[data-sn="title"]');
    const chanEl = p.headerEl.querySelector('[data-sn="channel"]');
    titleEl.textContent = settled.title;
    chanEl.textContent = settled.channel || 'YouTube';
    if (openOnLoad && !p.isOpen) SN.main.openPanel();
  }

  function installNavigation() {
    let lastHref = window.location.href;
    const nav = () => {
      try { handleNavigation(); }
      catch (e) { log.error('navigation handler failed', e); }
    };
    const maybeNav = () => {
      if (window.location.href !== lastHref) { lastHref = window.location.href; nav(); }
    };

    window.addEventListener('yt-navigate-finish', () => { lastHref = window.location.href; nav(); }, true);
    window.addEventListener('popstate', maybeNav);

    // Title changes track SPA navigations too.
    const titleEl = document.querySelector('title') || document.head;
    new MutationObserver(maybeNav).observe(titleEl, { childList: true, subtree: true, characterData: true });

    // Slow safety net (2s) for any transition the events miss. Cheap: a
    // single href comparison per tick.
    setInterval(maybeNav, 2000);

    // Keep YouTube's layout engine informed about the docked width.
    let resizeRaf = 0;
    const poke = () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        window.dispatchEvent(new Event('resize'));
      });
    };
    const app = document.querySelector('ytd-app');
    if (app) new ResizeObserver(poke).observe(app);
    SN.bus.on('panel', poke);
  }

  /* ----------------------------------------------------------- main ----- */

  SN.main = {
    openPanel() {
      ensureUi().then((p) => { p.open(); SN.state.isOpen = true; SN.cta.setOpenState(true); });
    },
    closePanel() {
      if (!panel) return;
      panel.close();
      SN.state.isOpen = false;
      SN.cta.setOpenState(false);
    },
    togglePanel() {
      SN.state.isOpen ? this.closePanel() : this.openPanel();
    },
  };

  async function init() {
    installKeyboard();
    installMessages();
    installNavigation();
    await settings.load();
    if (panel) panel.applyTheme();

    let openOnLoad = false;
    try {
      openOnLoad = sessionStorage.getItem(C.OPEN_ON_LOAD_KEY) === '1';
      if (openOnLoad) sessionStorage.removeItem(C.OPEN_ON_LOAD_KEY);
    } catch {}

    await handleNavigation(openOnLoad);
    if (openOnLoad && currentVideoId) SN.main.openPanel();
  }

  /* Double-injection protocol: each instance registers an ownership token
   * carrying a ping() bound to ITS OWN extension context. A later inject
   * pings the predecessor: if the old context is alive the new instance
   * exits; if it is dead (extension reload/update) the new instance tears
   * down the stale listeners/DOM and takes over — so shortcuts can never
   * be orphaned. */
  const FLAG = '__snapnotesV2__';

  function teardown() {
    try {
      if (keyHandler) window.removeEventListener('keydown', keyHandler, true);
      keyHandler = null;
      window[KEY_FLAG] = false;
      SN.autoTake.destroy();
      SN.cta.dispose();
      SN.panel?.destroy();
      document.getElementById(C.HOST_ID)?.remove();
      document.getElementById(C.FLASH_ID)?.remove();
      document.documentElement.classList.remove(C.OPEN_CLASS, C.OVERLAY_CLASS, C.RESIZING_CLASS);
    } catch {}
  }

  const prev = window[FLAG];
  let predecessorAlive = false;
  if (prev && typeof prev.ping === 'function') {
    try { predecessorAlive = !!prev.ping(); } catch { predecessorAlive = false; }
  }

  if (predecessorAlive) {
    // A healthy instance is already running — do nothing.
  } else {
    if (prev) { try { prev.teardown?.(); } catch {} }
    window[FLAG] = { ping: () => util.runtimeAlive(), teardown };
    try {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => init(), { once: true });
      } else {
        init();
      }
    } catch (e) {
      log.error('Failed to initialize', e);
    }
  }
})();
