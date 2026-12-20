'use client';

import { useEffect, useMemo, useState } from 'react';
import { loadWord } from '@/lib/lingdocs/assets';
import { Candidate } from '@/lib/lingdocs/lookup';
import { analyzeMiniPronoun, analyzeYeEquative, analyzeYeSpeech, ContextEvidence, miniPronounVerbToLookup, PassageVerse, tokenizePashto } from '@/lib/lingdocs/context';

export type PassageContext = { verse: number; reference: string; neighbors: PassageVerse[] };

export function useMiniPronounClue(word: string, text: string, start: number, passage?: PassageContext): ContextEvidence | null {
  const [candidates, setCandidates] = useState<{ form: string; entries: Candidate[] } | null>(null);
  const equative = useMemo(() => word.normalize('NFC') === 'یې' ? analyzeYeEquative(text, start) : null, [word, text, start]);
  const verb = word.normalize('NFC') === 'یې' && !equative ? miniPronounVerbToLookup(text, start) : null;
  useEffect(() => {
    setCandidates(null);
    if (!verb) return;
    const controller = new AbortController();
    loadWord(verb, controller.signal).then(result => {
      if (!controller.signal.aborted && !result.alternativeSurface) setCandidates({ form: verb, entries: result.candidates });
    }).catch(() => {});
    return () => controller.abort();
  }, [verb]);
  const previous = passage?.neighbors.find(v => v.verse === passage.verse - 1);
  return useMemo(() => {
    if (equative) return equative;
    if (!verb || candidates?.form !== verb) return null;
    const speech = analyzeYeSpeech(text, start, candidates.entries, previous);
    if (speech) return speech;
    const clue = analyzeMiniPronoun(text, start, candidates.entries, previous);
    const target = tokenizePashto(text).find(t => t.start === start && t.isWord);
    if (!clue?.referent || !target) return null;
    const reference = clue.previousReference ? ` in ${clue.previousReference}` : ' in the preceding clause';
    const referent = clue.referent ? ` هغه${reference} is a possible referent because both clauses use ${clue.verb.text}.` : '';
    return {
      status: 'supported', target, trigger: clue.verb,
      ...(!clue.previousReference && clue.referent ? { secondaryTrigger: clue.referent } : {}),
      ...(clue.previousReference && clue.referent ? { passageTrigger: { reference: clue.previousReference, token: clue.referent } } : {}),
      preferredEntryId: 1527813112,
      shortClue: `${clue.verb.text} matches a past transitive verb; یې may be its subject.${referent}`,
      explanation: `A third-person mini-pronoun can mark the subject of a past transitive verb. ${clue.verb.text} has a matching past transitive dictionary form.${referent} This is a possible reading, not proof of the referent.`,
      source: 'https://grammar.lingdocs.com/pronouns/pronouns-mini/',
    };
  }, [text, start, candidates, verb, equative, previous]);
}

export default function MiniPronounContext({ word, text, start, passage, evidence, onToggle }: {
  word: string; text: string; start: number; passage?: PassageContext; evidence?: ContextEvidence | null; onToggle?: (open: boolean) => void;
}) {
  if (word.normalize('NFC') !== 'یې') return null;
  return <section aria-label={evidence?.reading ? 'Passage context' : 'Possible mini-pronoun'} className="text-sm my-3">
    {!evidence?.reading && <p><strong>Possible mini-pronoun:</strong> یې can refer to one or more people or things. Its role and referent depend on context; it can also have other meanings.</p>}
    {passage && <details className="word-study-inline" onToggle={event => onToggle?.(event.currentTarget.open)}>
      <summary>Show passage context</summary>
      <div className="word-study-inline-content">
        {[{ verse: passage.verse, reference: passage.reference, text }, ...passage.neighbors].map(v =>
          <div key={v.reference} className="mt-2"><b dir="ltr">{v.reference}</b><p lang="ps" dir="rtl">{tokenizePashto(v.text).map(t => {
            const same = v.reference === passage.reference;
            const target = same && t.start === start;
            const cue = same ? t.start === evidence?.trigger?.start || t.start === evidence?.secondaryTrigger?.start || t.start === evidence?.thirdTrigger?.start : v.reference === evidence?.passageTrigger?.reference && t.start === evidence.passageTrigger.token.start;
            return target ? <mark className="grammar-target" key={t.start}>{t.text}</mark> : cue ? <mark className="grammar-trigger" key={t.start}>{t.text}</mark> : <span key={t.start}>{t.text}</span>;
          })}</p></div>)}
      </div>
    </details>}
    <a className="study-source" href={evidence?.source || 'https://grammar.lingdocs.com/pronouns/pronouns-mini/'} target="_blank" rel="noopener noreferrer">{evidence?.preferredEntryId === 1716081913341 ? 'Equative grammar ↗' : 'Mini-pronoun grammar ↗'}</a>
  </section>;
}
