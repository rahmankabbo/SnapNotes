/**
 * Builds a gitignored development-only unpacked extension bundle in
 * `.dev-preview-dist/` targeting ONLY the exact authorized SnapNotes Vercel
 * Preview origin — without weakening Production `manifest.json` or allowing
 * arbitrary `*.vercel.app` origins.
 *
 * Usage:
 *   node scripts/build-dev-preview.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, '.dev-preview-dist');

const EXACT_PREVIEW_ORIGIN =
  'https://snap-notes-extension-git-feat-auth-backend-admin-seam8.vercel.app';

const COPY_ITEMS = [
  'manifest.json',
  'background.js',
  'fonts',
  'icons',
  'lib',
  'src',
  'styles',
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const item of COPY_ITEMS) {
  const srcPath = path.join(rootDir, item);
  const dstPath = path.join(outDir, item);
  fs.cpSync(srcPath, dstPath, { recursive: true });
}

// 1. Write dev-only environment override targeting ONLY the exact Preview origin
const devEnvJs = `/* Auto-generated dev-preview override (never committed or shipped to Production). */
self.SNAPNOTES_DEV_ENV = Object.freeze({
  appUrl: ${JSON.stringify(EXACT_PREVIEW_ORIGIN)},
  allowedWebsiteOrigins: [${JSON.stringify(EXACT_PREVIEW_ORIGIN)}],
});
`;
fs.writeFileSync(path.join(outDir, 'src', 'env.dev.js'), devEnvJs, 'utf8');

// 2. Load env.dev.js before auth-core.js inside dev-only background.js
const bgPath = path.join(outDir, 'background.js');
const bgContent = fs.readFileSync(bgPath, 'utf8');
fs.writeFileSync(
  bgPath,
  `importScripts('src/env.dev.js');\n${bgContent}`,
  'utf8'
);

// 3. Patch ONLY dev-preview manifest.json to add the exact Preview origin
const manifestPath = path.join(outDir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.name = 'SnapNotes (Dev Preview)';
const previewMatch = `${EXACT_PREVIEW_ORIGIN}/*`;
if (!manifest.host_permissions.includes(previewMatch)) {
  manifest.host_permissions.push(previewMatch);
}
if (!manifest.externally_connectable.matches.includes(previewMatch)) {
  manifest.externally_connectable.matches.push(previewMatch);
}
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

console.log(`Dev Preview extension built at: ${outDir}`);
console.log(`Authorized Preview Origin: ${EXACT_PREVIEW_ORIGIN}`);
