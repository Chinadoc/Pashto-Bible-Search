/** Shared offline dictionary lookup. Never merge the distinct Pashto yeh endings. */
export interface InflectedForm { p: string; f: string; gender: string; state: string; variant?: string }
export interface DictionaryEntry {
  id: number; p: string; f: string; e: string; c: string; pattern: number;
  forms: InflectedForm[]; error?: string;
  compounds?: { id: number; prefix: string; p: string; e: string }[];
  linkedCompounds?: { id: number; p: string; e: string }[];
  splitForms?: { p: string; head: string; state: string }[];
}
export interface DictionaryData {
  info: { title: string; license: string; url: string; release: number; engine: string; engineSource: string; engineSha256: string; errors: number };
  entries: DictionaryEntry[];
}
export interface Candidate extends DictionaryEntry { dictionaryMatch: boolean; matches: InflectedForm[] }
export interface SimilarSpelling { surface: string; from: string; to: string; candidates: Candidate[] }
export function normalizeForm(word: string): string {
  return word.normalize('NFC').replace(/[\u0640\u064B-\u065F\u0670]/gu, '').trim();
}
/** A reviewed decomposition, not a general-purpose suffix guesser. LingDocs 9.2.6
 * records this spelling in the second-person plural imperative, non-imperative,
 * and past tables of کول. More forms need their own verified table evidence. */
export function verifiedVerbBreakdown(word: string, entry: Candidate | null) {
  if (normalizeForm(word) === 'یادوئ' && entry?.id === 1527816559 &&
      entry.matches.some(form => form.state === 'imperfective-nonimperative' && normalizeForm(form.p) === 'یادوئ'))
    return { head: '', stem: 'یادو', ending: 'ئ' };
  if (normalizeForm(word) !== 'وکړئ' || entry?.id !== 1527812752 ||
      !entry.matches.some(form => normalizeForm(form.p) === 'وکړئ' &&
        (form.state === 'perfective-nonimperative' || form.state === 'perfective-past'))) return null;
  return { head: 'و', stem: 'کړ', ending: 'ئ' };
}
/** A small, reviewed supplement to the generated static index. The compiler
 * skips some stative compounds. The یادوئ cells come from LingDocs
 * 9.2.6 conjugateVerb(یادول, یاد), including the distinct past stress. */
export function supplementalCandidates(word: string): Candidate[] {
  // بیانول has no generated forms. Keep the present ending ي distinct from ی.
  if (normalizeForm(word) === 'بیانوي') {
    const forms = [{ p: 'بیانوي', f: 'bayaanawee', gender: '', state: 'imperfective-nonimperative' }];
    return [{ id: 1527812277, p: 'بیانول', f: 'bayaanawúl', e: 'to describe, tell, explain, narrate, declare',
      c: 'v. stat. comp. trans.', pattern: 0, dictionaryMatch: false, forms, matches: forms }];
  }
  if (normalizeForm(word) !== 'یادوئ') return [];
  const forms: InflectedForm[] = [
    { p: 'یادوئ', f: 'yaadawey', gender: '', state: 'imperfective-nonimperative' },
    { p: 'یادوئ', f: 'yaadawey', gender: '', state: 'imperfective-imperative' },
    { p: 'یادوئ', f: 'yaadawéy', gender: '', state: 'imperfective-past', variant: 'short' },
  ];
  return [{ id: 1527816559, p: 'یادول', f: 'yaadawúl', e: 'to remember, to recall, to think on, to mention', c: 'v. stat. comp. trans.', pattern: 0, dictionaryMatch: false, forms, matches: forms }];
}
/** A narrow spelling suggestion, never an exact match or an automatic grammatical parse. */
export function possibleVerbSpelling(word: string): string | null {
  const surface = normalizeForm(word);
  if (!/^[\p{Script=Arabic}]+$/u.test(surface) || surface.length > 32) return null;
  // Afghan 2023 1 Corinthians 11:5 uses this spelling of “shave”.
  if (surface === 'خرییل') return 'خرېیل';
  if (surface.includes('یږ')) return surface.replace('یږ', 'ېږ');
  // A short written form may correspond to the engine's double-waw form.
  // It remains a suggestion, and only if an indexed verb has the longer form.
  if (surface.startsWith('راوړ')) return surface.replace(/^راوړ/u, 'راووړ');
  return null;
}
/** Explicit one-letter alternatives, not normalization or a claim of equivalent meaning. */
export function similarSpellings(word: string): { surface: string; from: string; to: string }[] {
  const chars = [...normalizeForm(word)];
  if (chars.length > 32 || chars.length < 2 || chars.some(c => !/\p{Script=Arabic}/u.test(c))) return [];
  const alternatives: Record<string, string[]> = { 'ر': ['ړ'], 'ړ': ['ر'], 'ې': ['ی', 'ي'], 'ی': ['ې', 'ي'], 'ي': ['ې', 'ی'], 'ز': ['ژ', 'ځ'], 'ژ': ['ز'], 'ځ': ['ز'] };
  const variants = new Map<string, { surface: string; from: string; to: string }>();
  chars.forEach((char, index) => {
    for (const to of alternatives[char] || []) {
      const copy = [...chars]; copy[index] = to; const surface = copy.join('');
      variants.set(surface, { surface, from: char, to });
    }
  });
  return [...variants.values()].slice(0, 12);
}
export function possibleUses(entry: Candidate): string | null {
  if (/n\.\s*m\./.test(entry.c) && [2, 3].includes(entry.pattern) && entry.matches.some(f => f.gender === 'masculine' && f.state === '1st'))
    return 'This spelling can be singular oblique or plural direct; the sentence is needed to decide.';
  return null;
}
export function formKey(form: InflectedForm): string {
  return JSON.stringify([form.p, form.f, form.gender, form.state, form.variant || '']);
}
export function createLookup(data: DictionaryData) {
  const index = new Map<string, Map<number, Candidate>>();
  for (const entry of data.entries) {
    const add = (surface: string, form?: InflectedForm) => {
      const key = normalizeForm(surface);
      let bucket = index.get(key);
      if (!bucket) { bucket = new Map(); index.set(key, bucket); }
      let candidate = bucket.get(entry.id);
      if (!candidate) { candidate = { ...entry, dictionaryMatch: false, matches: [] }; bucket.set(entry.id, candidate); }
      if (!form) candidate.dictionaryMatch = true;
      else candidate.matches.push(form);
    };
    add(entry.p);
    for (const form of entry.forms) add(form.p, form);
  }
  return (word: string): Candidate[] => [...(index.get(normalizeForm(word))?.values() || [])]
    .sort((a, b) => Number(b.dictionaryMatch) - Number(a.dictionaryMatch) || a.id - b.id);
}
export function patternName(pattern: number): string {
  return [
    'No changing nominal pattern', 'Pattern 1 · basic', 'Pattern 2 · unstressed ی (ay)',
    'Pattern 3 · stressed ی (áy)', 'Pattern 4 · Pashtoon', 'Pattern 5 · short squish', 'Pattern 6 · inanimate feminine ي',
  ][pattern] || 'Pattern unavailable';
}
export function grammarUrl(pattern: number): string {
  const anchors = ['', '1-basic', '2-words-ending-in-an-unstressed-ی---ay', '3-words-ending-in-a-stressed-ی---áy', '4-words-with-the-pashtoon-pattern', '5-shorter-words-that-squish'];
  return 'https://grammar.lingdocs.com/inflection/inflection-patterns/' + (anchors[pattern] ? '#' + encodeURIComponent(anchors[pattern]) : '');
}
export function stateName(state: string): string {
  if (state === 'pronoun-oblique') return 'Oblique pronoun';
  if (state === 'past-participle') return 'Past participle';
  if (state === 'imperfective-nonimperative') return 'Imperfective present';
  if (state === 'imperfective-imperative') return 'Imperfective imperative';
  if (state === 'perfective-imperative') return 'Perfective imperative';
  if (state === 'perfective-nonimperative') return 'Perfective non-imperative';
  if (state === 'imperfective-past') return 'Imperfective past';
  if (state === 'perfective-past') return 'Perfective past';
  if (state === 'plain') return 'Plain';
  if (state === '1st') return '1st inflection';
  if (state === '2nd') return '2nd inflection';
  if (state === 'vocative-direct') return 'Vocative · singular';
  if (state === 'vocative-oblique') return 'Vocative · plural';
  return state.replace('bundledPlural', 'Bundled plural').replace('plural', 'Plural').replace('-direct', ' · direct').replace('-oblique', ' · oblique');
}

/** Explain only features supported by the selected dictionary entry and form. */
export function formExplanation(entry: Candidate, surface: string): string | null {
  if (entry.id === 1527813602 && entry.matches.some(form => form.state === '2nd'))
    return `${surface} is the second inflection of کوم (“which, some, certain”). The ending ـو can agree with an inflected plural noun; it is used for both genders.`;
  if (/^v\./.test(entry.c) && entry.matches.some(form => form.state === 'imperfective-past'))
    return `${surface} matches an imperfective past form of ${entry.p}. LingDocs builds this from a past root and ending; it can describe an ongoing past action. A split head or other context can change the reading.`;
  if (!/n\.\s*f\./.test(entry.c) || entry.pattern !== 1 || !entry.p.endsWith('ه') ||
      !entry.matches.some(form => form.state === '1st' && form.gender === 'feminine') ||
      normalizeForm(entry.p.slice(0, -1) + 'ې') !== normalizeForm(surface)) return null;
  return `Feminine noun in LingDocs. First inflection: ${entry.p} → ${surface} (ه changes to ې). This spelling can also have other uses.`;
}
