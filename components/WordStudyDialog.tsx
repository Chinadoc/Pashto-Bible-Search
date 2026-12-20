'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Candidate, DictionaryData, formExplanation, formKey, grammarUrl, patternName, stateName, possibleUses, SimilarSpelling } from '@/lib/lingdocs/lookup';
import { analyzeInflectionContext, nearbyWordToLookup, orderCandidates, ContextEvidence, sentenceTokens, quickExplanation } from '@/lib/lingdocs/context';
import { bibleName, bibleSentenceEvidence, reviewedBibleSentence } from '@/lib/lingdocs/bible-glossary';
import WordStudySentence from './WordStudySentence';
import { loadWord, loadSimilar, WordResult } from '@/lib/lingdocs/assets';
import grammarSources from '@/data/lingdocs-grammar-sources.json';
import MiniPronounContext, { PassageContext, useMiniPronounClue } from './MiniPronounContext';
import WordStudyConstruction from './WordStudyConstruction';
import WordStudyInflections from './WordStudyInflections';

type Result = WordResult;
function SimilarResults({ word }: { word: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<SimilarSpelling[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open || items) return;
    const controller = new AbortController(); setError(false);
    loadSimilar(word, controller.signal).then(setItems).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [word, open, items, attempt]);
  return <details className="similar-results mb-5" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Similar spellings and meanings</summary>
    <p>These differ by one letter. They are suggestions, not exact matches or necessarily the same word.</p>
    {error ? <p role="alert">Similar spellings could not load. <button className="study-action" onClick={() => setAttempt(n => n + 1)}>Retry</button></p>
      : !items ? <p role="status">Loading similar spellings…</p> : !items.length ? <p>No similar spellings found using these letter substitutions.</p>
        : <ul>{items.map(item => <li key={item.surface} className="my-2"><b lang="ps" dir="rtl">{item.surface}</b> · letter changed <bdi>{item.from} → {item.to}</bdi>
          <ul>{item.candidates.map(entry => <li key={entry.id}><span lang="ps" dir="rtl">{entry.p}</span> · {entry.f} · {entry.e} <a className="study-source" href={`https://dictionary.lingdocs.com/word?id=${entry.id}`} target="_blank" rel="noopener noreferrer">Dictionary entry</a></li>)}</ul></li>)}</ul>}
  </details>;
}
export default function WordStudyDialog({ word, context, start, passage, onClose, onEvidence }: {
  word: string; context: string; start: number; onClose: () => void;
  passage?: PassageContext;
  onEvidence: (evidence: ContextEvidence | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [verb, setVerb] = useState<Record<string, string> | null>(null);
  const [nearby, setNearby] = useState<Candidate[]>([]);
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError(''); setResult(null); setVerb(null);
    void (async () => {
      try {
        const data = await loadWord(word, controller.signal, true);
        if (controller.signal.aborted) return;
        setResult(data);
        // Preserve the existing verb analysis separately from the official nominal tables.
        if (data.candidates.length === 0 || data.candidates.some(c => /(^|\s)v\./.test(c.c))) {
          try {
            const response = await fetch(`/api/word-analysis?word=${encodeURIComponent(word)}&context=${encodeURIComponent(context)}`, { signal: controller.signal });
            if (response.ok) {
              const value = await response.json();
              if (!controller.signal.aborted && value.pos === 'verb') setVerb(value);
            }
          } catch { /* A missing contextual estimate does not invalidate the dictionary. */ }
        }
      } catch {
        if (!controller.signal.aborted) setError('Dictionary data could not load. Try again.');
      }
    })();
    return () => controller.abort();
  }, [word, context, attempt]);
  useEffect(() => {
    setNearby([]);
    const complement = result && !result.alternativeSurface && !result.directionalBase && nearbyWordToLookup(context, start, result.candidates);
    if (!complement) return;
    const controller = new AbortController();
    loadWord(complement, controller.signal).then(value => { if (!value.alternativeSurface) setNearby(value.candidates); }).catch(() => {});
    return () => controller.abort();
  }, [result, context, start]);
  const miniClue = useMiniPronounClue(word, context, start, passage);
  const sentence = useMemo(() => reviewedBibleSentence(context, start, passage), [context, start, passage]);
  const evidence = useMemo(() => miniClue || (result && !result.directionalBase
    ? bibleSentenceEvidence(sentence, start, result.candidates) || analyzeInflectionContext(context, start, result.candidates, nearby)
    : null), [context, start, result, nearby, miniClue, sentence]);
  const displayCandidates = useMemo(() => orderCandidates(result?.candidates || [], evidence), [result, evidence]);
  const gloss = bibleName(word, context, start, passage);
  const name = gloss?.contextual && (evidence?.reading || evidence?.parts || result?.directionalBase) ? null : gloss;
  useEffect(() => { onEvidence(evidence); }, [evidence, onEvidence]);
  return createPortal(<dialog ref={dialog} className="verse-study-dialog word-study-dialog" aria-labelledby="word-study-title"
    onClose={event => { event.stopPropagation(); onClose(); }}>
    <header className="flex items-center justify-between gap-4 mb-4">
      <div><h2 id="word-study-title" className="text-xl font-bold">Word study · <span lang="ps" dir="rtl">{word}</span></h2>{name && <span className="word-study-header-pronunciation" aria-label={name.noun ? 'Pronunciation' : 'Approximate pronunciation'} dir="ltr">({name.noun ? '' : '≈ '}{name.pronunciation})</span>}</div>
      <form method="dialog"><button autoFocus className="study-close" aria-label="Close word study">Close</button></form>
    </header>
    <p className="text-sm text-gray-300 mb-4">Dictionary matches and possible sentence clues are shown separately. This is not a complete grammar analysis.</p>
    <MiniPronounContext word={word} text={context} start={start} passage={passage} evidence={miniClue} />
    {sentence && <WordStudySentence sentence={sentence} />}
    {name?.noun && <WordStudyInflections rows={name.noun.rows} surface={word} reviewed={name.noun} />}
    {name ? <p aria-label="Quick explanation"><strong>{name.meaning}</strong> · {name.kind}. {name.note} <a className="study-source" href={name.source.url} target="_blank" rel="noopener noreferrer">Read {name.source.chapter} ↗</a></p>
      : error ? <p role="alert">{error} <button className="study-action" onClick={() => setAttempt(n => n + 1)}>Retry</button></p>
      : !result ? <p role="status">Loading dictionary forms…</p> : <>
        <p className="mb-4" aria-label="Quick explanation">{result.directionalBase ? `Possible analysis: ${result.directionalPrefix} + ${result.directionalBase}, a form of ${displayCandidates[0].p} (“${displayCandidates[0].e}”). ${result.directionalPrefix} can indicate direction toward ${result.directionalPrefix === 'را' ? 'the speaker' : 'a third person'}.` : result.alternativeSurface ? `Possible similar spelling ${result.alternativeSurface}: ${evidence?.phraseMeaning || displayCandidates[0].e}. ${evidence?.shortClue || ''} This is not an exact match.` : quickExplanation(word, displayCandidates, evidence)}</p>
        {evidence?.parts && <WordStudyConstruction evidence={evidence} />}
        {!evidence?.parts && !result.alternativeSurface && !result.directionalBase && displayCandidates[0] && formExplanation(displayCandidates[0], word) && <p className="text-sm mb-4">{formExplanation(displayCandidates[0], word)}</p>}
        {context && <section className="context-evidence mb-6" aria-label="Contextual evidence">
          <h3 className="font-semibold">{evidence?.status === 'supported' ? 'Local grammatical cue' : 'Context not resolved'}</h3>
          <p lang="ps" dir="rtl" className="text-2xl leading-loose my-3">
            {sentenceTokens(context, start).map(token => token.start === start
              ? <mark key={token.start} className="grammar-target">{token.text}</mark>
              : token.start === evidence?.trigger?.start || token.start === evidence?.secondaryTrigger?.start || token.start === evidence?.thirdTrigger?.start
                ? <mark key={token.start} className="grammar-trigger">{token.text}</mark> : <span key={token.start}>{token.text}</span>)}
          </p>
          <p className="text-sm">{evidence?.explanation}</p>
          {evidence?.trigger && displayCandidates.some(c => c.id === 1527813708) && /^\s+پیل(?:\s|[.،؟]|$)/u.test(context.slice(start + word.length)) && <p className="text-sm mt-2">In د زېري پیل, “the beginning of the gospel” is a likely reading.</p>}
          {evidence?.trigger && <p className="text-sm mt-2"><span className="grammar-trigger">Gold: possible clue {evidence.trigger.text}{evidence.secondaryTrigger ? ` … ${evidence.secondaryTrigger.text}` : ''}{evidence.thirdTrigger ? ` … ${evidence.thirdTrigger.text}` : ''}</span> · <span className="grammar-target">Blue: selected form</span></p>}
          {evidence && <a className="study-source" href={evidence.source} target="_blank" rel="noopener noreferrer">{evidence.source.includes('dictionary.lingdocs.com') ? 'LingDocs dictionary entry' : 'Read the LingDocs rule'}</a>}
        </section>}
        {displayCandidates.length === 0 && !evidence?.parts && <p>No entry or generated form matched this spelling. This does not establish that the word is incorrect.</p>}
        {displayCandidates.length > 0 && <h3 className="font-semibold mb-2">{result.directionalBase ? `Possible verb base: ${result.directionalBase}` : result.alternativeSurface ? `Possible spelling: ${result.alternativeSurface}` : result.spacingVariant ? `Matching spaced spelling: ${result.spacingVariant}` : 'Exact spelling matches'}</h3>}
        {displayCandidates.map(entry => {
          const matches = new Set(entry.matches.map(formKey));
          return <section key={entry.id} className="word-entry mb-7" aria-label={`Dictionary entry ${entry.id}`}>
            <h3 className="text-2xl font-bold" lang="ps" dir="rtl">{entry.p}</h3>
            <p>{entry.f} · {entry.e}</p><p className="text-sm my-2">{entry.c}{/n\.|adj\./.test(entry.c) ? ` · ${patternName(entry.pattern)}` : ''}</p>
            {possibleUses(entry) && <p className="text-sm mb-3">{possibleUses(entry)}</p>}
            {entry.dictionaryMatch && <p className="text-sm">{result.spacingVariant ? 'Matches the spaced dictionary headword.' : 'Matches the dictionary headword.'}</p>}
            {entry.error ? <p>{entry.error}</p> : entry.forms.length === 0
              ? <p className="text-sm">No generated forms are available for this spelling.</p>
              : <>
                <p className="text-sm mb-2">{result.directionalBase ? 'Matched base form' : 'Matched form'}: {entry.matches.map(f => stateName(f.state)).join(', ') || 'dictionary headword'}. A form match alone does not select its role in the sentence.</p>
                <details><summary>{/^v\./.test(entry.c) ? 'Show matching verb forms' : 'Show all inflection forms'}</summary>
                <div className="overflow-x-auto"><table className="inflection-table">
                  <thead><tr><th>Gender</th><th>Form</th><th>Pashto</th><th>Pronunciation</th></tr></thead>
                  <tbody>{entry.forms.map(form => <tr key={formKey(form)} data-match={matches.has(formKey(form))}>
                    <td>{form.gender || '—'}</td><th scope="row">{stateName(form.state)}{form.variant ? ` · ${form.variant}` : ''}{matches.has(formKey(form)) && <span className="sr-only"> · matches selected spelling</span>}</th>
                    <td lang="ps" dir="rtl">{form.p}</td><td>{form.f}</td>
                  </tr>)}</tbody>
                </table></div></details>
              </>}
            <div className="flex flex-wrap gap-4 mt-3 text-sm"><a className="study-source" href={`https://dictionary.lingdocs.com/word?id=${entry.id}`} target="_blank" rel="noopener noreferrer">Dictionary entry</a>
              <a className="study-source" href={grammarUrl(entry.pattern)} target="_blank" rel="noopener noreferrer">Inflection pattern</a></div>
          </section>;
        })}
        <SimilarResults key={word} word={word} />
        {verb && <section className="mb-5"><h3 className="font-semibold">Existing contextual verb estimate</h3>
          <p className="text-sm">{[verb.tense, verb.aspect, verb.mood, verb.person, verb.number].filter(Boolean).join(' · ')}</p>
          <p className="text-xs text-gray-400">This estimate uses the existing analyzer; it is separate from the LingDocs nominal form matches.</p></section>}
        <details className="mb-5 text-sm"><summary className="cursor-pointer">LingDocs grammar reference library ({grammarSources.topics.length} topics)</summary>
          <p className="my-2">This is a source index. These topics are not all implemented as contextual rules.</p>
          <ul className="space-y-2">{grammarSources.topics.map(topic => <li key={topic.path}><a className="study-source" href={topic.url} target="_blank" rel="noopener noreferrer">{topic.title}</a></li>)}</ul>
        </details>
        <footer className="text-xs text-gray-400 border-t border-gray-600 pt-4">
          LingDocs dictionary, release {result.source.release}. Forms computed offline with {result.source.engine}.
          {' '}<a className="study-source" href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">Dictionary data: CC BY-NC-SA 4.0</a>.
          {' '}Grammar explanations reference <a className="study-source" href="https://grammar.lingdocs.com/" target="_blank" rel="noopener noreferrer">LingDocs Pashto Grammar</a> (CC BY-SA 4.0).
        </footer>
      </>}
  </dialog>, document.body);
}
