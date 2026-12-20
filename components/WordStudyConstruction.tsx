import type { ContextEvidence } from '@/lib/lingdocs/context';

export default function WordStudyConstruction({ evidence }: { evidence: ContextEvidence }) {
  if (!evidence.parts) return null;
  const { baseForm } = evidence;
  return <section className="word-study-inflections word-study-verb-breakdown" aria-label="Phrase breakdown">
    <div className="word-study-verb-parts" dir="rtl">
      {evidence.parts.map(({ form, label, highlight }, i) => <span key={label} className={(highlight ?? (i > 0)) ? 'word-study-verb-ending' : undefined}>
        <b lang="ps">{form}</b><small>{label}</small>
      </span>)}
    </div>
    {baseForm && <p className="word-study-caption">
      Base verb <b lang="ps" dir="rtl">{baseForm.p}</b> <bdi>({baseForm.f})</bdi> · {baseForm.e.split(' (')[0]}.{' '}
      <a className="study-source" href={`https://dictionary.lingdocs.com/word?id=${baseForm.id}`} target="_blank" rel="noopener noreferrer">
        LingDocs dictionary entry
      </a>
    </p>}
    {evidence.comparisons && <details className="word-study-inline">
      <summary>Compare tenses</summary>
      <dl className="word-study-inline-content">
        {evidence.comparisons.map(({ form, pronunciation, meaning }) => <div className="word-study-inflection-row" key={form}>
          <dt><b lang="ps" dir="rtl">{form}</b></dt>
          <dd dir="ltr">({pronunciation}) · {meaning}</dd>
        </div>)}
      </dl>
    </details>}
  </section>;
}
