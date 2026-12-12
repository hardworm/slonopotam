// Static check: every exported symbol used in a module must be imported.
// Usage: node scripts/check-imports.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.argv[2] ?? 'src';
const files = [];
(function walk(d) {
  for (const e of readdirSync(d)) {
    const p = join(d, e);
    statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && files.push(p);
  }
})(ROOT);

// Collect exported names per file.
const exportsOf = new Map();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function|class|const|let|var)\s+(\w+)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]+)\}/g))
    for (const part of m[1].split(',')) names.add(part.trim().split(/\s+as\s+/).pop().trim());
  exportsOf.set(f, names);
}

let bad = 0;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const imported = new Set();
  for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from/g))
    for (const part of m[1].split(',')) imported.add(part.trim().split(/\s+as\s+/).pop().trim());
  for (const [defFile, names] of exportsOf) {
    if (defFile === f) continue;
    for (const n of names) {
      const used = new RegExp("(^|[^.\\w'\"`])(" + n + ")\\s*\\(").test(src);
      const declared = new RegExp("(function|class|const|let|var)\\s+" + n + "\\b").test(src)
        || new RegExp("(const|let|var)\\s*\\{[^}]*\\b" + n + "\\b[^}]*\\}\\s*=").test(src);
      if (used && !imported.has(n) && !declared) {
        console.log(`MISSING IMPORT: ${f} uses ${n} (exported by ${defFile})`);
        bad++;
      }
    }
  }
}
console.log(bad ? `${bad} problem(s)` : 'imports OK');
process.exit(bad ? 1 : 0);
