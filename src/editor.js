/* SnapNotes — editor.js
 * Rich-text note editor: a contenteditable surface with a clean command
 * layer (headings, lists, checklist, quote, code, links, images, divider,
 * undo/redo), paste sanitisation, timestamp chips and embedded frame cards.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { util, log, yt } = SN;

  const BLOCK_TAGS = ['p', 'h1', 'h2', 'h3', 'ul', 'ol', 'blockquote', 'pre', 'figure', 'hr', 'div'];

  /* ------------------------------------------------------ sanitiser ----- */

  function sanitizeNode(node, out) {
    if (node.nodeType === Node.TEXT_NODE) {
      out.push(document.createTextNode(node.nodeValue));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node;
    const tag = el.tagName.toLowerCase();

    const childrenOf = () => {
      const before = out.length;
      el.childNodes.forEach((c) => sanitizeNode(c, out));
      return out.splice(before);
    };

    switch (tag) {
      case 'b': case 'strong': wrap('strong'); break;
      case 'i': case 'em': wrap('em'); break;
      case 'u': wrap('u'); break;
      case 's': case 'strike': case 'del': wrap('s'); break;
      case 'code': case 'kbd': wrap('code'); break;
      case 'br': out.push(document.createElement('br')); break;
      case 'hr': out.push(document.createElement('hr')); break;
      case 'h1': case 'h2': case 'h3': block(tag); break;
      case 'h4': case 'h5': case 'h6': block('h3'); break;
      case 'p': case 'div': block('p'); break;
      case 'blockquote': block('blockquote'); break;
      case 'pre': {
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.textContent = el.textContent || '';
        pre.appendChild(code);
        out.push(pre);
        break;
      }
      case 'ul': {
        if (el.classList.contains('sn-tasks')) taskList();
        else list('ul');
        break;
      }
      case 'ol': list('ol'); break;
      case 'li': {
        const li = document.createElement('li');
        li.append(...childrenOf());
        out.push(li);
        break;
      }
      case 'a': {
        const href = String(el.getAttribute('href') || '');
        const kids = childrenOf();
        if (/^https?:\/\//i.test(href)) {
          const a = document.createElement('a');
          a.href = href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.append(...kids);
          out.push(a);
        } else out.push(...kids);
        break;
      }
      case 'img': {
        // Our own frame images carry data-frame-img and may legitimately
        // have no src yet (hydrated lazily from IndexedDB).
        const fid = el.getAttribute('data-frame-img');
        if (fid) {
          const img = document.createElement('img');
          img.setAttribute('data-frame-img', fid);
          img.alt = el.getAttribute('alt') || '';
          out.push(img);
          break;
        }
        const src = String(el.getAttribute('src') || '');
        if (/^https?:\/\//i.test(src) || src.startsWith('data:image/')) {
          const img = document.createElement('img');
          img.src = src;
          img.alt = el.getAttribute('alt') || '';
          out.push(img);
        }
        break;
      }
      case 'figure': {
        // Only our own frame figures survive.
        const fid = el.getAttribute('data-frame-id');
        if (fid) out.push(frameFigure({ id: fid, timeSec: Number(el.getAttribute('data-time')) || 0, label: el.querySelector('.sn-ts')?.textContent || '' }));
        else out.push(...childrenOf());
        break;
      }
      case 'span': {
        if (el.classList.contains('sn-ts')) {
          out.push(tsChip(Number(el.getAttribute('data-time')) || 0, el.textContent || ''));
        } else out.push(...childrenOf());
        break;
      }
      case 'input': break; // checkboxes handled via task list rebuild only
      case 'script': case 'style': case 'iframe': case 'object': case 'embed':
      case 'form': case 'button': case 'select': case 'textarea': break;
      case 'font': case 'center': out.push(...childrenOf()); break;
      default: {
        if (BLOCK_TAGS.includes(tag)) block('p');
        else out.push(...childrenOf());
      }
    }

    function wrap(t) {
      const w = document.createElement(t);
      w.append(...childrenOf());
      out.push(w);
    }
    function block(t) {
      const b = document.createElement(t);
      b.append(...childrenOf());
      out.push(b);
    }
    function list(t) {
      const l = document.createElement(t);
      el.childNodes.forEach((c) => {
        if (c.nodeType === Node.ELEMENT_NODE && c.tagName.toLowerCase() === 'li') {
          const li = document.createElement('li');
          const kids = [];
          c.childNodes.forEach((cc) => sanitizeNode(cc, kids));
          li.append(...kids);
          l.appendChild(li);
        }
      });
      if (l.childNodes.length) out.push(l);
    }
    function taskList() {
      const l = document.createElement('ul');
      l.className = 'sn-tasks';
      el.childNodes.forEach((c) => {
        if (c.nodeType !== Node.ELEMENT_NODE || c.tagName.toLowerCase() !== 'li') return;
        const li = document.createElement('li');
        li.className = 'sn-task';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.setAttribute('contenteditable', 'false');
        const orig = c.querySelector('input[type="checkbox"]');
        if (orig && (orig.checked || orig.hasAttribute('checked'))) cb.setAttribute('checked', '');
        li.appendChild(cb);
        li.appendChild(document.createTextNode(' '));
        const span = document.createElement('span');
        const kids = [];
        c.childNodes.forEach((cc) => {
          if (cc.nodeType === Node.ELEMENT_NODE && cc.tagName.toLowerCase() === 'input') return;
          sanitizeNode(cc, kids);
        });
        span.append(...kids);
        li.appendChild(span);
        l.appendChild(li);
      });
      if (l.childNodes.length) out.push(l);
    }
  }

  function sanitizeHtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const out = [];
    tpl.content.childNodes.forEach((n) => sanitizeNode(n, out));
    const frag = document.createElement('template');
    out.forEach((n) => frag.content.appendChild(n));
    return frag.innerHTML;
  }

  /* -------------------------------------------------- node factories ---- */

  function tsChip(sec, label) {
    const s = document.createElement('span');
    s.className = 'sn-ts';
    s.setAttribute('data-time', String(Math.max(0, Math.floor(sec))));
    s.setAttribute('contenteditable', 'false');
    s.setAttribute('role', 'button');
    s.setAttribute('tabindex', '0');
    s.title = 'Seek to ' + (label || util.fmtTime(sec));
    s.textContent = label || util.fmtTime(sec);
    return s;
  }

  function frameFigure(rec) {
    const fig = document.createElement('figure');
    fig.className = 'sn-frame';
    fig.setAttribute('contenteditable', 'false');
    fig.setAttribute('data-frame-id', rec.id);
    fig.setAttribute('data-time', String(Math.floor(rec.timeSec || 0)));
    const img = document.createElement('img');
    img.alt = `Frame at ${rec.label || util.fmtTime(rec.timeSec || 0)}`;
    img.setAttribute('data-frame-img', rec.id);
    fig.appendChild(img);
    const cap = document.createElement('figcaption');
    cap.appendChild(tsChip(rec.timeSec || 0, rec.label));
    fig.appendChild(cap);
    return fig;
  }

  /* -------------------------------------------------------- editor ------ */

  class RichEditor {
    constructor(root) {
      this.root = root;              // contenteditable element (in shadow DOM)
      this._objectUrls = new Map();  // frame id -> blob object URL
      this._onChange = util.debounce(() => this._emitChange(), 600);
      this._bind();
    }

    _bind() {
      this.root.addEventListener('input', () => this._onChange());
      this.root.addEventListener('paste', (e) => this._onPaste(e));
      this.root.addEventListener('click', (e) => this._onClick(e));
      this.root.addEventListener('keydown', (e) => this._onKeydown(e));
    }

    _emitChange() { SN.bus.emit('editor-changed', this.getHTML()); }

    focus() { this.root.focus(); }

    /** Selection that works inside our shadow root (Chrome + Safari). */
    _sel() {
      const root = this.root.getRootNode();
      return (root && typeof root.getSelection === 'function') ? root.getSelection() : document.getSelection();
    }

    saveSelection() {
      const sel = this._sel();
      if (sel?.rangeCount && this.root.contains(sel.anchorNode)) {
        this._savedRange = sel.getRangeAt(0).cloneRange();
      }
    }

    restoreSelection() {
      if (!this._savedRange) return;
      this.root.focus();
      const sel = this._sel();
      try {
        sel.removeAllRanges();
        sel.addRange(this._savedRange);
      } catch {}
      this._savedRange = null;
    }

    exec(cmd, value = null) {
      this.root.focus();
      try { document.execCommand(cmd, false, value); } catch (e) { log.warn('execCommand failed', cmd, e); }
      this._onChange();
    }

    /* -------------------------------------------------- content I/O ---- */

    setHTML(html) {
      this._releaseObjectUrls();
      this.root.innerHTML = sanitizeHtml(html) || '<p><br></p>';
      this.hydrateFrames();
    }

    getHTML() {
      const clone = this.root.cloneNode(true);
      // Object URLs are session-bound; strip them, keep data-frame-id refs.
      clone.querySelectorAll('img[data-frame-img]').forEach((img) => img.removeAttribute('src'));
      // Normalise checkbox state into attributes.
      clone.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        if (cb.checked) cb.setAttribute('checked', ''); else cb.removeAttribute('checked');
      });
      return sanitizeHtml(clone.innerHTML);
    }

    getPlainText() { return (this.root.textContent || '').replace(/\s+/g, ' ').trim(); }

    /* ----------------------------------------------------- frames ------- */

    async hydrateFrames() {
      const imgs = this.root.querySelectorAll('img[data-frame-img]');
      for (const img of imgs) {
        const id = img.getAttribute('data-frame-img');
        if (img.getAttribute('src')) continue;
        const url = await this._frameUrl(id);
        if (url) img.src = url;
        else {
          const fig = img.closest('figure.sn-frame');
          fig?.classList.add('sn-frame-missing');
          img.remove();
          const note = document.createElement('span');
          note.className = 'sn-frame-missing-note';
          note.textContent = 'Screenshot missing from storage';
          fig?.insertBefore(note, fig.firstChild);
        }
      }
    }

    async _frameUrl(id) {
      if (this._objectUrls.has(id)) return this._objectUrls.get(id);
      const rec = await SN.db.getSnapshot(id);
      if (!rec?.blob) return null;
      const url = URL.createObjectURL(rec.blob);
      this._objectUrls.set(id, url);
      return url;
    }

    _releaseObjectUrls() {
      this._objectUrls.forEach((u) => URL.revokeObjectURL(u));
      this._objectUrls.clear();
    }

    async insertFrame(rec) {
      const fig = frameFigure(rec);
      const url = await this._frameUrl(rec.id);
      if (url) fig.querySelector('img').src = url;
      this._insertNode(fig, true);
      this._onChange();
    }

    insertTimestamp(sec) {
      const chip = tsChip(sec);
      this._insertNode(chip, false);
      this._onChange();
    }

    _insertNode(node, isBlock) {
      this.root.focus();
      const sel = this._sel();
      if (!sel.rangeCount || !this.root.contains(sel.anchorNode)) {
        // No selection inside the editor: append at the end.
        this.root.appendChild(node);
        if (isBlock) this.root.appendChild(emptyP());
        return;
      }
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(node);
      if (isBlock) {
        const p = emptyP();
        node.after(p);
        range.setStart(p, 0);
      } else {
        range.setStartAfter(node);
      }
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }

    /* -------------------------------------------------- commands -------- */

    toggleHeading(level) {
      const current = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
      const target = `h${level}`;
      this.exec('formatBlock', current === target ? 'p' : target);
    }

    toggleQuote() {
      const current = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
      this.exec('formatBlock', current === 'blockquote' ? 'p' : 'blockquote');
    }

    toggleCodeBlock() {
      const current = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
      this.exec('formatBlock', current === 'pre' ? 'p' : 'pre');
    }

    insertChecklist() {
      this.exec('insertHTML',
        '<ul class="sn-tasks"><li class="sn-task"><input type="checkbox" contenteditable="false"> <span>Task</span></li></ul><p><br></p>');
    }

    insertLink(href) {
      if (!/^https?:\/\//i.test(href)) return false;
      this.restoreSelection();
      const sel = this._sel();
      if (sel.rangeCount && !sel.isCollapsed && this.root.contains(sel.anchorNode)) {
        this.exec('createLink', href);
        // execCommand doesn't set target/rel — patch the created anchor.
        this.root.querySelectorAll('a:not([target])').forEach((a) => {
          a.target = '_blank'; a.rel = 'noopener noreferrer';
        });
      } else {
        this.exec('insertHTML', `<a href="${util.escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${util.escapeHtml(href)}</a>`);
      }
      return true;
    }

    insertImage(src) {
      if (!/^https?:\/\//i.test(src) && !src.startsWith('data:image/')) return false;
      this.restoreSelection();
      this.exec('insertImage', src);
      return true;
    }

    /* -------------------------------------------------- toolbar state --- */

    commandStates() {
      const safe = (fn) => { try { return fn(); } catch { return false; } };
      const block = String(safe(() => document.queryCommandValue('formatBlock')) || '').toLowerCase();
      return {
        bold: safe(() => document.queryCommandState('bold')),
        italic: safe(() => document.queryCommandState('italic')),
        underline: safe(() => document.queryCommandState('underline')),
        strike: safe(() => document.queryCommandState('strikeThrough')),
        ul: safe(() => document.queryCommandState('insertUnorderedList')),
        ol: safe(() => document.queryCommandState('insertOrderedList')),
        h1: block === 'h1', h2: block === 'h2', h3: block === 'h3',
        quote: block === 'blockquote',
        code: block === 'pre',
      };
    }

    /* ------------------------------------------------------ events ------ */

    _onPaste(e) {
      e.preventDefault();
      const cd = e.clipboardData;
      const html = cd?.getData('text/html');
      const text = cd?.getData('text/plain') || '';
      if (html) {
        this.exec('insertHTML', sanitizeHtml(html));
      } else if (text) {
        const safe = util.escapeHtml(text).replace(/\r?\n/g, '<br>');
        this.exec('insertHTML', safe);
      }
    }

    _onClick(e) {
      const ts = e.target.closest?.('.sn-ts');
      if (ts) {
        e.preventDefault();
        yt.seek(Number(ts.getAttribute('data-time')) || 0);
        return;
      }
      const img = e.target.closest?.('figure.sn-frame img');
      if (img) {
        const fig = img.closest('figure.sn-frame');
        SN.bus.emit('open-lightbox', {
          id: fig.getAttribute('data-frame-id'),
          timeSec: Number(fig.getAttribute('data-time')) || 0,
        });
        return;
      }
      const cb = e.target.closest?.('.sn-tasks input[type="checkbox"]');
      if (cb) {
        // Let the native toggle happen, then persist.
        setTimeout(() => this._onChange(), 0);
        return;
      }
      const a = e.target.closest?.('a[href]');
      if (a) {
        e.preventDefault();
        window.open(a.href, '_blank', 'noopener');
      }
    }

    _onKeydown(e) {
      // Enter on a timestamp chip seeks (keyboard accessibility).
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('sn-ts')) {
        e.preventDefault();
        yt.seek(Number(e.target.getAttribute('data-time')) || 0);
        return;
      }
      // Tab inside a code block: indent instead of moving focus.
      if (e.key === 'Tab') {
        let block = '';
        try { block = String(document.queryCommandValue('formatBlock') || '').toLowerCase(); } catch {}
        if (block === 'pre') {
          e.preventDefault();
          this.exec('insertText', '  ');
        }
      }
    }

    destroy() { this._releaseObjectUrls(); }
  }

  function emptyP() {
    const p = document.createElement('p');
    p.appendChild(document.createElement('br'));
    return p;
  }

  SN.RichEditor = RichEditor;
  SN.editorSanitize = sanitizeHtml;
})();
