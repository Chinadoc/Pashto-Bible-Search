'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { loadWord, loadSimilar, WordResult } from '@/lib/lingdocs/assets';
import { analyzeInflectionContext, nearbyWordToLookup, orderCandidates, ContextEvidence, quickExplanation } from '@/lib/lingdocs/context';
import { bibleName, bibleSentenceEvidence, reviewedBibleSentence } from '@/lib/lingdocs/bible-glossary';
import WordStudySentence from './WordStudySentence';
import { Candidate, formExplanation, formKey, normalizeForm, stateName, SimilarSpelling, verifiedVerbBreakdown } from '@/lib/lingdocs/lookup';
import MiniPronounContext, { PassageContext, useMiniPronounClue } from './MiniPronounContext';
import WordStudyConstruction from './WordStudyConstruction';
import WordStudyInflections from './WordStudyInflections';

export default function WordStudyPopover({ word, context, start, passage, trigger, onClose, onDetails, onEvidence }: {
  word: string; context: string; start: number; trigger: HTMLButtonElement;
  passage?: PassageContext;
  onClose: () => void; onDetails: () => void; onEvidence: (evidence: ContextEvidence | null) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<WordResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [contextExpanded, setContextExpanded] = useState(false);
  const [similar, setSimilar] = useState<SimilarSpelling[] | null>(null);
  const [similarStatus, setSimilarStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [attempt, setAttempt] = useState(0);
  const [nearby, setNearby] = useState<Candidate[]>([]);
  const miniClue = useMiniPronounClue(word, context, start, passage);
  const sentence = useMemo(() => reviewedBibleSentence(context, start, passage), [context, start, passage]);
  const evidence = useMemo(() => miniClue || (result && !result.directionalBase
    ? bibleSentenceEvidence(sentence, start, result.candidates) || analyzeInflectionContext(context, start, result.candidates, nearby)
    : null), [context, start, result, nearby, miniClue, sentence]);
  const orderedCandidates = useMemo(() => orderCandidates(result?.candidates || [], evidence), [result, evidence]);
  useEffect(() => { onEvidence(evidence); }, [evidence, onEvidence]);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    loadWord(word, controller.signal, true).then(setResult).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [word, attempt]);
  useEffect(() => {
    setNearby([]);
    const complement = result && !result.alternativeSurface && !result.directionalBase && nearbyWordToLookup(context, start, result.candidates);
    if (!complement) return;
    const controller = new AbortController();
    loadWord(complement, controller.signal).then(value => { if (!value.alternativeSurface) setNearby(value.candidates); }).catch(() => {});
    return () => controller.abort();
  }, [result, context, start]);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    // The native top layer avoids clipping; older browsers retain the fixed-position fallback.
    if (typeof node.showPopover === 'function') node.showPopover();
    node.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    const position = () => {
      const anchor = trigger.getBoundingClientRect();
      const above = Math.max(0, anchor.top - 16);
      const below = Math.max(0, window.innerHeight - anchor.bottom - 16);
      const useBelow = node.scrollHeight <= below || below >= above;
      const available = useBelow ? below : above;
      const limit = node.classList.contains('is-expanded') ? 480 : 288;
      node.style.maxHeight = `${Math.min(limit, available)}px`;
      const box = node.getBoundingClientRect();
      const left = Math.max(8, Math.min(window.innerWidth - box.width - 8, anchor.right - box.width));
      const top = useBelow ? anchor.bottom + 8 : Math.max(8, anchor.top - box.height - 8);
      node.style.left = `${left}px`; node.style.top = `${top}px`;
    };
    position();
    const observer = new ResizeObserver(position); observer.observe(node);
    window.addEventListener('resize', position); window.addEventListener('scroll', position, true);
    const dismiss = (event: PointerEvent) => {
      if (!node.contains(event.target as Node) && event.target !== trigger) onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); trigger.focus(); onClose(); }
    };
    document.addEventListener('pointerdown', dismiss, true); document.addEventListener('keydown', key, true);
    return () => {
      observer.disconnect(); window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true);
      document.removeEventListener('pointerdown', dismiss, true); document.removeEventListener('keydown', key, true);
    };
  }, [trigger, onClose]);
  const findSimilar = async () => {
    setSimilarStatus('loading');
    try { setSimilar(await loadSimilar(word)); setSimilarStatus('idle'); }
    catch { setSimilarStatus('error'); }
  };
  const container = trigger.closest('dialog') || document.body;
  const gloss = bibleName(word, context, start, passage);
  const name = gloss?.contextual && (evidence?.reading || evidence?.parts || result?.directionalBase) ? null : gloss;
  // A reviewed reading replaces the raw homographs, as in the full dialog.
  const displayCandidates = name && 'hideHomographs' in name && name.hideHomographs ? [] : orderedCandidates;
  const approximatePronunciation = !!name && !name.noun;
  const selectedPronunciation = name?.pronunciation || evidence?.pronunciation || (evidence?.phraseMeaning === 'you remember me' ? 'yaadawey' : result?.directionalPrefix === 'ور' ? 'war-óoleGul, composed' : result?.directionalPrefix === 'را' ? 'raa-leGúlee, composed' : result && !result.alternativeSurface && displayCandidates[0]
    ? [...new Set(displayCandidates[0].matches.map(form => form.f).filter(Boolean))].join(' / ') || (displayCandidates[0].dictionaryMatch ? displayCandidates[0].f : '')
    : '');
  const formSurface = result?.alternativeSurface || result?.spacingVariant || word;
  const inflectionRows = result && (!result.alternativeSurface || displayCandidates[0]?.id === 1527823006) && displayCandidates[0] && /n\.|adj\.|det\./.test(displayCandidates[0].c)
    ? ['plain', '1st', '2nd', 'plural-direct', 'plural-oblique', 'bundledPlural-direct', 'bundledPlural-oblique']
      .map(state => ({ state, forms: displayCandidates[0].forms.filter(form => form.state === state) })).filter(row => row.forms.length)
      .sort((a, b) => Number(b.forms.some(form => normalizeForm(form.p) === normalizeForm(formSurface) && /plural/i.test(b.state))) - Number(a.forms.some(form => normalizeForm(form.p) === normalizeForm(formSurface) && /plural/i.test(a.state))))
    : [];
  const verb = result && !result.alternativeSurface && !result.directionalBase && /^v\./.test(displayCandidates[0]?.c || '') && displayCandidates[0]?.matches.length
    ? displayCandidates[0] : null;
  const breakdown = verifiedVerbBreakdown(word, verb);
  const selectedPluralStates = [...new Set(displayCandidates[0]?.matches.filter(form => /^(?:bundledPlural|plural)-(?:direct|oblique)$/.test(form.state)).map(form => stateName(form.state)) || [])];
  // Verified against LingDocs inflector 9.2.6, perfective.past row 4,
  // plural column. The general form index does not yet preserve table slots.
  const verifiedShowSlot = verb?.id === 1527811293 && normalizeForm(word) === 'وښودل' &&
    verb.matches.some(form => form.state === 'perfective-past' && normalizeForm(form.p) === 'وښودل');
  return createPortal(<div ref={panel} {...({ popover: 'manual' } as Record<string, string>)}
    className={`word-study-card${expanded || contextExpanded ? ' is-expanded' : ''}`} role="dialog" aria-label={`Word study · ${word}`}>
    <div className="word-study-card-header">
      <div><span className="word-study-eyebrow">Word study</span><div className="word-study-word-heading"><strong lang="ps" dir="rtl">{breakdown ? <>{breakdown.head}{breakdown.stem}<mark className="word-study-ending-mark">{breakdown.ending}</mark></> : word}</strong>{(result || name) && <span className="word-study-header-pronunciation" aria-label={approximatePronunciation ? 'Approximate pronunciation' : 'Pronunciation'} dir="ltr">{selectedPronunciation ? `(${approximatePronunciation ? '≈ ' : ''}${selectedPronunciation})` : '(pronunciation unavailable)'}</span>}</div></div>
      <button type="button" aria-label="Close word study" onClick={() => { trigger.focus(); onClose(); }}>×</button>
    </div>
    {name ? <p aria-label="Quick explanation"><strong>{name.meaning}</strong> · {name.kind}. {name.note} <a className="study-source" href={name.source.url} target="_blank" rel="noopener noreferrer">Read {name.source.chapter} ↗</a></p>
      : failed ? <p role="alert">Dictionary data could not load. <button className="study-source" onClick={() => setAttempt(n => n + 1)}>Retry</button></p>
      : !result ? <p role="status">Looking up this word…</p>
      : <p aria-label="Quick explanation">{result.directionalBase ? `Possible analysis: ${result.directionalPrefix} + ${result.directionalBase}, a form of ${displayCandidates[0].p} (“${displayCandidates[0].e}”). ${result.directionalPrefix} can indicate direction toward ${result.directionalPrefix === 'را' ? 'the speaker' : 'a third person'}.` : result.alternativeSurface ? `Possible similar spelling ${result.alternativeSurface}: ${evidence?.phraseMeaning || displayCandidates[0].e}. ${evidence?.shortClue || ''} Check the context; this is not an exact match.` : quickExplanation(word, displayCandidates, evidence).replace(/ One of \d+ exact entries; see the others below\./, '')}</p>}
    {evidence?.parts && <WordStudyConstruction evidence={evidence} />}
    {sentence && <WordStudySentence sentence={sentence} />}
    {result?.spacingVariant && <p className="word-study-caption">LingDocs spelling: <b lang="ps" dir="rtl">{result.spacingVariant}</b>. {normalizeForm(word).startsWith('بې') && 'بې can mean “without” or “-less.”'}</p>}
    {result?.alternativeSurface && displayCandidates[0]?.f && <p className="word-study-caption">Suggested dictionary spelling pronunciation: {displayCandidates[0].f}</p>}
    {breakdown && <section className="word-study-inflections word-study-verb-breakdown" aria-label="Verb breakdown">
      <p className="word-study-inflections-title">Verb breakdown <span>· 2nd person plural</span></p>
      <div className="word-study-verb-parts" dir="rtl">
        {breakdown.head && <span><b lang="ps">{breakdown.head}</b><small>perfective head</small></span>}
        <span><b lang="ps">{breakdown.stem}</b><small>verb base</small></span>
        <span className="word-study-verb-ending"><b lang="ps">{breakdown.ending}</b><small>ending</small></span>
      </div>
      <p className="word-study-caption">Dictionary form: <b lang="ps" dir="rtl">{verb?.p}</b> ({verb?.f}). This spelling can also be a command and has other uses.</p>
    </section>}
    {result?.directionalBase && <section className="word-study-inflections" aria-label="Possible verb form">
      <p className="word-study-inflections-title">Possible verb form <span>· {result.directionalPrefix === 'را' ? 'past participle · masculine plural' : 'perfective past'}</span></p>
      <p className="word-study-caption"><b lang="ps" dir="rtl">{result.directionalPrefix}</b> + <b lang="ps" dir="rtl">{result.directionalBase}</b> ({displayCandidates[0].matches.find(f => f.f)?.f}) ← <b lang="ps" dir="rtl">{displayCandidates[0].p}</b> ({displayCandidates[0].f})</p>
      {word === 'ورولېږل' && /کاهنان\s+او\s+لاویان\s+یحیی\s+ته\s+ورولېږل/u.test(context) && <p className="word-study-caption">The priests and Levites are sent; یحیی ته names the destination, “to John.” The base matches a third-person masculine plural past form.</p>}
      {word === 'رالېږلي' && /مونږ\s+رالېږلي\s+یو/u.test(context) && <p className="word-study-caption">مونږ رالېږلي یو: “have sent us.” The participle and یو can form a present perfect and agree with “us.”</p>}
    </section>}
    <MiniPronounContext word={word} text={context} start={start} passage={passage} evidence={miniClue} onToggle={setContextExpanded} />
    {result && !evidence?.parts && !breakdown && !result.alternativeSurface && !result.directionalBase && displayCandidates[0] && formExplanation(displayCandidates[0], word) && <p className="word-study-caption">{formExplanation(displayCandidates[0], word)}</p>}
    {result && displayCandidates.length > 1 && <div className="word-study-other-meanings" aria-label="Other possible meanings">
      <span>Other possible meanings</span>
      <ul>{displayCandidates.slice(1, 3).map(entry => <li key={entry.id}><b lang="ps" dir="rtl">{entry.p}</b> · {entry.matches.find(form => form.f)?.f || entry.f} · {entry.e.length > 110 ? `${entry.e.slice(0, 107)}…` : entry.e}</li>)}</ul>
      {displayCandidates.length > 3 && <span>{displayCandidates.length - 3} more in meanings &amp; forms</span>}
    </div>}
    {name?.noun
      ? <WordStudyInflections rows={name.noun.rows} surface={word} reviewed={name.noun} />
      : inflectionRows.length > 0 && <WordStudyInflections rows={inflectionRows} surface={formSurface} suggested={!!result?.alternativeSurface} pluralStates={selectedPluralStates} />}
    {verb && !breakdown && <section className="word-study-inflections" aria-label="Verb form">
      <p className="word-study-inflections-title">Verb form <span>· {[...new Set(verb.matches.map(form => stateName(form.state)))].join(' / ')}</span></p>
      <p className="word-study-caption"><b lang="ps" dir="rtl">{verb.p}</b> ({verb.f}) → <b lang="ps" dir="rtl">{word}</b>{selectedPronunciation && <> ({selectedPronunciation})</>}</p>
      {verifiedShowSlot && <p className="word-study-caption">LingDocs table: third person, masculine plural. The agreement in this sentence needs context.</p>}
    </section>}
    {result && !result.directionalBase && !verb && !inflectionRows.length && displayCandidates[0]?.matches.length > 0 && <p className="word-study-caption">Dictionary form <b lang="ps" dir="rtl">{displayCandidates[0].p}</b> → {result.alternativeSurface ? 'possible spelling' : 'selected form'} <b lang="ps" dir="rtl">{result.alternativeSurface || word}</b> · standalone matches: {[...new Set(displayCandidates[0].matches.map(form => stateName(form.state)))].join(' / ')}</p>}
    {result && !name && !evidence?.parts && displayCandidates.length === 0 && <div className="word-study-no-match">
      <p>This form may be missing from our index. Try a similar spelling or search for the base word.</p>
      <button type="button" className="study-source" onClick={findSimilar} disabled={similarStatus === 'loading'}>{similarStatus === 'loading' ? 'Looking for similar spellings…' : 'Look for similar spellings'}</button>
      {similarStatus === 'error' && <p role="alert">Similar spellings could not load. Try again.</p>}
      {similar && (similar.length === 0 ? <p>No similar spellings found in this limited search.</p> : <div><p>Possible alternatives, not exact matches:</p><ul>{similar.map(item => <li key={item.surface}>{item.candidates.slice(0, 3).map(entry => <p key={entry.id}><b lang="ps" dir="rtl">{entry.p}</b> · {entry.f} · {entry.e} <a className="study-source" href={`https://dictionary.lingdocs.com/word?id=${entry.id}`} target="_blank" rel="noopener noreferrer">Entry ↗</a></p>)}</li>)}</ul></div>)}
      <a className="study-source" href="https://dictionary.lingdocs.com/search" target="_blank" rel="noopener noreferrer">Search LingDocs ↗</a>
    </div>}
    {evidence?.trigger && <p className="word-study-card-hint">The gold {evidence.secondaryTrigger ? 'words are possible clues' : 'word is a possible clue'} in the sentence.</p>}
    {result && !name && (displayCandidates.length > 0 || !evidence?.parts) && <details className="word-study-inline" onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary>Open meanings &amp; forms</summary>
      <div className="word-study-inline-content">
        <p className="word-study-caption">{result.directionalBase ? `Possible base ${result.directionalBase} · LingDocs dictionary` : result.alternativeSurface ? `Possible spelling ${result.alternativeSurface} · LingDocs dictionary` : result.spacingVariant ? `Matching spaced spelling ${result.spacingVariant} · LingDocs dictionary` : 'Exact matches · LingDocs dictionary'}</p>
        {displayCandidates.length === 0 && <p>No exact dictionary form found.</p>}
        {displayCandidates.map(entry => <section className="word-study-inline-entry" key={entry.id}>
          <div className="word-study-entry-heading"><strong lang="ps" dir="rtl">{entry.p}</strong><span>{entry.f}</span></div>
          <p>{entry.e}</p>
          <p className="word-study-caption">{entry.c}{entry.matches.length > 0 && ` · ${entry.matches.map(f => stateName(f.state)).join(', ')}`}</p>
          {entry.matches.some(form => form.f) && <p className="word-study-caption">Matched form pronunciation: {[...new Set(entry.matches.map(form => form.f).filter(Boolean))].join(' / ')}</p>}
          {entry.forms.length > 0 && <details className="word-study-forms"><summary>{/^v\./.test(entry.c) ? 'Show matching verb forms' : 'Show inflection forms'}</summary>
            <ul>{entry.forms.map(form => <li key={formKey(form)}><span>{stateName(form.state)}{form.gender ? ` · ${form.gender}` : ''}</span><b lang="ps" dir="rtl">{form.p}</b> <span>{form.f}</span></li>)}</ul>
          </details>}
          <a className="study-source" href={`https://dictionary.lingdocs.com/word?id=${entry.id}`} target="_blank" rel="noopener noreferrer">LingDocs entry ↗</a>
        </section>)}
        {evidence && <p className="word-study-caption">{evidence.explanation}</p>}
      </div>
    </details>}
    <button className="word-study-card-more" type="button" onClick={onDetails}>See meanings and grammar →</button>
  </div>, container);
}
