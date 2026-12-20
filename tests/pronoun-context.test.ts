import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createLookup, DictionaryData } from '../lib/lingdocs/lookup';
import { analyzeInflectionContext, analyzeMiniPronoun, miniPronounVerbToLookup, nearbyWordToLookup, orderCandidates } from '../lib/lingdocs/context';
import { bibleName, bibleSentenceEvidence, reviewedBibleSentence } from '../lib/lingdocs/bible-glossary';

const lookup = createLookup(JSON.parse(readFileSync(new URL('../data/lingdocs-forms.json', import.meta.url), 'utf8')) as DictionaryData);
const john = 'هغه د خپلې زیاتې مهربانۍ له مخې مونږ ټولو ته برکت راکړ، مونږ ته یې د یو برکت پسې بل برکت راکړ.';

describe('reviewed Bible glossary', () => {
  const passage = { reference: 'John 1:28' };
  it.each([
    ['الیزابت', 'Elizabeth'],
    ['جبراییل', 'Gabriel'],
  ])('identifies %s in Luke 1:26 only in Bible study', (word, meaning) => {
    const verse = 'د الیزابت د امیدوارۍ په شپږمه میاشت خدای جبراییل فرښته';
    const start = verse.indexOf(word);
    expect(bibleName(word, verse, start, { reference: 'Luke 1:26' })).toMatchObject({
      meaning, kind: 'Bible name', pronunciation: expect.stringMatching(/\S/),
      source: { chapter: 'Luke 1', url: 'https://afghanbibles.org/eng/pashto-bible/luke/luke-1' },
    });
    expect(bibleName(word, verse, start)).toBeNull();
  });
  it('identifies Jacob in Luke 1:33 without assigning that identity to James elsewhere', () => {
    const text = 'د یعقوب په اولادې باندې';
    expect(bibleName('یعقوب', text, 2, { reference: 'Luke 1:33' })).toMatchObject({
      meaning: 'Jacob', kind: 'Bible name', pronunciation: "ya'qoob", source: { chapter: 'Luke 1' },
    });
    expect(bibleName('يعقوب', text, 2, { reference: 'Luke 1:33' })?.meaning).toBe('Jacob');
    expect(bibleName('یعقوب', 'یعقوب', 0, { reference: 'Luke 6:14' })).toBeNull();
  });
  it('attributes “never” to the negative phrase in Luke 1:33', () => {
    for (const word of ['ختمیږي', 'ختمېږي']) {
      const text = `د هغه پاچاهي به هېڅکله نه ${word}.`;
      expect(bibleName(word, text, text.indexOf(word), { reference: 'Luke 1:33' })).toMatchObject({
        meaning: 'Will never end (unending)', note: expect.stringContaining('ختمېدل'),
      });
      expect(bibleName(word, word, 0, { reference: 'Luke 1:33' })).toBeNull();
    }
  });
  it('explains کېدای together with شي in Mary’s question', () => {
    const text = 'مریم فرښتې ته وویل: «داسې څنګه کېدای شي؟';
    const passage = { reference: 'Luke 1:34' };
    expect(bibleName('کېدای', text, text.indexOf('کېدای'), passage)).toMatchObject({
      meaning: 'How can this be?', note: expect.stringContaining('کېدای شي'),
    });
    expect(bibleName('کېدای', 'داسې څنګه کېدای', 'داسې څنګه '.length, passage)).toBeNull();
  });
  it('reads بیانوي in the opening line of Mary’s song', () => {
    const text = 'مریم وویل: «بیانوي مې زړه لویي د څښتن';
    const start = text.indexOf('بیانوي');
    expect(bibleName('بیانوي', text, start, { reference: 'Luke 1:46' })).toMatchObject({
      meaning: 'Proclaims', note: expect.stringContaining('My heart proclaims'), source: { chapter: 'Luke 1' },
    });
    expect(bibleName('بیانوي', text, start, { reference: 'Luke 1:47' })).toBeNull();
  });
  it('reads the attention command in Luke without overriding unrelated uses of ګوره', () => {
    for (const [reference, text] of [['Luke 1:31', 'ګوره، ته به امیدواره شې'], ['Luke 1:20', 'خو ګوره، ته به ګونګ شې']]) {
      expect(bibleName('ګوره', text, text.indexOf('ګوره'), { reference })).toMatchObject({
        meaning: 'Look! (Behold!)', kind: 'In this verse', note: expect.stringContaining('کتل'),
      });
    }
    expect(bibleName('ګوره', 'دوه ګوره', 4, { reference: 'Luke 1:31' })).toBeNull();
    expect(bibleName('ګوره', 'ګوره، ته به امیدواره شې', 0, { reference: 'John 1:31' })).toBeNull();
  });
  it('handles equivalent keyboard spellings, and scopes the Bethany verse note', () => {
    const spelling = 'بيتِ‌عنياه';
    expect(bibleName(spelling, spelling, 0, passage)?.note).toContain('across the Jordan');
    expect(bibleName(spelling, spelling, 0, { reference: 'John 11:1' })?.note).not.toContain('across the Jordan');
    expect(bibleName(spelling, spelling, 0)).toBeNull();
  });
  it('labels context glosses and keeps them scoped to verified occurrences', () => {
    expect(bibleName('القدس', 'روح القدس', 4, { reference: 'John 1:32' })?.meaning).toBe('Holy Spirit');
    expect(bibleName('القدس', 'القدس', 0, { reference: 'John 1:32' })).toBeNull();
    expect(bibleName('ربي', 'ربي', 0, { reference: 'John 1:38' })?.pronunciation).toBe('rabbi');
    expect(bibleName('راوست', 'راوست', 0, { reference: 'John 1:42' })).toMatchObject({ meaning: 'brought', contextual: true });
    expect(bibleName('راوست', 'راوست', 0, { reference: 'John 1:2' })).toBeNull();
  });
  it('avoids claiming Jordan is the river without a verse or an explicit cue', () => {
    expect(bibleName('اردن', 'اردن', 0, passage)?.meaning).toBe('Jordan River');
    expect(bibleName('اردن', 'اردن ته', 0, { reference: 'Matthew 3:5' })).toBeNull();
    expect(bibleName('اردن', 'اردن د سیند', 0, { reference: 'Matthew 3:5' })?.meaning).toBe('Jordan River');
  });
  it('recognizes Laodicea and its attested forms in both Bible editions', () => {
    expect(bibleName('لايوديکيه', 'په لايوديکيه کې', 3, { reference: 'Colossians 2:1' })).toMatchObject({
      meaning: 'Laodicea', pronunciation: 'laayodeekiya', kind: 'Bible name',
      source: { chapter: 'Colossians 2', url: 'https://afghanbibles.org/eng/pashto-bible/colossians/colossians-2' },
    });
    expect(bibleName('لایودیکیې', 'د لایودیکیې کلیسا', 2, { reference: 'Colossians 4:16' })?.note).toContain('oblique');
    expect(bibleName('لوديکيه', 'لوديکيه', 0, { reference: 'Colossians 4:13' })?.meaning).toBe('Laodicea');
    expect(bibleName('لوديکيې', 'لوديکيې', 0, { reference: 'Colossians 4:16' })?.meaning).toBe('Laodicea');
    expect(bibleName('لوديکيانو', 'د لوديکيانو د جماعت', 2, { reference: 'Colossians 2:1' })?.meaning).toBe('People of Laodicea');
    expect(bibleName('لایودیکیه', 'لایودیکیه', 0)).toBeNull();
  });
});

it('renders the reviewed sentence without its next heading and links the verb to its subject', () => {
  const text = 'دا ټولې پېښې په بیت‌عنیا کې چې د اردن د سیند په بله غاړه باندې پروت دی یعنې په هغه ځای کې چې یحیی خلکو ته د تعمید غسل ورکاوه، وشوې. د خدای له خوا د قربانۍ وری';
  const passage = { reference: 'John 1:28' };
  const start = text.indexOf('وشوې');
  const sentence = reviewedBibleSentence(text, start, passage);
  expect(sentence?.english).toContain('where John was baptizing people');
  expect(sentence?.text).toBe(text.split('.')[0] + '.');
  expect(reviewedBibleSentence(text, text.lastIndexOf('وری'), passage)).toBeNull();
  expect(reviewedBibleSentence(text, start, { reference: 'John 1:29' })).toBeNull();
  expect(bibleSentenceEvidence(sentence, start, lookup('وشوې'))).toMatchObject({
    pronunciation: 'óoshwe',
    thirdTrigger: { text: 'پېښې' },
  });
  expect(bibleSentenceEvidence(sentence, text.indexOf('اردن'), lookup('اردن'))).toBeNull();
});

describe('bounded mini-pronoun clues', () => {
  it('links the two local clauses while preserving verse-relative offsets', () => {
    const start = john.indexOf('یې');
    expect(miniPronounVerbToLookup(john, start)).toBe('راکړ');
    const clue = analyzeMiniPronoun(john, start, lookup('راکړ'))!;
    expect(clue.referent).toMatchObject({ text: 'هغه', start: 0 });
    expect(john.slice(clue.verb.start, clue.verb.end)).toBe('راکړ');
  });
  it('finds a possible antecedent only in the immediately supplied earlier verse', () => {
    const text = 'مونږ ته یې برکت راکړ.';
    const previous = { verse: 15, reference: 'John 1:15', text: 'هغه مونږ ته برکت راکړ.' };
    expect(analyzeMiniPronoun(text, text.indexOf('یې'), lookup('راکړ'), previous)).toMatchObject({ previousReference: 'John 1:15', referent: { text: 'هغه' } });
    expect(analyzeMiniPronoun(text, text.indexOf('یې'), lookup('راکړ'))?.referent).toBeUndefined();
  });
  it('does not invent an antecedent after a quote, competitor, or different verb', () => {
    for (const prior of ['«هغه برکت راکړ»', 'هغه هغوی ته برکت راکړ', 'هغه برکت ورکړ']) {
      const text = `${prior}، مونږ ته یې برکت راکړ.`;
      expect(analyzeMiniPronoun(text, text.indexOf('یې'), lookup('راکړ'))?.referent).toBeUndefined();
    }
  });
  it('abstains from a role on an equative, possessive, or punctuation-separated verb', () => {
    for (const text of ['ته چېرته یې؟', 'ورور یې دلته دی.', 'هغه راغی، یې، برکت راکړ.', 'هغه کتاب راکړ، پلار یې کتاب راکړ.', 'ما یې کتاب ولوست.', 'ورور یې وویل چې ما کتاب ولید.', 'مونږ ته یې "ده راکړ".']) {
      const word = miniPronounVerbToLookup(text, text.indexOf('یې'));
      expect(analyzeMiniPronoun(text, text.indexOf('یې'), word ? lookup(word) : [])).toBeNull();
    }
    expect(miniPronounVerbToLookup('ته چیرته ي؟', 10)).toBeNull();
  });
});

describe('phrase-first Word Study readings', () => {
  function analyze(text: string, word: string) {
    const start = text.indexOf(word);
    const candidates = lookup(word);
    const neighbor = nearbyWordToLookup(text, start, candidates);
    return analyzeInflectionContext(text, start, candidates, neighbor ? lookup(neighbor) : []);
  }
  it('splits the reviewed direction form only with the indexed perfective base', () => {
    const word = 'وروپېژنم';
    const clause = 'د دې دپاره چې هغه د اسراییلو خلکو ته ' + word + '.';
    const start = clause.indexOf(word);
    expect(nearbyWordToLookup(clause, start, [])).toBe('وپېژنم');
    expect(analyzeInflectionContext(clause, start, [], lookup('پېژنم'))?.parts).toBeUndefined();
    const evidence = analyze(clause, word);
    expect(evidence?.pronunciation).toBe('wăr-óopejzanum');
    expect(evidence?.reading).toContain('people of Israel');
    expect(evidence?.parts?.map(part => part.form)).toEqual(['ور', 'و', 'پېژن', 'م']);
    expect(evidence?.baseForm?.p).toBe('پېژندل');
    expect(analyze('چې هغه ماشومانو ته ' + word + '.', word)?.reading).toContain('First-person singular');
    expect(analyze('د دې دپاره چې هغه د اسراییلو خلکو ته، ' + word + '.', word)?.trigger).toBeUndefined();
  });
  it('requires both a short verb root and the compound complement for the cry-out sense', () => {
    const cry = analyze('زه د نارې وهونکي اواز یم.', 'وهونکي');
    expect(cry?.pronunciation).toBe('wahóonkee');
    expect(cry?.reading).toContain('crying out');
    expect(analyze('زه د نارې، وهونکي اواز یم.', 'وهونکي')?.reading).toBeUndefined();
    expect(analyze('کار کوونکی', 'کوونکی')?.parts?.[1].form).toBe('ونکی');
    expect(analyze('هېڅونکې', 'هېڅونکې')?.parts).toBeUndefined();
  });
  it('recognizes the passive perfect when tapping any of its three words', () => {
    for (const word of ['لېږل', 'شوي', 'وو']) {
      const evidence = analyze('استازي چې د فریسیانو له خوا لېږل شوي وو،', word);
      expect(evidence?.reading).toContain('had been sent');
      expect(evidence?.parts?.map(p => p.form)).toEqual(['لېږل', 'شوي', 'وو']);
    }
    expect(analyze('مونږ لېږل شوي یو.', 'لېږل')?.reading).toContain('we have been sent');
    expect(analyze('لېږل، شوي وو.', 'لېږل')?.parts).toBeUndefined();
    expect(analyze('نه لېږل شوي وو.', 'لېږل')?.reading).toBeUndefined();
    expect(analyze('لېږل شوي دی.', 'لېږل')?.parts).toBeUndefined();
    expect(analyze('کور شوي وو.', 'کور')?.parts).toBeUndefined();
  });
  it('chooses speech in the Isaiah quote and leaves the adjective available elsewhere', () => {
    for (const word of ['ویلي', 'دي']) {
      const evidence = analyze('لکه څنګه چې اشعیا نبي ویلي دي:', word);
      expect(evidence?.reading).toContain('Isaiah has said');
      expect(evidence?.shortClue).toContain('Present perfect');
    }
    expect(analyze('ویلي دي.', 'ویلي')?.preferredEntryId).toBeUndefined();
  });
  it('chooses water inside the sandwich without eliminating the homograph', () => {
    expect(analyze('زه په اوبو باندې د تعمید غسل ورکوم.', 'اوبو')?.reading).toContain('with water');
    expect(analyze('په اوبو باندې.', 'اوبو')?.preferredEntryId).toBe(1527815129);
    expect(lookup('اوبو').some(c => c.e.includes('weave'))).toBe(true);
    expect(analyze('اوبو باندې.', 'اوبو')?.preferredEntryId).toBeUndefined();
  });
  it('chooses love in the thread-of-love phrase and keeps the other reading', () => {
    const evidence = analyze('ترڅو هغوی زړور شي او د مینې په تار یو د بل سره وګنډل شي.', 'مینې');
    expect(evidence).toMatchObject({
      preferredEntryId: 1527812903,
      pronunciation: 'méene',
      trigger: { text: 'د' },
      secondaryTrigger: { text: 'په' },
      thirdTrigger: { text: 'تار' },
    });
    const ranked = orderCandidates(lookup('مینې'), evidence);
    expect(ranked[0].id).toBe(1527812903);
    expect(ranked.slice(1).some(entry => entry.id === 1527812899)).toBe(true);
    expect(analyze('د مینې په غږ.', 'مینې')?.preferredEntryId).toBeUndefined();
    expect(analyze('د مینې، په تار.', 'مینې')?.preferredEntryId).toBeUndefined();
  });
});

describe('relative-clause clues', () => {
  it('links the first چې to زوی and its descriptive clause, but not the second occurrence', () => {
    const text = 'خو د خدای یوازېنی زوی چې پلار ته تر ټولو نژدې دی، خلکو ته وښودل چې خدای څوک دی.';
    const first = text.indexOf('چې');
    const evidence = analyzeInflectionContext(text, first, lookup('چې'), lookup(nearbyWordToLookup(text, first, lookup('چې'))!));
    expect(evidence?.shortClue).toContain('may describe زوی');
    expect(evidence?.trigger?.text).toBe('زوی');
    expect(evidence?.secondaryTrigger?.text).toBe('دی');
    const second = text.lastIndexOf('چې');
    const after = nearbyWordToLookup(text, second, lookup('چې'));
    expect(analyzeInflectionContext(text, second, lookup('چې'), after ? lookup(after) : [])?.shortClue || '').not.toContain('may describe');
    const complement = 'دا حقیقت چې هغه ناروغ دی، مهم دی.';
    const position = complement.indexOf('چې');
    expect(analyzeInflectionContext(complement, position, lookup('چې'), lookup('حقیقت'))?.shortClue || '').not.toContain('may describe');
  });
});

describe('showing to the people', () => {
  it('identifies the recipient and content in the reviewed verse', () => {
    const text = 'د خدای زوی خلکو ته وښودل چې خدای څوک دی.';
    const evidence = analyzeInflectionContext(text, text.indexOf('وښودل'), lookup('وښودل'));
    expect(evidence?.phraseMeaning).toBe('showed the people who God is');
    expect([evidence?.trigger?.text, evidence?.secondaryTrigger?.text, evidence?.thirdTrigger?.text]).toEqual(['خلکو', 'ته', 'چې']);
    expect(evidence?.explanation).toContain('does not establish');
  });
  it('does not claim the reviewed meaning in a different or interrupted phrase', () => {
    for (const text of ['خلکو نه وښودل چې خدای څوک دی.', 'خلکو ته وښودل چې هغه څوک دی.', 'خلکو ته وښودل، چې خدای څوک دی.', 'خلکو ته وویل چې خدای څوک دی.']) {
      const word = text.includes('وښودل') ? 'وښودل' : 'وویل';
      expect(analyzeInflectionContext(text, text.indexOf(word), lookup(word))?.phraseMeaning).not.toBe('showed the people who God is');
    }
  });
});

describe('negative perfect with the equative before the participle', () => {
  const text = 'هېچا هېڅکله خدای نه دی لیدلی، خو هغه دی.';
  for (const word of ['نه', 'دی', 'لیدلی']) it(`recognizes the phrase when selecting ${word}`, () => {
    const start = text.indexOf(word);
    const candidates = lookup(word);
    const nearby = nearbyWordToLookup(text, start, candidates);
    const evidence = analyzeInflectionContext(text, start, candidates, nearby ? lookup(nearby) : []);
    expect(evidence?.phraseMeaning).toBe('has not seen');
    expect(evidence?.preferredEntryId).toBe(word === 'نه' ? 1527816042 : word === 'دی' ? 1527812562 : 1527812275);
    expect(evidence?.shortClue).toContain('negative present perfect');
    expect([evidence?.trigger?.text, evidence?.secondaryTrigger?.text]).toEqual(expect.arrayContaining(['نه', 'دی', 'لیدلی'].filter(w => w !== word)));
  });
  it('does not match an adjective, punctuation, or an unrelated later equative', () => {
    for (const text of ['هغه نه دی ښه.', 'هغه نه، دی لیدلی.', 'هغه نه دی لیدلې.', 'هغه نه دی لیدلي.', 'هغه نه دی لیدلی، خو هغه دی.']) {
      const start = text.lastIndexOf('دی');
      const next = nearbyWordToLookup(text, start, lookup('دی'));
      const evidence = analyzeInflectionContext(text, start, lookup('دی'), next ? lookup(next) : []);
      expect(evidence?.phraseMeaning).not.toBe('has not seen');
    }
  });
});
