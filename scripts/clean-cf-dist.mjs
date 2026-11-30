import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist');
const blockedNames = new Set(['_redirects', '_headers', '404.html']);
const removed = [];

function cleanDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      cleanDir(fullPath);
    } else if (blockedNames.has(entry.name)) {
      fs.rmSync(fullPath, { force: true });
      removed.push(path.relative(process.cwd(), fullPath));
    }
  }
}

cleanDir(distDir);

if (removed.length > 0) {
  console.log(`[alshamsawya-cf] Removed conflicting Cloudflare asset files: ${removed.join(', ')}`);
} else {
  console.log('[alshamsawya-cf] Verified dist/ is clean (0 _redirects, 0 _headers).');
}
