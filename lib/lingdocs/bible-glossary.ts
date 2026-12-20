import { sentenceTokens, type ContextEvidence } from './context';
import { normalizeForm, type Candidate, type InflectedForm } from './lookup';

type NounParadigm = {
  state: string;
  source: string;
  rows: { state: string; forms: InflectedForm[] }[];
};

type BibleSource = { chapter: string; url: string };

type BibleGloss = {
  meaning: string;
  note: string;
  pronunciation: string;
  source?: BibleSource;
  johnNote?: string;
  johnOnly?: boolean;
  contextual?: boolean;
  johnVerses?: number[];
  kind?: 'Bible term';
  noun?: NounParadigm;
};

const lukeSource = { chapter: 'Luke 1', url: 'https://afghanbibles.org/eng/pashto-bible/luke/luke-1' };
const johnSource = { chapter: 'John 1', url: 'https://afghanbibles.org/eng/pashto-bible/john/john-1' };
const yousafzaiColossians4 = { chapter: 'Colossians 4', url: 'https://pashtozeray.org/eng/yousafzai_bible/colossians-4/' };
const laodiceaNote = 'An ancient city near Colossae, in what is now Türkiye.';

// Spellings from the Pashto Bible editions and their matching English passages.
// Notes about a specific occurrence in John 1 are scoped to that verse.
const nameKey = (word: string) => normalizeForm(word).replace(/[\u200c\u200d]/gu, '').replace(/ي/gu, 'ی');
const nameEntries: [string, BibleGloss][] = [
  ['الیزابت', { meaning: 'Elizabeth', pronunciation: 'eleezabet', note: 'The mother of John the Baptist.', source: lukeSource }],
  ['جبراییل', { meaning: 'Gabriel', pronunciation: "jabraa'eel", note: 'The angel God sent to Mary.', source: lukeSource }],
  ['اشعیا', { meaning: 'Isaiah', pronunciation: "ash'yaa", note: 'The prophet Isaiah.', johnVerses: [23], johnNote: 'John quotes the prophet Isaiah here.' }],
  ['بیتعنیا', { meaning: 'Bethany', pronunciation: "bayt-anyaa", note: 'A place name in the Gospels.', johnVerses: [28], johnNote: 'Here this is Bethany across the Jordan, where John was baptizing.' }],
  ['بیتعنیاه', { meaning: 'Bethany', pronunciation: "bayt-anyaa", note: 'A place name in the Gospels.', johnVerses: [28], johnNote: 'Here this is Bethany across the Jordan, where John was baptizing.' }],
  ['اردن', { meaning: 'Jordan River', pronunciation: "urdun", note: 'The river where John baptized.', johnVerses: [28], johnNote: 'Bethany is on the other side of this river in John 1:28.' }],
  ['اورشلیم', { meaning: 'Jerusalem', pronunciation: "orshaleem", note: 'The city of Jerusalem.' }],
  ['جلیل', { meaning: 'Galilee', pronunciation: "jaleel", note: 'The region of Galilee.', johnVerses: [43], johnNote: 'Jesus goes to Galilee and calls Philip to follow him.' }],
  ['ناصره', { meaning: 'Nazareth', pronunciation: "naasira", note: 'The town of Nazareth.', johnVerses: [45, 46], johnNote: 'Philip identifies Jesus as being from Nazareth.' }],
  ['ناصرې', { meaning: 'Nazareth', pronunciation: "naasire", note: 'An oblique form of ناصره, the name of the town.', johnVerses: [45, 46], johnNote: 'An oblique form of ناصره. The phrase د ناصرې identifies Jesus as being from Nazareth.' }],
  ['بیتصیدا', { meaning: 'Bethsaida', pronunciation: "bayt-saydaa", note: 'The town of Bethsaida.', johnVerses: [44], johnNote: 'John names it as the hometown of Philip, Andrew and Peter.' }],
  ['لایودیکیه', {
    meaning: 'Laodicea', pronunciation: 'laayodeekiya',
    note: `${laodiceaNote} په لایودیکیه کې means “in Laodicea.”`,
    source: { chapter: 'Colossians 2', url: 'https://afghanbibles.org/eng/pashto-bible/colossians/colossians-2' },
  }],
  ['لایودیکیې', {
    meaning: 'Laodicea', pronunciation: 'laayodeekiye',
    note: 'An oblique form of لایودیکیه. د لایودیکیې کلیسا means “the church of Laodicea.”',
    source: { chapter: 'Colossians 4', url: 'https://afghanbibles.org/eng/pashto-bible/colossians/colossians-4' },
  }],
  ['لودیکیه', { meaning: 'Laodicea', pronunciation: 'loodeekiya', note: laodiceaNote, source: yousafzaiColossians4 }],
  ['لودیکیې', {
    meaning: 'Laodicea', pronunciation: 'loodeekiye', note: 'An oblique form of لودیکیه.',
    source: yousafzaiColossians4,
  }],
  ['لودیکیانو', {
    meaning: 'People of Laodicea', pronunciation: 'loodeekiyaano', kind: 'Bible term',
    note: 'In د لودیکیانو د جماعت, this refers to the people of Laodicea.',
    source: { chapter: 'Colossians 2', url: 'https://pashtozeray.org/eng/yousafzai_bible/colossians-2/' },
  }],
  ['اندریاس', { meaning: 'Andrew', pronunciation: "andriyaas", note: 'A disciple of Jesus and brother of Simon Peter.' }],
  ['فیلیپوس', { meaning: 'Philip', pronunciation: "feelipoos", note: 'A person named Philip.', johnVerses: [43, 44, 45, 46, 48], johnNote: 'Here Philip is the disciple Jesus calls in Galilee.' }],
  ['پطروس', { meaning: 'Peter', pronunciation: "patroos", note: 'Simon Peter, a disciple of Jesus.' }],
  ['نتناییل', { meaning: 'Nathanael', pronunciation: "natanaa-eel", note: 'The man Philip brings to meet Jesus in John 1.' }],
  ['شمعون', { meaning: 'Simon', pronunciation: "sham'oon", note: 'A personal name.', johnVerses: [40, 41, 42], johnNote: 'Here this is Simon Peter, the brother of Andrew.' }],
  ['کیفا', { meaning: 'Cephas', pronunciation: "keefaa", note: 'The Aramaic name Jesus gives Simon Peter. It means “rock.”' }],
  ['لاویان', { meaning: 'Levites', pronunciation: "laaviyaan", kind: 'Bible term', note: 'Members of the tribe of Levi.', johnVerses: [19], johnNote: 'Some priests and Levites are sent to question John.' }],
  ['اسراییلو', { meaning: "Israel", pronunciation: "israaeelo", note: "An oblique form used in “people of Israel” or “king of Israel.”", kind: 'Bible term', johnVerses: [31, 49], johnOnly: true }],
  ['اسراییلی', { meaning: "Israelite", pronunciation: "israaeelay", note: "A person from Israel. Jesus describes Nathanael this way.", kind: 'Bible term', johnVerses: [47], johnOnly: true }],
  ['ربي', { meaning: "Rabbi, teacher", pronunciation: "rabbi", note: "The title the disciples use to address Jesus.", kind: 'Bible term', johnVerses: [38], johnOnly: true }],
  ['لوقا', { meaning: "Luke", pronunciation: "looqa", note: "The Gospel of Luke in the cross-reference.", johnVerses: [18], johnOnly: true }],
  ['متي', { meaning: "Matthew", pronunciation: "mattaa", note: "The Gospel of Matthew in the cross-reference.", johnVerses: [18], johnOnly: true }],
  ['مرقوس', { meaning: "Mark", pronunciation: "marqoos", note: "The Gospel of Mark in the cross-reference.", johnVerses: [18], johnOnly: true }],
  ['مسېح', { meaning: "Messiah, Christ", pronunciation: "maseeh", note: "A spelling of مسیح. The verse explains it as the promised king.", kind: 'Bible term', johnVerses: [41], johnOnly: true }],
  ['یوحنا', { meaning: "John", pronunciation: "yoohannaa", note: "In John 1:42, this is the name given for Simon Peter’s father.", johnVerses: [42], johnOnly: true }],
  ['یوسف', { meaning: "Joseph", pronunciation: "yoosuf", note: "In John 1:45, Philip identifies Jesus as the son of Joseph.", johnVerses: [45], johnOnly: true }],
  ['القدس', { meaning: "Holy Spirit", pronunciation: "al-qudus", note: "The full expression روح القدس means “the Holy Spirit.”", kind: 'Bible term', johnVerses: [32, 33], johnOnly: true }],
];

const doveParadigm: NounParadigm = {
  state: '1st',
  source: 'https://oped.univie.ac.at/gt23vd5npniqnz/index.php?entry=31788',
  // OPED records کوتري for the direct plural. کوترې is also used for the
  // direct plural in Afghan writing, following the regular feminine pattern.
  rows: [
    { state: 'plain', forms: [{ state: 'plain', gender: 'feminine', p: 'کوتره', f: 'kawtára' }] },
    { state: '1st', forms: [{ state: '1st', gender: 'feminine', p: 'کوترې', f: 'kawtáre' }] },
    { state: '2nd', forms: [{ state: '2nd', gender: 'feminine', p: 'کوترو', f: 'kawtáro' }] },
    { state: 'plural-direct', forms: [
      { state: 'plural-direct', gender: 'feminine', p: 'کوترې', f: 'kawtáre' },
      { state: 'plural-direct', gender: 'feminine', p: 'کوتري', f: 'kawtári' },
    ] },
  ],
};

type ContextGloss = [word: string, verses: number[], meaning: string, pronunciation: string, note: string, noun?: NounParadigm];
// Context readings reviewed against these occurrences in Afghan 2023 John 1.
const contextEntries: ContextGloss[] = [
  ['ؤ', [1, 2, 10, 14, 15, 30, 35, 40, 41, 44], 'was', 'wo', 'Past form of “to be” in these clauses.'],
  ['چا', [33], 'who, whom', 'chaa', 'An oblique form. هغه چا چې means “the one who.”'],
  ['ځلیږي', [5, 9], 'shines', 'dzalegee', 'The light is what shines.'],
  ['راوړ', [12, 50], 'believed', 'raawR', 'The full expression ایمان راوړ means “believed.”'],
  ['تاته', [48], 'to you', 'taata', 'ته + ته. It marks the person Philip called.'],
  ['تر‌لاسه', [14], 'received', 'tar laasa', 'The full expression تر‌لاسه کړه means “received.”'],
  ['تېریږي', [36], 'passes by', 'tereegee', 'Jesus is passing by.'],
  ['درته', [50], 'to you', 'darta', 'It marks the addressee of what Jesus said.'],
  ['راپیدا', [45], 'found', 'raapaydaa', 'The full expression راپیدا کړ means “found.”'],
  ['راځه', [43], 'come', 'raadza', 'A command. ما پسې راځه means “follow me.”'],
  ['راشه', [46], 'come', 'raasha', 'A command. راشه او وګوره means “come and see.”'],
  ['راښکته', [51], 'come down, descend', 'raaxkata', 'The full expression راښکته کیږي is about the angels coming down.'],
  ['رالېږلي', [22], 'have sent us', 'raaleGalee', 'In مونږ رالېږلي یو, the participle and یو agree with “us.”'],
  ['رانازل', [32], 'came down, descended', 'raanaazil', 'The full expression رانازل شو means “came down.”'],
  ['راوست', [42], 'brought', 'raawust', 'Andrew brought Simon to Jesus.'],
  ['راولېږلم', [33], 'sent me', 'raawaleGulam', 'The person speaking is the one who was sent.'],
  ['راولېږه', [6], 'sent', 'raawaleGa', 'God sent John.'],
  ['رښتینولي', [17], 'truth, truthfulness', 'rixteenwalee', 'The plain form.'],
  ['رښتینولۍ', [14], 'truth, truthfulness', 'rixteenwaluy', 'The oblique form occurs in د فضل او رښتینولۍ څخه, “with grace and truth.”'],
  ['کښېناست', [32], 'settled, rested', 'kshenaast', 'The Spirit came down and rested on him.'],
  ['کوترې', [32], 'dove', 'kawtáre', 'In د کوترې په شکل (“in the form of a dove”), د marks “of” and puts کوتره in the singular oblique (first inflection).', doveParadigm],
  ['کیږي', [51], 'happens, becomes', 'kegee', 'It combines with راښکته to express “comes down.”'],
  ['کېدای', [46], 'can, may', 'kedaay', 'کېدای شي expresses possibility.'],
  ['هرکله', [33], 'when, whenever', 'harkala', 'هرکله چې introduces what the listener will see.'],
  ['ورباندې', [12], 'on him, in him', 'warbaande', 'ایمان یې ورباندې راوړ means “they believed in him.”'],
  ['وروپېژنم', [31], 'make him known', 'wăr-óopejzanum', 'John is making Jesus known to the people of Israel.'],
  ['ورولېږل', [19], 'sent to him', 'waroleGul', 'ور points toward a third person, here John.'],
  ['وګوره', [46], 'look, see', 'wogora', 'A command. راشه او وګوره means “come and see.”'],
  ['وهونکي', [23], 'someone crying out', 'wahoonkee', 'نارې وهونکي is built from نارې وهل, “to cry out.”'],
  ['یادېږې', [42], 'you will be called', 'yaadeGee', 'The particle به marks the future in this sentence.'],
];

const glosses = new Map(nameEntries.map(([word, entry]) => [nameKey(word), entry]));
const contextualGlosses = new Map<string, BibleGloss>(contextEntries.map(([word, verses, meaning, pronunciation, note, noun]) =>
  [normalizeForm(word), { meaning, pronunciation, note, noun, johnVerses: verses, johnOnly: true, contextual: true }]));

export function bibleName(word: string, text: string, start: number, passage?: { reference: string }) {
  if (!passage) return null;
  // Compare joiners and alternate keyboard yeh only for known Bible names.
  // The main dictionary keeps its distinct Pashto yeh endings.
  const key = nameKey(word);
  // The same Pashto spelling can also refer to James in other passages.
  if (key === 'یعقوب' && passage.reference === 'Luke 1:33') {
    return {
      meaning: 'Jacob', pronunciation: "ya'qoob", kind: 'Bible name',
      note: 'The patriarch also called Israel. د یعقوب په اولادې باندې means “over Jacob’s descendants.”',
      source: lukeSource, contextual: false, noun: undefined,
    };
  }
  if (passage.reference === 'Luke 1:33' && (key === nameKey('ختمیږي') || key === nameKey('ختمېږي')) &&
      /(?:^|\s)به\s+هېڅکله\s+نه$/u.test(normalizeForm(text.slice(0, start)))) {
    return {
      meaning: 'Will never end (unending)', pronunciation: 'khatméGee', kind: 'In this verse',
      note: 'ختمیږي means “ends,” from ختمېدل (to come to an end). به marks the future and هېڅکله نه means “never.” His kingdom will never end.',
      source: lukeSource, contextual: true, noun: undefined, hideHomographs: true,
    };
  }
  if (passage.reference === 'Luke 1:34' && key === 'کېدای' &&
      /داسې\s+څنګه$/u.test(normalizeForm(text.slice(0, start))) &&
      /^شي(?=[؟?\s]|$)/u.test(normalizeForm(text.slice(start + word.length)))) {
    return {
      meaning: 'How can this be?', pronunciation: 'kedáay', kind: 'In this verse',
      note: 'کېدای شي means “can happen” or “is possible.” څنګه means “how.” Mary asks how this could happen.',
      source: lukeSource, contextual: true, noun: undefined, hideHomographs: true,
    };
  }
  if (passage.reference === 'Luke 1:46' && normalizeForm(word) === 'بیانوي' &&
      /^مې\s+زړه\s+لویي\s+د\s+څښتن(?=\s|$|[،.۔»])/u.test(normalizeForm(text.slice(start + word.length)))) {
    return {
      meaning: 'Proclaims', pronunciation: 'bayaanawee', kind: 'In this verse',
      note: '“My heart proclaims the greatness of the Lord.” بیانوي is the third-person present of بیانول (to declare or describe).',
      source: lukeSource, contextual: true, noun: undefined,
    };
  }
  // Both announcements use ګوره، ته به … to get the listener’s attention.
  // The offline index only has unrelated nominal matches for this spelling.
  if (key === 'ګوره' && /^Luke 1:(20|31)$/u.test(passage.reference) &&
      /^(?:خو)?$/u.test(normalizeForm(text.slice(0, start))) &&
      /^[،,]\s*ته\s+به\s/u.test(normalizeForm(text.slice(start + word.length)))) {
    return {
      meaning: 'Look! (Behold!)', pronunciation: 'góra', kind: 'In this verse',
      note: 'Gabriel calls attention to what comes next. ګوره is the singular command form of کتل (to look).',
      source: lukeSource, contextual: true, noun: undefined, hideHomographs: true,
    };
  }
  const gloss = glosses.get(key) || contextualGlosses.get(normalizeForm(word));
  if (!gloss) return null;
  const johnVerse = /^John 1:(\d+)$/u.exec(passage.reference)?.[1];
  const reviewed = johnVerse !== undefined && gloss.johnVerses?.includes(Number(johnVerse));
  if (key === 'اردن' && !reviewed && !/^\s+(?:د\s+)?سیند(?=\s|[،.؟:]|$)/u.test(text.slice(start + word.length))) return null;
  if ((gloss.johnOnly || key === 'جلیل') && !reviewed) return null;
  if (key === 'القدس' && !/(?:^|\s)روح\s+$/u.test(text.slice(0, start))) return null;
  return {
    meaning: gloss.meaning,
    pronunciation: gloss.pronunciation,
    kind: gloss.contextual ? 'In this verse' : gloss.kind || 'Bible name',
    contextual: gloss.contextual,
    note: (reviewed && gloss.johnNote) || gloss.note,
    noun: gloss.noun,
    source: gloss.source ?? johnSource,
  };
}

const bethanyText = 'دا ټولې پېښې په بیت‌عنیا کې چې د اردن د سیند په بله غاړه باندې پروت دی یعنې په هغه ځای کې چې یحیی خلکو ته د تعمید غسل ورکاوه، وشوې';

export function reviewedBibleSentence(text: string, start: number, passage?: { reference: string }) {
  if (passage?.reference !== 'John 1:28') return null;
  const tokens = sentenceTokens(text, start);
  const sentence = tokens.map(token => token.text).join('').trim().replace(/[.۔]$/u, '');
  const comparable = (value: string) => normalizeForm(value).replace(/[\u200c\u200d]/gu, '').replace(/\s+/gu, ' ');
  if (comparable(sentence) !== comparable(bethanyText)) return null;
  return {
    tokens,
    text: sentence + '.',
    english: 'All these events took place in Bethany, on the other side of the Jordan River, where John was baptizing people.',
    pronunciation: "daa Tóle péxe pu bayt-anyaa ke che du urdun du seend pu bala gháaRa baande prot day, ya'ne pu haghá dzaay ke che yahyáa khalko ta du ta'méed ghÚsul warkaawo, óoshwe.",
  };
}

export function bibleSentenceEvidence(
  sentence: ReturnType<typeof reviewedBibleSentence>, start: number, candidates: Candidate[],
): ContextEvidence | null {
  if (!sentence) return null;
  const [demonstrative, quantifier, subject] = sentence.tokens.filter(token => token.isWord);
  const target = sentence.tokens.find(token => token.start === start && token.text === 'وشوې');
  const form = candidates.find(entry => entry.id === 1527812754)?.matches
    .find(match => match.p === 'وشوې' && match.state === 'perfective-past');
  if (!target || !form) return null;
  return {
    status: 'supported', target, trigger: demonstrative, secondaryTrigger: quantifier, thirdTrigger: subject,
    preferredEntryId: 1527812754, pronunciation: form.f,
    reading: '“Took place” · Perfective past, feminine plural.',
    shortClue: 'The verb agrees with ټولې پېښې (“all the events”), its feminine plural subject.',
    explanation: 'کېدل means “to happen” here. The ending ـې agrees with the feminine plural subject پېښې. The clauses about Bethany and John come between that subject and its verb.',
    parts: [{ form: 'و', label: 'perfective head' }, { form: 'شو', label: 'past root' }, { form: 'ې', label: 'feminine plural ending' }],
    source: 'https://grammar.lingdocs.com/verbs/past-verbs/',
  };
}
