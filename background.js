/* SnapNotes — background service worker (MV3)
 * Relays keyboard commands (chrome.commands) and action clicks to the
 * content script, injects it on demand, brokers file downloads into the
 * user's SnapNotes/ folder, and manages cross-Chromium PKCE authentication.
 *
 * Existing protocol preserved:
 *   content <- { kind: 'snapnotes/ping' }
 *   content <- { kind: 'snapnotes/command', command }
 *   content -> { kind: 'snapnotes/download', url, filename }
 *
 * Auth protocol (tokens stay isolated in service worker + chrome.storage.local):
 *   content -> { kind: 'snapnotes/auth-status' }
 *   content -> { kind: 'snapnotes/auth-start' }
 *   content -> { kind: 'snapnotes/auth-complete-code', code }
 *   content -> { kind: 'snapnotes/auth-logout' }
 *   content <- { kind: 'snapnotes/auth-changed', status }
 */
importScripts('src/auth-core.js');

(function () {
  'use strict';

  const AuthCore = self.SnapNotesAuthCore;
  const runtimeConfig = AuthCore.getRuntimeConfig();
  const auth = AuthCore.createAuthController({
    storage: chrome.storage.local,
    fetchImpl: fetch.bind(self),
    config: runtimeConfig,
  });

  const COMMANDS = ['toggle-panel', 'take-snapshot', 'toggle-auto-capture'];
  const WATCH_RE = /^https:\/\/www\.youtube\.com\/watch/;

  // Keep in sync with manifest.json content_scripts[0].js.
  const CONTENT_FILES = [
    'lib/jspdf.umd.min.js',
    'src/core.js',
    'src/settings.js',
    'src/auth.js',
    'src/db.js',
    'src/youtube.js',
    'src/capture.js',
    'src/editor.js',
    'src/zip.js',
    'src/exporter.js',
    'src/panel-styles.js',
    'src/panel.js',
    'src/cta.js',
    'src/main.js',
  ];

  function isWatchTab(tab) {
    return Boolean(tab && typeof tab.id === 'number' && tab.url && WATCH_RE.test(tab.url));
  }

  async function ensureContentScript(tabId) {
    try {
      await chrome.tabs.sendMessage(tabId, { kind: 'snapnotes/ping' });
      return true;
    } catch {
      try {
        await chrome.scripting.executeScript({ target: { tabId }, files: CONTENT_FILES });
        await new Promise((r) => setTimeout(r, 150));
        return true;
      } catch (err) {
        console.warn('[SnapNotes] injection failed', err);
        return false;
      }
    }
  }

  async function deliverCommand(tab, command) {
    if (!isWatchTab(tab)) return;
    if (!(await ensureContentScript(tab.id))) return;
    try {
      await chrome.tabs.sendMessage(tab.id, { kind: 'snapnotes/command', command });
    } catch (err) {
      console.warn('[SnapNotes] command delivery failed', err);
    }
  }

  async function broadcastAuthStatus(status) {
    try {
      const tabs = await chrome.tabs.query({ url: 'https://www.youtube.com/*' });
      for (const tab of tabs) {
        if (typeof tab.id === 'number') {
          chrome.tabs.sendMessage(tab.id, { kind: 'snapnotes/auth-changed', status }).catch(() => {});
        }
      }
    } catch {}
  }

  async function startWebsiteAssistedSignIn() {
    const extensionId = chrome.runtime?.id || '';
    const hasWebAuthFlow =
      typeof chrome.identity?.launchWebAuthFlow === 'function' &&
      typeof chrome.identity?.getRedirectURL === 'function';

    if (hasWebAuthFlow) {
      const redirectUri = chrome.identity.getRedirectURL('callback');
      const { authUrl } = await auth.beginHandshake({ redirectUri, extensionId });

      try {
        const callbackUrl = await new Promise((resolve, reject) => {
          chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (respUrl) => {
            const err = chrome.runtime.lastError;
            if (err) reject(new Error(err.message));
            else resolve(respUrl);
          });
        });

        const parsed = AuthCore.parseCallbackUrl(callbackUrl);
        if (!parsed.ok) return parsed;

        const completed = await auth.completeHandshake({
          code: parsed.code,
          state: parsed.state,
        });
        if (completed.ok) {
          await broadcastAuthStatus(completed.status);
        }
        return completed;
      } catch (err) {
        // Fallback for browsers where interactive launchWebAuthFlow is unsupported/blocked (e.g. certain Arc/Brave profiles)
        if (/did not approve|canceled|cancelled/i.test(String(err?.message || ''))) {
          return { ok: false, cancelled: true, error: 'Sign-in was cancelled.' };
        }
      }
    }

    // Fallback: open standard tab for externally_connectable or 1-time code paste
    const { authUrl } = await auth.beginHandshake({ extensionId });
    await chrome.tabs.create({ url: authUrl });
    return {
      ok: true,
      pendingTab: true,
      message: 'Complete sign-in in the opened SnapNotes tab.',
    };
  }

  chrome.commands.onCommand.addListener((command, tab) => {
    if (COMMANDS.includes(command)) deliverCommand(tab, command);
  });

  chrome.action.onClicked.addListener((tab) => {
    deliverCommand(tab, 'toggle-panel');
  });

  // Website -> Extension direct handoff via externally_connectable (only opaque code + state, NEVER tokens)
  chrome.runtime.onMessageExternal.addListener((msg, sender, sendResponse) => {
    const allowedOrigins = runtimeConfig.allowedWebsiteOrigins;
    const senderOrigin = sender?.origin || '';
    if (!allowedOrigins.includes(senderOrigin)) {
      sendResponse({ ok: false, error: 'Untrusted origin.' });
      return undefined;
    }

    if (!msg || typeof msg !== 'object' || msg.type !== 'SNAPNOTES_AUTH_CODE') {
      return undefined;
    }

    auth
      .completeHandshake({ code: msg.code, state: msg.state })
      .then(async (res) => {
        if (res.ok) await broadcastAuthStatus(res.status);
        sendResponse(res);
      })
      .catch((err) => {
        sendResponse({ ok: false, error: err?.message || 'Sign-in exchange failed.' });
      });

    return true;
  });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return undefined;

    if (msg.kind === 'snapnotes/download' && typeof msg.url === 'string' && typeof msg.filename === 'string') {
      chrome.downloads.download({ url: msg.url, filename: msg.filename, saveAs: false }, (downloadId) => {
        const err = chrome.runtime.lastError;
        sendResponse(err ? { ok: false, error: err.message } : { ok: true, downloadId });
      });
      return true;
    }

    if (msg.kind === 'snapnotes/auth-status') {
      auth
        .getStatus({ autoRefresh: true })
        .then((status) => sendResponse({ ok: true, status }))
        .catch((err) => sendResponse({ ok: false, error: err?.message || 'Unable to check auth status.' }));
      return true;
    }

    if (msg.kind === 'snapnotes/auth-start') {
      startWebsiteAssistedSignIn()
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: err?.message || 'Unable to start sign-in.' }));
      return true;
    }

    if (msg.kind === 'snapnotes/auth-complete-code') {
      auth
        .completeHandshake({ code: msg.code, state: undefined })
        .then(async (res) => {
          if (res.ok) await broadcastAuthStatus(res.status);
          sendResponse(res);
        })
        .catch((err) => sendResponse({ ok: false, error: err?.message || 'Code verification failed.' }));
      return true;
    }

    if (msg.kind === 'snapnotes/auth-logout') {
      auth
        .logout()
        .then(async (res) => {
          if (res.ok) await broadcastAuthStatus(res.status);
          sendResponse(res);
        })
        .catch((err) => sendResponse({ ok: false, error: err?.message || 'Logout failed.' }));
      return true;
    }

    return undefined;
  });
})();
