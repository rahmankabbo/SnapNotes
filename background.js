/* SnapNotes — background service worker (MV3)
 * Relays keyboard commands (chrome.commands) and action clicks to the
 * content script, injecting it on demand, and brokers file downloads into
 * the user's SnapNotes/ folder. Protocol unchanged from v1:
 *   content <- { kind: 'snapnotes/ping' }
 *   content <- { kind: 'snapnotes/command', command }
 *   content -> { kind: 'snapnotes/download', url, filename }
 */
(function () {
  'use strict';

  const COMMANDS = ['toggle-panel', 'take-snapshot', 'toggle-auto-capture'];
  const WATCH_RE = /^https:\/\/www\.youtube\.com\/watch/;

  // Keep in sync with manifest.json content_scripts[0].js.
  const CONTENT_FILES = [
    'lib/jspdf.umd.min.js',
    'src/core.js',
    'src/settings.js',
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

  chrome.commands.onCommand.addListener((command, tab) => {
    if (COMMANDS.includes(command)) deliverCommand(tab, command);
  });

  chrome.action.onClicked.addListener((tab) => {
    deliverCommand(tab, 'toggle-panel');
  });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    const valid = msg && typeof msg === 'object' && msg.kind === 'snapnotes/download' &&
      typeof msg.url === 'string' && typeof msg.filename === 'string';
    if (!valid) return undefined;
    chrome.downloads.download({ url: msg.url, filename: msg.filename, saveAs: false }, (downloadId) => {
      const err = chrome.runtime.lastError;
      sendResponse(err ? { ok: false, error: err.message } : { ok: true, downloadId });
    });
    return true; // async response
  });
})();
