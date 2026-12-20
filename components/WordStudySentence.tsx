import type { reviewedBibleSentence } from '@/lib/lingdocs/bible-glossary';

export default function WordStudySentence({ sentence }: {
  sentence: NonNullable<ReturnType<typeof reviewedBibleSentence>>;
}) {
  return <details className="word-study-inline">
    <summary>Read the full sentence</summary>
    <div className="word-study-inline-content">
      <p lang="ps" dir="rtl">{sentence.text}</p>
      <p>{sentence.english}</p>
      <p className="word-study-caption" dir="ltr"><strong>Approximate reading</strong> · {sentence.pronunciation}</p>
    </div>
  </details>;
}
