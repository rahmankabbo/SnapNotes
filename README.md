# SnapNotes — YouTube Study Notes

Turn YouTube into a learning platform: rich notes, timestamped video-frame
snapshots, interval auto-capture, and beautiful exports — all without ever
leaving the watch page.

## Install (Chrome / Edge / Brave)

1. Unzip this folder anywhere.
2. Open `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select this folder.
5. Open any YouTube video — a **Take Notes** chip appears next to
   Like / Dislike / Share.

## Shortcuts

| Shortcut | Action |
|---|---|
| `Alt + N` | Toggle the SnapNotes workspace |
| `Alt + S` | Snap the current video frame |
| `Alt + A` | Toggle Auto Take (interval capture) |

Shortcuts are delivered through two independent channels (Manifest V3
`commands` via the service worker + a content-side capture listener with
ownership takeover), so they keep working after SPA navigation, extension
reloads, and re-injection.

## Features

- **Workspace panel** — docks to the right of the watch page (slides in,
  pushes the page over; overlays instead on narrow windows), translucent
  glass design with light/dark themes that follow YouTube.
- **Rich editor** — headings, bold/italic/underline/strike, bullet &
  numbered lists, checklists, quotes, code blocks, links, images,
  dividers, undo/redo. Pasted content is sanitised. Sticky format bar.
- **Snap** — captures only the current HTML5 video frame (never page UI),
  stored as JPEG in IndexedDB with video ID, timestamp and capture time.
- **Clickable timestamps** — in the editor and on capture cards; clicking
  seeks the video.
- **Auto Take** — interval capture (5/10/15/20/30/60 s), only while the
  video is actually playing, bucket-deduplicated, stops at end of video,
  no leaked timers.
- **Capture timeline** — lazy-loaded cards with per-frame notes, preview
  lightbox, deletion, collapsible grid.
- **Search** — full-text search across every saved notebook; jumping to a
  result reopens the panel automatically after navigation.
- **Export** — PDF (with include-screenshots / timestamps / notes and
  image-quality options, embedded DejaVu fonts for Unicode), Markdown
  (.zip with notes.md + images), self-contained HTML, full JSON backup.
- **Independent scrolling** — wheel/trackpad/keyboard scrolling is
  contained to the panel while the pointer is over it; YouTube scrolls
  normally outside.
- **Resizable** — drag the left edge (360–700 px, persisted), double-click
  to reset, arrow keys for keyboard resizing.
- **Autosave** — notes persist per video and restore after SPA navigation
  or reload.
- **Accessibility** — ARIA roles/labels, visible focus rings, Escape to
  close overlays, `prefers-reduced-motion` respected.

## Architecture

```
manifest.json        MV3 manifest (storage, downloads, scripting)
background.js        Service worker: command relay, injection, downloads
styles/page.css      Page-level styles (CTA chip, host, layout push)
lib/jspdf.umd.min.js PDF engine (vendored, jsPDF 2.5.2, MIT)
fonts/               DejaVu Sans (embedded into PDFs for Unicode)
src/core.js          Namespace, constants, utils, event bus
src/settings.js      chrome.storage settings (sync + local fallback)
src/db.js            IndexedDB (snapnotes DB: notebooks + snapshots),
                     legacy v1 Tiptap-JSON -> HTML migration
src/youtube.js       YouTube DOM integration (selectors, seek, metadata)
src/capture.js       Frame capture pipeline + Auto Take scheduler
src/editor.js        Rich-text editor (contenteditable + sanitiser)
src/zip.js           Dependency-free ZIP writer (Markdown export)
src/exporter.js      PDF / Markdown / HTML / JSON export
src/panel-styles.js  Shadow-DOM design system (glass, light/dark)
src/panel.js         Workspace UI (panel, toolbar, timeline, sheets, toasts)
src/cta.js           "Take Notes" chip injection (SPA-safe)
src/main.js          Bootstrap, shortcut routing, SPA navigation
```

### Data model (unchanged from v1 — existing data is preserved)

- IndexedDB `snapnotes` → `notebooks` (key `videoId`) and `snapshots`
  (key `id`, JPEG `blob`, `timeSec`, `capturedAt`, `origin`, `note`).
- v1 note documents (Tiptap JSON) are transparently migrated to the v2
  HTML document format on first read.
- Settings live in `chrome.storage.sync` under `snapnotes:settings`
  (local fallback), same schema as v1.

### Upgrade notes from v1

- The monolithic minified bundle was replaced by readable modules; the
  behaviour contract (storage, protocol, selectors, capture semantics)
  is preserved and covered by a headless smoke test.
- Alt+S reliability fix: single guarded keydown listener + ownership
  takeover on re-injection + background command channel + 350 ms dedupe.
- Markdown export no longer needs a bundling library (built-in ZIP writer).

### Keyboard ownership model

SnapNotes lives in a shadow root, and `keydown` is a composed event —
without isolation, editing keystrokes bubble out through the host element
to YouTube's document-level hotkey handler, whose editable-target check
sees the retargeted host `<div>` (not the editor) and fires F/K/M/J/L.
v2.1 routes all keyboard traffic through three coordinated layers:

1. **Window capture router** (`src/main.js`, the only window-level key
   listener): owns the Alt+N/S/A shortcuts (safe while typing — Alt+letter
   inserts no text) and pointer-inside-panel keyboard scrolling when focus
   is outside SnapNotes. Self-euthanises if its extension context dies.
2. **Host-boundary isolation** (`src/panel.js`, bubble phase on the host
   for keydown/keypress/keyup): events whose `composedPath()` contains
   the SnapNotes host are classified (editable / interactive / panel) and
   stopped at the boundary with `stopPropagation()` only — YouTube never
   sees editing keystrokes, while native typing, caret movement and
   control activation are untouched (`preventDefault()` is used only for
   keys SnapNotes actually handles itself).
3. **Internal key policies** (`src/editor.js`, control-level handlers)
   live deeper in the tree than the boundary and run first, unaffected.

Focus outside SnapNotes: nothing is intercepted — YouTube shortcuts
(F/K/M/J/L/Space/arrows) behave exactly as stock YouTube.
