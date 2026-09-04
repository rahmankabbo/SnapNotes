/* SnapNotes — db.js
 * IndexedDB persistence. Database name ("snapnotes"), stores ("notebooks",
 * "snapshots") and key paths are identical to the v1 (Dexie) schema so
 * existing user data keeps working. v1 stored the note document as Tiptap
 * JSON — loadNotebook() migrates it to HTML on first read.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { C, util, log } = SN;

  let _db = null;

  function reqToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
    });
  }

  function createStores(db, oldTx) {
    if (!db.objectStoreNames.contains('notebooks')) {
      const st = db.createObjectStore('notebooks', { keyPath: 'videoId' });
      st.createIndex('updatedAt', 'updatedAt', { unique: false });
      st.createIndex('title', 'title', { unique: false });
    }
    if (!db.objectStoreNames.contains('snapshots')) {
      const st = db.createObjectStore('snapshots', { keyPath: 'id' });
      st.createIndex('videoId', 'videoId', { unique: false });
      st.createIndex('capturedAt', 'capturedAt', { unique: false });
    }
  }

  async function open() {
    if (_db) return _db;
    // Open at whatever version exists (v1/Dexie used its own versioning),
    // then upgrade only if the stores are missing.
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(C.DB_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onupgradeneeded = () => createStores(req.result);
    });
    if (db.objectStoreNames.contains('notebooks') && db.objectStoreNames.contains('snapshots')) {
      _db = db;
      return _db;
    }
    const nextVersion = db.version + 1;
    db.close();
    _db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(C.DB_NAME, nextVersion);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onupgradeneeded = () => createStores(req.result);
    });
    return _db;
  }

  function tx(db, store, mode, fn) {
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const st = t.objectStore(store);
      let out;
      Promise.resolve(fn(st)).then((r) => { out = r; }).catch(reject);
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error || new Error('IndexedDB transaction failed'));
      t.onabort = () => reject(t.error || new Error('IndexedDB transaction aborted'));
    });
  }

  /* ------------------------------------------- legacy Tiptap -> HTML ---- */

  function legacyMarks(text, marks) {
    let html = util.escapeHtml(text);
    for (const m of marks || []) {
      switch (m.type) {
        case 'bold': html = `<strong>${html}</strong>`; break;
        case 'italic': html = `<em>${html}</em>`; break;
        case 'underline': html = `<u>${html}</u>`; break;
        case 'strike': html = `<s>${html}</s>`; break;
        case 'code': html = `<code>${html}</code>`; break;
        case 'link': {
          const href = util.escapeHtml(m.attrs?.href || '');
          if (/^https?:\/\//i.test(href)) html = `<a href="${href}">${html}</a>`;
          break;
        }
        default: break;
      }
    }
    return html;
  }

  function legacyInline(nodes) {
    return (nodes || []).map((n) => {
      if (n.type === 'text') return legacyMarks(n.text || '', n.marks);
      if (n.type === 'hardBreak') return '<br>';
      if (n.type === 'image') {
        const src = String(n.attrs?.src || '');
        return /^https?:\/\//i.test(src) || src.startsWith('data:image/')
          ? `<img src="${util.escapeHtml(src)}" alt="">` : '';
      }
      return '';
    }).join('');
  }

  function legacyBlocks(nodes) {
    let out = '';
    for (const n of nodes || []) {
      switch (n.type) {
        case 'paragraph': out += `<p>${legacyInline(n.content)}</p>`; break;
        case 'heading': {
          const lvl = util.clamp(Number(n.attrs?.level) || 2, 1, 3);
          out += `<h${lvl}>${legacyInline(n.content)}</h${lvl}>`;
          break;
        }
        case 'bulletList':
          out += `<ul>${(n.content || []).map((li) => `<li>${legacyBlocks(li.content) || '<p></p>'}</li>`).join('')}</ul>`;
          break;
        case 'orderedList':
          out += `<ol>${(n.content || []).map((li) => `<li>${legacyBlocks(li.content) || '<p></p>'}</li>`).join('')}</ol>`;
          break;
        case 'taskList':
          out += `<ul class="sn-tasks">${(n.content || []).map((li) => {
            const checked = li.attrs?.checked ? ' checked=""' : '';
            return `<li class="sn-task"><input type="checkbox"${checked}> <span>${legacyBlocks(li.content) ? legacyInline(li.content?.[0]?.content) : ''}</span></li>`;
          }).join('')}</ul>`;
          break;
        case 'blockquote': out += `<blockquote>${legacyBlocks(n.content)}</blockquote>`; break;
        case 'codeBlock': {
          const txt = (n.content || []).map((c) => c.text || '').join('');
          out += `<pre><code>${util.escapeHtml(txt)}</code></pre>`;
          break;
        }
        case 'horizontalRule': out += '<hr>'; break;
        case 'snapshot': {
          const a = n.attrs || {};
          if (a.id) {
            out += `<figure class="sn-frame" data-frame-id="${util.escapeHtml(a.id)}" data-time="${Number(a.timeSec) || 0}">` +
              `<img alt="" data-frame-img="${util.escapeHtml(a.id)}">` +
              `<figcaption><span class="sn-ts" data-time="${Number(a.timeSec) || 0}" role="button" tabindex="0">${util.escapeHtml(a.label || util.fmtTime(Number(a.timeSec) || 0))}</span></figcaption>` +
              `</figure>`;
          }
          break;
        }
        default: break;
      }
    }
    return out;
  }

  /** Accepts v2 ({format:'html', html}) or v1 Tiptap JSON; returns HTML. */
  function docToHtml(doc) {
    if (!doc) return '';
    if (typeof doc === 'string') return doc;
    if (doc.format === 'html' && typeof doc.html === 'string') return doc.html;
    if (doc.type === 'doc' && Array.isArray(doc.content)) {
      try { return legacyBlocks(doc.content); }
      catch (e) { log.warn('legacy doc conversion failed', e); return ''; }
    }
    return '';
  }

  function htmlToPlainText(html) {
    const div = document.createElement('div');
    div.innerHTML = html;
    return (div.textContent || '').replace(/\s+/g, ' ').trim();
  }

  /* ---------------------------------------------------------- notebooks */

  SN.db = {
    docToHtml,

    async getNotebook(videoId) {
      try {
        const db = await open();
        return await tx(db, 'notebooks', 'readonly', (st) => reqToPromise(st.get(videoId)));
      } catch (e) { log.error('Failed to load notebook', videoId, e); return undefined; }
    },

    async putNotebook(nb) {
      const db = await open();
      return tx(db, 'notebooks', 'readwrite', (st) => reqToPromise(st.put(nb)));
    },

    /** Save (or delete when empty) the notebook for a video. */
    async saveNotebook(video, html) {
      const existing = await this.getNotebook(videoIdOf(video));
      const snaps = await this.listSnapshots(videoIdOf(video));
      const doc = { format: 'html', html };
      const empty = !htmlToPlainText(html) && !html.includes('data-frame-id') && snaps.length === 0;
      if (empty && !existing) return null;
      const record = {
        videoId: videoIdOf(video),
        url: video.url,
        title: video.title || existing?.title || 'YouTube video',
        channel: video.channel || existing?.channel || '',
        durationSec: video.durationSec || existing?.durationSec || 0,
        doc,
        plainText: htmlToPlainText(html),
        snapshotCount: snaps.length,
        updatedAt: Date.now(),
      };
      await this.putNotebook(record);
      return record;
    },

    async deleteNotebook(videoId) {
      const db = await open();
      await tx(db, 'notebooks', 'readwrite', (st) => reqToPromise(st.delete(videoId)));
      await tx(db, 'snapshots', 'readwrite', (st) => {
        const idx = st.index('videoId');
        return reqToPromise(idx.getAllKeys(videoId)).then((keys) =>
          Promise.all(keys.map((k) => reqToPromise(st.delete(k)))));
      });
    },

    async listNotebooks() {
      try {
        const db = await open();
        const all = await tx(db, 'notebooks', 'readonly', (st) => reqToPromise(st.getAll()));
        return (all || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      } catch (e) { log.error('Failed to list notebooks', e); return []; }
    },

    async clearAll() {
      const db = await open();
      await tx(db, 'notebooks', 'readwrite', (st) => reqToPromise(st.clear()));
      await tx(db, 'snapshots', 'readwrite', (st) => reqToPromise(st.clear()));
    },

    /* ------------------------------------------------------ snapshots */

    async addSnapshot(rec) {
      const db = await open();
      await tx(db, 'snapshots', 'readwrite', (st) => reqToPromise(st.add(rec)));
      SN.bus.emit('snapshots-changed', { videoId: rec.videoId });
    },

    async getSnapshot(id) {
      try {
        const db = await open();
        return await tx(db, 'snapshots', 'readonly', (st) => reqToPromise(st.get(id)));
      } catch (e) { log.error('Failed to load snapshot', id, e); return undefined; }
    },

    async listSnapshots(videoId) {
      try {
        const db = await open();
        const all = await tx(db, 'snapshots', 'readonly', (st) =>
          reqToPromise(st.index('videoId').getAll(videoId)));
        return (all || []).sort((a, b) => a.timeSec - b.timeSec || a.capturedAt - b.capturedAt);
      } catch (e) { log.error('Failed to list snapshots', videoId, e); return []; }
    },

    async updateSnapshotNote(id, note) {
      const db = await open();
      const rec = await tx(db, 'snapshots', 'readonly', (st) => reqToPromise(st.get(id)));
      if (!rec) return;
      rec.note = note;
      await tx(db, 'snapshots', 'readwrite', (st) => reqToPromise(st.put(rec)));
      SN.bus.emit('snapshots-changed', { videoId: rec.videoId });
    },

    async deleteSnapshot(id) {
      const db = await open();
      const rec = await tx(db, 'snapshots', 'readonly', (st) => reqToPromise(st.get(id)));
      if (!rec) return;
      await tx(db, 'snapshots', 'readwrite', (st) => reqToPromise(st.delete(id)));
      SN.bus.emit('snapshots-changed', { videoId: rec.videoId });
    },
  };

  function videoIdOf(video) { return typeof video === 'string' ? video : video.videoId; }
})();
