import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AuthCore = require('../src/auth-core.js');

function createMockStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    async get(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      const out = {};
      for (const k of list) {
        if (store.has(k)) out[k] = store.get(k);
      }
      return out;
    },
    async set(obj) {
      for (const [k, v] of Object.entries(obj)) store.set(k, v);
    },
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) store.delete(k);
    },
  };
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

await test('PKCE handshake generates valid S256 verifier/challenge matching Node SHA-256', async () => {
  const h = await AuthCore.generatePkceHandshake();
  assert.ok(h.codeVerifier.length >= 43 && h.codeVerifier.length <= 128);
  assert.ok(h.state.length >= 16);
  const expected = crypto.createHash('sha256').update(h.codeVerifier, 'utf8').digest('base64url');
  assert.equal(h.codeChallenge, expected);
});

await test('Auth URL contains only state & code_challenge — zero tokens', async () => {
  const url = AuthCore.buildExtensionAuthUrl({
    state: 'state-12345678',
    codeChallenge: 'a'.repeat(43),
    redirectUri: 'https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.chromiumapp.org/callback',
  });
  assert.ok(url.startsWith('https://snap-notes-extension.vercel.app/extension-auth?'));
  assert.ok(!url.includes('access_token'));
  assert.ok(!url.includes('refresh_token'));
  assert.ok(url.includes('code_challenge_method=S256'));
});

await test('Login exchange persists session cleanly and hides tokens from public status', async () => {
  const storage = createMockStorage({
    'snapnotes:settings': { theme: 'dark' },
    'local_notes_sentinel': 'MUST_STAY_INTACT',
  });

  const mockFetch = async (url, opts) => {
    assert.ok(url.endsWith('/api/auth/extension-exchange'));
    const body = JSON.parse(opts.body);
    assert.equal(body.code, 'one-time-opaque-code-123456');
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          session: {
            access_token: 'jwt-access-1',
            refresh_token: 'jwt-refresh-1',
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          },
          user: {
            id: 'user-uuid-1',
            email: 'learner@example.com',
            email_confirmed_at: '2026-12-30T00:00:00Z',
          },
          activation: {
            newlyActivated: true,
            firstActivatedAt: '2026-12-30T00:00:05Z',
          },
        };
      },
    };
  };

  const ctrl = AuthCore.createAuthController({ storage, fetchImpl: mockFetch });
  const { state } = await ctrl.beginHandshake({ extensionId: 'a'.repeat(32) });

  // State mismatch must be rejected
  const badState = await ctrl.completeHandshake({ code: 'one-time-opaque-code-123456', state: 'wrong-state' });
  assert.equal(badState.ok, false);

  // Valid handshake succeeds
  const res = await ctrl.completeHandshake({ code: 'one-time-opaque-code-123456', state });
  assert.equal(res.ok, true);
  assert.equal(res.status.authenticated, true);
  assert.equal(res.status.email, 'learner@example.com');
  assert.equal(res.status.verified, true);
  assert.equal('access_token' in res.status, false);
  assert.equal('refresh_token' in res.status, false);

  // Pending handshake cleared after success
  assert.equal(await ctrl.getPending(), null);
  // Unrelated local keys untouched
  assert.equal(storage.store.get('local_notes_sentinel'), 'MUST_STAY_INTACT');
});

await test('Token refresh runs automatically when near expiry and updates stored session', async () => {
  const storage = createMockStorage({
    [AuthCore.AUTH_SESSION_KEY]: {
      session: {
        access_token: 'old-access',
        refresh_token: 'old-refresh',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 30, // < 120s skew -> triggers refresh
      },
      user: {
        id: 'user-uuid-1',
        email: 'learner@example.com',
        email_confirmed_at: '2026-12-30T00:00:00Z',
      },
    },
  });

  let refreshCalled = false;
  const mockFetch = async (url, opts) => {
    refreshCalled = true;
    assert.ok(url.includes('/auth/v1/token?grant_type=refresh_token'));
    assert.equal(JSON.parse(opts.body).refresh_token, 'old-refresh');
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          access_token: 'new-access',
          refresh_token: 'new-refresh',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: {
            id: 'user-uuid-1',
            email: 'learner@example.com',
            email_confirmed_at: '2026-12-30T00:00:00Z',
          },
        };
      },
    };
  };

  const ctrl = AuthCore.createAuthController({ storage, fetchImpl: mockFetch });
  const status = await ctrl.getStatus({ autoRefresh: true });
  assert.equal(refreshCalled, true);
  assert.equal(status.authenticated, true);
  assert.equal(storage.store.get(AuthCore.AUTH_SESSION_KEY).session.access_token, 'new-access');
});

await test('Revoked/expired refresh token clears stale auth session without touching local data', async () => {
  const storage = createMockStorage({
    'snapnotes:settings': { theme: 'light' },
    [AuthCore.AUTH_SESSION_KEY]: {
      session: {
        access_token: 'expired-access',
        refresh_token: 'revoked-refresh',
        expires_at: Math.floor(Date.now() / 1000) - 60,
      },
      user: { id: 'u1', email: 'a@b.com', email_confirmed_at: '2026-12-30T00:00:00Z' },
    },
  });

  const mockFetch = async () => ({
    ok: false,
    status: 400,
    async json() { return { error: 'invalid_grant' }; },
  });

  const ctrl = AuthCore.createAuthController({ storage, fetchImpl: mockFetch });
  const status = await ctrl.getStatus({ autoRefresh: true });
  assert.equal(status.authenticated, false);
  assert.equal(storage.store.has(AuthCore.AUTH_SESSION_KEY), false);
  assert.deepEqual(storage.store.get('snapnotes:settings'), { theme: 'light' });
});

await test('Logout revokes token and preserves settings & local notes completely', async () => {
  const storage = createMockStorage({
    'snapnotes:settings': { theme: 'system', panelWidth: 560 },
    'local_notes_sentinel': 'ALL_NOTES_AND_SCREENSHOTS_PRESERVED',
    [AuthCore.AUTH_SESSION_KEY]: {
      session: { access_token: 'tok', refresh_token: 'ref', expires_at: Math.floor(Date.now() / 1000) + 3600 },
      user: { id: 'u1', email: 'learner@example.com', email_confirmed_at: '2026-12-30T00:00:00Z' },
    },
  });

  let logoutHit = false;
  const mockFetch = async (url) => {
    logoutHit = url.endsWith('/auth/v1/logout?scope=local');
    return { ok: true, status: 204, async json() { return {}; } };
  };

  const ctrl = AuthCore.createAuthController({ storage, fetchImpl: mockFetch });
  const res = await ctrl.logout();
  assert.equal(res.ok, true);
  assert.equal(logoutHit, true);
  assert.equal(res.status.authenticated, false);
  assert.equal(storage.store.has(AuthCore.AUTH_SESSION_KEY), false);
  assert.equal(storage.store.get('local_notes_sentinel'), 'ALL_NOTES_AND_SCREENSHOTS_PRESERVED');
  assert.deepEqual(storage.store.get('snapnotes:settings'), { theme: 'system', panelWidth: 560 });
});

console.log(`ALL ${passed} EXTENSION AUTH TESTS PASSED.`);
