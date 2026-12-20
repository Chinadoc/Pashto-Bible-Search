"use client";

/**
 * InteractiveVerse Component
 * 
 * Renders a verse with keyboard-accessible word study and contextual evidence.
 * Each word can be hovered to see:
 * - Part of speech
 * - Base form
 * - For nouns: inflection info and reason
 * - For verbs: conjugation details
 */

import { useState, useCallback, useMemo, createContext, useContext, useEffect, useRef } from 'react';
import WordStudyDialog from './WordStudyDialog';
import WordStudyPopover from './WordStudyPopover';
import { tokenizePashto, ContextEvidence, PassageVerse } from '@/lib/lingdocs/context';

// Global toggle context for verse analysis
interface VerseAnalysisContextType {
  isEnabled: boolean;
  toggle: () => void;
}

const VerseAnalysisContext = createContext<VerseAnalysisContextType>({
  isEnabled: true,
  toggle: () => {},
});

export function useVerseAnalysis() {
  return useContext(VerseAnalysisContext);
}

export function VerseAnalysisProvider({ children }: { children: React.ReactNode }) {
  const [isEnabled, setIsEnabled] = useState(true);
  
  const toggle = useCallback(() => {
    setIsEnabled(prev => !prev);
  }, []);
  
  return (
    <VerseAnalysisContext.Provider value={{ isEnabled, toggle }}>
      {children}
    </VerseAnalysisContext.Provider>
  );
}

// Toggle button component
export function VerseAnalysisToggle({ className = '' }: { className?: string }) {
  const { isEnabled, toggle } = useVerseAnalysis();
  
  return (
    <button
      onClick={toggle}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors
        ${isEnabled 
          ? 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-800'
          : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'
        } ${className}`}
      title={isEnabled ? 'Disable word study' : 'Enable word study'}
    >
      <span className="text-base">{isEnabled ? '📖' : '📕'}</span>
      <span>Word Analysis</span>
      <span className={`w-2 h-2 rounded-full ${isEnabled ? 'bg-green-500' : 'bg-gray-400'}`} />
    </button>
  );
}

interface InteractiveVerseProps {
  text: string;
  verseRef?: string;
  highlightedForms?: string[];
  showAnalysis?: boolean;
  className?: string;
  autoStudyWord?: string;
  range?: { start?: number; end?: number };
  passage?: { verse: number; reference: string; neighbors: PassageVerse[] };
}

export default function InteractiveVerse({
  text, highlightedForms = [], showAnalysis: showAnalysisProp, className = '', autoStudyWord, passage, range,
}: InteractiveVerseProps) {
  const { isEnabled } = useVerseAnalysis();
  const showAnalysis = showAnalysisProp ?? isEnabled;
  const [selected, setSelected] = useState<{ word: string; start: number; trigger: HTMLButtonElement } | null>(null);
  const [details, setDetails] = useState(false);
  const [evidence, setEvidence] = useState<ContextEvidence | null>(null);
  const rangeStart = range?.start ?? 0;
  const rangeEnd = range?.end ?? text.length;
  const tokens = useMemo(() => tokenizePashto(text).filter(token => token.start >= rangeStart && token.start < rangeEnd), [text, rangeStart, rangeEnd]);
  const verseRef = useRef<HTMLSpanElement>(null);
  useEffect(() => { setSelected(null); setEvidence(null); }, [text]);
  useEffect(() => {
    if (!autoStudyWord || !showAnalysis) return;
    const token = tokens.find(item => item.isWord && item.text.normalize('NFC') === autoStudyWord.normalize('NFC'));
    const trigger = token && verseRef.current?.querySelector<HTMLButtonElement>(`[data-study-start="${token.start}"]`);
    if (token && trigger) { setDetails(false); setSelected({ word: token.text, start: token.start, trigger }); }
  }, [autoStudyWord, showAnalysis, tokens]);
  const close = useCallback(() => { setSelected(null); setEvidence(null); setDetails(false); }, []);
  const receiveEvidence = useCallback((value: ContextEvidence | null) => setEvidence(value), []);
  return <>
    <span ref={verseRef} className={`${className} interactive-verse`} dir="rtl" lang="ps">
      {tokens.map(token => {
        const highlighted = token.isWord && highlightedForms.some(form => form === token.text);
        const classes = [highlighted ? 'bg-yellow-200/60 dark:bg-yellow-700/40' : '',
          selected?.start === token.start ? 'grammar-target' : '',
          evidence?.trigger?.start === token.start || evidence?.secondaryTrigger?.start === token.start || evidence?.thirdTrigger?.start === token.start ? 'grammar-trigger' : ''].join(' ');
        return token.isWord && showAnalysis
          ? <button key={token.start} type="button" data-study-start={token.start} className={`word-study-trigger ${classes}`}
              aria-label={`Study word ${token.text}`} aria-haspopup="dialog"
              onClick={event => { setDetails(false); setSelected({ word: token.text, start: token.start, trigger: event.currentTarget }); }}>{token.text}</button>
          : <span key={token.start} className={classes}>{token.text}</span>;
      })}
    </span>
    {selected && (details
      ? <WordStudyDialog key={`${text}-${selected.start}`} word={selected.word} start={selected.start}
          context={text} passage={passage} onClose={() => { selected.trigger.focus(); close(); }} onEvidence={receiveEvidence} />
      : <WordStudyPopover key={`${text}-${selected.start}`} word={selected.word} start={selected.start}
          context={text} passage={passage} trigger={selected.trigger} onClose={close} onDetails={() => setDetails(true)} onEvidence={receiveEvidence} />)}
  </>;
}
