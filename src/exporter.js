/* SnapNotes — exporter.js
 * Export the current notebook as PDF / Markdown (zip) / HTML / JSON.
 * Download routing (background `snapnotes/download` -> chrome.downloads
 * with an <a download> fallback) is unchanged from v1, as is the
 * "SnapNotes - <title> - YYYY-MM-DD" filename convention.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { util, log, db } = SN;

  class ExportError extends Error { constructor(m) { super(m); this.name = 'ExportError'; } }

  /* ------------------------------------------- HTML -> structured doc --- */

  function inlineRuns(node, style, out) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.nodeValue.replace(/\s+/g, ' ');
      if (text) out.push({ ...style, text });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') { out.push({ ...style, text: '\n' }); return; }
    if (tag === 'img') {
      if (!el.hasAttribute('data-frame-img')) out.push({ ...style, text: '[image]' });
      return;
    }
    const next = { ...style };
    if (tag === 'strong' || tag === 'b') next.bold = true;
    if (tag === 'em' || tag === 'i') next.italic = true;
    if (tag === 'u') next.underline = true;
    if (tag === 's' || tag === 'strike' || tag === 'del') next.strike = true;
    if (tag === 'code') next.code = true;
    if (tag === 'a') next.link = el.getAttribute('href') || null;
    if (el.classList?.contains('sn-ts')) {
      out.push({ ...style, text: el.textContent, timeSec: Number(el.getAttribute('data-time')) || 0, chip: true });
      return;
    }
    el.childNodes.forEach((c) => inlineRuns(c, next, out));
  }

  function runsOf(el) {
    const out = [];
    el.childNodes.forEach((c) => inlineRuns(c, {
      bold: false, italic: false, underline: false, strike: false, code: false, link: null,
    }, out));
    // Merge adjacent identical-style runs.
    return out.reduce((acc, r) => {
      const last = acc[acc.length - 1];
      if (last && !last.chip && !r.chip &&
          last.bold === r.bold && last.italic === r.italic && last.underline === r.underline &&
          last.strike === r.strike && last.code === r.code && last.link === r.link) {
        last.text += r.text;
      } else acc.push({ ...r });
      return acc;
    }, []);
  }

  function parseBlocks(container) {
    const blocks = [];
    const walk = (el) => {
      const tag = el.tagName.toLowerCase();
      switch (tag) {
        case 'h1': case 'h2': case 'h3':
          blocks.push({ type: 'heading', level: Number(tag[1]), runs: runsOf(el) });
          break;
        case 'p': case 'div': {
          // Frame figures may sit inside paragraphs after edits.
          const figs = el.querySelectorAll(':scope > figure.sn-frame');
          if (figs.length && !el.textContent.trim()) { figs.forEach((f) => walk(f)); break; }
          blocks.push({ type: 'paragraph', runs: runsOf(el) });
          break;
        }
        case 'blockquote': blocks.push({ type: 'quote', runs: runsOf(el) }); break;
        case 'pre': blocks.push({ type: 'code', text: el.textContent || '' }); break;
        case 'hr': blocks.push({ type: 'divider' }); break;
        case 'ul': {
          const tasks = el.classList.contains('sn-tasks');
          const items = [...el.children]
            .filter((li) => li.tagName?.toLowerCase() === 'li')
            .map((li) => ({
              runs: runsOf(li),
              checked: tasks ? !!li.querySelector('input[type="checkbox"][checked], input[type="checkbox"]:checked') : undefined,
            }));
          blocks.push({ type: tasks ? 'tasks' : 'bullets', items });
          break;
        }
        case 'ol': {
          const items = [...el.children]
            .filter((li) => li.tagName?.toLowerCase() === 'li')
            .map((li) => ({ runs: runsOf(li) }));
          blocks.push({ type: 'numbers', items });
          break;
        }
        case 'figure': {
          const id = el.getAttribute('data-frame-id');
          if (id) blocks.push({ type: 'frame', id, timeSec: Number(el.getAttribute('data-time')) || 0 });
          break;
        }
        default: break;
      }
    };
    [...container.children].forEach(walk);
    return blocks;
  }

  function plainOfRuns(runs) { return runs.map((r) => r.text).join('').replace(/[ \t]+\n/g, '\n').trim(); }

  /* -------------------------------------------------- export payload ---- */

  async function buildExport(videoId) {
    const html = SN.editor ? SN.editor.getHTML() : SN.db.docToHtml((await db.getNotebook(videoId))?.doc);
    const nb = await db.getNotebook(videoId);
    if (!html && !nb) throw new ExportError('There are no notes for this video yet.');

    const live = SN.state.video;
    const meta = live && live.videoId === videoId ? live : nb
      ? { videoId: nb.videoId, url: nb.url, title: nb.title, channel: nb.channel, durationSec: nb.durationSec }
      : { videoId, url: SN.yt.watchUrl(videoId), title: 'YouTube video', channel: '', durationSec: 0 };

    const tpl = document.createElement('template');
    tpl.innerHTML = html || '';
    const blocks = parseBlocks(tpl.content);

    // Frames referenced by the doc + orphans (e.g. auto captures) appended.
    const referenced = new Set(blocks.filter((b) => b.type === 'frame').map((b) => b.id));
    const allSnaps = await db.listSnapshots(videoId);
    const orphans = allSnaps.filter((s) => !referenced.has(s.id));
    const finalBlocks = [...blocks];
    if (orphans.length) {
      finalBlocks.push({ type: 'heading', level: 2, runs: [{ text: 'Captured frames', bold: true, italic: false, underline: false, strike: false, code: false, link: null }] });
      for (const s of orphans) {
        finalBlocks.push({ type: 'frame', id: s.id, timeSec: s.timeSec });
        if (s.note?.trim()) {
          finalBlocks.push({ type: 'paragraph', runs: [{ text: s.note.trim(), bold: false, italic: false, underline: false, strike: false, code: false, link: null }] });
        }
      }
    }

    const snapMap = new Map();
    for (const b of finalBlocks) {
      if (b.type !== 'frame' || snapMap.has(b.id)) continue;
      const rec = await db.getSnapshot(b.id);
      if (rec?.blob) {
        snapMap.set(b.id, { record: rec, dataUrl: await util.blobToDataURL(rec.blob) });
      }
    }

    return { meta, exportedAt: Date.now(), html, blocks: finalBlocks, snapshots: snapMap };
  }

  /* ------------------------------------------------------------ PDF ----- */

  const PDF = {
    margin: 54, top: 62, bottomPad: 58,
    color: {
      brand: [10, 132, 255],
      text: [28, 28, 30],
      muted: [110, 110, 115],
      faint: [142, 142, 147],
      border: [210, 210, 215],
      chipBg: [240, 244, 255],
    },
  };

  async function embedFonts(doc) {
    const fonts = [
      ['DejaVuSans.ttf', 'normal'],
      ['DejaVuSans-Bold.ttf', 'bold'],
      ['DejaVuSans-Oblique.ttf', 'italic'],
      ['DejaVuSans-BoldOblique.ttf', 'bolditalic'],
    ];
    try {
      await Promise.all(fonts.map(async ([file, style]) => {
        const res = await fetch(chrome.runtime.getURL(`fonts/${file}`));
        if (!res.ok) throw new Error(`font fetch failed: ${file}`);
        const buf = new Uint8Array(await res.arrayBuffer());
        let bin = '';
        for (let i = 0; i < buf.length; i += 32768) {
          bin += String.fromCharCode(...buf.subarray(i, i + 32768));
        }
        doc.addFileToVFS(file, btoa(bin));
        doc.addFont(file, 'DejaVuSans', style);
      }));
      return true;
    } catch (e) {
      log.warn('PDF: falling back to Helvetica', e);
      return false;
    }
  }

  class PdfWriter {
    constructor(doc, family, unicode) {
      this.doc = doc;
      this.family = family;
      this.unicode = unicode;
      this.w = doc.internal.pageSize.getWidth();
      this.h = doc.internal.pageSize.getHeight();
      this.cw = this.w - 2 * PDF.margin;
      this.y = PDF.top;
    }

    get bottom() { return this.h - PDF.bottomPad; }

    ensure(space) {
      if (this.y + space > this.bottom) { this.doc.addPage(); this.y = PDF.top; }
    }

    text(t) { return this.unicode ? t : t.replace(/[^\x00-\xFF]/g, '?'); }

    setFont(run, size) {
      const fam = run.code ? 'courier' : this.family;
      const style = run.bold && run.italic ? 'bolditalic' : run.bold ? 'bold' : run.italic ? 'italic' : 'normal';
      try { this.doc.setFont(fam, style); } catch { this.doc.setFont(this.family === 'courier' ? 'helvetica' : this.family, 'normal'); }
      this.doc.setFontSize(size);
    }

    writeRuns(runs, { size, lineHeight, spacingBefore = 0, spacingAfter = 0, indent = 0, color = PDF.color.text }) {
      const nonEmpty = runs.filter((r) => r.text !== '');
      if (!nonEmpty.length) return;
      this.y += spacingBefore;
      let x = PDF.margin + indent;
      let lineTop = this.y + size * 0.8;
      const maxX = PDF.margin + this.cw;
      this.ensure(size * 1.6);

      const newLine = () => {
        this.y = lineTop + (lineHeight - size * 0.8);
        this.ensure(lineHeight);
        lineTop = this.y + size * 0.8;
        x = PDF.margin + indent;
      };

      for (const run of nonEmpty) {
        this.setFont(run, size);
        this.doc.setTextColor(...(run.chip ? PDF.color.brand : color));
        const parts = run.text.split('\n');
        parts.forEach((part, pi) => {
          if (pi > 0) newLine();
          for (const word of part.split(/(\s+)/)) {
            if (!word) continue;
            const wWidth = this.doc.getTextWidth(this.text(word));
            if (x + wWidth > maxX && x > PDF.margin + indent && word.trim()) newLine();
            const tx = this.text(word);
            if (run.link) this.doc.textWithLink(tx, x, lineTop, { url: run.link });
            else this.doc.text(tx, x, lineTop);
            if (run.underline || run.strike) {
              const wy = run.underline ? lineTop + 1.2 : lineTop - size * 0.28;
              this.doc.setDrawColor(...color);
              this.doc.setLineWidth(0.6);
              this.doc.line(x, wy, x + wWidth, wy);
            }
            x += wWidth;
          }
        });
      }
      this.y = lineTop + spacingAfter;
    }

    header(data) {
      const { doc } = this;
      const { meta } = data;
      this.setFont({ bold: true }, 9);
      doc.setTextColor(...PDF.color.brand);
      doc.text('S N A P N O T E S', PDF.margin, this.y + 8);
      this.y += 22;
      this.writeRuns([{ text: meta.title, bold: true }], { size: 19, lineHeight: 25, spacingAfter: 6 });
      const sub = [meta.channel, meta.durationSec > 0 ? util.fmtTime(meta.durationSec) : ''].filter(Boolean).join('  ·  ');
      if (sub) {
        this.setFont({}, 10.5);
        doc.setTextColor(...PDF.color.muted);
        doc.text(this.text(sub), PDF.margin, this.y + 9);
        this.y += 17;
      }
      this.setFont({}, 9.5);
      doc.setTextColor(...PDF.color.brand);
      doc.textWithLink(meta.url, PDF.margin, this.y + 8, { url: meta.url });
      this.y += 15;
      this.setFont({}, 8.5);
      doc.setTextColor(...PDF.color.faint);
      doc.text(this.text(`Exported ${util.fmtDate(data.exportedAt)}`), PDF.margin, this.y + 7);
      this.y += 17;
      doc.setDrawColor(...PDF.color.border);
      doc.setLineWidth(1);
      doc.line(PDF.margin, this.y, this.w - PDF.margin, this.y);
      this.y += 18;
    }

    footers(data) {
      const { doc } = this;
      const n = doc.getNumberOfPages();
      for (let p = 1; p <= n; p += 1) {
        doc.setPage(p);
        this.setFont({}, 8.5);
        doc.setTextColor(...PDF.color.faint);
        const y = this.h - 26;
        const title = data.meta.title.length > 64 ? data.meta.title.slice(0, 63) + '…' : data.meta.title;
        doc.text(this.text(`SnapNotes — ${title}`), PDF.margin, y);
        const label = `Page ${p} of ${n}`;
        doc.text(label, this.w - PDF.margin - doc.getTextWidth(label), y);
      }
    }

    async frame(block, data, opts) {
      const entry = data.snapshots.get(block.id);
      const label = entry ? entry.record.label : util.fmtTime(block.timeSec);
      if (!entry) {
        this.writeRuns([{ text: `[frame at ${label} — missing from storage]`, italic: true }],
          { size: 9.5, lineHeight: 13, spacingBefore: 3, spacingAfter: 3, color: PDF.color.faint });
        return;
      }
      const maxW = this.cw * 0.62;
      const maxH = 240;
      let w = maxW;
      let h = (entry.record.height / entry.record.width) * w;
      if (h > maxH) { h = maxH; w = (entry.record.width / entry.record.height) * h; }
      this.ensure(h + 26);
      let drewImage = false;
      if (opts.includeScreenshots) {
        try {
          const img = await this._reencode(entry.dataUrl, opts.imageQuality);
          this.doc.addImage(img, 'JPEG', PDF.margin, this.y, w, h, undefined, 'FAST');
          drewImage = true;
        } catch (e) { log.warn('pdf image failed', e); }
      }
      if (!drewImage && !opts.includeScreenshots) {
        this.doc.setDrawColor(...PDF.color.border);
        this.doc.setFillColor(246, 246, 248);
        this.doc.roundedRect(PDF.margin, this.y, w, 40, 3, 3, 'FD');
        this.setFont({}, 9);
        this.doc.setTextColor(...PDF.color.muted);
        this.doc.text(this.text(`Screenshot at ${label}`), PDF.margin + 10, this.y + 24);
        h = 40;
      }
      if (opts.includeTimestamps) {
        this.setFont({ bold: true }, 9);
        this.doc.setTextColor(...PDF.color.brand);
        const ty = this.y + h + 12;
        const marker = this.unicode ? '▶  ' : '>  ';
        this.doc.textWithLink(`${marker}${label}`, PDF.margin, ty, { url: `${data.meta.url}&t=${Math.floor(block.timeSec)}s` });
        this.y = ty + 8;
      } else {
        this.y += h + 8;
      }
      if (entry.record.note?.trim() && opts.includeNotes) {
        this.writeRuns([{ text: entry.record.note.trim(), italic: true }],
          { size: 9.5, lineHeight: 13.5, spacingAfter: 4, color: PDF.color.muted });
      }
      this.y += 4;
    }

    /** Downscale/re-encode via canvas to control PDF size + quality. */
    _reencode(dataUrl, quality) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1280;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(2, Math.round(img.width * scale));
          const h = Math.max(2, Math.round(img.height * scale));
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d', { alpha: false });
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL('image/jpeg', util.clamp(quality, 0.3, 0.95)));
        };
        img.onerror = reject;
        img.src = dataUrl;
      });
    }

    async blocks(list, data, opts) {
      for (const b of list) {
        switch (b.type) {
          case 'heading': {
            const size = b.level === 1 ? 16.5 : b.level === 2 ? 14 : 12;
            this.writeRuns(b.runs.map((r) => ({ ...r, bold: true })),
              { size, lineHeight: size * 1.35, spacingBefore: 12, spacingAfter: 4 });
            break;
          }
          case 'paragraph':
            this.writeRuns(b.runs, { size: 10.5, lineHeight: 15.5, spacingBefore: 3, spacingAfter: 3 });
            break;
          case 'quote':
            this.writeRuns(b.runs.map((r) => ({ ...r, italic: true })),
              { size: 10.5, lineHeight: 15.5, spacingBefore: 4, spacingAfter: 4, indent: 14, color: PDF.color.muted });
            break;
          case 'code': {
            const runs = [{ text: b.text.replace(/\n$/, ''), code: true }];
            this.ensure(20);
            this.doc.setDrawColor(...PDF.color.border);
            this.doc.setFillColor(247, 247, 249);
            const lines = b.text.split('\n').length;
            const boxH = lines * 12.6 + 12;
            this.ensure(boxH);
            this.doc.roundedRect(PDF.margin, this.y, this.cw, boxH, 4, 4, 'FD');
            const keepY = this.y;
            this.y += 7;
            this.writeRuns(runs, { size: 9, lineHeight: 12.6, color: PDF.color.text });
            this.y = Math.max(this.y, keepY + boxH) + 8;
            break;
          }
          case 'bullets':
            for (const item of b.items) {
              this.writeRuns([{ text: '•  ' }, ...item.runs],
                { size: 10.5, lineHeight: 15, spacingBefore: 1.5, spacingAfter: 1.5, indent: 10 });
            }
            this.y += 3;
            break;
          case 'numbers':
            b.items.forEach((item, i) => {
              this.writeRuns([{ text: `${i + 1}.  `, bold: true }, ...item.runs],
                { size: 10.5, lineHeight: 15, spacingBefore: 1.5, spacingAfter: 1.5, indent: 10 });
            });
            this.y += 3;
            break;
          case 'tasks':
            for (const item of b.items) {
              this.writeRuns([{ text: item.checked ? '☑  ' : '☐  ' }, ...item.runs],
                { size: 10.5, lineHeight: 15, spacingBefore: 1.5, spacingAfter: 1.5, indent: 10 });
            }
            this.y += 3;
            break;
          case 'divider':
            this.ensure(14);
            this.doc.setDrawColor(...PDF.color.border);
            this.doc.setLineWidth(0.7);
            this.doc.line(PDF.margin + 30, this.y + 6, this.w - PDF.margin - 30, this.y + 6);
            this.y += 14;
            break;
          case 'frame':
            await this.frame(b, data, opts);
            break;
          default: break;
        }
      }
    }
  }

  async function exportPdf(data, opts) {
    const jsPDF = window.jspdf?.jsPDF;
    if (!jsPDF) throw new ExportError('PDF engine unavailable — please reload the extension.');
    const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
    const unicode = await embedFonts(doc);
    const writer = new PdfWriter(doc, unicode ? 'DejaVuSans' : 'helvetica', unicode);
    writer.header(data);
    // Frames participate only when screenshots or timestamps are wanted;
    // every other block follows the "include notes" toggle.
    const blocks = data.blocks.filter((b) => (
      b.type === 'frame'
        ? (opts.includeScreenshots || opts.includeTimestamps)
        : opts.includeNotes
    ));
    await writer.blocks(blocks, data, opts);
    writer.footers(data);
    return doc.output('blob');
  }

  /* -------------------------------------------------------- Markdown ---- */

  function mdRuns(runs, meta) {
    return runs.map((r) => {
      let t = r.text;
      if (r.chip) t = `[▶ ${r.text}](${meta.url}&t=${r.timeSec || 0}s)`;
      if (r.code) t = '`' + t + '`';
      if (r.bold) t = '**' + t + '**';
      if (r.italic) t = '*' + t + '*';
      if (r.strike) t = '~~' + t + '~~';
      if (r.link) t = `[${t}](${r.link})`;
      return t;
    }).join('');
  }

  async function exportMarkdown(data) {
    const files = [];
    const lines = [];
    lines.push(`# ${data.meta.title}`, '');
    const sub = [data.meta.channel, data.meta.durationSec > 0 ? util.fmtTime(data.meta.durationSec) : '', `[Watch on YouTube](${data.meta.url})`].filter(Boolean).join(' · ');
    lines.push(sub, `Exported ${util.fmtDate(data.exportedAt)}`, '', '---', '');

    let imgN = 0;
    for (const b of data.blocks) {
      switch (b.type) {
        case 'heading': lines.push(`${'#'.repeat(b.level + 1)} ${plainOfRuns(b.runs)}`, ''); break;
        case 'paragraph': lines.push(mdRuns(b.runs, data.meta), ''); break;
        case 'quote': lines.push(mdRuns(b.runs, data.meta).split('\n').map((l) => '> ' + l).join('\n'), ''); break;
        case 'code': lines.push('```', b.text.replace(/\n$/, ''), '```', ''); break;
        case 'bullets': b.items.forEach((i) => lines.push('- ' + mdRuns(i.runs, data.meta))); lines.push(''); break;
        case 'numbers': b.items.forEach((i, n) => lines.push(`${n + 1}. ` + mdRuns(i.runs, data.meta))); lines.push(''); break;
        case 'tasks': b.items.forEach((i) => lines.push(`- [${i.checked ? 'x' : ' '}] ` + mdRuns(i.runs, data.meta))); lines.push(''); break;
        case 'divider': lines.push('---', ''); break;
        case 'frame': {
          const entry = data.snapshots.get(b.id);
          const label = entry ? entry.record.label : util.fmtTime(b.timeSec);
          if (entry) {
            imgN += 1;
            const name = `frame-${String(imgN).padStart(2, '0')}-${Math.floor(b.timeSec)}s.jpg`;
            files.push({ name: `images/${name}`, data: SN.zip.dataUrlToBytes(entry.dataUrl) });
            lines.push(`![Frame at ${label}](images/${name})`, '', `[▶ ${label}](${data.meta.url}&t=${Math.floor(b.timeSec)}s)`, '');
          } else {
            lines.push(`*[frame at ${label} — missing from storage]*`, '');
          }
          if (entry?.record.note?.trim()) lines.push(`> ${entry.record.note.trim()}`, '');
          break;
        }
        default: break;
      }
    }
    files.unshift({ name: 'notes.md', data: lines.join('\n') });
    return SN.zip.buildZip(files);
  }

  /* ------------------------------------------------------------ HTML ---- */

  const HTML_CSS = `
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #f5f5f7; color: #1d1d1f;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.6; }
    main { max-width: 720px; margin: 0 auto; padding: 48px 24px 96px; }
    .doc-header { margin-bottom: 32px; padding-bottom: 24px; border-bottom: 1px solid #d2d2d7; }
    .brand { color: #0a84ff; font-weight: 700; font-size: 11px; letter-spacing: .35em; margin: 0 0 10px; }
    h1 { font-size: 28px; line-height: 1.25; margin: 0 0 8px; letter-spacing: -0.02em; }
    .meta { color: #6e6e73; font-size: 14px; margin: 4px 0; }
    .meta a { color: #0a84ff; text-decoration: none; }
    .exported { color: #8e8e93; font-size: 12px; }
    h2 { font-size: 20px; margin: 28px 0 8px; } h3 { font-size: 17px; margin: 24px 0 6px; }
    p { margin: 8px 0; }
    blockquote { margin: 12px 0; padding: 4px 16px; border-left: 3px solid #d2d2d7; color: #6e6e73; font-style: italic; }
    pre { background: #fff; border: 1px solid #e4e4e8; border-radius: 10px; padding: 14px 16px; overflow-x: auto; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .92em; }
    a { color: #0a84ff; }
    img { max-width: 100%; }
    .sn-ts { display: inline-block; padding: 1px 8px; border-radius: 999px; background: #eef4ff;
      color: #0a84ff; font: 600 12px/1.7 ui-monospace, Menlo, monospace; text-decoration: none; }
    ul.sn-tasks { list-style: none; padding-left: 4px; }
    ul.sn-tasks li { display: flex; gap: 8px; align-items: baseline; }
    figure.sn-frame { margin: 18px 0; }
    figure.sn-frame img { border-radius: 12px; border: 1px solid #e4e4e8; display: block; max-width: 480px; }
    figure.sn-frame figcaption { margin-top: 8px; }
    .frame-note { color: #6e6e73; font-style: italic; font-size: 14px; margin: 4px 0 0; }
    hr { border: none; border-top: 1px solid #d2d2d7; margin: 24px 40px; }
    @media (prefers-color-scheme: dark) {
      :root { color-scheme: dark; }
      body { background: #161618; color: #f5f5f7; }
      .doc-header { border-color: #38383d; }
      .meta { color: #a1a1a6; } .exported { color: #8e8e93; }
      pre { background: #1d1d1f; border-color: #38383d; }
      blockquote { border-color: #38383d; color: #a1a1a6; }
      figure.sn-frame img { border-color: #38383d; }
      .sn-ts { background: rgba(10,132,255,.16); }
      hr { border-color: #38383d; }
      .frame-note { color: #a1a1a6; }
    }`;

  function exportHtml(data) {
    const esc = util.escapeHtml;
    const parts = [];
    for (const b of data.blocks) {
      switch (b.type) {
        case 'heading': parts.push(`<h${b.level + 1}>${runsToHtml(b.runs, data.meta)}</h${b.level + 1}>`); break;
        case 'paragraph': parts.push(`<p>${runsToHtml(b.runs, data.meta)}</p>`); break;
        case 'quote': parts.push(`<blockquote><p>${runsToHtml(b.runs, data.meta)}</p></blockquote>`); break;
        case 'code': parts.push(`<pre><code>${esc(b.text.replace(/\n$/, ''))}</code></pre>`); break;
        case 'bullets': parts.push(`<ul>${b.items.map((i) => `<li>${runsToHtml(i.runs, data.meta)}</li>`).join('')}</ul>`); break;
        case 'numbers': parts.push(`<ol>${b.items.map((i) => `<li>${runsToHtml(i.runs, data.meta)}</li>`).join('')}</ol>`); break;
        case 'tasks':
          parts.push(`<ul class="sn-tasks">${b.items.map((i) =>
            `<li><input type="checkbox" disabled${i.checked ? ' checked' : ''}> <span>${runsToHtml(i.runs, data.meta)}</span></li>`).join('')}</ul>`);
          break;
        case 'divider': parts.push('<hr>'); break;
        case 'frame': {
          const entry = data.snapshots.get(b.id);
          const label = entry ? entry.record.label : util.fmtTime(b.timeSec);
          const seek = `${data.meta.url}&t=${Math.floor(b.timeSec)}s`;
          if (entry) {
            parts.push(`<figure class="sn-frame"><img src="${entry.dataUrl}" alt="Frame at ${esc(label)}">` +
              `<figcaption><a class="sn-ts" href="${esc(seek)}">▶ ${esc(label)}</a>` +
              (entry.record.note?.trim() ? `<p class="frame-note">${esc(entry.record.note.trim())}</p>` : '') +
              `</figcaption></figure>`);
          } else {
            parts.push(`<p><em>[frame at ${esc(label)} — missing from storage]</em></p>`);
          }
          break;
        }
        default: break;
      }
    }
    const sub = [
      data.meta.channel ? esc(data.meta.channel) : null,
      data.meta.durationSec > 0 ? util.fmtTime(data.meta.durationSec) : null,
      `<a href="${esc(data.meta.url)}">Watch on YouTube</a>`,
    ].filter(Boolean).join(' &nbsp;·&nbsp; ');
    const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(data.meta.title)} — SnapNotes</title>
<style>${HTML_CSS}</style>
</head>
<body>
<main>
  <header class="doc-header">
    <p class="brand">S N A P N O T E S</p>
    <h1>${esc(data.meta.title)}</h1>
    <p class="meta">${sub}</p>
    <p class="meta exported">Exported ${esc(util.fmtDate(data.exportedAt))}</p>
  </header>
${parts.join('\n')}
</main>
</body>
</html>`;
    return new Blob([page], { type: 'text/html' });
  }

  function runsToHtml(runs, meta) {
    return runs.map((r) => {
      let t = util.escapeHtml(r.text).replace(/\n/g, '<br>');
      if (r.chip) {
        const url = meta.url;
        return `<a class="sn-ts" href="${util.escapeHtml(`${url}&t=${r.timeSec || 0}s`)}">▶ ${t}</a>`;
      }
      if (r.code) t = `<code>${t}</code>`;
      if (r.bold) t = `<strong>${t}</strong>`;
      if (r.italic) t = `<em>${t}</em>`;
      if (r.underline) t = `<u>${t}</u>`;
      if (r.strike) t = `<s>${t}</s>`;
      if (r.link) t = `<a href="${util.escapeHtml(r.link)}">${t}</a>`;
      return t;
    }).join('');
  }

  /* ------------------------------------------------------------ JSON ---- */

  function exportJson(data) {
    const payload = {
      format: 'snapnotes.notebook.v2',
      exportedAt: new Date(data.exportedAt).toISOString(),
      video: data.meta,
      doc: { format: 'html', html: data.html },
      snapshots: [...data.snapshots.values()].map(({ record, dataUrl }) => ({
        id: record.id, timeSec: record.timeSec, label: record.label,
        capturedAt: record.capturedAt, width: record.width, height: record.height,
        origin: record.origin, note: record.note || '', dataUrl,
      })),
    };
    return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  }

  /* --------------------------------------------------------- download --- */

  async function downloadBlob(blob, filename) {
    if (blob.size <= 25165824 && util.runtimeAlive()) {
      try {
        const url = await util.blobToDataURL(blob);
        const res = await chrome.runtime.sendMessage({ kind: 'snapnotes/download', url, filename: `SnapNotes/${filename}` });
        if (res?.ok) return;
        log.warn('Background download declined, falling back to anchor', res);
      } catch (e) {
        log.warn('Background download unavailable, falling back to anchor', e);
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function filename(meta, ext) {
    return `SnapNotes - ${util.fileSlug(meta.title)} - ${util.fmtDateSlug()}.${ext}`;
  }

  /* ------------------------------------------------------------- API ---- */

  SN.exporter = {
    ExportError,

    /**
     * options (PDF): { includeScreenshots, includeTimestamps, includeNotes, imageQuality }
     */
    async export(videoId, format, options = {}) {
      const opts = {
        includeScreenshots: options.includeScreenshots !== false,
        includeTimestamps: options.includeTimestamps !== false,
        includeNotes: options.includeNotes !== false,
        imageQuality: Number.isFinite(options.imageQuality) ? util.clamp(options.imageQuality, 0.3, 0.95) : 0.8,
      };
      const data = await buildExport(videoId);
      let blob; let ext = format;
      switch (format) {
        case 'pdf': blob = await exportPdf(data, opts); break;
        case 'markdown': blob = await exportMarkdown(data); ext = 'zip'; break;
        case 'html': blob = exportHtml(data); break;
        case 'json': blob = exportJson(data); break;
        default: throw new ExportError(`Unknown export format: ${format}`);
      }
      await downloadBlob(blob, filename(data.meta, ext));
      return true;
    },

    FORMAT_LABELS: { pdf: 'PDF', markdown: 'Markdown', html: 'HTML', json: 'JSON' },
    FORMAT_HINTS: {
      pdf: 'Formatted document with screenshots',
      markdown: '.zip with notes.md + images',
      html: 'Single self-contained web page',
      json: 'Full backup, re-importable data',
    },
  };
})();
