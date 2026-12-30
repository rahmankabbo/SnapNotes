/* SnapNotes — auth.js
 * Thin content-script bridge to background.js for authentication status,
 * website-assisted PKCE sign-in, and logout.
 *
 * Raw access and refresh tokens remain isolated in the background service
 * worker and chrome.storage.local — they are never sent to YouTube pages.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { util, log } = SN;

  let _status = {
    authenticated: false,
    email: null,
    verified: false,
    expiresAt: null,
    firstActivatedAt: null,
  };

  function sendAuthMessage(kind, extra = {}) {
    if (!util.runtimeAlive()) {
      return Promise.resolve({ ok: false, error: 'Extension context reloaded. Please refresh the tab.' });
    }
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ kind, ...extra }, (res) => {
          const err = chrome.runtime.lastError;
          if (err) {
            resolve({ ok: false, error: err.message });
            return;
          }
          resolve(res || { ok: false, error: 'No response from background worker.' });
        });
      } catch (e) {
        log.warn('auth message failed', e);
        resolve({ ok: false, error: 'Authentication service unavailable.' });
      }
    });
  }

  function applyStatus(next) {
    if (next && typeof next === 'object') {
      _status = {
        authenticated: Boolean(next.authenticated),
        email: next.email || null,
        verified: Boolean(next.verified),
        expiresAt: next.expiresAt || null,
        firstActivatedAt: next.firstActivatedAt || null,
      };
      SN.bus.emit('auth-changed', _status);
    }
    return _status;
  }

  try {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.kind === 'snapnotes/auth-changed' && msg.status) {
        applyStatus(msg.status);
      }
    });
  } catch {}

  SN.auth = {
    getCachedStatus() {
      return _status;
    },

    async getStatus() {
      const res = await sendAuthMessage('snapnotes/auth-status');
      if (res.ok && res.status) return applyStatus(res.status);
      return _status;
    },

    async signIn() {
      const res = await sendAuthMessage('snapnotes/auth-start');
      if (res.ok && res.status) applyStatus(res.status);
      return res;
    },

    async completeWithCode(code) {
      const res = await sendAuthMessage('snapnotes/auth-complete-code', { code });
      if (res.ok && res.status) applyStatus(res.status);
      return res;
    },

    async logout() {
      const res = await sendAuthMessage('snapnotes/auth-logout');
      if (res.ok && res.status) applyStatus(res.status);
      return res;
    },
  };
})();
