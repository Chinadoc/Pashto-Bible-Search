import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createLookup, DictionaryData, formExplanation, normalizeForm, possibleUses, similarSpellings, supplementalCandidates, verifiedVerbBreakdown } from '../lib/lingdocs/lookup';
import { analyzeInflectionContext, compoundComplementToLookup, nearbyWordToLookup, orderCandidates, quickExplanation, sentenceTokens, tokenizePashto } from '../lib/lingdocs/context';
import { loadWord, shardFor } from '../lib/lingdocs/assets';

const data: DictionaryData = JSON.parse(readFileSync(new URL('../data/lingdocs-forms.json', import.meta.url), 'utf8'));
const lookup = createLookup(data);
const sentence = 'دا د خدای د زوی عیسی مسیح د زېري پیل دی.';

describe('official LingDocs data and reverse lookup', () => {
  it('links بیانوي to the dictionary verb without merging yeh endings', () => {
    const entry = supplementalCandidates('بیانوي')[0];
    expect(data.entries.find(e => e.id === entry.id)).toMatchObject({ p: 'بیانول', e: entry.e });
    expect(entry.matches).toMatchObject([{ p: 'بیانوي', f: 'bayaanawee', state: 'imperfective-nonimperative' }]);
    expect(supplementalCandidates('بیانوی')).toEqual([]);
  });
  it('finds the present verb یادوئ from the Bible passage', () => {
    const entry = supplementalCandidates('یادوئ')[0];
    expect(entry).toMatchObject({ p: 'یادول', e: expect.stringContaining('remember') });
    expect(entry.matches).toEqual(expect.arrayContaining([expect.objectContaining({ state: 'imperfective-nonimperative', f: 'yaadawey' }), expect.objectContaining({ state: 'imperfective-past', f: 'yaadawéy' })]));
    expect(verifiedVerbBreakdown('یادوئ', entry)).toEqual({ head: '', stem: 'یادو', ending: 'ئ' });
    expect(supplementalCandidates('یادوي')).toEqual([]);
  });
  it('preserves the unstressed pattern, first inflection and both second-inflection alternatives', () => {
    const entry = lookup('زېري').find(e => e.id === 1527813708)!;
    expect(entry).toMatchObject({ p: 'زېری', f: 'zéray', pattern: 2, c: 'n. m.' });
    expect(entry.matches).toEqual([{ p: 'زېري', f: 'zéree', gender: 'masculine', state: '1st' }]);
    expect(entry.forms.filter(f => f.state === '2nd').map(f => f.p)).toEqual(['زېریو', 'زېرو']);
    expect(entry.forms.some(f => f.gender === 'feminine')).toBe(false);
    expect(lookup('زېریو').some(e => e.id === entry.id)).toBe(true);
    expect(lookup('زېرو').some(e => e.id === entry.id)).toBe(true);
  });
  it('distinguishes stressed patterns and retains syncretic cells', () => {
    const stressed = lookup('لومړۍ').find(e => e.p === 'لومړی')!;
    expect(stressed.pattern).toBe(3);
    expect(stressed.matches.some(f => f.gender === 'feminine')).toBe(true);
    const adjective = lookup('ستړې').find(e => e.p === 'ستړی')!;
    expect(adjective.pattern).toBe(2);
    expect(adjective.matches.map(f => f.state)).toEqual(['plain', '1st', 'vocative-direct']);
  });
  it('does not manufacture a stem or conflate distinct yeh endings', () => {
    expect(lookup('نااشناجعليکلمه')).toEqual([]);
    expect(normalizeForm('ی')).not.toBe(normalizeForm('ي'));
    expect(normalizeForm('ې')).not.toBe(normalizeForm('ۍ'));
    expect(lookup('  زېري  ')).toEqual(lookup('زېري'));
  });
  it('keeps similar spelling suggestions separate from exact matches and describes syncretic roles', () => {
    const variants = similarSpellings('زېري');
    expect(variants).toContainEqual({ surface: 'زېړي', from: 'ر', to: 'ړ' });
    expect(lookup('زېري')).toHaveLength(1);
    expect(lookup('زېړي').some(entry => /jaundice/i.test(entry.e))).toBe(true);
    expect(possibleUses(lookup('زېري')[0])).toContain('singular oblique or plural direct');
    expect(similarSpellings('ز'.repeat(33))).toEqual([]);
    expect(similarSpellings('test')).toEqual([]);
  });
  it('keeps distinct dictionary entries with identical headwords', () => {
    const small = createLookup({ ...data, entries: [{ ...data.entries[0], id: 1, p: 'الف', forms: [] }, { ...data.entries[0], id: 2, p: 'الف', forms: [] }] });
    expect(small('الف').map(e => e.id)).toEqual([1, 2]);
  });
  it('has a complete, error-free compilation receipt', () => {
    expect(data.info.errors).toBe(0);
    expect(data.entries).toHaveLength(18690);
    expect(data.entries.reduce((count, entry) => count + entry.forms.length, 0)).toBeGreaterThan(114824);
    expect(data.info.engineSha256).toBe('000d0b5a69f3b1643f2dd06ac5068d4d379b5c831905bc779bfe915b32b84744');
  });
  it('finds generated verb forms and the inflected pronoun with LingDocs pronunciations', () => {
    const came = lookup('راغی').find(e => e.p === 'راتلل')!;
    expect(came.matches).toEqual(expect.arrayContaining([expect.objectContaining({ p: 'راغی', f: 'ráaghay', state: 'perfective-past' })]));
    const brought = lookup('راوستلې').find(e => e.p === 'راوستل')!;
    expect(brought.matches).toEqual(expect.arrayContaining([expect.objectContaining({ state: 'past-participle', gender: 'feminine', f: 'raawustúle' })]));
    expect(lookup('ځلېږي').some(e => e.p === 'ځلېدل' && e.matches.some(f => f.f === 'dzaléGee'))).toBe(true);
    expect(lookup('هغې').find(e => e.p === 'هغه')?.matches).toContainEqual({ p: 'هغې', f: 'haghé', gender: 'feminine', state: 'pronoun-oblique' });
    expect(lookup('راوړي').some(e => e.p === 'راوړل' && e.matches.some(f => f.state === 'imperfective-nonimperative'))).toBe(true);
    expect(lookup('ویني').some(e => e.p === 'لیدل')).toBe(true);
    expect(lookup('پېژانده').find(e => e.p === 'پېژندل')?.matches).toContainEqual(expect.objectContaining({ f: 'pejzaandú', state: 'imperfective-past' }));
  });
  it('only breaks down the reviewed کول form and does not guess endings for other entries', () => {
    const entry = lookup('وکړئ').find(e => e.id === 1527812752)!;
    expect(verifiedVerbBreakdown('وکړئ', entry)).toEqual({ head: 'و', stem: 'کړ', ending: 'ئ' });
    expect(verifiedVerbBreakdown('وکړي', entry)).toBeNull();
    expect(verifiedVerbBreakdown('وکړئ', { ...entry, id: 1 })).toBeNull();
    expect(verifiedVerbBreakdown('وکړئ', { ...entry, matches: [] })).toBeNull();
  });
});

describe('contextual evidence uses the selected occurrence', () => {
  it('reads قهرېږه with مه through the intervening په in Isaiah 64:9', () => {
    const word = 'قهرېږه';
    const text = 'نو په مونږ باندې دومره مه په قهرېږه او زمونږ ګناهونه د تل دپاره مه در په یادوه.';
    const start = text.indexOf(word);
    const evidence = analyzeInflectionContext(text, start, lookup(word));
    expect(evidence).toMatchObject({
      status: 'supported', target: { text: word }, trigger: { text: 'مه' }, secondaryTrigger: { text: 'په' },
      pronunciation: 'qahreGa',
      reading: expect.stringContaining('Don’t be so angry with us'),
      parts: expect.arrayContaining([{ form: 'ه', label: 'Singular “you” ending', highlight: true }]),
    });
    expect(quickExplanation(word, lookup(word), evidence)).toContain('Negative command');
    for (const unsupported of ['مه، په قهرېږه', 'مه په بل ځای قهرېږه', 'په قهرېږه', 'مه په قهرېږي']) {
      const target = unsupported.split(' ').at(-1)!;
      expect(analyzeInflectionContext(unsupported, unsupported.lastIndexOf(target), lookup(target))?.reading).toBeUndefined();
    }
  });

  it('links dishonour to the adjacent present verb without crossing punctuation', () => {
    const text = 'هغه د خپل سر یعنې مسیح بې‌عزتي کوي.';
    const noun = lookup('بې عزتي');
    const evidence = analyzeInflectionContext(text, text.indexOf('بې‌عزتي'), noun)!;
    expect(evidence.phraseMeaning).toBe('dishonors');
    expect(evidence.trigger?.text).toBe('کوي');
    const broken = 'بې‌عزتي، کوي';
    expect(analyzeInflectionContext(broken, 0, noun)?.phraseMeaning).toBeUndefined();
  });
  it('links indexed بې compounds from either the complement or the conjugated helper', () => {
    const text = 'هغه دا بې‌حس کوي.';
    for (const word of ['بې‌حس', 'کوي']) {
      const start = text.indexOf(word);
      const candidates = lookup(word === 'بې‌حس' ? 'بې حس' : word);
      const nearby = nearbyWordToLookup(text, start, candidates);
      const evidence = analyzeInflectionContext(text, start, candidates, nearby ? lookup(nearby.replace(/\u200c/gu, ' ')) : [])!;
      expect(evidence.shortClue).toContain('بې حس کول');
      expect(evidence.source).toContain('dictionary.lingdocs.com');
    }
    const broken = 'بې‌حس، کوي';
    expect(analyzeInflectionContext(broken, broken.indexOf('کوي'), lookup('کوي'))?.shortClue || '').not.toContain('بې حس کول');
    const ambiguous = lookup('کوي').map(c => c.p === 'کول' ? { ...c, compounds: [...(c.compounds || []), { id: -1, prefix: 'بې حس', p: 'بې حس کول', e: 'another sense' }] } : c);
    const alternatives = analyzeInflectionContext(text, text.indexOf('کوي'), ambiguous)!;
    expect(alternatives.phraseMeaning).toBeUndefined();
    expect(alternatives.shortClue).toContain('another sense');
    expect(alternatives.shortClue).toContain('anaesthetize');
  });
  it('links the same dictionary compound when بې is written as a separate token', () => {
    const text = 'هغه دا بې حس کوي.';
    for (const word of ['بې', 'حس', 'کوي']) {
      const start = text.indexOf(word);
      const candidates = lookup(word);
      const nearby = nearbyWordToLookup(text, start, candidates);
      const evidence = analyzeInflectionContext(text, start, candidates, nearby ? lookup(nearby) : [])!;
      expect(evidence.shortClue).toContain('بې حس کول');
    }
    expect(analyzeInflectionContext('بې حس، کوي', 0, lookup('بې'), lookup('کوي'))?.phraseMeaning).toBeUndefined();
  });
  it('recognizes the supported shaved passive construction as a possible reading', () => {
    const text = 'لکه سر یې چې خرییل شوی وي.';
    const evidence = analyzeInflectionContext(text, text.indexOf('خرییل'), lookup('خرېیل'))!;
    expect(evidence.phraseMeaning).toBe('has been shaved');
    expect([evidence.trigger?.text, evidence.secondaryTrigger?.text]).toEqual(['شوی', 'وي']);
    expect(analyzeInflectionContext('خرییل، شوی وي', 0, lookup('خرېیل'))?.phraseMeaning).toBeUndefined();
  });
  it('links the reviewed remember and plural traditions phrases without crossing punctuation', () => {
    const text = 'زه ستاسو ستاینه کوم، ځکه چې په هر څه کې ما یادوئ او په هغو روایتونو باندې عمل کوئ.';
    const verb = analyzeInflectionContext(text, text.indexOf('یادوئ'), supplementalCandidates('یادوئ'))!;
    expect(verb.phraseMeaning).toBe('you remember me');
    expect(verb.trigger?.text).toBe('ما');
    expect(analyzeInflectionContext('ما یادوئ!', 3, supplementalCandidates('یادوئ'))?.phraseMeaning).toBeUndefined();
    const noun = analyzeInflectionContext(text, text.indexOf('روایتونو'), lookup('روایتونو'))!;
    expect(noun.phraseMeaning).toBe('those traditions');
    expect([noun.trigger?.text, noun.secondaryTrigger?.text]).toEqual(['په', 'باندې']);
    const broken = 'په هغو، روایتونو باندې';
    expect(analyzeInflectionContext(broken, broken.indexOf('روایتونو'), lookup('روایتونو'))?.phraseMeaning).toBeUndefined();
  });
  it('prefers the speech participle when a past equative introduces a reported clause', () => {
    const text = 'ما د هغه په هکله ویلي وو چې زما څخه وروسته به راځي';
    const candidates = lookup('ویلي');
    expect(candidates[0].e).toBe('melted');
    const evidence = analyzeInflectionContext(text, text.indexOf('ویلي'), candidates)!;
    expect(evidence.preferredEntryId).toBe(1527817013);
    expect(orderCandidates(candidates, evidence)[0].p).toBe('ویل');
    expect(evidence.phraseMeaning).toBe('had said that');
    expect([evidence.trigger?.text, evidence.secondaryTrigger?.text]).toEqual(['وو', 'چې']);
    expect(analyzeInflectionContext('ویلي وو، چې', 0, candidates)?.preferredEntryId).toBeUndefined();
    expect(analyzeInflectionContext('ویلي وو', 0, candidates)?.preferredEntryId).toBeUndefined();
  });
  it('links each word in an adjacent stative compound perfect', () => {
    const text = 'د خدای د روح په وسیله پیدا شوي وي.';
    for (const word of ['پیدا', 'شوي', 'وي']) {
      const start = word === 'وي' ? text.lastIndexOf(word) : text.indexOf(word);
      const candidates = lookup(word);
      const nearby = nearbyWordToLookup(text, start, candidates);
      const evidence = analyzeInflectionContext(text, start, candidates, nearby ? lookup(nearby) : [])!;
      expect(evidence.shortClue).toContain('پیدا کېدل');
      expect(evidence.shortClue).toMatch(/perfect/i);
      expect([evidence.trigger?.text, evidence.secondaryTrigger?.text]).toEqual(['پیدا', 'شوي', 'وي'].filter(x => x !== word));
    }
    const broken = 'پیدا، شوي وي';
    expect(analyzeInflectionContext(broken, broken.indexOf('شوي'), lookup('شوي'))?.shortClue || '').not.toContain('پیدا کېدل');
  });
  it('connects the split negative compound perfect in John 1:15', () => {
    const text = 'زه لا پیدا شوی نه وم چې هغه موجود ؤ.';
    const parts = ['پیدا', 'شوی', 'نه', 'وم'];
    for (const word of parts) {
      const start = text.indexOf(word);
      const candidates = lookup(word);
      const nearby = nearbyWordToLookup(text, start, candidates);
      const evidence = analyzeInflectionContext(text, start, candidates, nearby ? lookup(nearby) : [])!;
      expect(evidence.phraseMeaning).toBe('had not been born');
      expect([evidence.trigger?.text, evidence.secondaryTrigger?.text, evidence.thirdTrigger?.text]).toEqual(parts.filter(part => part !== word));
    }
    for (const text of ['پیدا، شوی نه وم', 'پیدا شوی، نه وم', 'پیدا شوی نه، وم', 'پیدا شوی خبره نه وم']) {
      const start = text.indexOf('شوی');
      const evidence = analyzeInflectionContext(text, start, lookup('شوی'));
      expect(evidence?.phraseMeaning).not.toBe('had not been born');
    }
  });
  it('connects human to the inflected will in the according-to phrase', () => {
    const text = 'نه د انساني ارادې له مخې بلکې';
    const start = text.indexOf('انساني');
    const adjective = lookup('انساني');
    expect(nearbyWordToLookup(text, start, adjective)).toBe('ارادې');
    const evidence = analyzeInflectionContext(text, start, adjective, lookup('ارادې'))!;
    expect(evidence.phraseMeaning).toBe('not by human will');
    expect(evidence.trigger?.text).toBe('ارادې');
    expect(evidence.secondaryTrigger?.text).toBe('نه');
    expect(evidence.shortClue).toMatch(/first inflection/i);
    expect(evidence.explanation).toMatch(/does not change/i);
    expect(analyzeInflectionContext('د انساني، ارادې له مخې', 2, adjective, lookup('ارادې'))?.phraseMeaning).toBeUndefined();
    const positive = 'د انساني ارادې له مخې';
    expect(analyzeInflectionContext(positive, positive.indexOf('انساني'), adjective, lookup('ارادې'))?.phraseMeaning).toBe('by human will');
  });
  it('recognizes the inflected determiner and retains the unrelated hump entry', () => {
    const text = 'خو کومو خلکو چې هغه یې قبول کړ';
    const candidates = lookup('کومو');
    const which = candidates.find(c => c.p === 'کوم')!;
    const hump = candidates.find(c => c.p === 'کومی')!;
    expect(which.matches).toEqual(expect.arrayContaining([
      expect.objectContaining({ state: '2nd', gender: 'masculine', f: 'kóomo' }),
      expect.objectContaining({ state: '2nd', gender: 'feminine', f: 'kóomo' }),
    ]));
    expect(hump.e).toContain('hump');
    expect(nearbyWordToLookup(text, text.indexOf('کومو'), candidates)).toBe('خلکو');
    const evidence = analyzeInflectionContext(text, text.indexOf('کومو'), candidates, lookup('خلکو'))!;
    expect(evidence).toMatchObject({ trigger: { text: 'خلکو' }, secondaryTrigger: { text: 'چې' }, phraseMeaning: 'the people who', preferredEntryId: which.id });
    expect(quickExplanation('کومو', orderCandidates([hump, which], evidence), evidence)).toContain('the people who');
    expect(orderCandidates([hump, which], evidence)[0].id).toBe(which.id);
    expect(evidence.explanation).toContain('does not prove the full parse');
    const withoutAgreement = analyzeInflectionContext('کومو، خلکو', 0, candidates, lookup('خلکو'))!;
    expect(withoutAgreement.preferredEntryId).toBeUndefined();
    expect(nearbyWordToLookup('کومو، خلکو', 0, candidates)).toBeNull();
  });
  it('explains the feminine first inflection and the possible according-to phrase', () => {
    const text = 'د انساني ارادې له مخې بلکې';
    const entry = lookup('ارادې').find(e => e.p === 'اراده')!;
    expect(formExplanation(entry, 'ارادې')).toMatch(/Feminine noun.*First inflection/);
    const clue = analyzeInflectionContext(text, text.indexOf('ارادې'), [entry])!;
    expect(clue.trigger?.text).toBe('د'); expect(clue.secondaryTrigger?.text).toBe('له');
    expect(clue.shortClue).toMatch(/according to/);
    expect(analyzeInflectionContext('د، انساني ارادې له مخې', 10, [entry])?.shortClue).toBeUndefined();
  });
  it('shows only the sentence containing the selected verb, with original offsets', () => {
    const text = 'کلام جسم شو او زمونږ په منځ کې اوسېده. مونږ د هغه لویي ولیدله.';
    const start = text.indexOf('اوسېده');
    const entry = lookup('اوسېده').find(e => e.p === 'اوسېدل')!;
    expect(formExplanation(entry, 'اوسېده')).toMatch(/imperfective past.*past root and ending/);
    const tokens = sentenceTokens(text, start);
    expect(tokens.map(t => t.text).join('')).toBe('کلام جسم شو او زمونږ په منځ کې اوسېده.');
    expect(tokens.find(t => t.start === start)?.text).toBe('اوسېده');
  });
  it('identifies local pronoun sandwich and possible participle with an equative', () => {
    const pronoun = 'په هغې باندې';
    const e = analyzeInflectionContext(pronoun, pronoun.indexOf('هغې'), lookup('هغې'))!;
    expect(e.trigger?.text).toBe('په'); expect(e.secondaryTrigger?.text).toBe('باندې');
    const perfect = 'رڼا راوستلې ده';
    const clue = analyzeInflectionContext(perfect, perfect.indexOf('راوستلې'), lookup('راوستلې'))!;
    expect(clue.trigger?.text).toBe('ده'); expect(clue.explanation).toMatch(/perfect/i);
    expect(analyzeInflectionContext('راوستلې، ده', 0, lookup('راوستلې'))?.trigger).toBeUndefined();
  });
  it('uses the adjacent compound and highlights it without claiming the parse is certain', () => {
    const text = 'ایمان راوړي';
    const clue = analyzeInflectionContext(text, text.indexOf('راوړي'), lookup('راوړي'))!;
    expect(clue.trigger?.text).toBe('ایمان');
    expect(clue.phraseMeaning).toMatch(/believe/i);
    expect(clue.explanation).toMatch(/does not prove/);
    expect(quickExplanation('راوړي', lookup('راوړي'), clue)).toMatch(/believe/i);
    expect(analyzeInflectionContext('ایمان، راوړي', 'ایمان، '.length, lookup('راوړي'))?.phraseMeaning).toBeUndefined();
    const separated = 'ایمان یې ورباندې راوړ';
    const distant = analyzeInflectionContext(separated, separated.indexOf('راوړ'), lookup('راووړ'))!;
    expect(distant.trigger?.text).toBe('ایمان'); expect(distant.phraseMeaning).toMatch(/believe/i);
    const arbitrary = 'ایمان خبره ورباندې راوړ';
    expect(analyzeInflectionContext(arbitrary, arbitrary.indexOf('راوړ'), lookup('راووړ'))?.phraseMeaning).toBeUndefined();
  });
  it('treats a nearby negative and split head as context rather than fixing the aspect from the spelling alone', () => {
    const text = 'هغه ونه پېژانده';
    const clue = analyzeInflectionContext(text, text.indexOf('پېژانده'), lookup('پېژانده'))!;
    expect(clue.trigger?.text).toBe('ونه');
    expect(clue.explanation).toMatch(/does not settle the aspect/);
    expect(quickExplanation('پېژانده', lookup('پېژانده'), clue)).toMatch(/negative perfective past/);
  });
  it('links a negative stative compound from either selected part', () => {
    const text = 'هغې هغه قبول نه کړ.';
    const fromComplement = analyzeInflectionContext(text, text.indexOf('قبول'), lookup('قبول'))!;
    expect(fromComplement.trigger?.text).toBe('نه'); expect(fromComplement.secondaryTrigger?.text).toBe('کړ');
    expect(fromComplement.phraseMeaning).toMatch(/accept/i);
    expect(fromComplement.shortClue).toContain('negative past');
    const start = text.indexOf('کړ');
    expect(compoundComplementToLookup(text, start, lookup('کړ'))).toBe('قبول');
    const fromHelper = analyzeInflectionContext(text, start, lookup('کړ'), lookup('قبول'))!;
    expect(fromHelper.trigger?.text).toBe('قبول'); expect(fromHelper.secondaryTrigger?.text).toBe('نه');
    expect(fromHelper.phraseMeaning).toMatch(/accept/i);
    expect(analyzeInflectionContext('قبول، نه کړ', 0, lookup('قبول'))?.phraseMeaning).toBeUndefined();
  });
  it('ranks the matched helper for a linked negative compound and preserves alternatives', () => {
    // Afghan 2023 John 1:11: "خپلو خلکو هغه قبول نه کړ."
    const text = 'خپلو خلکو هغه قبول نه کړ.';
    const candidates = lookup('کړ');
    expect(candidates[0].p).toBe('کړ');
    const evidence = analyzeInflectionContext(text, text.indexOf('کړ'), candidates, lookup('قبول'))!;
    const ordered = orderCandidates(candidates, evidence);
    expect(ordered[0].p).toBe('کول');
    expect(ordered.map(c => c.id).sort()).toEqual(candidates.map(c => c.id).sort());
    for (const example of ['قبول، نه کړ', 'قبول نه، کړ', 'قبول خبره نه کړ']) {
      const at = example.indexOf('کړ');
      expect(compoundComplementToLookup(example, at, candidates)).not.toBe('قبول');
      expect(analyzeInflectionContext(example, at, candidates, lookup('قبول'))?.phraseMeaning).toBeUndefined();
    }
    expect(orderCandidates(candidates, analyzeInflectionContext('کړ', 0, candidates))[0].p).toBe('کړ');
  });
  it('highlights only the third د in Mark 1:1', () => {
    const evidence = analyzeInflectionContext(sentence, sentence.indexOf('زېري'), lookup('زېري'))!;
    expect(evidence.status).toBe('supported');
    expect(evidence.trigger).toMatchObject({ text: 'د', start: 26, end: 27 });
    expect(evidence.target).toMatchObject({ text: 'زېري', start: 28, end: 32 });
  });
  it.each(['د، زېري', 'د؟ زېري', 'د خدای خبره ده، زېري', 'د ښو زېري', 'د ... زېري'])('does not assert a distant/punctuation-separated cue: %s', context => {
    expect(analyzeInflectionContext(context, context.indexOf('زېري'), lookup('زېري'))?.trigger).toBeUndefined();
  });
  it('does not reuse a cue for a repeated occurrence or unknown word', () => {
    const context = 'د زېري پیل، زېري ښه دی.';
    expect(analyzeInflectionContext(context, context.indexOf('زېري'), lookup('زېري'))?.trigger).toBeDefined();
    expect(analyzeInflectionContext(context, context.lastIndexOf('زېري'), lookup('زېري'))?.trigger).toBeUndefined();
    expect(analyzeInflectionContext('د جعليکلمه', 2, [])?.trigger).toBeUndefined();
  });
  it('does not combine evidence across ambiguous entries', () => {
    const entry = lookup('زېري').find(e => e.id === 1527813708)!;
    const candidates = [{ ...entry, matches: [] }, { ...entry, id: 2, c: 'adj.', matches: entry.matches }];
    expect(analyzeInflectionContext('د زېري', 2, candidates)?.trigger).toBeUndefined();
  });
  it('suggests a local mayonnaise clue only for an eligible candidate, without treating it as resolved', () => {
    const text = 'زه له کوره ووتم.';
    const evidence = analyzeInflectionContext(text, text.indexOf('کوره'), lookup('کوره'))!;
    expect(evidence.trigger?.text).toBe('له');
    expect(evidence.explanation).toMatch(/Possible mayonnaise clue/);
    expect(evidence.explanation).toMatch(/other uses/);
    expect(evidence.source).toContain('/mayonnaise/');
    const withPhrase = 'له کوره سره';
    expect(analyzeInflectionContext(withPhrase, withPhrase.indexOf('کوره'), lookup('کوره'))?.source).not.toContain('/mayonnaise/');
    expect(analyzeInflectionContext(text, text.indexOf('کوره'), [])?.trigger).toBeUndefined();
    const distant = 'له خپل کوره ووتم';
    expect(analyzeInflectionContext(distant, distant.indexOf('کوره'), lookup('کوره'))?.trigger).toBeUndefined();
  });
  it.each([
    ['په کور کې', 'کور', 'په', 'کې'],
    ['له زېري سره', 'زېري', 'له', 'سره'],
    ['له زېري څخه', 'زېري', 'له', 'څخه'],
    ['د زېري لپاره', 'زېري', 'د', 'لپاره'],
  ])('shows both local sandwich boundaries in %s without asserting a parse', (text, word, before, after) => {
    const evidence = analyzeInflectionContext(text, text.indexOf(word), lookup(word))!;
    expect(evidence.trigger?.text).toBe(before);
    expect(evidence.secondaryTrigger?.text).toBe(after);
    expect(evidence.explanation).toMatch(/possible/i);
    expect(quickExplanation(word, lookup(word), evidence)).not.toContain('“of” phrase');
  });
  it('recognizes mayo with a compatible ending while retaining optionality', () => {
    const text = 'له کوره څخه';
    const evidence = analyzeInflectionContext(text, text.indexOf('کوره'), lookup('کوره'))!;
    expect(evidence.secondaryTrigger?.text).toBe('څخه');
    expect(evidence.explanation).toMatch(/optional/i);
  });
  it('shows a possible sandwich clue for an adjective before a word, without asserting agreement', () => {
    const text = 'په ښکلي کور کې';
    const candidate = lookup('ښکلي').find(entry => /adj\./.test(entry.c));
    expect(candidate).toBeDefined();
    const evidence = analyzeInflectionContext(text, text.indexOf('ښکلي'), [candidate!])!;
    expect(evidence.trigger?.text).toBe('په');
    expect(evidence.secondaryTrigger?.text).toBe('کې');
    expect(evidence.explanation).toMatch(/attachment and agreement are not established/);
    expect(analyzeInflectionContext('په ښکلي، کور کې', 3, [candidate!])?.secondaryTrigger).toBeUndefined();
  });
  it('does not infer a sandwich across punctuation, intervening words or without a candidate', () => {
    for (const text of ['په، کوره کې', 'په کوره، کې', 'په کوره ښکلي کې']) {
      expect(analyzeInflectionContext(text, text.indexOf('کوره'), lookup('کوره'))?.secondaryTrigger).toBeUndefined();
    }
    expect(analyzeInflectionContext('په کوره کې', 3, [])?.trigger).toBeUndefined();
  });
  it('preserves original text, offsets, punctuation and combining marks', () => {
    const text = '📖 د زېِري، د زېري؟ <img src=x>';
    const tokens = tokenizePashto(text);
    expect(tokens.map(t => t.text).join('')).toBe(text);
    for (const token of tokens) expect(text.slice(token.start, token.end)).toBe(token.text);
    expect(tokens.filter(t => t.isWord).map(t => t.text)).not.toContain('،');
    expect(analyzeInflectionContext(text, text.indexOf('زېِري'), lookup('زېِري'))?.trigger?.start).toBe(3);
  });
});

describe('bounded static asset lookup', () => {
  it('retains reviewed supplemental forms when the same lemma is partially indexed', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const source = JSON.parse(readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('یادوئ')}.json`, import.meta.url), 'utf8')).source;
    const supplement = supplementalCandidates('یادوئ')[0];
    const partial = { ...supplement, forms: [supplement.forms[0]], matches: [supplement.matches[0]] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(JSON.stringify({ source, words: { یادوئ: [partial] } }))));
    try {
      const result = await loadWord('یادوئ');
      expect(result.candidates.filter(c => c.id === supplement.id)).toHaveLength(1);
      expect(result.candidates[0].matches.map(f => f.state)).toEqual(expect.arrayContaining(['imperfective-imperative', 'imperfective-past']));
    } finally { vi.unstubAllGlobals(); }
  });
  it('suggests the reviewed plural hair spelling and preserves its plural form', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const shard = (word: string) => readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor(word)}.json`, import.meta.url), 'utf8');
    for (const [written, dictionary] of [['ویښتان', 'وېښتان'], ['ویښتانو', 'وېښتانو']]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(shard(written))).mockResolvedValueOnce(new Response(shard(dictionary))));
      try { const result = await loadWord(written); expect(result.alternativeSurface).toBe(dictionary); expect(result.candidates.find(c => c.id === 1527823006)?.matches.some(f => f.state.startsWith('plural-'))).toBe(true); }
      finally { vi.unstubAllGlobals(); }
    }
  });
  it('suggests the LingDocs shaving verb for the Bible spelling', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const shard = (word: string) => readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor(word)}.json`, import.meta.url), 'utf8');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(shard('خرییل'))).mockResolvedValueOnce(new Response(shard('خرېیل'))));
    try { const result = await loadWord('خرییل'); expect(result.alternativeSurface).toBe('خرېیل'); expect(result.candidates.some(c => c.id === 1527821454)).toBe(true); }
    finally { vi.unstubAllGlobals(); }
  });
  it('reports unavailable spelling data instead of claiming no match', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const original = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('خرییل')}.json`, import.meta.url), 'utf8');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(original)).mockResolvedValueOnce(new Response('', { status: 503 })));
    try { await expect(loadWord('خرییل')).rejects.toThrow('Dictionary forms unavailable'); }
    finally { vi.unstubAllGlobals(); }
  });
  it('finds the indexed spaced spelling for a word containing a non-joiner', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const original = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('بې‌عزتي')}.json`, import.meta.url), 'utf8');
    const spaced = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('بې عزتي')}.json`, import.meta.url), 'utf8');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(original)).mockResolvedValueOnce(new Response(spaced)));
    try {
      const result = await loadWord('بې‌عزتي');
      expect(result.spacingVariant).toBe('بې عزتي');
      expect(result.candidates).toEqual(expect.arrayContaining([expect.objectContaining({ id: 1527821041, f: "be 'izatée" })]));
    } finally { vi.unstubAllGlobals(); }
  });
  it('tries the spaced بې spelling only after an exact lookup, without inventing an entry', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const shard = (word: string) => readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor(word)}.json`, import.meta.url), 'utf8');
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest)))
      .mockResolvedValueOnce(new Response(shard('بېعزتي'))).mockResolvedValueOnce(new Response(shard('بې عزتي')));
    vi.stubGlobal('fetch', fetcher);
    try {
      const result = await loadWord('بېعزتي');
      expect(result.spacingVariant).toBe('بې عزتي');
      expect(result.candidates.some(c => c.id === 1527821041)).toBe(true);
      fetcher.mockReset().mockResolvedValueOnce(new Response(JSON.stringify(manifest)))
        .mockResolvedValueOnce(new Response(shard('بېجعليکلمه'))).mockResolvedValueOnce(new Response(shard('بې جعليکلمه')));
      const missing = await loadWord('بېجعليکلمه');
      expect(missing.candidates).toEqual([]);
      expect(missing.spacingVariant).toBeUndefined();
    } finally { vi.unstubAllGlobals(); }
  });
  it('supplies the reviewed stative-compound form through the actual website lookup', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const shard = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('یادوئ')}.json`, import.meta.url), 'utf8');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(shard)));
    try { expect((await loadWord('یادوئ')).candidates).toEqual(expect.arrayContaining([expect.objectContaining({ id: 1527816559, p: 'یادول' })])); }
    finally { vi.unstubAllGlobals(); }
  });
  it('proposes the reviewed directional split without relabeling the base as an exact full-word match', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const original = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('ورولېږل')}.json`, import.meta.url), 'utf8');
    const base = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('ولېږل')}.json`, import.meta.url), 'utf8');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(original)).mockResolvedValueOnce(new Response(base)));
    try {
      const result = await loadWord('ورولېږل', undefined, true);
      expect(result.directionalBase).toBe('ولېږل');
      expect(result.candidates.map(c => c.id)).toEqual([1527813866]);
      expect(result.candidates[0].matches.some(f => f.state === 'perfective-past')).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });
  it('leaves exact lexical matches untouched when directional analysis is enabled', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const shard = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('ورکړ')}.json`, import.meta.url), 'utf8');
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(shard));
    vi.stubGlobal('fetch', fetcher);
    try { const result = await loadWord('ورکړ', undefined, true); expect(result.directionalBase).toBeUndefined(); expect(result.candidates.length).toBeGreaterThan(0); expect(fetcher).toHaveBeenCalledTimes(2); }
    finally { vi.unstubAllGlobals(); }
  });
  it('proposes the reviewed را participle without asserting a finite tense', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const original = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('رالېږلي')}.json`, import.meta.url), 'utf8');
    const base = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('لېږلي')}.json`, import.meta.url), 'utf8');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(original)).mockResolvedValueOnce(new Response(base)));
    try { const result = await loadWord('رالېږلي', undefined, true); expect(result.directionalPrefix).toBe('را'); expect(result.directionalBase).toBe('لېږلي'); expect(result.candidates[0].matches.some(f => f.state === 'past-participle')).toBe(true); }
    finally { vi.unstubAllGlobals(); }
  });
  it('offers the alternate verb spelling as a suggestion, not an exact match', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const original = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('ځلیږي')}.json`, import.meta.url), 'utf8');
    const alternate = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('ځلېږي')}.json`, import.meta.url), 'utf8');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(original)).mockResolvedValueOnce(new Response(alternate)));
    try {
      const result = await loadWord('ځلیږي');
      expect(result.alternativeSurface).toBe('ځلېږي');
      expect(result.candidates.some(entry => entry.p === 'ځلېدل')).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });
  it('suggests the indexed double-waw form for راوړ without claiming an exact match', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const original = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('راوړ')}.json`, import.meta.url), 'utf8');
    const alternate = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('راووړ')}.json`, import.meta.url), 'utf8');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(original)).mockResolvedValueOnce(new Response(alternate)));
    try { const result = await loadWord('راوړ'); expect(result.alternativeSurface).toBe('راووړ'); expect(result.candidates.some(e => e.p === 'راوړل')).toBe(true); }
    finally { vi.unstubAllGlobals(); }
  });
  it('loads the appropriate generated shard and rejects a failed read', async () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/lingdocs/manifest.json', import.meta.url), 'utf8'));
    const shard = readFileSync(new URL(`../public/lingdocs/${manifest.version}/${shardFor('زېري')}.json`, import.meta.url), 'utf8');
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(shard));
    vi.stubGlobal('fetch', fetcher);
    try {
      expect((await loadWord('زېري')).candidates).toEqual(lookup('زېري'));
      expect(fetcher.mock.calls[1][0]).toBe(`/lingdocs/${manifest.version}/${shardFor('زېري')}.json`);
      fetcher.mockResolvedValueOnce(new Response('', { status: 404 }));
      await expect(loadWord('زېري')).rejects.toThrow('manifest unavailable');
    } finally { vi.unstubAllGlobals(); }
  });
});
