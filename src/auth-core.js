/* SnapNotes — auth-core.js
 * Cross-Chromium PKCE authentication, token refresh, and isolated storage
 * logic shared by the MV3 background service worker and automated unit tests.
 *
 * Privacy guarantee:
 *   - Manages ONLY authentication session metadata in chrome.storage.local
 *     under AUTH_SESSION_KEY ("snapnotes_auth_session").
 *   - NEVER reads, writes, uploads, or deletes local notes, screenshots,
 *     YouTube URLs, timestamps, or IndexedDB ("snapnotes") data.
 *   - NEVER places access tokens or refresh tokens in any URL.
 */
(function (root) {
  'use strict';

  const AUTH_SESSION_KEY = 'snapnotes_auth_session';
  const AUTH_PENDING_KEY = 'snapnotes_auth_pending';
  const PENDING_TTL_MS = 5 * 60 * 1000; // 5 minutes
  const REFRESH_SKEW_SEC = 120; // refresh 2 minutes before JWT expiry

  const DEFAULT_CONFIG = Object.freeze({
    appUrl: 'https://snap-notes-extension.vercel.app',
    supabaseUrl: 'https://xlhcmtantefahrgpzuyd.supabase.co',
    supabasePublishableKey: 'sb_publishable_G7reX6Y91iJzC4tID8ryGw_p55HXD-q',
    allowedWebsiteOrigins: ['https://snap-notes-extension.vercel.app'],
  });

  function getRuntimeConfig() {
    const devOverride =
      typeof root !== 'undefined' && root && typeof root.SNAPNOTES_DEV_ENV === 'object'
        ? root.SNAPNOTES_DEV_ENV
        : null;
    if (!devOverride) return DEFAULT_CONFIG;
    return Object.freeze({
      appUrl: typeof devOverride.appUrl === 'string' && devOverride.appUrl ? devOverride.appUrl : DEFAULT_CONFIG.appUrl,
      supabaseUrl: DEFAULT_CONFIG.supabaseUrl,
      supabasePublishableKey: DEFAULT_CONFIG.supabasePublishableKey,
      allowedWebsiteOrigins:
        Array.isArray(devOverride.allowedWebsiteOrigins) && devOverride.allowedWebsiteOrigins.length > 0
          ? devOverride.allowedWebsiteOrigins
          : DEFAULT_CONFIG.allowedWebsiteOrigins,
    });
  }

  function bytesToBase64Url(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const b64 = typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function randomBase64Url(byteLength) {
    const bytes = new Uint8Array(byteLength);
    globalThis.crypto.getRandomValues(bytes);
    return bytesToBase64Url(bytes);
  }

  async function sha256Base64Url(input) {
    const encoded = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return bytesToBase64Url(new Uint8Array(digest));
  }

  /** Generates a fresh RFC 7636 S256 PKCE handshake + CSRF state. */
  async function generatePkceHandshake() {
    const codeVerifier = randomBase64Url(48); // 64 base64url chars (valid 43..128)
    const codeChallenge = await sha256Base64Url(codeVerifier);
    const state = randomBase64Url(24); // 32 base64url chars
    return {
      codeVerifier,
      codeChallenge,
      state,
      createdAt: Date.now(),
    };
  }

  /**
   * Builds the website /extension-auth URL containing ONLY state, PKCE
   * code_challenge, and optional callback metadata — NEVER tokens.
   */
  function buildExtensionAuthUrl({
    appUrl = DEFAULT_CONFIG.appUrl,
    state,
    codeChallenge,
    redirectUri = '',
    extensionId = '',
  }) {
    if (!state || !codeChallenge) {
      throw new Error('PKCE state and codeChallenge are required.');
    }
    const base = String(appUrl).replace(/\/+$/, '');
    const url = new URL(`${base}/extension-auth`);
    url.searchParams.set('state', state);
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    if (redirectUri) {
      url.searchParams.set('redirect_uri', redirectUri);
    }
    if (extensionId) {
      url.searchParams.set('extension_id', extensionId);
    }
    return url.toString();
  }

  /** Parses { code, state } safely from a launchWebAuthFlow callback URL. */
  function parseCallbackUrl(callbackUrl) {
    if (!callbackUrl || typeof callbackUrl !== 'string') {
      return { ok: false, error: 'Missing callback URL.' };
    }
    let parsed;
    try {
      parsed = new URL(callbackUrl);
    } catch {
      return { ok: false, error: 'Invalid callback URL.' };
    }
    const err = parsed.searchParams.get('error_description') || parsed.searchParams.get('error');
    if (err) {
      return { ok: false, error: err };
    }
    const code = (parsed.searchParams.get('code') || '').trim();
    const state = (parsed.searchParams.get('state') || '').trim();
    if (!code || !state) {
      return { ok: false, error: 'Callback did not include an authorization code and state.' };
    }
    return { ok: true, code, state };
  }

  /** Validates a pending handshake against a returned state and TTL. */
  function validatePendingHandshake(pending, returnedState, nowMs = Date.now()) {
    if (!pending || typeof pending !== 'object') {
      return { ok: false, error: 'No pending sign-in request found. Please start sign-in again.' };
    }
    if (!pending.codeVerifier || !pending.state) {
      return { ok: false, error: 'Pending sign-in data is incomplete.' };
    }
    if (typeof pending.createdAt !== 'number' || nowMs - pending.createdAt > PENDING_TTL_MS) {
      return { ok: false, error: 'Sign-in request expired. Please start sign-in again.' };
    }
    if (returnedState && pending.state !== returnedState) {
      return { ok: false, error: 'State mismatch detected. Sign-in aborted for security.' };
    }
    return { ok: true };
  }

  /**
   * Exchanges a single-use opaque code + PKCE codeVerifier over HTTPS POST
   * with the SnapNotes Vercel backend (/api/auth/extension-exchange).
   */
  async function exchangeAuthCode({
    appUrl = DEFAULT_CONFIG.appUrl,
    code,
    codeVerifier,
    state,
    fetchImpl = globalThis.fetch,
  }) {
    const cleanCode = String(code || '').trim();
    if (!cleanCode || !codeVerifier || !state) {
      return { ok: false, error: 'Missing code, PKCE verifier, or state.' };
    }
    const endpoint = `${String(appUrl).replace(/\/+$/, '')}/api/auth/extension-exchange`;
    let res;
    try {
      res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleanCode, codeVerifier, state }),
      });
    } catch {
      return { ok: false, error: 'Network error while connecting to SnapNotes.' };
    }

    let payload = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }

    if (!res.ok || !payload?.session?.access_token || !payload?.session?.refresh_token || !payload?.user?.id) {
      return {
        ok: false,
        status: res.status,
        error: payload?.error || `Sign-in failed (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      record: {
        session: {
          access_token: payload.session.access_token,
          refresh_token: payload.session.refresh_token,
          token_type: payload.session.token_type || 'bearer',
          expires_in: Number(payload.session.expires_in) || 3600,
          expires_at:
            Number(payload.session.expires_at) ||
            Math.floor(Date.now() / 1000) + (Number(payload.session.expires_in) || 3600),
        },
        user: {
          id: payload.user.id,
          email: payload.user.email || '',
          email_confirmed_at: payload.user.email_confirmed_at || null,
        },
        activation: payload.activation || null,
        updatedAt: Date.now(),
      },
    };
  }

  /** Returns true when the access token is expired or within REFRESH_SKEW_SEC of expiry. */
  function needsTokenRefresh(record, nowSec = Math.floor(Date.now() / 1000)) {
    const exp = Number(record?.session?.expires_at);
    if (!Number.isFinite(exp)) return true;
    return exp - nowSec <= REFRESH_SKEW_SEC;
  }

  /** Refreshes a stored Supabase session directly via /auth/v1/token?grant_type=refresh_token. */
  async function refreshStoredSession({
    supabaseUrl = DEFAULT_CONFIG.supabaseUrl,
    supabasePublishableKey = DEFAULT_CONFIG.supabasePublishableKey,
    record,
    fetchImpl = globalThis.fetch,
  }) {
    const refreshToken = record?.session?.refresh_token;
    if (!refreshToken) {
      return { ok: false, expired: true, error: 'Missing refresh token.' };
    }

    const endpoint = `${String(supabaseUrl).replace(/\/+$/, '')}/auth/v1/token?grant_type=refresh_token`;
    let res;
    try {
      res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabasePublishableKey,
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
    } catch {
      return { ok: false, expired: false, error: 'Network error while refreshing session.' };
    }

    let payload = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }

    if (!res.ok || !payload?.access_token || !payload?.refresh_token) {
      const expired = res.status === 400 || res.status === 401 || res.status === 403;
      return {
        ok: false,
        expired,
        status: res.status,
        error: payload?.error_description || payload?.msg || payload?.error || 'Session refresh failed.',
      };
    }

    const expiresIn = Number(payload.expires_in) || 3600;
    const expiresAt = Number(payload.expires_at) || Math.floor(Date.now() / 1000) + expiresIn;
    return {
      ok: true,
      record: {
        session: {
          access_token: payload.access_token,
          refresh_token: payload.refresh_token,
          token_type: payload.token_type || 'bearer',
          expires_in: expiresIn,
          expires_at: expiresAt,
        },
        user: {
          id: payload.user?.id || record.user?.id || '',
          email: payload.user?.email || record.user?.email || '',
          email_confirmed_at: payload.user?.email_confirmed_at || record.user?.email_confirmed_at || null,
        },
        activation: record.activation || null,
        updatedAt: Date.now(),
      },
    };
  }

  /**
   * Produces a safe public summary for the content-script UI.
   * NEVER exposes access_token or refresh_token to YouTube page content scripts.
   */
  function toPublicStatus(record) {
    if (!record?.session?.access_token || !record?.user?.id) {
      return {
        authenticated: false,
        email: null,
        verified: false,
        expiresAt: null,
        firstActivatedAt: null,
      };
    }
    return {
      authenticated: true,
      email: record.user.email || null,
      verified: Boolean(record.user.email_confirmed_at),
      expiresAt: record.session.expires_at || null,
      firstActivatedAt: record.activation?.firstActivatedAt || null,
    };
  }

  /**
   * High-level storage-backed controller used by background.js (and unit tests).
   * Strictly isolates auth keys from settings and local IndexedDB study data.
   */
  function createAuthController({
    storage,
    fetchImpl = globalThis.fetch,
    config = DEFAULT_CONFIG,
  }) {
    async function getStoredRecord() {
      const got = await storage.get(AUTH_SESSION_KEY);
      return got?.[AUTH_SESSION_KEY] || null;
    }

    async function saveStoredRecord(record) {
      await storage.set({ [AUTH_SESSION_KEY]: record });
    }

    async function clearAuthKeys() {
      await storage.remove([AUTH_SESSION_KEY, AUTH_PENDING_KEY]);
    }

    async function getPending() {
      const got = await storage.get(AUTH_PENDING_KEY);
      return got?.[AUTH_PENDING_KEY] || null;
    }

    async function savePending(pending) {
      await storage.set({ [AUTH_PENDING_KEY]: pending });
    }

    async function clearPending() {
      await storage.remove(AUTH_PENDING_KEY);
    }

    async function beginHandshake({ redirectUri = '', extensionId = '' } = {}) {
      const handshake = await generatePkceHandshake();
      await savePending(handshake);
      const authUrl = buildExtensionAuthUrl({
        appUrl: config.appUrl,
        state: handshake.state,
        codeChallenge: handshake.codeChallenge,
        redirectUri,
        extensionId,
      });
      return { authUrl, state: handshake.state };
    }

    async function completeHandshake({ code, state }) {
      const pending = await getPending();
      const check = validatePendingHandshake(pending, state);
      if (!check.ok) {
        return check;
      }

      const exchanged = await exchangeAuthCode({
        appUrl: config.appUrl,
        code,
        codeVerifier: pending.codeVerifier,
        state: pending.state,
        fetchImpl,
      });

      if (!exchanged.ok) {
        return exchanged;
      }

      await saveStoredRecord(exchanged.record);
      await clearPending();
      return { ok: true, status: toPublicStatus(exchanged.record) };
    }

    async function getStatus({ autoRefresh = true } = {}) {
      const record = await getStoredRecord();
      if (!record) return toPublicStatus(null);

      if (autoRefresh && needsTokenRefresh(record)) {
        const refreshed = await refreshStoredSession({
          supabaseUrl: config.supabaseUrl,
          supabasePublishableKey: config.supabasePublishableKey,
          record,
          fetchImpl,
        });
        if (refreshed.ok) {
          await saveStoredRecord(refreshed.record);
          return toPublicStatus(refreshed.record);
        }
        if (refreshed.expired) {
          await clearAuthKeys();
          return toPublicStatus(null);
        }
      }

      return toPublicStatus(record);
    }

    async function logout() {
      const record = await getStoredRecord();
      if (record?.session?.access_token) {
        try {
          const endpoint = `${String(config.supabaseUrl).replace(/\/+$/, '')}/auth/v1/logout?scope=local`;
          await fetchImpl(endpoint, {
            method: 'POST',
            headers: {
              apikey: config.supabasePublishableKey,
              Authorization: `Bearer ${record.session.access_token}`,
            },
          });
        } catch {
          // Best-effort remote revoke; always clear local auth tokens cleanly.
        }
      }
      // Strictly removes ONLY auth keys — never touches settings or local notes!
      await clearAuthKeys();
      return { ok: true, status: toPublicStatus(null) };
    }

    return {
      beginHandshake,
      completeHandshake,
      getStatus,
      logout,
      getPending,
    };
  }

  const api = {
    AUTH_SESSION_KEY,
    AUTH_PENDING_KEY,
    DEFAULT_CONFIG,
    getRuntimeConfig,
    generatePkceHandshake,
    buildExtensionAuthUrl,
    parseCallbackUrl,
    validatePendingHandshake,
    exchangeAuthCode,
    needsTokenRefresh,
    refreshStoredSession,
    toPublicStatus,
    createAuthController,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SnapNotesAuthCore = api;
  }
})(typeof self !== 'undefined' ? self : globalThis);
