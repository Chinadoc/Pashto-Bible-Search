import { Candidate, DictionaryData, formKey, normalizeForm, possibleVerbSpelling, similarSpellings, SimilarSpelling, supplementalCandidates } from './lookup';

export interface WordResult { candidates: Candidate[]; source: DictionaryData['info']; alternativeSurface?: string; spacingVariant?: string; directionalBase?: string; directionalPrefix?: 'ور' | 'را' }
export function shardFor(word: string): string {
  let hash = 2166136261;
  for (const char of normalizeForm(word)) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return (hash >>> 0).toString(16).slice(-2).padStart(2, '0');
}
/** Fetch nearby spellings only on request, and only from bounded same-origin shards. */
export async function loadSimilar(word: string, signal?: AbortSignal): Promise<SimilarSpelling[]> {
  const variants = similarSpellings(word);
  if (!variants.length) return [];
  const manifest = await fetch('/lingdocs/manifest.json', { signal });
  if (!manifest.ok) throw new Error('Dictionary manifest unavailable');
  const { version } = await manifest.json();
  if (typeof version !== 'string' || !/^[a-f0-9]{16}$/.test(version)) throw new Error('Invalid dictionary version');
  const hashes = [...new Set(variants.map(v => shardFor(v.surface)))];
  const shards = new Map(await Promise.all(hashes.map(async hash => {
    const response = await fetch(`/lingdocs/${version}/${hash}.json`, { signal });
    if (!response.ok) throw new Error('Similar spellings unavailable');
    const data = await response.json();
    if (!data.words || typeof data.words !== 'object') throw new Error('Invalid dictionary forms');
    return [hash, data.words] as const;
  })));
  return variants.map(v => ({ ...v, candidates: (Object.hasOwn(shards.get(shardFor(v.surface)), v.surface) ? shards.get(shardFor(v.surface))[v.surface] : []) as Candidate[] }))
    .filter(v => v.candidates.length > 0);
}
/** Static assets avoid a dictionary index in each paid Worker isolate. */
export async function loadWord(word: string, signal?: AbortSignal, directional = false): Promise<WordResult> {
  const manifest = await fetch('/lingdocs/manifest.json', { signal });
  if (!manifest.ok) throw new Error('Dictionary manifest unavailable');
  const { version } = await manifest.json();
  if (typeof version !== 'string' || !/^[a-f0-9]{16}$/.test(version)) throw new Error('Invalid dictionary version');
  const response = await fetch(`/lingdocs/${version}/${shardFor(word)}.json`, { signal });
  if (!response.ok) throw new Error('Dictionary forms unavailable');
  const { source, words } = await response.json();
  if (!source || !words || typeof words !== 'object') throw new Error('Invalid dictionary forms');
  const indexed = Object.hasOwn(words, normalizeForm(word)) ? words[normalizeForm(word)] as Candidate[] : [];
  const candidates = [...indexed];
  for (const supplement of supplementalCandidates(word)) {
    const i = candidates.findIndex(candidate => candidate.id === supplement.id);
    if (i < 0) { candidates.push(supplement); continue; }
    const mergeForms = (first: Candidate['forms'], second: Candidate['forms']) => [...new Map([...first, ...second].map(form => [formKey(form), form])).values()];
    candidates[i] = { ...candidates[i], forms: mergeForms(candidates[i].forms, supplement.forms), matches: mergeForms(candidates[i].matches, supplement.matches) };
  }
  if (candidates.length) return { source, candidates };
  // A possible directional ور attached to an independently indexed verb.
  // Only use an exact generated perfective-past base, and label it as analysis.
  const normalized = normalizeForm(word);
  // Bible typography often joins بې to its following word, while LingDocs
  // indexes the same expression with a space. Only accept an indexed form;
  // never manufacture a meaning from the prefix or replace an exact match.
  const spaced = normalized.includes('\u200c') ? normalized.replace(/\u200c+/gu, ' ')
    : normalized.startsWith('بې') && normalized.length > 2 ? `بې ${normalized.slice(2)}` : '';
  if (spaced && spaced.length <= 64 && /^\S+(?: \S+)+$/u.test(spaced)) {
    const alternate = await fetch(`/lingdocs/${version}/${shardFor(spaced)}.json`, { signal });
    if (!alternate.ok) throw new Error('Dictionary forms unavailable');
    const data = await alternate.json();
    if (!data.words || typeof data.words !== 'object') throw new Error('Invalid dictionary forms');
    const possible: Candidate[] = Object.hasOwn(data.words, spaced) ? data.words[spaced] : [];
    if (possible.length) return { source, candidates: possible, spacingVariant: spaced };
  }
  // The full index omits imperative cells, so begin with one reviewed split
  // rather than treating every matching remainder as a complete analysis.
  const directionalParts = directional && normalized === 'ورولېږل' ? { prefix: 'ور' as const, base: 'ولېږل', state: 'perfective-past' }
    : directional && normalized === 'رالېږلي' ? { prefix: 'را' as const, base: 'لېږلي', state: 'past-participle' } : null;
  const directionalBase = directionalParts?.base || '';
  if (directionalBase.length > 2) {
    const baseResponse = await fetch(`/lingdocs/${version}/${shardFor(directionalBase)}.json`, { signal });
    if (!baseResponse.ok) throw new Error('Dictionary forms unavailable');
    const baseData = await baseResponse.json();
    if (!baseData.words || typeof baseData.words !== 'object') throw new Error('Invalid dictionary forms');
    const possible: Candidate[] = Object.hasOwn(baseData.words, directionalBase)
      ? (baseData.words[directionalBase] as Candidate[]).filter(c => c.id === 1527813866 && c.matches.some(f => f.state === directionalParts?.state && normalizeForm(f.p) === directionalBase)) : [];
    if (possible.length) return { source, candidates: possible, directionalBase, directionalPrefix: directionalParts?.prefix };
  }
  // The Afghan Bible writes the plural of hair with ی where LingDocs uses ې.
  // These two reviewed forms are suggestions, not exact spelling matches.
  const hairSpelling = normalized === 'ویښتان' ? 'وېښتان' : normalized === 'ویښتانو' ? 'وېښتانو' : null;
  const alternate = hairSpelling || possibleVerbSpelling(word);
  if (!alternate) return { source, candidates };
  const altResponse = await fetch(`/lingdocs/${version}/${shardFor(alternate)}.json`, { signal });
  if (!altResponse.ok) throw new Error('Dictionary forms unavailable');
  const altData = await altResponse.json();
  if (!altData.words || typeof altData.words !== 'object') throw new Error('Invalid dictionary forms');
  const suggestions: Candidate[] = altData.words && Object.hasOwn(altData.words, alternate)
    ? (altData.words[alternate] as Candidate[]).filter(c => hairSpelling ? c.id === 1527823006 && c.matches.some(f => f.state.startsWith('plural-')) : /^v\./.test(c.c) && c.matches.length > 0) : [];
  return suggestions.length ? { source, candidates: suggestions, alternativeSurface: alternate } : { source, candidates };
}
