import { Candidate, normalizeForm } from './lookup';
import kawulForms from '../../data/lingdocs-kawul-forms.json';
import kawulPastForms from '../../data/lingdocs-kawul-past-forms.json';

export interface TextToken { text: string; start: number; end: number; isWord: boolean }
export function tokenizePashto(text: string): TextToken[] {
  return [...text.matchAll(/[\p{L}\p{M}\u200c\u200d]+|[^\p{L}\p{M}\u200c\u200d]+/gu)].map(match => ({
    text: match[0], start: match.index!, end: match.index! + match[0].length,
    isWord: /\p{Script=Arabic}/u.test(match[0]) && /\p{L}/u.test(match[0]),
  }));
}
/** Keep original offsets so highlights still refer to the selected occurrence. */
export function sentenceTokens(text: string, start: number): TextToken[] {
  const boundaries = [...text.matchAll(/[.!?؟۔]+/gu)];
  const left = boundaries.filter(m => m.index! < start).at(-1);
  const right = boundaries.find(m => m.index! >= start);
  const from = left ? left.index! + left[0].length : 0;
  const to = right ? right.index! + right[0].length : text.length;
  return tokenizePashto(text).filter(t => t.end > from && t.start < to).map(t => ({
    ...t, text: text.slice(Math.max(t.start, from), Math.min(t.end, to)),
  }));
}
export interface ContextEvidence {
  status: 'supported' | 'unresolved';
  target: TextToken;
  trigger?: TextToken;
  secondaryTrigger?: TextToken;
  thirdTrigger?: TextToken;
  passageTrigger?: { reference: string; token: TextToken };
  preferredEntryId?: number;
  reading?: string;
  pronunciation?: string;
  parts?: { form: string; label: string; highlight?: boolean }[];
  baseForm?: Pick<Candidate, 'id' | 'p' | 'f' | 'e'>;
  comparisons?: { form: string; pronunciation: string; meaning: string }[];
  shortClue?: string;
  phraseMeaning?: string;
  explanation: string;
  source: string;
}
// Only cross an unbroken run of loaded verses; references are never inferred
// from array position or passed to the server-side word-analysis endpoint.
export interface PassageVerse { verse: number; reference: string; text: string }

function clauseEndVerb(text: string, start: number): TextToken | undefined {
  const tail = text.slice(start);
  const end = tail.search(/[,.،;؛:!?؟۔«»“”"'\n]/u);
  const tokens = tokenizePashto(end < 0 ? tail : tail.slice(0, end)).filter(t => t.isWord);
  if (tokens.length > 16) return undefined;
  const last = tokens.at(-1);
  return last && { ...last, start: last.start + start, end: last.end + start };
}

export function miniPronounVerbToLookup(text: string, start: number): string | null {
  const token = tokenizePashto(text).find(t => t.start === start && t.isWord);
  return token && normalizeForm(token.text) === 'یې' ? clauseEndVerb(text, token.end)?.text || null : null;
}

export function analyzeYeEquative(text: string, start: number): ContextEvidence | null {
  const words = tokenizePashto(text);
  const target = words.find(t => t.start === start && t.text === 'یې');
  if (!target) return null;
  const left = text.slice(0, start);
  const boundary = [...left.matchAll(/[.،,؛:!?؟۔«»“”]/gu)].at(-1);
  const before = words.filter(t => t.isWord && t.start > (boundary?.index ?? -1) && t.end <= start);
  const prefix = before.map(t => normalizeForm(t.text)).join(' ').replace(/^نو بیا /u, '');
  const after = text.slice(target.end);
  const questionEnd = /^\s*[؟?]/u.test(after);
  const prophet = prefix === 'ته هغه پیغمبر' && /^\s+چې\s+(?:مونږ|موږ)\s+ورته\s+په\s+تمه\s+یو\s*[؟?]/u.test(after);
  const meaning = prophet ? 'are you the prophet we are waiting for'
    : questionEnd && prefix === 'ته الیاس نبي' ? 'are you Elijah the prophet'
    : questionEnd && prefix === 'ته څوک' ? 'who are you' : null;
  if (!meaning) return null;
  const there = prophet ? words.find(t => t.start > target.end && t.text === 'ورته') : undefined;
  const relative = prophet ? ' In the following clause, ورته refers back to the prophet: “we are waiting for him.”' : '';
  return {
    status: 'supported', target, trigger: before.find(t => t.text === 'ته'), secondaryTrigger: before.at(-1), thirdTrigger: there,
    preferredEntryId: 1716081913341, pronunciation: 'ye',
    reading: `“${meaning}?” یې means “are” with singular ته (“you”).${relative}`,
    explanation: `ته is the person being addressed. یې is the second-person singular equative “are.”${relative}`,
    source: 'https://grammar.lingdocs.com/phrase-structure/ep/',
  };
}

export function analyzeYeSpeech(text: string, start: number, verbCandidates: Candidate[], previous?: PassageVerse): ContextEvidence | null {
  const words = tokenizePashto(text);
  const target = words.find(t => t.start === start && t.text === 'یې');
  if (!target || !/^هغه\s+اقرار\s+وکړ\s+او\s+منکر\s+نه\s+شو[،,]\s+بلکې\s+ښکاره\s+$/u.test(text.slice(0, start)) ||
      !/^\s+وویل\s*:\s*«?زه مسیح نه یم/u.test(text.slice(target.end)) ||
      !verbCandidates.some(c => c.id === 1527817013 && c.matches.some(f => f.p === 'وویل' && f.state === 'perfective-past'))) return null;
  const verb = clauseEndVerb(text, target.end);
  const john = previous?.reference === 'John 1:19' && previous.text.startsWith('د یحیی شاهدي دا وه:')
    ? tokenizePashto(previous.text).find(t => t.text === 'یحیی') : undefined;
  const speaker = john ? 'John the Baptist' : 'the person who confessed';
  return {
    status: 'supported', target, trigger: verb, secondaryTrigger: words[0],
    passageTrigger: john && previous ? { reference: previous.reference, token: john } : undefined,
    preferredEntryId: 1527813112, pronunciation: 'ye',
    reading: `“He said plainly.” یې is the “he,” referring to ${speaker}.`,
    explanation: `The verb وویل (“said”) is a simple past form. The mini-pronoun یې marks the speaker, ${speaker}. The earlier هغه (“he”) carries the same speaker into this clause.`,
    source: 'https://grammar.lingdocs.com/pronouns/pronouns-mini/',
  };
}

const agentiveEndings: Record<string, { phonetics: string; label: string }> = {
  ونکی: { phonetics: 'óonkay', label: 'masculine singular' },
  ونکي: { phonetics: 'óonkee', label: 'masculine plural or first inflection' },
  ونکې: { phonetics: 'óonke', label: 'feminine singular or plural' },
  ونکو: { phonetics: 'óonko', label: 'second inflection' },
};

function agentiveStem(word: string) {
  const match = /^(\p{Script=Arabic}+?)(ونکی|ونکي|ونکې|ونکو)$/u.exec(normalizeForm(word));
  return match ? { stem: match[1], suffix: match[2] } : null;
}

const perfectAuxiliaries: Record<string, { id: number; pronunciation: string; tense: 'present' | 'past' }> = {
  دی: { id: 1527812562, pronunciation: 'day', tense: 'present' },
  ده: { id: 1527812534, pronunciation: 'da', tense: 'present' },
  دي: { id: 1527812554, pronunciation: 'dee', tense: 'present' },
  وو: { id: 1527815414, pronunciation: 'woo', tense: 'past' },
  ول: { id: 1716082467381, pronunciation: 'wul', tense: 'past' },
};

const passiveAuxiliaries = {
  شوی: { form: 'shúway', helpers: ['دی'] },
  شوي: { form: 'shúwee', helpers: ['دي', 'وو', 'ول', 'یو'] },
  شوې: { form: 'shúwe', helpers: ['ده'] },
};

function passivePerfectParts(tokens: TextToken[], index: number) {
  for (const position of [0, 1, 2]) {
    const from = index - position * 2;
    if (from < 0) continue;
    const [main, participle, auxiliary] = [tokens[from], tokens[from + 2], tokens[from + 4]];
    if (!main?.isWord || !participle?.isWord || !auxiliary?.isWord ||
        ![1, 3].every(offset => /^\s+$/u.test(tokens[from + offset]?.text || ''))) continue;
    if (normalizeForm(tokens[from - 2]?.text || '') === 'نه' && /^\s+$/u.test(tokens[from - 1]?.text || '')) continue;
    const shape = passiveAuxiliaries[normalizeForm(participle.text) as keyof typeof passiveAuxiliaries];
    const helper = normalizeForm(auxiliary.text);
    if (shape?.helpers.includes(helper)) return { main, participle, auxiliary, position, shape, helper };
  }
  return null;
}

function positivePerfect(text: string, target: TextToken, partner: TextToken, entries: Candidate[], auxiliarySelected: boolean, following?: TextToken): ContextEvidence | null {
  const participle = auxiliarySelected ? partner : target;
  const auxiliary = auxiliarySelected ? target : partner;
  const helper = perfectAuxiliaries[normalizeForm(auxiliary.text)];
  if (!helper) return null;
  const verbs = entries.filter(c => /^v\./.test(c.c) && c.matches.some(f => f.state === 'past-participle' && normalizeForm(f.p) === normalizeForm(participle.text)));
  if (!verbs.length) return null;
  const speech = verbs.find(c => c.id === 1527817013);
  const quotesIsaiah = speech && normalizeForm(auxiliary.text) === 'دي' &&
    /اشعیا\s+نبي\s+$/u.test(text.slice(0, participle.start)) && /^\s*:/u.test(text.slice(auxiliary.end));
  const reportsSpeech = speech && helper.tense === 'past' && following?.isWord && normalizeForm(following.text) === 'چې' &&
    /^\s+$/u.test(text.slice(auxiliary.end, following.start));
  const supportedSpeech = quotesIsaiah || reportsSpeech;
  if (helper.tense === 'past' && !supportedSpeech && entries.some(c => /n\.|adj\./.test(c.c))) return null;
  const tense = helper.tense === 'present' ? 'Present perfect' : 'Past perfect';
  const formula = helper.tense === 'present' ? '“has/have” + participle' : '“had” + participle';
  const reading = quotesIsaiah && helper.tense === 'present'
    ? '“As the prophet Isaiah has said.” In natural English, “as the prophet Isaiah said.”'
    : reportsSpeech ? '“had said that” · The saying happened before another past event.' : undefined;
  const selectedVerb = supportedSpeech ? speech : verbs.length === 1 && entries.length === 1 ? verbs[0] : undefined;
  const form = selectedVerb?.matches.find(f => f.state === 'past-participle' && normalizeForm(f.p) === normalizeForm(participle.text));
  return {
    status: 'supported', target, trigger: partner, secondaryTrigger: reportsSpeech ? following : undefined,
    preferredEntryId: selectedVerb ? auxiliarySelected ? helper.id : selectedVerb.id : undefined,
    pronunciation: auxiliarySelected ? helper.pronunciation : form?.f,
    reading,
    phraseMeaning: reportsSpeech ? 'had said that' : undefined,
    shortClue: reading ? `${tense} · ${formula}.` : `Possible ${tense.toLowerCase()}: ${formula} in English.`,
    explanation: `${participle.text} can be a past participle${selectedVerb ? ` of ${selectedVerb.p} (“${selectedVerb.e}”)` : ''}. With the ${helper.tense} equative ${auxiliary.text}, it forms a ${tense.toLowerCase()} construction, expressed in English as ${formula}.${quotesIsaiah ? ' The speaker is the prophet Isaiah. The form دي does not make Isaiah plural.' : ''}`,
    parts: [{ form: participle.text, label: 'past participle' }, { form: auxiliary.text, label: `${helper.tense} auxiliary` }],
    comparisons: supportedSpeech ? [
      { form: 'ویلي دي', pronunciation: 'wáyulee dee', meaning: 'has/have said' },
      { form: 'ویلي وو / ویلي ول', pronunciation: 'wáyulee woo / wul', meaning: 'had said' },
      { form: 'وویل', pronunciation: 'óowayul', meaning: 'said · simple past' },
    ] : undefined,
    source: 'https://grammar.lingdocs.com/verbs/master-chart/',
  };
}

export interface MiniPronounClue { verb: TextToken; referent?: TextToken; previousReference?: string }
/** A deliberately narrow repeated-verb cue, not general coreference resolution. */
export function analyzeMiniPronoun(text: string, start: number, verbCandidates: Candidate[], previous?: PassageVerse): MiniPronounClue | null {
  const token = tokenizePashto(text).find(t => t.start === start && t.isWord);
  if (!token || normalizeForm(token.text) !== 'یې') return null;
  const verb = clauseEndVerb(text, token.end);
  if (!verb || !verbCandidates.some(c => /^v\.\s*trans\./.test(c.c) &&
    c.matches.some(f => ['perfective-past', 'imperfective-past'].includes(f.state) && normalizeForm(f.p) === normalizeForm(verb.text)))) return null;
  const left = text.slice(0, token.start);
  const boundary = [...left.matchAll(/[,.،;؛:!?؟۔«»“”\n]/gu)].at(-1);
  const prefix = tokenizePashto(left.slice(boundary ? boundary.index! + boundary[0].length : 0)).filter(t => t.isWord).map(t => normalizeForm(t.text)).join(' ');
  // This first rule handles an explicit "to us" recipient. Without a fuller
  // syntactic parse, an overt agent or a possessive reading can compete.
  if (!['مونږ ته', 'موږ ته'].includes(prefix)) return null;
  let priorText = boundary && /[,،]/u.test(boundary[0]) ? left.slice(0, boundary.index) : '';
  let offset = 0;
  let previousReference: string | undefined;
  if (!priorText && previous && !boundary) { priorText = previous.text.replace(/[.!؟۔]\s*$/u, ''); previousReference = previous.reference; }
  // Quotes, earlier clause boundaries, and competing demonstratives make the
  // antecedent unsafe to propose. Keep the grammatical role clue anyway.
  if (/[«»“”"']/u.test(priorText)) return { verb };
  const lastBoundary = [...priorText.matchAll(/[,.،;؛:!?؟۔«»“”\n]/gu)].at(-1);
  if (lastBoundary) { offset = lastBoundary.index! + lastBoundary[0].length; priorText = priorText.slice(offset); }
  if (/[«»“”"']/u.test(priorText) || /[«»“”"']/u.test(left.slice(boundary?.index ?? 0))) return { verb };
  const words = tokenizePashto(priorText).filter(t => t.isWord);
  const first = words[0]; const last = words.at(-1);
  const hasCompetitor = words.slice(1, -1).some(t => ['هغه', 'هغوی', 'ده', 'دې'].includes(normalizeForm(t.text)));
  if (!first || !last || normalizeForm(first.text) !== 'هغه' || hasCompetitor || normalizeForm(last.text) !== normalizeForm(verb.text)) return { verb };
  return { verb, referent: { ...first, start: first.start + offset, end: first.end + offset }, previousReference };
}
// The four words must be contiguous; punctuation ends this local clue.
function negativeCompoundPerfect(tokens: TextToken[], targetIndex: number): { parts: TextToken[]; position: number } | null {
  for (let position = 0; position < 4; position++) {
    const first = targetIndex - position * 2;
    if (first < 0) continue;
    const parts = [tokens[first], tokens[first + 2], tokens[first + 4], tokens[first + 6]];
    if (parts.every(t => t?.isWord) && normalizeForm(parts[2].text) === 'نه' &&
        ['وم', 'یم'].includes(normalizeForm(parts[3].text)) &&
        [1, 3, 5].every(offset => /^\s+$/u.test(tokens[first + offset]?.text || ''))) return { parts, position };
  }
  return null;
}
/** Deliberately local: a distant particle is not evidence for a dependency. */
export function compoundComplementToLookup(text: string, start: number, candidates: Candidate[]): string | null {
  if (!candidates.some(c => c.p === 'کول' && /^v\./.test(c.c))) return null;
  const tokens = tokenizePashto(text); const i = tokens.findIndex(t => t.start === start && t.isWord);
  if (i < 4 || normalizeForm(tokens[i - 2]?.text || '') !== 'نه' || !tokens[i - 4]?.isWord ||
      !/^\s+$/u.test(tokens[i - 1]?.text || '') || !/^\s+$/u.test(tokens[i - 3]?.text || '')) return null;
  return tokens[i - 4].text;
}
const directionalRecognition = { surface: 'وروپېژنم', prefix: 'ور', base: 'وپېژنم', entryId: 1527815165 };

/** Only fetch a related form when it can inform one of the supported clues. */
export function nearbyWordToLookup(text: string, start: number, candidates: Candidate[]): string | null {
  const complement = compoundComplementToLookup(text, start, candidates);
  if (complement) return complement;
  const tokens = tokenizePashto(text); const i = tokens.findIndex(t => t.start === start && t.isWord);
  if (i < 0) return null;
  if (normalizeForm(tokens[i].text) === directionalRecognition.surface) return directionalRecognition.base;
  const passive = passivePerfectParts(tokens, i);
  if (passive && passive.position !== 0) return passive.main.text;
  const agentive = agentiveStem(tokens[i].text);
  if (agentive) return agentive.stem + 'ل';
  if (normalizeForm(tokens[i].text) === 'بې' && tokens[i + 2]?.isWord && tokens[i + 4]?.isWord &&
      [tokens[i + 1], tokens[i + 3]].every(t => /^\s+$/u.test(t?.text || ''))) return tokens[i + 4].text;
  if (normalizeForm(tokens[i - 2]?.text || '') === 'بې' && tokens[i + 2]?.isWord &&
      [tokens[i - 1], tokens[i + 1]].every(t => /^\s+$/u.test(t?.text || ''))) return tokens[i + 2].text;
  // A joined بې complement may precede a conjugated helper. Fetch the
  // helper, whose LingDocs entry carries the dictionary compound links.
  if (normalizeForm(tokens[i].text).startsWith('بې') && tokens[i + 2]?.isWord &&
      /^\s+$/u.test(tokens[i + 1]?.text || '')) return tokens[i + 2].text;
  if (normalizeForm(tokens[i].text) === 'چې' && tokens[i - 2]?.isWord && /^\s+$/u.test(tokens[i - 1]?.text || '')) return tokens[i - 2].text;
  // Negative perfects can put the equative before the past participle.
  for (const position of [0, 1]) {
    const first = i - position * 2;
    const parts = [tokens[first], tokens[first + 2], tokens[first + 4]];
    if (parts.every(t => t?.isWord) && normalizeForm(parts[0].text) === 'نه' &&
        normalizeForm(parts[1].text) === 'دی' && [1, 3].every(n => /^\s+$/u.test(tokens[first + n]?.text || ''))) return parts[2].text;
  }
  const negativePerfect = negativeCompoundPerfect(tokens, i);
  if (negativePerfect && negativePerfect.position !== 1) return negativePerfect.parts[1].text;
  if (perfectAuxiliaries[normalizeForm(tokens[i].text)] && tokens[i - 2]?.isWord &&
      /^\s+$/u.test(tokens[i - 1]?.text || '') &&
      candidates.some(c => c.id === perfectAuxiliaries[normalizeForm(tokens[i].text)].id)) return tokens[i - 2].text;
  // Fetch the participle from either end of an adjacent three-word compound.
  if (normalizeForm(tokens[i].text) === 'وي' && tokens[i - 2]?.isWord && /^\s+$/u.test(tokens[i - 1]?.text || '')) return tokens[i - 2].text;
  if (tokens[i + 2]?.isWord && normalizeForm(tokens[i + 4]?.text || '') === 'وي' &&
      /^\s+$/u.test(tokens[i + 1]?.text || '') && /^\s+$/u.test(tokens[i + 3]?.text || '')) return tokens[i + 2].text;
  if (!candidates.some(c => (c.id === 1527813602 && c.matches.some(f => f.state === '2nd')) || c.id === 1527814780)) return null;
  return i >= 0 && /^\s+$/u.test(tokens[i + 1]?.text || '') && tokens[i + 2]?.isWord ? tokens[i + 2].text : null;
}
export function orderCandidates(candidates: Candidate[], evidence: ContextEvidence | null): Candidate[] {
  const preferred = evidence?.preferredEntryId;
  return preferred === undefined ? candidates : [...candidates].sort((a, b) => Number(b.id === preferred) - Number(a.id === preferred));
}
export function analyzeInflectionContext(text: string, start: number, candidates: Candidate[], nearbyCandidates: Candidate[] = []): ContextEvidence | null {
  const tokens = tokenizePashto(text);
  const i = tokens.findIndex(t => t.start === start && t.isWord);
  if (i < 0) return null;
  const target = tokens[i];
  const previous = tokens[i - 2];
  const next = tokens[i + 2];
  const separatedBySpace = /^\s+$/u.test(tokens[i - 1]?.text || '');
  const followedBySpace = /^\s+$/u.test(tokens[i + 1]?.text || '');
  const particle = previous && normalizeForm(previous.text);
  const ending = next && normalizeForm(next.text);
  const next2 = tokens[i + 4]; const prev2 = tokens[i - 4];
  const next3 = tokens[i + 6];
  // The held dictionary lacks قهرېدل. Isaiah 64:9 attests its command
  // with په between مه and the verb. Keep that gap specific to this idiom.
  if (normalizeForm(target.text) === 'قهرېږه' && separatedBySpace) {
    const withPreposition = particle === 'په' && /^\s+$/u.test(tokens[i - 3]?.text || '');
    const marker = withPreposition ? prev2 : previous;
    if (marker?.isWord && normalizeForm(marker.text) === 'مه') {
      const withUs = /(?:^|\s)په\s+(?:مونږ|موږ)\s+باندې\s+دومره\s*$/u.test(normalizeForm(text.slice(0, marker.start)));
      return {
        status: 'supported', target, trigger: marker, secondaryTrigger: withPreposition ? previous : undefined,
        pronunciation: 'qahreGa',
        reading: withUs ? '“Don’t be so angry with us.”' : '“Don’t be angry.”',
        shortClue: 'Negative command · second-person singular of قهرېدل (“to become angry”).',
        explanation: 'قهرېږه comes from قهرېدل (“to become angry”). The stem is قهرېږ and the ending ـه addresses one person. مه makes the command negative and takes the stress.',
        parts: [
          { form: marker.text, label: 'Don’t · mú', highlight: true },
          ...(withPreposition ? [{ form: previous.text, label: 'Part of “be angry”', highlight: false }] : []),
          { form: 'قهرېږ', label: 'Verb stem', highlight: false },
          { form: 'ه', label: 'Singular “you” ending', highlight: true },
        ],
        source: 'https://grammar.lingdocs.com/verbs/imperative-verbs/#negative-imperatives',
      };
    }
  }
  if (normalizeForm(target.text) === directionalRecognition.surface) {
    const baseForm = nearbyCandidates.find(candidate => candidate.id === directionalRecognition.entryId);
    const form = baseForm?.matches.find(match =>
      match.p === directionalRecognition.base && match.state === 'perfective-nonimperative' && match.f);
    if (baseForm && form) {
      const purposeClause = /(?:^|\s)د\s+دې\s+(?:دپاره|لپاره)\s+چې\s+هغه\s+د\s+اسراییلو\s+خلکو\s+ته\s*$/u
        .test(normalizeForm(text.slice(0, start)));
      return {
        status: 'supported', target, baseForm: { id: baseForm.id, p: baseForm.p, f: baseForm.f, e: baseForm.e },
        trigger: purposeClause ? tokens[i - 12] : undefined,
        secondaryTrigger: purposeClause ? prev2 : undefined,
        thirdTrigger: purposeClause ? previous : undefined,
        pronunciation: `wăr-${form.f}`,
        reading: purposeClause
          ? '“So that I could make him known to the people of Israel.”'
          : 'First-person singular · perfective form with a directional prefix.',
        shortClue: purposeClause
          ? 'ور points to the people of Israel. ـم marks “I,” John.'
          : 'ور points toward a third person. ـم marks “I.”',
        explanation: purposeClause
          ? 'د دې دپاره چې introduces John’s purpose, so the perfective stem takes the subjunctive reading here. The first-person singular ending ـم marks John as the speaker and subject. هغه refers to Jesus, the person being made known. د اسراییلو خلکو ته names the recipients, and ور points toward them.'
          : 'ور is the third-person directional pronoun and comes before the perfective و. The nonpast ending ـم marks first-person singular.',
        parts: [
          { form: directionalRecognition.prefix, label: 'Direction · wăr', highlight: true },
          { form: 'و', label: 'Perfective · óo', highlight: false },
          { form: 'پېژن', label: 'Stem · pejzan', highlight: false },
          { form: 'م', label: 'I · um', highlight: true },
        ],
        source: 'https://grammar.lingdocs.com/pronouns/pronouns-directional/',
      };
    }
  }
  const passive = passivePerfectParts(tokens, i);
  if (passive) {
    const { main, participle, auxiliary, position, shape, helper } = passive;
    const base = (position === 0 ? candidates : nearbyCandidates).find(c => /^v\.\s*trans\./.test(c.c) && normalizeForm(c.p) === normalizeForm(main.text));
    if (base) {
      const equative = helper === 'یو' ? { pronunciation: 'yoo', tense: 'present', id: 1716081805938 } : perfectAuxiliaries[helper];
      const isPast = equative.tense === 'past';
      const phrase = [main, participle, auxiliary].map(t => t.text).join(' ');
      // The passive phrase keeps the stress on the participle.
      const mainPhonetics = base.f.split(',')[0].normalize('NFD').replace(/\u0301/gu, '').normalize('NFC');
      const meaning = base.id === 1527813866
        ? helper === 'یو' ? 'we have been sent' : isPast ? 'had been sent' : 'has/have been sent' : undefined;
      const tense = isPast ? 'Past' : 'Present';
      const format = isPast ? 'had been' : 'has/have been';
      const cues = [main, participle, auxiliary].filter(t => t !== target);
      return {
        status: 'supported', target, trigger: cues[0], secondaryTrigger: cues[1],
        preferredEntryId: [base.id, 1527812754, equative.id][position],
        pronunciation: [base.f, shape.form, equative.pronunciation][position],
        reading: meaning ? `${phrase} (${mainPhonetics} ${shape.form} ${equative.pronunciation}) · “${meaning}”` : undefined,
        shortClue: `${tense} perfect passive${meaning ? '.' : ` · “${format}” + English participle. Base verb: ${base.e}.`}`,
        explanation: `${main.text} supplies the action (“${base.e}”). ${participle.text}, the participle of کېدل, makes it passive. ${auxiliary.text} is the ${equative.tense} equative, giving “${format}” in English.${meaning && isPast && /استازي\s+چې\s+د\s+فریسیانو\s+له\s+خوا\s*$/u.test(text.slice(0, main.start)) ? ' In this verse, the delegates had been sent by the Pharisees.' : ''}`,
        parts: [{ form: main.text, label: 'main verb' }, { form: participle.text, label: 'passive participle' }, { form: auxiliary.text, label: `${equative.tense} auxiliary` }],
        source: 'https://grammar.lingdocs.com/verbs/passive-voice/',
      };
    }
  }
  const agentive = agentiveStem(target.text);
  const root = agentive && nearbyCandidates.find(c => /^v\./.test(c.c) && c.p === agentive.stem + 'ل');
  if (agentive && root) {
    const suffix = agentiveEndings[agentive.suffix];
    const compound = separatedBySpace && previous?.isWord
      ? root.compounds?.find(c => normalizeForm(c.prefix) === particle) : undefined;
    const isCryingVoice = compound?.id === 1709129353096 && separatedBySpace && followedBySpace &&
      normalizeForm(prev2?.text || '') === 'د' && /^\s+$/u.test(tokens[i - 3]?.text || '') &&
      ['اواز', 'آواز'].includes(ending || '') && agentive.suffix === 'ونکي';
    const cryOut = compound && [1709129353096, 1527817369].includes(compound.id);
    const gloss = cryOut ? 'to cry out, shout' : compound?.e || root.e;
    const base = root.f.split(',')[0].trim();
    const pronunciation = /[uú]l$/u.test(base) ? base.replace(/[uú]l$/u, '') + suffix.phonetics : undefined;
    return {
      status: 'supported', target, trigger: compound ? previous : undefined,
      secondaryTrigger: isCryingVoice ? prev2 : undefined, thirdTrigger: isCryingVoice ? next : undefined,
      pronunciation,
      reading: isCryingVoice ? '“The voice of someone crying out.” نارې وهل means “to cry out.”' : undefined,
      shortClue: isCryingVoice ? 'د puts the phrase in the first inflection: وهونکی → وهونکي.' :
        `Possible agent or descriptive form of ${compound?.p || root.p} (“${gloss}”).`,
      explanation: `Add ونکی to the short imperfective root of ${root.p} (${base}) to form a word for someone doing the action or something described by it. It changes for gender, number, and case, like a noun or adjective.${compound ? ` With ${previous.text}, the base verb is ${compound.p} (“${gloss}”).` : ''}${isCryingVoice ? ' In د نارې وهونکي اواز, د puts the agent phrase in the oblique, so وهونکي is the first inflection of singular وهونکی in “the voice of someone crying out.”' : ` Here the ending can mark ${suffix.label}; the phrase determines its role.`}`,
      parts: [{ form: agentive.stem, label: 'verb root' }, { form: agentive.suffix, label: isCryingVoice ? 'agent suffix · 1st inflection' : 'agent or descriptive suffix' }],
      source: 'https://grammar.lingdocs.com/participles/intro/',
    };
  }
  if (normalizeForm(target.text) === 'خرییل' && ending === 'شوی' && next2?.isWord &&
      normalizeForm(next2.text) === 'وي' && followedBySpace && /^\s+$/u.test(tokens[i + 3]?.text || '') &&
      candidates.some(c => c.id === 1527821454)) return {
    status: 'supported', target, trigger: next, secondaryTrigger: next2,
    phraseMeaning: 'has been shaved',
    shortClue: 'خرییل شوی وي can form a passive perfect: “been shaved.”',
    explanation: 'The possible spelling خرېیل means “to shave.” شوی and وي can form a passive perfect with the verb; context determines how the phrase is translated.',
    source: 'https://dictionary.lingdocs.com/word?id=1527821454',
  };
  if (normalizeForm(target.text).replace(/\u200c/gu, '') === 'بېعزتي' &&
      ending === 'کوي' && followedBySpace && candidates.some(c => c.id === 1527821041)) return {
    status: 'supported', target, trigger: next, preferredEntryId: 1527821041,
    phraseMeaning: 'dishonors',
    shortClue: 'بې‌عزتي کوي literally combines “dishonour” with “does”; here it means “dishonors.”',
    explanation: 'بې‌عزتي is “dishonour,” and کوي is a present or habitual form of کول (“to do”). Together the phrase can mean “dishonors.”',
    source: 'https://dictionary.lingdocs.com/word?id=1527821041',
  };
  // A dictionary compound may have a two-word بې complement in LingDocs,
  // but one non-joined token in the Bible. Require an exact compact spelling
  // and an indexed form of the helper; proximity alone is only a clue.
  const compact = (s: string) => normalizeForm(s).replace(/[\s\u200c]+/gu, '');
  // The same dictionary compound can be written with بې as its own token.
  // Require all three tokens to be adjacent and a linked helper form.
  for (let position = 0; position < 3; position++) {
    const first = i - position * 2;
    if (first < 0) continue;
    const parts = [tokens[first], tokens[first + 2], tokens[first + 4]];
    if (!parts.every(t => t?.isWord) || normalizeForm(parts[0].text) !== 'بې' ||
        ![tokens[first + 1], tokens[first + 3]].every(t => /^\s+$/u.test(t?.text || ''))) continue;
    const entries = position === 2 ? candidates : nearbyCandidates;
    const matches = entries.filter(c => /^v\./.test(c.c) && c.matches.some(f => normalizeForm(f.p) === normalizeForm(parts[2].text)))
      .flatMap(c => (c.compounds || []).map(compound => ({ compound, helperId: c.id })))
      .filter(({ compound }) => /^بې\s/u.test(compound.prefix) && compact(compound.prefix) === compact(parts[0].text + parts[1].text));
    const distinct = new Map(matches.map(item => [item.compound.id, item]));
    if (distinct.size > 1) {
      const clues = parts.filter((_, index) => index !== position);
      const alternatives = [...distinct.values()].map(({ compound }) => `${compound.p}: ${compound.e}`).join('; ');
      return { status: 'supported', target, trigger: clues[0], secondaryTrigger: clues[1],
        shortClue: `Possible compounds: ${alternatives}. Context does not choose between them.`,
        explanation: `The nearby words match multiple LingDocs compounds: ${alternatives}. Their order does not establish which reading is intended.`,
        source: 'https://grammar.lingdocs.com/',
      };
    }
    if (distinct.size !== 1) continue;
    const match = [...distinct.values()][0]; const clues = parts.filter((_, index) => index !== position);
    return {
      status: 'supported', target, trigger: clues[0], secondaryTrigger: clues[1],
      ...(position === 2 ? { preferredEntryId: match.helperId } : {}),
      phraseMeaning: match.compound.e,
      shortClue: `${parts.map(part => part.text).join(' ')} may form the compound ${match.compound.p}.`,
      explanation: `LingDocs lists ${match.compound.p} as “${match.compound.e}”. The helper matches a generated verb form, but context is needed to choose the intended reading.`,
      source: `https://dictionary.lingdocs.com/word?id=${match.compound.id}`,
    };
  }
  const complement = normalizeForm(target.text).startsWith('بې') && followedBySpace ? target
    : previous?.isWord && separatedBySpace && normalizeForm(previous.text).startsWith('بې') ? previous : undefined;
  const helper = complement === target ? next : complement === previous ? target : undefined;
  const helperCandidates = complement === target ? nearbyCandidates : candidates;
  if (complement && helper?.isWord) {
    const matches = helperCandidates.filter(c => /^v\./.test(c.c) && c.matches.some(f => normalizeForm(f.p) === normalizeForm(helper.text)))
      .flatMap(c => (c.compounds || []).map(compound => ({ compound, helperId: c.id })))
      .filter(({ compound }) => /^بې\s/u.test(compound.prefix) && compact(compound.prefix) === compact(complement.text));
    const distinct = new Map(matches.map(item => [item.compound.id, item]));
    if (distinct.size > 1) {
      const alternatives = [...distinct.values()].map(({ compound }) => `${compound.p}: ${compound.e}`).join('; ');
      return { status: 'supported', target, trigger: complement === target ? helper : complement,
        shortClue: `Possible compounds: ${alternatives}. Context does not choose between them.`,
        explanation: `The nearby words match multiple LingDocs compounds: ${alternatives}. Their order does not establish which reading is intended.`,
        source: 'https://grammar.lingdocs.com/',
      };
    }
    const match = distinct.size === 1 ? [...distinct.values()][0] : undefined;
    if (match) return {
      status: 'supported', target, trigger: complement === target ? helper : complement,
      ...(complement !== target ? { preferredEntryId: match.helperId } : {}),
      phraseMeaning: match.compound.e,
      shortClue: `${complement.text} and ${helper.text} may form the compound ${match.compound.p}.`,
      explanation: `LingDocs lists ${match.compound.p} as “${match.compound.e}”. The adjacent helper matches a generated verb form, but context is needed to choose the intended reading.`,
      source: `https://dictionary.lingdocs.com/word?id=${match.compound.id}`,
    };
  }
  // A reviewed verse-specific construction. ما by itself does not distinguish
  // a command from a present statement, so require both surrounding clauses.
  if (normalizeForm(target.text) === 'یادوئ' && particle === 'ما' && separatedBySpace &&
      /(?:^|[،,]\s*)ځکه\s+چې\s+په\s+هر\s+څه\s+کې\s+ما\s+$/u.test(text.slice(0, target.start)) &&
      /^\s+او\s+په\s+هغو\s+روایتونو\s+باندې\s+عمل\s+کوئ(?:[\s،,.۔!?؟]|$)/u.test(text.slice(target.end)) &&
      candidates.some(c => c.id === 1527816559 && c.matches.some(f => f.state === 'imperfective-nonimperative'))) return {
    status: 'supported', target, trigger: previous, preferredEntryId: 1527816559,
    phraseMeaning: 'you remember me',
    shortClue: 'ما means “me”; the surrounding because-clause supports a present reading.',
    explanation: 'The surrounding because-clause and following present verb support “you remember me.” یادوئ also has other possible uses outside this context.',
    source: 'https://dictionary.lingdocs.com/word?id=1527816559',
  };
  if (normalizeForm(target.text) === 'روایتونو' && particle === 'هغو' && ending === 'باندې' &&
      prev2?.isWord && normalizeForm(prev2.text) === 'په' &&
      [tokens[i - 3], tokens[i - 1], tokens[i + 1]].every(t => /^\s+$/u.test(t?.text || '')) &&
      candidates.some(c => c.id === 1527813798 && c.matches.some(f => f.state === 'plural-oblique'))) return {
    status: 'supported', target, trigger: prev2, secondaryTrigger: next, preferredEntryId: 1527813798,
    phraseMeaning: 'those traditions',
    shortClue: 'په … باندې surrounds هغو روایتونو; the noun is a plural oblique form here.',
    explanation: 'The plural form روایتونو is inside په … باندې, which supports the oblique reading; هغو means “those.”',
    source: 'https://grammar.lingdocs.com/sandwiches/sandwiches/',
  };
  // The head تار selects the abstract noun in the attested phrase. د by
  // itself also permits the same-spelled feminine form of مین.
  if (normalizeForm(target.text) === 'مینې' && particle === 'د' && ending === 'په' &&
      normalizeForm(next2?.text || '') === 'تار' && separatedBySpace && followedBySpace &&
      /^\s+$/u.test(tokens[i + 3]?.text || '')) {
    const love = candidates.find(entry => entry.id === 1527812903);
    const form = love?.matches.find(match => match.state === '1st' && match.gender === 'feminine');
    if (love && form) return {
      status: 'supported', target, trigger: previous, secondaryTrigger: next, thirdTrigger: next2,
      preferredEntryId: love.id, pronunciation: form.f,
      reading: 'Love · د مینې په تار means “with the thread of love.”',
      shortClue: 'مینې is the feminine singular first inflection of مینه (“love”).',
      explanation: 'د governs مینې (“of love”), which describes تار (“thread”). په introduces the means used to join the people together, “with the thread of love.”',
      source: 'https://dictionary.lingdocs.com/word?id=1527812903',
    };
  }
  // This reviewed example distinguishes the recipient from verb agreement.
  // The complete local phrase is required; other uses of ښودل can differ.
  if (normalizeForm(target.text) === 'وښودل' && particle === 'ته' && prev2?.isWord &&
      normalizeForm(prev2.text) === 'خلکو' && ending === 'چې' &&
      [tokens[i - 3], tokens[i - 1], tokens[i + 1], tokens[i + 3], tokens[i + 5], tokens[i + 7]]
        .every(t => /^\s+$/u.test(t?.text || '')) &&
      [next2, next3, tokens[i + 8]].map(t => normalizeForm(t?.text || '')).join(' ') === 'خدای څوک دی' &&
      candidates.some(c => c.id === 1527811293 && c.matches.some(f => f.state === 'perfective-past'))) {
    return {
      status: 'supported', target, trigger: prev2, secondaryTrigger: previous, thirdTrigger: next,
      preferredEntryId: 1527811293,
      phraseMeaning: 'showed the people who God is',
      shortClue: 'خلکو ته means “to the people”; the following چې clause says what was shown.',
      explanation: 'خلکو ته identifies the people as recipients. The following clause, چې خدای څوک دی, expresses what was shown. This does not establish that خلکو controls the verb’s agreement.',
      source: 'https://dictionary.lingdocs.com/word?id=1527811293',
    };
  }
  // This reviewed relative phrase is deliberately narrower than "noun + چې":
  // a noun such as حقیقت can instead introduce a complement ("the fact that").
  if (normalizeForm(target.text) === 'چې' && previous?.isWord && separatedBySpace &&
      nearbyCandidates.some(c => c.id === 1527815450)) {
    const tail = text.slice(target.end);
    const end = tail.search(/[,،;؛.!?؟۔«»“”\n]/u);
    const clause = (end < 0 ? tail : tail.slice(0, end));
    const words = tokenizePashto(clause).filter(t => t.isWord);
    const last = words.at(-1);
    if (words.map(t => normalizeForm(t.text)).join(' ') === 'پلار ته تر ټولو نژدې دی' && last) {
      const lastToken = { ...last, start: last.start + target.end, end: last.end + target.end };
      return {
        status: 'supported', target, trigger: previous, secondaryTrigger: lastToken,
        shortClue: `چې ${clause.trim()} may describe ${previous.text}: “the Son who is closest to the Father.”`,
        explanation: `${previous.text} (“son”) is the possible noun being described. The words after چې through ${last.text} describe the son's relationship to the Father in this reading. Other uses of چې remain possible.`,
        source: 'https://dictionary.lingdocs.com/word?id=1527813151',
      };
    }
  }
  // A dictionary-linked compound with its participle, negative and equative.
  // The participle candidates are looked up from whichever word was selected.
  const negativePerfect = negativeCompoundPerfect(tokens, i);
  if (negativePerfect) {
    const { parts, position } = negativePerfect;
    const helperEntries = position === 1 ? candidates : nearbyCandidates;
    const compound = helperEntries
      .filter(c => /^v\./.test(c.c) && c.matches.some(f => f.state === 'past-participle'))
      .flatMap(c => c.compounds || [])
      .find(c => normalizeForm(c.prefix) === normalizeForm(parts[0].text));
    if (compound) {
      const others = parts.filter((_, part) => part !== position);
      const past = normalizeForm(parts[3].text) === 'وم';
      return {
        status: 'supported', target, trigger: others[0], secondaryTrigger: others[1], thirdTrigger: others[2],
        ...(compound.id === 1527815170 ? { phraseMeaning: past ? 'had not been born' : 'have not been born' } : {}),
        shortClue: `${parts.map(part => part.text).join(' ')} may be a negative ${past ? 'past' : 'present'} perfect of ${compound.p}.`,
        explanation: `${parts[0].text} and ${parts[1].text} can form ${compound.p} (“${compound.e}”). ${parts[1].text} matches a past participle, ${parts[2].text} can negate the construction, and ${parts[3].text} can be a first-person singular ${past ? 'past' : 'present'} equative. Together they suggest a negative ${past ? 'past' : 'present'} perfect; context may allow other readings.`,
        source: 'https://grammar.lingdocs.com/verbs/all-perfect-verbs/',
      };
    }
  }
  // In a negative perfect the equative may precede the past participle:
  // نه دی لیدلی. Select any part while preserving all matching word readings.
  for (const position of [0, 1, 2]) {
    const first = i - position * 2;
    const parts = [tokens[first], tokens[first + 2], tokens[first + 4]];
    if (!parts.every(t => t?.isWord) || normalizeForm(parts[0].text) !== 'نه' || normalizeForm(parts[1].text) !== 'دی' ||
        ![1, 3].every(n => /^\s+$/u.test(tokens[first + n]?.text || ''))) continue;
    const entries = position === 2 ? candidates : nearbyCandidates;
    // The generated index does not encode participle number. Until it does,
    // use the reviewed masculine singular لیدلی with دی, not plural لیدلي.
    const verb = entries.find(c => c.id === 1527812275 && normalizeForm(parts[2].text) === 'لیدلی' && c.matches.some(f => f.state === 'past-participle' && f.gender === 'masculine' && normalizeForm(f.p) === normalizeForm(parts[2].text)));
    if (!verb) continue;
    const clues = parts.filter((_, n) => n !== position);
    return {
      status: 'supported', target, trigger: clues[0], secondaryTrigger: clues[1],
      preferredEntryId: position === 0 ? 1527816042 : position === 1 ? 1527812562 : verb.id,
      ...(verb.id === 1527812275 ? { phraseMeaning: 'has not seen' } : {}),
      shortClue: `${parts.map(t => t.text).join(' ')} may form a negative present perfect.`,
      explanation: `${parts[0].text} can negate the perfect, ${parts[1].text} is a present equative, and ${parts[2].text} matches a past participle of ${verb.p} (“${verb.e}”). In negative perfects the equative can come before the participle. The form alone does not determine who performed the action.`,
      source: 'https://grammar.lingdocs.com/verbs/perfect-verbs-intro/#negatives-with-the-perfect',
    };
  }
  const perfect = next?.isWord && followedBySpace
    ? positivePerfect(text, target, next, candidates, false, next2) : null;
  if (perfect) return perfect;
  if (previous?.isWord && separatedBySpace && candidates.some(c => c.id === perfectAuxiliaries[normalizeForm(target.text)]?.id)) {
    const withAuxiliary = positivePerfect(text, target, previous, nearbyCandidates, true, next);
    if (withAuxiliary) return withAuxiliary;
  }
  // Match a dictionary compound complement + generated past participle + وي.
  // Only contiguous words qualify; the equative itself has multiple uses.
  for (const position of [0, 1, 2]) {
    const first = i - position * 2;
    const parts = [tokens[first], tokens[first + 2], tokens[first + 4]];
    if (!parts.every(t => t?.isWord) || normalizeForm(parts[2].text) !== 'وي' ||
        !/^\s+$/u.test(tokens[first + 1]?.text || '') || !/^\s+$/u.test(tokens[first + 3]?.text || '')) continue;
    const helperEntries = position === 1 ? candidates : nearbyCandidates;
    const compound = helperEntries
      .filter(c => /^v\./.test(c.c) && c.matches.some(f => f.state === 'past-participle'))
      .flatMap(c => c.compounds || [])
      .find(c => normalizeForm(c.prefix) === normalizeForm(parts[0].text));
    if (!compound) continue;
    const others = parts.filter((_, part) => part !== position);
    return {
      status: 'supported', target, trigger: others[0], secondaryTrigger: others[1],
      phraseMeaning: compound.id === 1527815170 ? 'have been born' : compound.e,
      shortClue: `${parts[0].text} ${parts[1].text} ${parts[2].text} may form a perfect of ${compound.p}.`,
      explanation: `${parts[0].text} and ${parts[1].text} may belong together as ${compound.p} (“${compound.e}”). ${parts[1].text} matches a past participle; ${parts[2].text} can be a habitual or subjunctive equative. Together they can form a perfect construction. The wider context determines the intended reading.`,
      source: 'https://grammar.lingdocs.com/verbs/perfect-verbs/',
    };
  }
  // The adjective itself is invariant; the noun is the first-inflection
  // candidate. Limit this gloss to the specific dictionary entries and phrase.
  const humanWill = candidates.some(c => c.id === 1527814780) &&
    nearbyCandidates.some(c => c.id === 1527816008 && c.matches.some(f => f.state === '1st')) &&
    previous && particle === 'د' && separatedBySpace && next && followedBySpace &&
    next2?.isWord && normalizeForm(next2.text) === 'له' && /^\s+$/u.test(tokens[i + 3]?.text || '') &&
    next3?.isWord && normalizeForm(next3.text) === 'مخې' && /^\s+$/u.test(tokens[i + 5]?.text || '');
  if (humanWill && next && previous) {
    const negative = prev2?.isWord && normalizeForm(prev2.text) === 'نه' && /^\s+$/u.test(tokens[i - 3]?.text || '');
    return {
      status: 'supported', target, trigger: next, secondaryTrigger: negative ? prev2 : previous,
      phraseMeaning: negative ? 'not by human will' : 'by human will',
      shortClue: `${next.text} can be the first inflection of feminine اراده; ${target.text} stays unchanged.`,
      explanation: `${target.text} (“human”) may describe ${next.text}, a first-inflection form of the feminine noun اراده (“will”). The adjective ${target.text} does not change its written form here. د … له مخې can express “according to” or “by”; ${negative ? 'the preceding نه supplies the negative in this reading. ' : ''}These nearby words support this interpretation but do not prove the full sentence parse.`,
      source: 'https://grammar.lingdocs.com/phrase-structure/np/',
    };
  }
  const which = candidates.find(c => c.id === 1527813602 && c.matches.some(f => f.state === '2nd'));
  const followingPlural = nearbyCandidates.find(c => /n\./.test(c.c) && c.matches.some(f => ['plural-oblique', '2nd'].includes(f.state)));
  if (which && next && followedBySpace && followingPlural) {
    const peopleRelative = followingPlural.p === 'خلک' && next2?.isWord && normalizeForm(next2.text) === 'چې' && /^\s+$/u.test(tokens[i + 3]?.text || '');
    return {
      status: 'supported', target, trigger: next, ...(peopleRelative ? { secondaryTrigger: next2, phraseMeaning: 'the people who' } : {}),
      preferredEntryId: which.id,
      shortClue: `${target.text} may agree with the following inflected plural noun ${next.text}.`,
      explanation: `LingDocs lists ${target.text} as the second inflection of the determiner کوم (“which, some, certain”). ${next.text} matches an inflected plural noun; the two may agree. ${peopleRelative ? `${next2!.text} introduces a relative clause here, suggesting “the people who”. ` : ''}The exact reason for the inflection depends on the clause; this local clue does not prove the full parse.`,
      source: 'https://grammar.lingdocs.com/nouns/determiners/',
    };
  }
  const targetIsComplement = next && next2?.isWord && ending === 'نه' && followedBySpace && /^\s+$/u.test(tokens[i + 3]?.text || '') && kawulForms.includes(normalizeForm(next2.text));
  const targetIsHelper = previous && prev2?.isWord && particle === 'نه' && separatedBySpace && /^\s+$/u.test(tokens[i - 3]?.text || '') &&
    kawulForms.includes(normalizeForm(target.text)) && candidates.some(c => c.p === 'کول' && /^v\./.test(c.c));
  const complementEntries = targetIsComplement ? candidates : targetIsHelper ? nearbyCandidates : [];
  const linked = complementEntries
    .filter(c => !targetIsHelper || (prev2 && normalizeForm(c.p) === normalizeForm(prev2.text)))
    .flatMap(c => c.linkedCompounds || [])[0];
  const matchedHelpers = candidates.filter(c => c.p === 'کول' && /^v\./.test(c.c) &&
    c.matches.some(f => ['perfective-past', 'imperfective-past', 'perfective-nonimperative', 'imperfective-nonimperative'].includes(f.state)));
  if (linked && targetIsComplement && next && next2) return {
    status: 'supported', target, trigger: next, secondaryTrigger: next2,
    shortClue: `${target.text} ${next.text} ${next2.text} may be a negative${kawulPastForms.includes(normalizeForm(next2.text)) ? ' past' : ''} form of ${linked.p}.`,
    phraseMeaning: linked.e,
    explanation: `${target.text} and ${next2.text} can form the compound verb ${linked.p} (“${linked.e}”); ${next.text} can negate it. This is a possible local reading, not a complete parse.`,
    source: `https://dictionary.lingdocs.com/word?id=${linked.id}`,
  };
  if (linked && targetIsHelper && previous && prev2 && nearbyCandidates.some(c => normalizeForm(c.p) === normalizeForm(prev2.text))) return {
    status: 'supported', target, trigger: prev2, secondaryTrigger: previous,
    // Promote only a unique generated finite helper. A same-spelled noun or
    // another verb remains available as an alternative, not discarded.
    ...(matchedHelpers.length === 1 ? { preferredEntryId: matchedHelpers[0].id } : {}),
    shortClue: `${prev2.text} ${previous.text} ${target.text} may be a negative${kawulPastForms.includes(normalizeForm(target.text)) ? ' past' : ''} form of ${linked.p}.`,
    phraseMeaning: linked.e,
    explanation: `${prev2.text} and ${target.text} can form the compound verb ${linked.p} (“${linked.e}”); ${previous.text} can negate it. This is a possible local reading, not a complete parse.`,
    source: `https://dictionary.lingdocs.com/word?id=${linked.id}`,
  };
  const compounds = candidates.flatMap(c => c.compounds || []);
  let compound: typeof compounds[number] | undefined; let compoundWord: TextToken | undefined;
  // Allow a small, explicit set of clitics and directional phrases between the
  // complement and verb; never bridge punctuation or arbitrary words.
  const intervening = new Set(['یې', 'ورباندې', 'راباندې', 'درباندې', 'پرې']);
  for (let distance = 1; distance <= 3 && !compound; distance++) {
    const offset = i - 2 * distance; const token = tokens[offset];
    if (!token?.isWord || !/^\s+$/u.test(tokens[offset + 1]?.text || '')) break;
    compound = compounds.find(c => !/\s/.test(c.prefix) && normalizeForm(c.prefix) === normalizeForm(token.text));
    if (compound) compoundWord = token;
    else if (!intervening.has(normalizeForm(token.text))) break;
  }
  if (compound && compoundWord) return {
    status: 'supported', target, trigger: compoundWord,
    shortClue: `${compoundWord.text} with this verb may be the compound ${compound.p}.`,
    phraseMeaning: compound.e,
    explanation: `${compoundWord.text} and ${target.text} can form the compound verb ${compound.p}: ${compound.e}. Intervening words and the verb spelling can have several analyses; this proximity alone does not prove the parse.`,
    source: `https://dictionary.lingdocs.com/word?id=${compound.id}`,
  };
  if (previous && separatedBySpace && ['نه', 'ونه'].includes(particle || '') &&
    candidates.some(c => /^v\./.test(c.c) && c.matches.length > 0)) {
    const past = candidates.some(c => /^v\./.test(c.c) && c.matches.some(f => ['imperfective-past', 'perfective-past'].includes(f.state)));
    const splitHead = particle === 'ونه' ? 'و' : prev2?.isWord && /^\s+$/u.test(tokens[i - 3]?.text || '') ? normalizeForm(prev2.text) : '';
    const splitPast = !!splitHead && candidates.some(c => c.splitForms?.some(f => f.p === normalizeForm(target.text) && f.head === splitHead && f.state === 'perfective-past'));
    return {
      status: 'supported', target, trigger: previous,
      ...(splitPast && particle === 'نه' && prev2 ? { secondaryTrigger: prev2 } : {}),
      shortClue: splitPast ? `${previous.text} and the matching split head suggest a negative perfective past (“did not…”).` : past ? `${previous.text} with this past form suggests a negative past reading (“did not…”).` : `${previous.text} may negate the verb; its aspect and stress need the whole phrase.`,
      explanation: `${previous.text} can be a negative clue.${splitPast ? ` LingDocs generates a matching perfective past with the head ${splitHead} separated from ${target.text}; this supports a possible negative perfective past reading.` : past ? ' The matching past form suggests a negative past reading, such as “did not…”; context determines its precise meaning.' : ''} With a separated perfective head, the written verb can resemble a standalone imperfective form, so the listed standalone match does not settle the aspect of this sentence. Negation can also change stress.`,
      source: 'https://grammar.lingdocs.com/verbs/roots-and-stems/',
    };
  }
  const nominalFirst = candidates.some(c => /n\./.test(c.c) && c.matches.some(f => f.state === '1st'));
  // د [modifier] noun له مخې: do not claim that the intervening word is
  // necessarily an adjective or that this proximity proves attachment.
  const beforePhrase = particle === 'د' && separatedBySpace ? previous :
    prev2?.isWord && normalizeForm(prev2.text) === 'د' && separatedBySpace && /^\s+$/u.test(tokens[i - 3]?.text || '') ? prev2 : undefined;
  if (nominalFirst && beforePhrase && next && normalizeForm(next.text) === 'له' && followedBySpace &&
      next2?.isWord && normalizeForm(next2.text) === 'مخې' && /^\s+$/u.test(tokens[i + 3]?.text || '')) return {
    status: 'supported', target, trigger: beforePhrase, secondaryTrigger: next,
    shortClue: `${beforePhrase.text} … له مخې may mean “according to”; it is a clue for an inflected noun.`,
    explanation: `${beforePhrase.text} … له مخې can introduce an “according to” phrase. The matching first inflection fits that possible phrase, but nearby words alone do not prove its boundaries or grammatical role.`,
    source: 'https://grammar.lingdocs.com/sandwiches/sandwiches/',
  };
  const mayoEntry = candidates.find(c => c.pattern === 1 && /n\.\s*m\./.test(c.c)
    && normalizeForm(c.p + 'ه') === normalizeForm(target.text));
  const phrases: Record<string, string> = {
    'په|کې': 'in / at', 'په|باندې': 'on / against', 'له|سره': 'with', 'له|څخه': 'from / than',
    'له|نه': 'from / than', 'له|پرته': 'without', 'تر|پورې': 'up to / until',
    'د|دپاره': 'for', 'د|لپاره': 'for', 'پر|باندې': 'on', 'پر|سربېره': 'in addition to',
  };
  const phraseMeaning = phrases[`${particle}|${ending}`];
  const nominal = candidates.some(c => /n\.|pron\./.test(c.c));
  // An adjective can precede a noun inside a sandwich. Without parsing the
  // middle word, this is only a possible phrase boundary, not agreement proof.
  const middle = tokens[i + 2];
  const outerEnd = tokens[i + 4];
  const adjectivePhrase = previous && separatedBySpace && followedBySpace && middle?.isWord &&
    /^\s+$/u.test(tokens[i + 3]?.text || '') && outerEnd &&
    !nominal && candidates.some(c => /adj\./.test(c.c)) && phrases[`${particle}|${normalizeForm(outerEnd.text)}`];
  if (adjectivePhrase && previous && outerEnd) return {
    status: 'supported', target, trigger: previous, secondaryTrigger: outerEnd,
    explanation: `${previous.text} … ${outerEnd.text} may surround ${target.text} and ${middle.text}. If ${target.text} is an adjective modifying the following word, it can inflect with the noun inside the sandwich; the attachment and agreement are not established.`,
    source: 'https://grammar.lingdocs.com/phrase-structure/ap/',
  };
  if (previous && next && separatedBySpace && followedBySpace && phraseMeaning && nominal) {
    const obliques = candidates.filter(c => /n\.|pron\./.test(c.c) &&
      c.matches.some(f => ['1st', '2nd', 'plural-oblique', 'bundledPlural-oblique'].includes(f.state)));
    const water = obliques.find(c => c.id === 1527815129);
    if (water && particle === 'په' && ending === 'باندې' && /^\s+د\s+تعمید\s+غسل/u.test(text.slice(next.end))) return {
      status: 'supported', target, trigger: previous, secondaryTrigger: next, preferredEntryId: water.id,
      reading: 'په اوبو باندې · “with water” here. اوبو (oobó) is the oblique plural of اوبه (oobú).',
      explanation: 'The noun اوبه (“water”) is grammatically feminine plural. په … باندې takes an oblique form, giving اوبو. In this baptism passage, the phrase describes what John baptizes with.',
      source: 'https://grammar.lingdocs.com/sandwiches/sandwiches/',
    };
    const mayo = mayoEntry && particle === 'له' && ['څخه', 'نه', 'پرته'].includes(ending || '')
      ? ` If ${mayoEntry.p} is the intended pattern-1 masculine singular noun, the extra ـه is optional in this sandwich.`
      : mayoEntry && particle === 'تر' && ending === 'پورې'
        ? ` If ${mayoEntry.p} is the intended pattern-1 masculine singular noun, this sandwich uses the extra ـه.` : '';
    return { status: 'supported', target, trigger: previous, secondaryTrigger: next,
      preferredEntryId: obliques.length === 1 ? obliques[0].id : undefined,
      explanation: `${previous.text} … ${next.text} is a possible “${phraseMeaning}” sandwich around ${target.text}. The word may inflect inside it; phrase attachment and number are not established.${mayo}`,
      source: mayo ? 'https://grammar.lingdocs.com/inflection/mayonnaise/' : 'https://grammar.lingdocs.com/sandwiches/sandwiches/',
    };
  }
  const adjacentDa = previous && normalizeForm(previous.text) === 'د' && /^\s+$/u.test(tokens[i - 1]?.text || '');
  if (nominalFirst && adjacentDa) return {
    status: 'supported', target, trigger: previous,
    explanation: `The preceding د is a local cue for an oblique form of ${target.text}. It may introduce an “of” phrase or a larger adposition. Full phrase scope and number remain unresolved.`,
    source: 'https://grammar.lingdocs.com/phrase-structure/np/',
  };
  // An immediately preceding particle can suggest mayonnaise, but it does not
  // resolve the meaning or scope of a phrase (especially له, which also means “with”).
  const withSara = !!next && normalizeForm(next.text) === 'سره' && /^\s+$/u.test(tokens[i + 1]?.text || '');
  if (separatedBySpace && previous && ['له', 'تر', 'بې'].includes(particle || '') && mayoEntry && !withSara) return {
    status: 'supported', target, trigger: previous,
    explanation: `Possible mayonnaise clue: if ${previous.text} introduces a relevant phrase, ${target.text} may be the extra ـه form of ${mayoEntry.p}. The particle can have other uses, and phrase scope, meaning and number remain unresolved.`,
    source: 'https://grammar.lingdocs.com/inflection/mayonnaise/',
  };
  return { status: 'unresolved', target,
    explanation: 'The dictionary identifies possible forms. A governing phrase or grammatical role has not been established for this occurrence; no trigger is asserted.',
    source: 'https://grammar.lingdocs.com/inflection/inflection-patterns/',
  };
}

/** A short orientation, with uncertainty retained when there are competing entries. */
export function quickExplanation(word: string, candidates: Candidate[], evidence: ContextEvidence | null): string {
  if (evidence?.reading) return [evidence.reading, evidence.shortClue].filter(Boolean).join(' ');
  if (evidence?.parts && evidence.shortClue && (evidence.preferredEntryId !== undefined || candidates.length <= 1)) return evidence.shortClue;
  if (!candidates.length) return evidence?.phraseMeaning
    ? `This phrase may mean “${evidence.phraseMeaning}”. ${evidence.shortClue || ''} No separate dictionary entry was found for this word.`
    : evidence?.shortClue ? `${evidence.shortClue} No separate dictionary entry was found for this word.`
    : 'No exact dictionary match was found for this spelling.';
  const rawMeaning = evidence?.phraseMeaning || candidates[0].e;
  const meaning = rawMeaning.length > 110 ? `${rawMeaning.slice(0, 107)}…` : rawMeaning;
  const alternatives = candidates.length > 1 ? ` One of ${candidates.length} exact entries; see the others below.` : '';
  const clue = !evidence?.trigger ? '' : evidence.shortClue ? ` ${evidence.shortClue}` : evidence.secondaryTrigger
    ? ` ${evidence.trigger.text} … ${evidence.secondaryTrigger.text} may form a sandwich around this word.`
    : evidence.source.includes('/mayonnaise/')
    ? ` ${evidence.trigger.text} may point to an extra ـه form.`
    : ` ${evidence.trigger.text} may signal an oblique “of” phrase.`;
  return `${evidence?.phraseMeaning ? 'This phrase' : word} may mean “${meaning}”.${clue}${alternatives}`;
}
