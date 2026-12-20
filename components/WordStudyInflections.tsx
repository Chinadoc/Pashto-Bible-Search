import { formKey, normalizeForm, stateName, type InflectedForm } from '@/lib/lingdocs/lookup';

export default function WordStudyInflections({ rows, surface, suggested, pluralStates, reviewed }: {
  rows: { state: string; forms: InflectedForm[] }[];
  surface: string;
  suggested?: boolean;
  pluralStates?: string[];
  reviewed?: { state: string; source: string };
}) {
  const selectedSpelling = normalizeForm(surface);
  return <section className="word-study-inflections" aria-label="Inflection forms">
    <p className="word-study-inflections-title">Inflection forms <span>· {reviewed ? 'feminine noun' : suggested ? 'suggested spelling highlighted' : 'selected spelling highlighted'}</span></p>
    {!!pluralStates?.length && <p className="word-study-selected-plural">Possible form: {pluralStates.map(state => state.toLowerCase()).join(' / ')}</p>}
    <dl>{rows.map(row => <div key={row.state} className="word-study-inflection-row">
      <dt>{row.state === '1st' || row.state === '2nd' ? row.state : stateName(row.state)}</dt>
      <dd>{row.forms.map(form => {
        const selected = normalizeForm(form.p) === selectedSpelling && (!reviewed || row.state === reviewed.state);
        return <span className="word-study-inflection-form" key={formKey(form)} data-selected={selected}>
          {form.gender && <span>{form.gender === 'masculine' ? 'm.' : form.gender === 'feminine' ? 'f.' : form.gender}</span>}
          <b lang="ps" dir="rtl">{form.p}</b>{form.f && <span dir="ltr">({form.f})</span>}{selected && <span className="sr-only"> {reviewed ? 'form in this verse' : suggested ? 'suggested spelling' : 'selected spelling'}</span>}
        </span>;
      })}</dd>
    </div>)}</dl>
    {reviewed
      ? <a className="study-source" href={reviewed.source} target="_blank" rel="noopener noreferrer">Open Pashto-English Dictionary</a>
      : <p className="word-study-caption">A spelling can have more than one role in a sentence.</p>}
  </section>;
}
