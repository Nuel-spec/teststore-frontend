import { format } from 'prettier';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const root = new URL('../dist/', import.meta.url);
const manifest = JSON.parse(
  await readFile(new URL('.vite/manifest.json', root), 'utf8'),
);
const entry = Object.entries(manifest).find(([, v]) => v.isEntry);
if (!entry) throw new Error('Missing production entry manifest.');
const visited = new Set();
async function visit(key) {
  if (visited.has(key)) return;
  visited.add(key);
  const value = manifest[key];
  if (!value) throw new Error('Missing static dependency.');
  for (const dep of value.imports ?? []) await visit(dep);
}
await visit(entry[0]);
const initialFiles = [...new Set([...visited].map((k) => manifest[k].file))];
let initialBytes = 0,
  initialGzipBytes = 0,
  largestChunkBytes = 0;
for (const file of initialFiles) {
  const bytes = await readFile(new URL(file, root));
  initialBytes += bytes.length;
  initialGzipBytes += gzipSync(bytes).length;
}
for (const v of Object.values(manifest)) {
  if (v.file.endsWith('.js'))
    largestChunkBytes = Math.max(
      largestChunkBytes,
      (await stat(new URL(v.file, root))).size,
    );
}
const result = {
  initialFiles,
  initialBytes,
  initialGzipBytes,
  largestChunkBytes,
  budgets: { initialGzipBytes: 200 * 1024, largestChunkBytes: 400 * 1024 },
  scope:
    'Production static JS dependency graph, per-file gzip; excludes lazy routes, CSS, media and network/provider time.',
};
console.log(JSON.stringify(result, null, 2));
await writeFile(
  new URL('../docs/release/bundle-metrics.json', import.meta.url),
  await format(JSON.stringify(result), { parser: 'json' }),
);
if (
  initialGzipBytes > result.budgets.initialGzipBytes ||
  largestChunkBytes > result.budgets.largestChunkBytes
)
  process.exitCode = 1;
