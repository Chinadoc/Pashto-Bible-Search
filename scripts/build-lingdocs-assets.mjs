import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raw = await readFile(path.join(root, 'data/lingdocs-forms.json'));
const version = createHash('sha256').update(raw).digest('hex').slice(0, 16);
const temp = await mkdtemp(path.join(tmpdir(), 'pashto-assets-'));
try {
  await writeFile(path.join(temp, 'entry.ts'), `export * from ${JSON.stringify(path.join(root, 'lib/lingdocs/lookup.ts'))}; export {shardFor} from ${JSON.stringify(path.join(root, 'lib/lingdocs/assets.ts'))};`);
  await build({ entryPoints: [path.join(temp, 'entry.ts')], outfile: path.join(temp, 'lookup.mjs'), bundle: true, platform: 'node', format: 'esm' });
  const { createLookup, normalizeForm, shardFor } = await import(pathToFileURL(path.join(temp, 'lookup.mjs')).href);
  const data = JSON.parse(raw); const lookup = createLookup(data);
  const surfaces = new Set(data.entries.flatMap(entry => [entry.p, ...entry.forms.map(form => form.p)]).map(normalizeForm));
  const shards = Array.from({ length: 256 }, () => Object.create(null));
  // A full verb paradigm repeated at every spelling would make the download
  // enormous. Ship only that spelling's analyses; the dictionary link leads to
  // the full conjugation. Nominal paradigms retain their existing tables.
  for (const surface of surfaces) shards[parseInt(shardFor(surface), 16)][surface] = lookup(surface).map(candidate =>
    /^v\./.test(candidate.c) ? { ...candidate, forms: candidate.matches, ...(candidate.splitForms ? { splitForms: candidate.splitForms.filter(form => normalizeForm(form.p) === surface) } : {}) } : candidate);
  const output = path.join(root, 'public/lingdocs');
  // Keep previous versions: an open page may still hold the old manifest.
  await mkdir(path.join(output, version), { recursive: true });
  let bytes = 0;
  await Promise.all(shards.map(async (words, i) => {
    const json = JSON.stringify({ source: data.info, words }); bytes += Buffer.byteLength(json);
    await writeFile(path.join(output, version, i.toString(16).padStart(2, '0') + '.json'), json);
  }));
  await writeFile(path.join(output, 'manifest.json'), JSON.stringify({ version }) + '\n');
  console.log(JSON.stringify({ version, entries: data.entries.length, surfaces: surfaces.size, shards: shards.length, bytes }));
} finally { await rm(temp, { recursive: true, force: true }); }
