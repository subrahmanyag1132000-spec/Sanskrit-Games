import type {
  AbhyasaActionVerb,
  AbhyasaBackdropId,
  AbhyasaExercise,
  AbhyasaOption,
  AbhyasaQuestion,
} from './abhyasaTypes.ts';
import { validateAbhyasaExercise } from './abhyasaTypes.ts';
import { EVERYDAY_OBJECTS } from './abhyasaSection2And3Data.ts';

const NOW_ISO = '2026-12-03T00:00:00.000Z';

const BACKDROPS: AbhyasaBackdropId[] = [
  'schoolyard',
  'garden',
  'courtyard',
  'park',
  'classroom',
  'village',
  'riverside',
  'market',
];

function rotateOptions(
  items: AbhyasaOption[],
  seed: number,
): { options: [AbhyasaOption, AbhyasaOption, AbhyasaOption, AbhyasaOption]; correctIndex: 0 | 1 | 2 | 3 } {
  const targetSlot = (seed % 4) as 0 | 1 | 2 | 3;
  const arranged = [...items];
  if (targetSlot !== 0) {
    const correct = arranged[0];
    arranged[0] = arranged[targetSlot];
    arranged[targetSlot] = correct;
  }
  return {
    options: [arranged[0], arranged[1], arranged[2], arranged[3]],
    correctIndex: targetSlot,
  };
}

function ahamJoin(verb: string): string {
  return /^[अआइईउऊऋएऐओऔ]/.test(verb.trim()) ? `अहम् ${verb}` : `अहं ${verb}`;
}

function ahamJoinIast(word: string): string {
  return /^[aāiīuūṛeaiōauo]/i.test(word.trim()) ? `aham ${word}` : `ahaṁ ${word}`;
}

function withValidatedStatus(exercise: AbhyasaExercise): AbhyasaExercise {
  const report = validateAbhyasaExercise(exercise);
  return {
    ...exercise,
    status: report.validForPublish ? 'published' : 'draft',
  };
}

// =============================================================================
// TEN SELECTED VERBS (चयनितानि दश क्रियापदानि) — ALL THREE FORMS
// =============================================================================

interface VerbSeed {
  key: AbhyasaActionVerb;
  oppositeKey: AbhyasaActionVerb;
  present: string;
  presentIast: string;
  imperative: string;
  imperativeIast: string;
  firstPerson: string;
  firstPersonIast: string;
  englishBase: string;
  englishPresent: string;
  englishImperative: string;
  englishFirstPerson: string;
}

export const TEN_VERBS: VerbSeed[] = [
  { key: 'go', oppositeKey: 'come', present: 'गच्छति', presentIast: 'gacchati', imperative: 'गच्छतु', imperativeIast: 'gacchatu', firstPerson: 'गच्छामि', firstPersonIast: 'gacchāmi', englishBase: 'go', englishPresent: 'goes', englishImperative: 'please go / let go', englishFirstPerson: 'I go' },
  { key: 'come', oppositeKey: 'go', present: 'आगच्छति', presentIast: 'āgacchati', imperative: 'आगच्छतु', imperativeIast: 'āgacchatu', firstPerson: 'आगच्छामि', firstPersonIast: 'āgacchāmi', englishBase: 'come', englishPresent: 'comes', englishImperative: 'please come / let come', englishFirstPerson: 'I come' },
  { key: 'read', oppositeKey: 'write', present: 'पठति', presentIast: 'paṭhati', imperative: 'पठतु', imperativeIast: 'paṭhatu', firstPerson: 'पठामि', firstPersonIast: 'paṭhāmi', englishBase: 'read', englishPresent: 'reads', englishImperative: 'please read', englishFirstPerson: 'I read' },
  { key: 'write', oppositeKey: 'read', present: 'लिखति', presentIast: 'likhati', imperative: 'लिखतु', imperativeIast: 'likhatu', firstPerson: 'लिखामि', firstPersonIast: 'likhāmi', englishBase: 'write', englishPresent: 'writes', englishImperative: 'please write', englishFirstPerson: 'I write' },
  { key: 'eat', oppositeKey: 'drink', present: 'खादति', presentIast: 'khādati', imperative: 'खादतु', imperativeIast: 'khādatu', firstPerson: 'खादामि', firstPersonIast: 'khādāmi', englishBase: 'eat', englishPresent: 'eats', englishImperative: 'please eat', englishFirstPerson: 'I eat' },
  { key: 'drink', oppositeKey: 'eat', present: 'पिबति', presentIast: 'pibati', imperative: 'पिबतु', imperativeIast: 'pibatu', firstPerson: 'पिबामि', firstPersonIast: 'pibāmi', englishBase: 'drink', englishPresent: 'drinks', englishImperative: 'please drink', englishFirstPerson: 'I drink' },
  { key: 'stand', oppositeKey: 'sit', present: 'उत्तिष्ठति', presentIast: 'uttiṣṭhati', imperative: 'उत्तिष्ठतु', imperativeIast: 'uttiṣṭhatu', firstPerson: 'उत्तिष्ठामि', firstPersonIast: 'uttiṣṭhāmi', englishBase: 'stand up', englishPresent: 'stands up', englishImperative: 'please stand up', englishFirstPerson: 'I stand up' },
  { key: 'sit', oppositeKey: 'stand', present: 'उपविशति', presentIast: 'upaviśati', imperative: 'उपविशतु', imperativeIast: 'upaviśatu', firstPerson: 'उपविशामि', firstPersonIast: 'upaviśāmi', englishBase: 'sit down', englishPresent: 'sits down', englishImperative: 'please sit down', englishFirstPerson: 'I sit down' },
  { key: 'play', oppositeKey: 'run', present: 'क्रीडति', presentIast: 'krīḍati', imperative: 'क्रीडतु', imperativeIast: 'krīḍatu', firstPerson: 'क्रीडामि', firstPersonIast: 'krīḍāmi', englishBase: 'play', englishPresent: 'plays', englishImperative: 'please play', englishFirstPerson: 'I play' },
  { key: 'run', oppositeKey: 'play', present: 'धावति', presentIast: 'dhāvati', imperative: 'धावतु', imperativeIast: 'dhāvatu', firstPerson: 'धावामि', firstPersonIast: 'dhāvāmi', englishBase: 'run', englishPresent: 'runs', englishImperative: 'please run', englishFirstPerson: 'I run' },
];

interface ActorSeed {
  id: string;
  dev: string;
  iast: string;
  en: string;
  politeYou: 'भवान्' | 'भवती';
  politeYouIast: 'bhavān' | 'bhavatī';
  isFemale: boolean;
}

const VERB_ACTORS: ActorSeed[] = [
  { id: 'male-balakah', dev: 'बालकः', iast: 'bālakaḥ', en: 'boy', politeYou: 'भवान्', politeYouIast: 'bhavān', isFemale: false },
  { id: 'female-balika', dev: 'बालिका', iast: 'bālikā', en: 'girl', politeYou: 'भवती', politeYouIast: 'bhavatī', isFemale: true },
  { id: 'male-shikshakah', dev: 'शिक्षकः', iast: 'śikṣakaḥ', en: 'teacher', politeYou: 'भवान्', politeYouIast: 'bhavān', isFemale: false },
  { id: 'female-chhatra', dev: 'छात्रा', iast: 'chātrā', en: 'girl student', politeYou: 'भवती', politeYouIast: 'bhavatī', isFemale: true },
  { id: 'male-vaidyah', dev: 'वैद्यः', iast: 'vaidyaḥ', en: 'doctor', politeYou: 'भवान्', politeYouIast: 'bhavān', isFemale: false },
  { id: 'female-shikshika', dev: 'शिक्षिका', iast: 'śikṣikā', en: 'female teacher', politeYou: 'भवती', politeYouIast: 'bhavatī', isFemale: true },
  { id: 'male-kridakah', dev: 'क्रीडकः', iast: 'krīḍakaḥ', en: 'player', politeYou: 'भवान्', politeYouIast: 'bhavān', isFemale: false },
  { id: 'female-gayika', dev: 'गायिका', iast: 'gāyikā', en: 'singer', politeYou: 'भवती', politeYouIast: 'bhavatī', isFemale: true },
  { id: 'male-lekhakah', dev: 'लेखकः', iast: 'lekhakaḥ', en: 'writer', politeYou: 'भवान्', politeYouIast: 'bhavān', isFemale: false },
  { id: 'female-lekhika', dev: 'लेखिका', iast: 'lekhikā', en: 'female writer', politeYou: 'भवती', politeYouIast: 'bhavatī', isFemale: true },
];

const EXTRA_MALE_ACTOR_IDS = [
  'male-balakah', 'male-shikshakah', 'male-vaidyah', 'male-kridakah', 'male-lekhakah',
  'male-arakshakah', 'male-krishakah', 'male-gayakah', 'male-chalakah', 'male-chitrakarah',
  'male-pachakah', 'male-sainikah', 'male-vaijnanikah', 'male-navikah', 'male-mali',
];
const EXTRA_FEMALE_ACTOR_IDS = [
  'female-balika', 'female-chhatra', 'female-shikshika', 'female-gayika', 'female-lekhika',
  'female-vaidya', 'female-nartaki', 'female-pachika', 'female-krishika', 'female-arakshika',
  'female-adhyapika', 'female-vaijnanika', 'female-sakhi', 'female-malini', 'female-nayika',
];

function pickDiverseActorId(actor: ActorSeed, i: number, allowSwap: boolean): string {
  if (!allowSwap || i < 10) return actor.id;
  const pool = actor.isFemale ? EXTRA_FEMALE_ACTOR_IDS : EXTRA_MALE_ACTOR_IDS;
  const shift = Math.floor(i / 2) + 4;
  return pool[(i + shift) % pool.length];
}

function pickFourVerbs(mainIdx: number, seed: number): VerbSeed[] {
  const main = TEN_VERBS[mainIdx];
  const opp = TEN_VERBS.find((v) => v.key === main.oppositeKey)!;
  const chosen: VerbSeed[] = [main, opp];
  for (let off = 1; off <= TEN_VERBS.length && chosen.length < 4; off++) {
    const cand = TEN_VERBS[(mainIdx + off * 2 + seed) % TEN_VERBS.length];
    if (!chosen.some((v) => v.key === cand.key)) {
      chosen.push(cand);
    }
  }
  return chosen;
}

// =============================================================================
// 4.1A: क्रियापदानि – वर्तमानकालः (25 Questions covering ALL 10 verbs)
// =============================================================================

function buildTopic41AQuestions(): AbhyasaQuestion[] {
  const questions: AbhyasaQuestion[] = [];
  for (let i = 0; i < 25; i++) {
    const qNum = i + 1;
    const verbIdx = i % TEN_VERBS.length; // Cycles through all 10 verbs 2–3 times each
    const verb = TEN_VERBS[verbIdx];
    const actor = VERB_ACTORS[i % VERB_ACTORS.length];
    const setting = BACKDROPS[i % BACKDROPS.length];
    const fourVerbs = pickFourVerbs(verbIdx, i);

    const subjectWord = i >= 15 ? (actor.isFemale ? 'सा' : 'सः') : actor.dev;
    const subjectIast = i >= 15 ? (actor.isFemale ? 'sā' : 'saḥ') : actor.iast;
    const subjectEn = i >= 15 ? (actor.isFemale ? 'She' : 'He') : `The ${actor.en}`;

    const rawOptions: AbhyasaOption[] = fourVerbs.map((v, idx) => ({
      id: `t41a-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: `${subjectWord} ${v.present}।`,
      iast: `${subjectIast} ${v.presentIast}.`,
      englishHint: `${subjectEn} ${v.englishPresent}.`,
      media: {
        type: 'illustration',
        spatialMode: 'action-present',
        actionVerb: v.key,
        subjectId: actor.id,
        settingId: setting,
        alt: `${subjectEn} performing action: ${v.englishBase}`,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    const qSentence =
      i % 2 === 0
        ? `${subjectWord} किं करोति?`
        : `${subjectWord} ______। (योग्यं क्रियापदं चिनुत)`;

    questions.push({
      id: `t41a-q-${qNum}`,
      order: qNum,
      questionSentence: qSentence,
      questionIast: `${subjectIast} kiṁ karoti?`,
      instructionEn: `Watch the action in the picture (${verb.englishBase}). Pick the matching present-tense (-ति) sentence.`,
      audioText:
        i % 2 === 0
          ? `${subjectWord} किं करोति?`
          : `${subjectWord}। योग्यं क्रियापदं चिनुत।`,
      questionMedia: {
        type: 'illustration',
        spatialMode: 'action-present',
        actionVerb: verb.key,
        subjectId: pickDiverseActorId(actor, i, i >= 15),
        settingId: setting,
        characterVariant: i,
        alt: `Visual scene showing ${subjectEn} ${verb.englishPresent}`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `वर्तमानकालः (Present tense): ${verb.present} means "${verb.englishPresent}" — "${subjectWord} ${verb.present}।"`,
    });
  }
  return questions;
}

// =============================================================================
// 4.1B: क्रियापदानि – आदेशात्मकं रूपम् (25 Questions covering ALL 10 verbs)
// =============================================================================

function buildTopic41BQuestions(): AbhyasaQuestion[] {
  const questions: AbhyasaQuestion[] = [];
  for (let i = 0; i < 25; i++) {
    const qNum = i + 1;
    const verbIdx = i % TEN_VERBS.length;
    const verb = TEN_VERBS[verbIdx];
    const actor = VERB_ACTORS[i % VERB_ACTORS.length];
    const setting = BACKDROPS[(i + 2) % BACKDROPS.length];
    const fourVerbs = pickFourVerbs(verbIdx, i + 1);

    const usePolite = i % 2 === 0;
    const subjectWord = usePolite ? actor.politeYou : actor.dev;
    const subjectIast = usePolite ? actor.politeYouIast : actor.iast;

    const rawOptions: AbhyasaOption[] = fourVerbs.map((v, idx) => ({
      id: `t41b-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: `${subjectWord} ${v.imperative}।`,
      iast: `${subjectIast} ${v.imperativeIast}.`,
      englishHint: `${usePolite ? 'Please' : `Let the ${actor.en}`} ${v.englishBase}.`,
      media: {
        type: 'illustration',
        spatialMode: 'action-imperative',
        actionVerb: v.key,
        subjectId: actor.id,
        settingId: setting,
        alt: `Teacher politely instructing ${actor.en} to ${v.englishBase}`,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i + 1);
    questions.push({
      id: `t41b-q-${qNum}`,
      order: qNum,
      questionSentence:
        i % 2 === 0
          ? 'आदेशात्मकं वाक्यं चिनुत।'
          : `${subjectWord} ______। (आदेशरूपं चिनुत)`,
      questionIast: 'ādeśātmakaṁ vākyaṁ cinuta.',
      instructionEn: `The guide politely instructs the person to "${verb.englishBase}". Pick the matching imperative (-तु) card.`,
      audioText:
        i % 2 === 0
          ? 'आदेशात्मकं वाक्यं चिनुत।'
          : `${subjectWord}। आदेशरूपं चिनुत।`,
      questionMedia: {
        type: 'illustration',
        spatialMode: 'action-imperative',
        actionVerb: verb.key,
        subjectId: pickDiverseActorId(actor, i, i % 2 === 0),
        settingId: setting,
        characterVariant: i,
        alt: `Imperative scene instructing ${actor.en} to ${verb.englishBase}`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `आदेशात्मकं रूपम् (Imperative -तु): ${verb.imperative} (${verb.englishImperative}) — "${subjectWord} ${verb.imperative}।"`,
    });
  }
  return questions;
}

// =============================================================================
// 4.1C: क्रियापदानि – उत्तमपुरुषः (25 Questions covering ALL 10 verbs)
// =============================================================================

function buildTopic41CQuestions(): AbhyasaQuestion[] {
  const questions: AbhyasaQuestion[] = [];
  for (let i = 0; i < 25; i++) {
    const qNum = i + 1;
    const verbIdx = i % TEN_VERBS.length;
    const verb = TEN_VERBS[verbIdx];
    const actor = VERB_ACTORS[i % VERB_ACTORS.length];
    const setting = BACKDROPS[(i + 4) % BACKDROPS.length];
    const fourVerbs = pickFourVerbs(verbIdx, i + 2);

    const rawOptions: AbhyasaOption[] = fourVerbs.map((v, idx) => ({
      id: `t41c-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: `${ahamJoin(v.firstPerson)}।`,
      iast: `aham ${v.firstPersonIast}.`,
      englishHint: `${v.englishFirstPerson}.`,
      media: {
        type: 'illustration',
        spatialMode: 'action-self',
        actionVerb: v.key,
        subjectId: actor.id,
        settingId: setting,
        alt: `Self-focused speaker saying ${v.englishFirstPerson}`,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i + 2);
    const qPrompt =
      i % 2 === 0
        ? actor.isFemale
          ? 'भवती किं करोति?'
          : 'भवान् किं करोति?'
        : 'अहं ______। (उत्तमपुरुषरूपं चिनुत)';

    questions.push({
      id: `t41c-q-${qNum}`,
      order: qNum,
      questionSentence: qPrompt,
      questionIast: actor.isFemale ? 'bhavatī kiṁ karoti?' : 'bhavān kiṁ karoti?',
      instructionEn: `Look at the golden self-focus halo ("I / अहम्") performing "${verb.englishBase}". Pick the matching "-मि" sentence.`,
      audioText:
        i % 2 === 0
          ? actor.isFemale
            ? 'भवती किं करोति?'
            : 'भवान् किं करोति?'
          : 'अहम्। उत्तमपुरुषरूपं चिनुत।',
      questionMedia: {
        type: 'illustration',
        spatialMode: 'action-self',
        actionVerb: verb.key,
        subjectId: pickDiverseActorId(actor, i, true),
        settingId: setting,
        characterVariant: i,
        alt: `Speaker inside golden self halo showing ${verb.englishFirstPerson}`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `उत्तमपुरुषः (First-person with अहम् takes -मि): "${ahamJoin(verb.firstPerson)}।" (${verb.englishFirstPerson}.)`,
    });
  }
  return questions;
}

// =============================================================================
// 4.2: गच्छामि, गच्छतु (25 Visual Contrast Questions: I go vs. Let him/her/you go)
// =============================================================================

interface GoPlace {
  loc: string;
  iast: string;
  en: string;
  backdrop: AbhyasaBackdropId;
}

const GO_PLACES_42: GoPlace[] = [
  { loc: 'विद्यालयं', iast: 'vidyālayaṁ', en: 'to school', backdrop: 'schoolyard' },
  { loc: 'गृहं', iast: 'gṛhaṁ', en: 'home', backdrop: 'courtyard' },
  { loc: 'उद्यानं', iast: 'udyānaṁ', en: 'to the garden', backdrop: 'garden' },
  { loc: 'मन्दिरं', iast: 'mandiraṁ', en: 'to the temple', backdrop: 'village' },
  { loc: 'नदीं', iast: 'nadīṁ', en: 'to the river', backdrop: 'riverside' },
  { loc: 'आपणं', iast: 'āpaṇaṁ', en: 'to the market', backdrop: 'market' },
  { loc: 'क्रीडाङ्गणं', iast: 'krīḍāṅgaṇaṁ', en: 'to the playground', backdrop: 'park' },
  { loc: 'कक्षां', iast: 'kakṣāṁ', en: 'to the classroom', backdrop: 'classroom' },
  { loc: 'ग्रामं', iast: 'grāmaṁ', en: 'to the village', backdrop: 'village' },
  { loc: 'पुस्तकालयं', iast: 'pustakālayaṁ', en: 'to the library', backdrop: 'classroom' },
];

function buildTopic42Questions(): AbhyasaQuestion[] {
  const questions: AbhyasaQuestion[] = [];
  for (let i = 0; i < 25; i++) {
    const qNum = i + 1;
    const actor = VERB_ACTORS[i % VERB_ACTORS.length];
    const otherActor = VERB_ACTORS[(i + 3) % VERB_ACTORS.length];
    const place = GO_PLACES_42[i % GO_PLACES_42.length];
    const isSelf = i % 2 === 0; // Alternate अहं ... गच्छामि vs भवान्/भवती/सः/सा ... गच्छतु

    if (isSelf) {
      const correctSent = i < 6 ? 'अहं गच्छामि।' : `${ahamJoin(`${place.loc} गच्छामि`)}।`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t42-q${qNum}-a`,
          sentence: correctSent,
          iast: i < 6 ? 'ahaṁ gacchāmi.' : `${ahamJoinIast(`${place.iast} gacchāmi`)}.`,
          englishHint: i < 6 ? 'I go.' : `I go ${place.en}.`,
          media: { type: 'illustration', spatialMode: 'action-self', actionVerb: 'go', subjectId: actor.id, settingId: place.backdrop, alt: `Speaker pointing to self going ${place.en}` },
        },
        {
          id: `t42-q${qNum}-b`,
          sentence: `${actor.politeYou} ${place.loc} गच्छतु।`,
          iast: `${actor.politeYouIast} ${place.iast} gacchatu.`,
          englishHint: `Please go ${place.en}.`,
          media: { type: 'illustration', spatialMode: 'action-imperative', actionVerb: 'go', subjectId: actor.id, settingId: place.backdrop, alt: `Guide instructing someone to go ${place.en}` },
        },
        {
          id: `t42-q${qNum}-c`,
          sentence: `${actor.dev} ${place.loc} गच्छति।`,
          iast: `${actor.iast} ${place.iast} gacchati.`,
          englishHint: `The ${actor.en} goes ${place.en}.`,
          media: { type: 'illustration', spatialMode: 'action-present', actionVerb: 'go', subjectId: actor.id, settingId: place.backdrop, alt: `${actor.en} going ${place.en}` },
        },
        {
          id: `t42-q${qNum}-d`,
          sentence: `${otherActor.politeYou} गच्छतु।`,
          iast: `${otherActor.politeYouIast} gacchatu.`,
          englishHint: `Let them / please go.`,
          media: { type: 'illustration', spatialMode: 'action-imperative', actionVerb: 'go', subjectId: otherActor.id, settingId: 'courtyard', alt: `Guide asking ${otherActor.en} to go` },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i);
      questions.push({
        id: `t42-q-${qNum}`,
        order: qNum,
        questionSentence: i < 6 ? 'अहं ______।' : `${ahamJoin(`${place.loc} ______`)}।`,
        questionIast: i < 6 ? 'ahaṁ ______.' : `${ahamJoinIast(`${place.iast} ______`)}.`,
        instructionEn: 'Golden self-focus halo means "I (अहम्)". Does "I" use गच्छामि or गच्छतु?',
        audioText:
          i < 6
            ? 'अहम्। योग्यं क्रियापदं चिनुत।'
            : `${ahamJoin(place.loc)}। योग्यं क्रियापदं चिनुत।`,
        questionMedia: { type: 'illustration', spatialMode: 'action-self', actionVerb: 'go', subjectId: pickDiverseActorId(actor, i, true), settingId: place.backdrop, characterVariant: i, alt: `Self-focused speaker going ${place.en}`, animatedClip: i === 0 },
        options,
        correctIndex,
        grammarNote: `गच्छामि always pairs with अहम् ("I go"): "${correctSent}"`,
      });
    } else {
      const subj = i % 4 === 1 ? actor.politeYou : actor.isFemale ? 'सा' : 'सः';
      const subjIast = i % 4 === 1 ? actor.politeYouIast : actor.isFemale ? 'sā' : 'saḥ';
      const correctSent = i < 6 ? `${subj} गच्छतु।` : `${subj} ${place.loc} गच्छतु।`;

      const rawOptions: AbhyasaOption[] = [
        {
          id: `t42-q${qNum}-a`,
          sentence: correctSent,
          iast: i < 6 ? `${subjIast} gacchatu.` : `${subjIast} ${place.iast} gacchatu.`,
          englishHint: i < 6 ? 'Let him/her go / Please go.' : `Let him/her go ${place.en}.`,
          media: { type: 'illustration', spatialMode: 'action-imperative', actionVerb: 'go', subjectId: actor.id, settingId: place.backdrop, alt: `Guide telling ${actor.en} to go ${place.en}` },
        },
        {
          id: `t42-q${qNum}-b`,
          sentence: `${ahamJoin(`${place.loc} गच्छामि`)}।`,
          iast: `${ahamJoinIast(`${place.iast} gacchāmi`)}.`,
          englishHint: `I go ${place.en}.`,
          media: { type: 'illustration', spatialMode: 'action-self', actionVerb: 'go', subjectId: actor.id, settingId: place.backdrop, alt: `Speaker pointing to self going ${place.en}` },
        },
        {
          id: `t42-q${qNum}-c`,
          sentence: `${actor.dev} ${place.loc} गच्छति।`,
          iast: `${actor.iast} ${place.iast} gacchati.`,
          englishHint: `The ${actor.en} goes ${place.en}.`,
          media: { type: 'illustration', spatialMode: 'action-present', actionVerb: 'go', subjectId: actor.id, settingId: place.backdrop, alt: `${actor.en} walking ${place.en}` },
        },
        {
          id: `t42-q${qNum}-d`,
          sentence: 'अहम् आगच्छामि।',
          iast: 'aham āgacchāmi.',
          englishHint: 'I come.',
          media: { type: 'illustration', spatialMode: 'action-self', actionVerb: 'come', subjectId: otherActor.id, settingId: 'garden', alt: `Speaker coming toward home` },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 1);
      questions.push({
        id: `t42-q-${qNum}`,
        order: qNum,
        questionSentence: i < 6 ? `${subj} ______।` : `${subj} ${place.loc} ______।`,
        questionIast: `${subjIast} ______.`,
        instructionEn: 'The teacher politely tells the other person to go. Does this use गच्छामि or गच्छतु?',
        audioText:
          i < 6
            ? `${subj}। योग्यं क्रियापदं चिनुत।`
            : `${subj} ${place.loc}। योग्यं क्रियापदं चिनुत।`,
        questionMedia: { type: 'illustration', spatialMode: 'action-imperative', actionVerb: 'go', subjectId: pickDiverseActorId(actor, i, true), settingId: place.backdrop, characterVariant: i, alt: `Guide respectfully telling ${actor.en} to go ${place.en}` },
        options,
        correctIndex,
        grammarNote: `गच्छतु means "Please go / Let him or her go" (imperative): "${correctSent}"`,
      });
    }
  }
  return questions;
}

// =============================================================================
// 4.3: वस्तूनां लिङ्गभेदः (25 Object Gender Classification Questions)
// =============================================================================

function genderSanskritLabel(g: 'masculine' | 'feminine' | 'neuter'): [string, string, string] {
  if (g === 'masculine') return ['पुल्लिङ्गम्', 'pulliṅgam', 'masculine'];
  if (g === 'feminine') return ['स्त्रीलिङ्गम्', 'strīliṅgam', 'feminine'];
  return ['नपुंसकलिङ्गम्', 'napuṁsakaliṅgam', 'neuter'];
}

function buildTopic43Questions(): AbhyasaQuestion[] {
  // Balanced 25 everyday objects: 8 masculine, 7 feminine, 10 neuter
  const pool = EVERYDAY_OBJECTS.slice(0, 25);
  return pool.map((obj, i) => {
    const qNum = i + 1;
    const [gDev, gIast, gEn] = genderSanskritLabel(obj.gender);
    const otherGenders = (['masculine', 'feminine', 'neuter'] as const).filter(
      (g) => g !== obj.gender,
    );
    const [og1Dev, og1Iast, og1En] = genderSanskritLabel(otherGenders[0]);
    const [og2Dev, og2Iast, og2En] = genderSanskritLabel(otherGenders[1]);
    const altObj = pool.find((o, idx) => o.gender !== obj.gender && idx !== i) ?? pool[(i + 8) % pool.length];
    const [altGDev, altGIast, altGEn] = genderSanskritLabel(altObj.gender);

    const correctSent = `${obj.devanagari} — ${gDev} अस्ति।`;
    const rawOptions: AbhyasaOption[] = [
      {
        id: `t43-q${qNum}-a`,
        sentence: correctSent,
        iast: `${obj.iast} — ${gIast} asti.`,
        englishHint: `${obj.english} is ${gEn}.`,
        media: { type: 'illustration', spatialMode: 'gender-badge', genderTag: obj.gender, subjectId: obj.id, alt: `${obj.english} with ${gEn} badge` },
      },
      {
        id: `t43-q${qNum}-b`,
        sentence: `${obj.devanagari} — ${og1Dev} अस्ति।`,
        iast: `${obj.iast} — ${og1Iast} asti.`,
        englishHint: `${obj.english} is ${og1En}.`,
        media: { type: 'illustration', spatialMode: 'gender-badge', genderTag: otherGenders[0], subjectId: obj.id, alt: `${obj.english} with ${og1En} badge` },
      },
      {
        id: `t43-q${qNum}-c`,
        sentence: `${obj.devanagari} — ${og2Dev} अस्ति।`,
        iast: `${obj.iast} — ${og2Iast} asti.`,
        englishHint: `${obj.english} is ${og2En}.`,
        media: { type: 'illustration', spatialMode: 'gender-badge', genderTag: otherGenders[1], subjectId: obj.id, alt: `${obj.english} with ${og2En} badge` },
      },
      {
        id: `t43-q${qNum}-d`,
        sentence: `${altObj.devanagari} — ${altGDev} अस्ति।`,
        iast: `${altObj.iast} — ${altGIast} asti.`,
        englishHint: `${altObj.english} is ${altGEn}.`,
        media: { type: 'illustration', spatialMode: 'gender-badge', genderTag: altObj.gender, subjectId: altObj.id, alt: `${altObj.english} with ${altGEn} badge` },
      },
    ];

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    return {
      id: `t43-q-${qNum}`,
      order: qNum,
      questionSentence: `${obj.devanagari} — किं लिङ्गम्?`,
      questionIast: `${obj.iast} — kiṁ liṅgam?`,
      instructionEn: `Identify the grammatical gender of "${obj.devanagari}" (${obj.english}): पुल्लिङ्गम्, स्त्रीलिङ्गम्, or नपुंसकलिङ्गम्.`,
      audioText: `${obj.devanagari}। किं लिङ्गम्?`,
      questionMedia: {
        type: 'illustration',
        spatialMode: 'portrait',
        subjectId: obj.id,
        alt: `Picture of ${obj.english} (${obj.devanagari})`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `${obj.devanagari} (${obj.english}) belongs to ${gDev} (${gEn}).`,
    };
  });
}

// =============================================================================
// 4.3+: वस्तूनां बहुवचनपाठः (25 Singular -> Plural Transformation Scenes — ZERO DUAL!)
// =============================================================================

function buildTopic43PluralQuestions(): AbhyasaQuestion[] {
  const pool = EVERYDAY_OBJECTS.slice(0, 25);
  return pool.map((obj, i) => {
    const qNum = i + 1;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const d1 = pool[(i + 4) % pool.length];
    const d2 = pool[(i + 10) % pool.length];
    const d3 = pool[(i + 17) % pool.length];

    const makeSent = (o: (typeof pool)[number]) => `${o.devanagari} — ${o.pluralDev} सन्ति।`;
    const rawOptions: AbhyasaOption[] = [obj, d1, d2, d3].map((o, idx) => ({
      id: `t43p-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: makeSent(o),
      iast: `${o.iast} — ${o.pluralIast} santi.`,
      englishHint: `One ${o.english} → many ${o.english}s.`,
      media: {
        type: 'illustration',
        spatialMode: 'plural-compare',
        subjectId: o.id,
        settingId: setting,
        alt: `One ${o.english} transforming to three ${o.english}s`,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    return {
      id: `t43p-q-${qNum}`,
      order: qNum,
      questionSentence: `${obj.devanagari} — बहुवचनं किम्?`,
      questionIast: `${obj.iast} — bahuvacanaṁ kim?`,
      instructionEn: `See 1 ${obj.english} become 3 ${obj.english}s (बहुवचनम्). Choose the matching plural sentence.`,
      audioText: `${obj.devanagari}। बहुवचनं किम्?`,
      questionMedia: {
        type: 'illustration',
        spatialMode: 'plural-compare',
        subjectId: obj.id,
        settingId: setting,
        alt: `Singular ${obj.english} becoming plural three ${obj.english}s`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `एकवचनम् → बहुवचनम्: ${obj.devanagari} → ${obj.pluralDev} (${obj.english} → ${obj.english}s).`,
    };
  });
}

// =============================================================================
// 4.4–4.7: SINGULAR VS. PLURAL DEMONSTRATIVE EXERCISES (ZERO DUAL!)
// =============================================================================

interface PluralRole {
  id: string;
  sgDev: string;
  sgIast: string;
  plDev: string;
  plIast: string;
  en: string;
}

const MALE_PLURAL_ROLES: PluralRole[] = [
  { id: 'male-balakah', sgDev: 'बालकः', sgIast: 'bālakaḥ', plDev: 'बालकाः', plIast: 'bālakāḥ', en: 'boy' },
  { id: 'male-vaidyah', sgDev: 'वैद्यः', sgIast: 'vaidyaḥ', plDev: 'वैद्याः', plIast: 'vaidyāḥ', en: 'doctor' },
  { id: 'male-arakshakah', sgDev: 'आरक्षकः', sgIast: 'ārakṣakaḥ', plDev: 'आरक्षकाः', plIast: 'ārakṣakāḥ', en: 'police officer' },
  { id: 'male-shikshakah', sgDev: 'शिक्षकः', sgIast: 'śikṣakaḥ', plDev: 'शिक्षकाः', plIast: 'śikṣakāḥ', en: 'teacher' },
  { id: 'male-krishakah', sgDev: 'कृषकः', sgIast: 'kṛṣakaḥ', plDev: 'कृषकाः', plIast: 'kṛṣakāḥ', en: 'farmer' },
  { id: 'male-gayakah', sgDev: 'गायकः', sgIast: 'gāyakaḥ', plDev: 'गायकाः', plIast: 'gāyakāḥ', en: 'singer' },
  { id: 'male-lekhakah', sgDev: 'लेखकः', sgIast: 'lekhakaḥ', plDev: 'लेखकाः', plIast: 'lekhakāḥ', en: 'writer' },
  { id: 'male-sevakah', sgDev: 'सेवकः', sgIast: 'sevakaḥ', plDev: 'सेवकाः', plIast: 'sevakāḥ', en: 'helper' },
  { id: 'male-raja', sgDev: 'राजा', sgIast: 'rājā', plDev: 'राजानः', plIast: 'rājānaḥ', en: 'king' },
  { id: 'male-sainikah', sgDev: 'सैनिकः', sgIast: 'sainikaḥ', plDev: 'सैनिकाः', plIast: 'sainikāḥ', en: 'soldier' },
  { id: 'male-chalakah', sgDev: 'चालकः', sgIast: 'cālakaḥ', plDev: 'चालकाः', plIast: 'cālakāḥ', en: 'driver' },
  { id: 'male-chitrakarah', sgDev: 'चित्रकारः', sgIast: 'citrakāraḥ', plDev: 'चित्रकाराः', plIast: 'citrakārāḥ', en: 'painter' },
  { id: 'male-pachakah', sgDev: 'पाचकः', sgIast: 'pācakaḥ', plDev: 'पाचकाः', plIast: 'pācakāḥ', en: 'chef' },
  { id: 'male-takshakah', sgDev: 'तक्षकः', sgIast: 'takṣakaḥ', plDev: 'तक्षकाः', plIast: 'takṣakāḥ', en: 'carpenter' },
  { id: 'male-shilpi', sgDev: 'शिल्पी', sgIast: 'śilpī', plDev: 'शिल्पिनः', plIast: 'śilpinaḥ', en: 'sculptor' },
  { id: 'male-napitah', sgDev: 'नापितः', sgIast: 'nāpitaḥ', plDev: 'नापिताः', plIast: 'nāpitāḥ', en: 'barber' },
  { id: 'male-kumbhakarah', sgDev: 'कुम्भकारः', sgIast: 'kumbhakāraḥ', plDev: 'कुम्भकाराः', plIast: 'kumbhakārāḥ', en: 'potter' },
  { id: 'male-sauchikah', sgDev: 'सौचिकः', sgIast: 'saucikaḥ', plDev: 'सौचिकाः', plIast: 'saucikāḥ', en: 'tailor' },
  { id: 'male-vaijnanikah', sgDev: 'वैज्ञानिकः', sgIast: 'vaijñānikaḥ', plDev: 'वैज्ञानिकाः', plIast: 'vaijñānikāḥ', en: 'scientist' },
  { id: 'male-kridakah', sgDev: 'क्रीडकः', sgIast: 'krīḍakaḥ', plDev: 'क्रीडकाः', plIast: 'krīḍakāḥ', en: 'player' },
  { id: 'male-navikah', sgDev: 'नाविकः', sgIast: 'nāvikaḥ', plDev: 'नाविकाः', plIast: 'nāvikāḥ', en: 'boatman' },
  { id: 'male-mali', sgDev: 'माली', sgIast: 'mālī', plDev: 'मालिनः', plIast: 'mālinaḥ', en: 'gardener' },
  { id: 'male-vyapari', sgDev: 'व्यापारी', sgIast: 'vyāpārī', plDev: 'व्यापारिणः', plIast: 'vyāpāriṇaḥ', en: 'shopkeeper' },
  { id: 'male-dhivarah', sgDev: 'धीवरः', sgIast: 'dhīvaraḥ', plDev: 'धीवराः', plIast: 'dhīvarāḥ', en: 'fisherman' },
  { id: 'male-vadakah', sgDev: 'वादकः', sgIast: 'vādakaḥ', plDev: 'वादकाः', plIast: 'vādakāḥ', en: 'musician' },
];

const FEMALE_PLURAL_ROLES: PluralRole[] = [
  { id: 'female-balika', sgDev: 'बालिका', sgIast: 'bālikā', plDev: 'बालिकाः', plIast: 'bālikāḥ', en: 'girl' },
  { id: 'female-shikshika', sgDev: 'शिक्षिका', sgIast: 'śikṣikā', plDev: 'शिक्षिकाः', plIast: 'śikṣikāḥ', en: 'teacher' },
  { id: 'female-vaidya', sgDev: 'वैद्या', sgIast: 'vaidyā', plDev: 'वैद्याः', plIast: 'vaidyāḥ', en: 'doctor' },
  { id: 'female-sevika', sgDev: 'सेविका', sgIast: 'sevikā', plDev: 'सेविकाः', plIast: 'sevikāḥ', en: 'helper' },
  { id: 'female-lekhika', sgDev: 'लेखिका', sgIast: 'lekhikā', plDev: 'लेखिकाः', plIast: 'lekhikāḥ', en: 'writer' },
  { id: 'female-gayika', sgDev: 'गायिका', sgIast: 'gāyikā', plDev: 'गायिकाः', plIast: 'gāyikāḥ', en: 'singer' },
  { id: 'female-nartaki', sgDev: 'नर्तकी', sgIast: 'nartakī', plDev: 'नर्तक्यः', plIast: 'nartakyaḥ', en: 'dancer' },
  { id: 'female-mata', sgDev: 'माता', sgIast: 'mātā', plDev: 'मातरः', plIast: 'mātaraḥ', en: 'mother' },
  { id: 'female-chitrakartri', sgDev: 'चित्रकर्त्री', sgIast: 'citrakartrī', plDev: 'चित्रकर्त्र्यः', plIast: 'citrakartryaḥ', en: 'artist' },
  { id: 'female-pachika', sgDev: 'पाचिका', sgIast: 'pācikā', plDev: 'पाचिकाः', plIast: 'pācikāḥ', en: 'chef' },
  { id: 'female-krishika', sgDev: 'कृषिका', sgIast: 'kṛṣikā', plDev: 'कृषिकाः', plIast: 'kṛṣikāḥ', en: 'farmer' },
  { id: 'female-chalika', sgDev: 'चालिका', sgIast: 'cālikā', plDev: 'चालिकाः', plIast: 'cālikāḥ', en: 'driver' },
  { id: 'female-kridika', sgDev: 'क्रीडिका', sgIast: 'krīḍikā', plDev: 'क्रीडिकाः', plIast: 'krīḍikāḥ', en: 'athlete' },
  { id: 'female-vaijnanika', sgDev: 'वैज्ञानिका', sgIast: 'vaijñānikā', plDev: 'वैज्ञानिकाः', plIast: 'vaijñānikāḥ', en: 'scientist' },
  { id: 'female-arakshika', sgDev: 'आरक्षिका', sgIast: 'ārakṣikā', plDev: 'आरक्षिकाः', plIast: 'ārakṣikāḥ', en: 'police officer' },
  { id: 'female-rajni', sgDev: 'राज्ञी', sgIast: 'rājñī', plDev: 'राज्ञ्यः', plIast: 'rājñyaḥ', en: 'queen' },
  { id: 'female-adhyapika', sgDev: 'अध्यापिका', sgIast: 'adhyāpikā', plDev: 'अध्यापिकाः', plIast: 'adhyāpikāḥ', en: 'professor' },
  { id: 'female-chhatra', sgDev: 'छात्रा', sgIast: 'chātrā', plDev: 'छात्राः', plIast: 'chātrāḥ', en: 'student' },
  { id: 'female-sakhi', sgDev: 'सखी', sgIast: 'sakhī', plDev: 'सख्यः', plIast: 'sakhyaḥ', en: 'friend' },
  { id: 'female-bhagini', sgDev: 'भगिनी', sgIast: 'bhaginī', plDev: 'भगिन्यः', plIast: 'bhaginyaḥ', en: 'sister' },
  { id: 'female-pitamahi', sgDev: 'पितामही', sgIast: 'pitāmahī', plDev: 'पितामह्यः', plIast: 'pitāmahyaḥ', en: 'grandmother' },
  { id: 'female-kavayitri', sgDev: 'कवयित्री', sgIast: 'kavayitrī', plDev: 'कवयित्र्यः', plIast: 'kavayitryaḥ', en: 'poetess' },
  { id: 'female-vadika', sgDev: 'वादिका', sgIast: 'vādikā', plDev: 'वादिकाः', plIast: 'vādikāḥ', en: 'musician' },
  { id: 'female-malini', sgDev: 'मालिनी', sgIast: 'mālinī', plDev: 'मालिन्यः', plIast: 'mālinyaḥ', en: 'gardener' },
  { id: 'female-nayika', sgDev: 'नायिका', sgIast: 'nāyikā', plDev: 'नायिकाः', plIast: 'nāyikāḥ', en: 'actress' },
];

const NEUTER_PLURAL_OBJECTS: PluralRole[] = EVERYDAY_OBJECTS.filter(
  (o) => o.gender === 'neuter',
).map((o) => ({
  id: o.id,
  sgDev: o.devanagari,
  sgIast: o.iast,
  plDev: o.pluralDev,
  plIast: o.pluralIast,
  en: o.english,
}));

function buildSingularPluralDemonstrativeQuestions(config: {
  prefix: string;
  items: PluralRole[];
  sgPron: string;
  sgPronIast: string;
  sgQuestion: string;
  plPron: string;
  plPronIast: string;
  plQuestion: string;
  isNearby: boolean;
  grammarTip: string;
}): AbhyasaQuestion[] {
  const questions: AbhyasaQuestion[] = [];
  for (let i = 0; i < 25; i++) {
    const qNum = i + 1;
    const item = config.items[i % config.items.length];
    const alt1 = config.items[(i + 5) % config.items.length];
    const alt2 = config.items[(i + 11) % config.items.length];
    const setting = BACKDROPS[i % BACKDROPS.length];
    // 16 plural questions + 9 singular contrast questions for strong mastery
    const isPlural = i % 3 !== 2;

    const sgMode = config.isNearby ? ('nearby' as const) : ('distant' as const);
    const plMode = config.isNearby ? ('plural-nearby' as const) : ('plural-distant' as const);

    const correctSent = isPlural
      ? `${config.plPron} ${item.plDev}।`
      : `${config.sgPron} ${item.sgDev}।`;
    const oppositeNumSent = isPlural
      ? `${config.sgPron} ${item.sgDev}।`
      : `${config.plPron} ${item.plDev}।`;

    const rawOptions: AbhyasaOption[] = [
      {
        id: `${config.prefix}-q${qNum}-a`,
        sentence: correctSent,
        iast: isPlural
          ? `${config.plPronIast} ${item.plIast}.`
          : `${config.sgPronIast} ${item.sgIast}.`,
        englishHint: isPlural
          ? `${config.isNearby ? 'These' : 'Those'} are ${item.en}s (plural).`
          : `${config.isNearby ? 'This' : 'That'} is one ${item.en} (singular).`,
        media: {
          type: 'illustration',
          spatialMode: isPlural ? plMode : sgMode,
          subjectId: item.id,
          settingId: setting,
          alt: `${isPlural ? 'Three' : 'One'} ${item.en}`,
        },
      },
      {
        id: `${config.prefix}-q${qNum}-b`,
        sentence: oppositeNumSent,
        iast: isPlural
          ? `${config.sgPronIast} ${item.sgIast}.`
          : `${config.plPronIast} ${item.plIast}.`,
        englishHint: isPlural
          ? `${config.isNearby ? 'This' : 'That'} is one ${item.en} (singular).`
          : `${config.isNearby ? 'These' : 'Those'} are ${item.en}s (plural).`,
        media: {
          type: 'illustration',
          spatialMode: isPlural ? sgMode : plMode,
          subjectId: item.id,
          settingId: 'courtyard',
          alt: `${isPlural ? 'One' : 'Three'} ${item.en}`,
        },
      },
      {
        id: `${config.prefix}-q${qNum}-c`,
        sentence: `${config.plPron} ${alt1.plDev}।`,
        iast: `${config.plPronIast} ${alt1.plIast}.`,
        englishHint: `${config.isNearby ? 'These' : 'Those'} are ${alt1.en}s.`,
        media: {
          type: 'illustration',
          spatialMode: plMode,
          subjectId: alt1.id,
          settingId: 'garden',
          alt: `Three ${alt1.en}s`,
        },
      },
      {
        id: `${config.prefix}-q${qNum}-d`,
        sentence: `${config.sgPron} ${alt2.sgDev}।`,
        iast: `${config.sgPronIast} ${alt2.sgIast}.`,
        englishHint: `${config.isNearby ? 'This' : 'That'} is one ${alt2.en}.`,
        media: {
          type: 'illustration',
          spatialMode: sgMode,
          subjectId: alt2.id,
          settingId: 'park',
          alt: `One ${alt2.en}`,
        },
      },
    ];

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    const qSentence = isPlural ? config.plQuestion : config.sgQuestion;

    questions.push({
      id: `${config.prefix}-q-${qNum}`,
      order: qNum,
      questionSentence: qSentence,
      instructionEn: isPlural
        ? `Count carefully: there are MANY (3) ${item.en}s! Pick the matching plural (${config.plPron}) sentence.`
        : `Count carefully: there is ONE ${item.en}! Pick the matching singular (${config.sgPron}) sentence.`,
      audioText: qSentence,
      questionMedia: {
        type: 'illustration',
        spatialMode: isPlural ? plMode : sgMode,
        subjectId: item.id,
        settingId: setting,
        characterVariant: i,
        alt: `${config.isNearby ? 'Nearby' : 'Distant'} scene with ${isPlural ? 'three' : 'one'} ${item.en}`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `${config.grammarTip} (${item.sgDev} → ${item.plDev}): "${correctSent}"`,
    });
  }
  return questions;
}

// =============================================================================
// EXPORT ALL 10 SECTION 4 EXERCISES (INCLUDING 3 SEPARATE 25Q VERB EXERCISES!)
// =============================================================================

export function createSection4Exercises(): AbhyasaExercise[] {
  return [
    withValidatedStatus({
      id: 'kriyapadani-vartamana',
      number: 15,
      section: 4,
      code: '4.1A',
      titleDevanagari: 'क्रियापदानि (चयनितानि दश) – वर्तमानकालः',
      titleEnglish: 'Ten Selected Verbs — Present Tense (-ति)',
      subtitle: '25 action scenes covering all 10 present-tense verbs: गच्छति–आगच्छति, पठति–लिखति, खादति–पिबति, उत्तिष्ठति–उपविशति, क्रीडति–धावति',
      coverImageUrl: '/src/assets/images/abhyasa_kriyapadani_actions_1798080231541.jpg',
      accentTheme: 'sky',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic41AQuestions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'kriyapadani-adeshatmaka',
      number: 16,
      section: 4,
      code: '4.1B',
      titleDevanagari: 'क्रियापदानि (चयनितानि दश) – आदेशात्मकं रूपम्',
      titleEnglish: 'Ten Selected Verbs — Imperative Form (-तु)',
      subtitle: '25 interactive scenes covering all 10 imperative verbs: गच्छतु–आगच्छतु, पठतु–लिखतु, खादतु–पिबतु, उत्तिष्ठतु–उपविशतु, क्रीडतु–धावतु',
      coverImageUrl: '/src/assets/images/abhyasa_imperative_guide_1798087529990.jpg',
      accentTheme: 'violet',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic41BQuestions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'kriyapadani-uttamapurusha',
      number: 17,
      section: 4,
      code: '4.1C',
      titleDevanagari: 'क्रियापदानि (चयनितानि दश) – उत्तमपुरुषः',
      titleEnglish: 'Ten Selected Verbs — First Person (-मि)',
      subtitle: '25 self-action scenes covering all 10 first-person verbs: गच्छामि–आगच्छामि, पठामि–लिखामि, खादामि–पिबामि, उत्तिष्ठामि–उपविशामि, क्रीडामि–धावामि',
      coverImageUrl: '/src/assets/images/abhyasa_kriyapadani_actions_1798080231541.jpg',
      accentTheme: 'emerald',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic41CQuestions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'gacchami-gacchatu',
      number: 18,
      section: 4,
      code: '4.2',
      titleDevanagari: 'गच्छामि, गच्छतु',
      titleEnglish: 'I Go vs. Please Go / Let Him or Her Go',
      subtitle: '25 visual contrast scenes distinguishing अहं गच्छामि (I go) from भवान्/सः/सा गच्छतु (Let him/her go)',
      coverImageUrl: '/src/assets/images/abhyasa_imperative_guide_1798087529990.jpg',
      accentTheme: 'amber',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic42Questions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'vastunam-lingabhedah',
      number: 19,
      section: 4,
      code: '4.3',
      titleDevanagari: 'वस्तूनां लिङ्गभेदः',
      titleEnglish: 'Grammatical Gender of Everyday Objects',
      subtitle: '25 visual classification scenes distinguishing पुल्लिङ्गम्, स्त्रीलिङ्गम्, and नपुंसकलिङ्गम् objects',
      coverImageUrl: '/src/assets/images/abhyasa_everyday_objects_1798087527654.jpg',
      accentTheme: 'teal',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic43Questions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'vastunam-bahuvachanapathah',
      number: 20,
      section: 4,
      code: '4.3+',
      titleDevanagari: 'वस्तूनां बहुवचनपाठः',
      titleEnglish: 'Plural Forms of Everyday Objects',
      subtitle: '25 visual singular-to-plural (1 → 3) transformations across all three genders — zero द्विवचनम्',
      coverImageUrl: '/src/assets/images/abhyasa_plural_one_to_three_1798087530858.jpg',
      accentTheme: 'orange',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic43PluralQuestions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'sah-te-ke',
      number: 21,
      section: 4,
      code: '4.4',
      titleDevanagari: 'सः – ते, के?',
      titleEnglish: 'Distant Masculine Singular & Plural',
      subtitle: '25 distant pointing scenes contrasting सः (one distant male) with ते (many distant males)',
      coverImageUrl: '/src/assets/images/abhyasa_plural_one_to_three_1798087530858.jpg',
      accentTheme: 'emerald',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildSingularPluralDemonstrativeQuestions({
        prefix: 't44',
        items: MALE_PLURAL_ROLES,
        sgPron: 'सः',
        sgPronIast: 'saḥ',
        sgQuestion: 'सः कः?',
        plPron: 'ते',
        plPronIast: 'te',
        plQuestion: 'ते के?',
        isNearby: false,
        grammarTip: 'Use सः for 1 distant male and ते for 3+ distant males',
      }),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'eshah-ete-ke',
      number: 22,
      section: 4,
      code: '4.5',
      titleDevanagari: 'एषः – एते, के?',
      titleEnglish: 'Nearby Masculine Singular & Plural',
      subtitle: '25 foreground close-up scenes contrasting एषः (one nearby male) with एते (many nearby males)',
      coverImageUrl: '/src/assets/images/abhyasa_plural_one_to_three_1798087530858.jpg',
      accentTheme: 'violet',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildSingularPluralDemonstrativeQuestions({
        prefix: 't45',
        items: MALE_PLURAL_ROLES,
        sgPron: 'एषः',
        sgPronIast: 'eṣaḥ',
        sgQuestion: 'एषः कः?',
        plPron: 'एते',
        plPronIast: 'ete',
        plQuestion: 'एते के?',
        isNearby: true,
        grammarTip: 'Use एषः for 1 nearby male and एते for 3+ nearby males',
      }),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'saa-taah-kaah',
      number: 23,
      section: 4,
      code: '4.6',
      titleDevanagari: 'सा – ताः, काः?',
      titleEnglish: 'Distant Feminine Singular & Plural',
      subtitle: '25 distant pointing scenes contrasting सा (one distant female) with ताः (many distant females)',
      coverImageUrl: '/src/assets/images/abhyasa_plural_one_to_three_1798087530858.jpg',
      accentTheme: 'rose',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildSingularPluralDemonstrativeQuestions({
        prefix: 't46',
        items: FEMALE_PLURAL_ROLES,
        sgPron: 'सा',
        sgPronIast: 'sā',
        sgQuestion: 'सा का?',
        plPron: 'ताः',
        plPronIast: 'tāḥ',
        plQuestion: 'ताः काः?',
        isNearby: false,
        grammarTip: 'Use सा for 1 distant female and ताः for 3+ distant females',
      }),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'tat-tani-kani',
      number: 24,
      section: 4,
      code: '4.7',
      titleDevanagari: 'तत् – तानि, कानि?',
      titleEnglish: 'Distant Neuter Singular & Plural',
      subtitle: '25 distant object scenes contrasting तत् (one neuter object) with तानि (many neuter objects)',
      coverImageUrl: '/src/assets/images/abhyasa_plural_one_to_three_1798087530858.jpg',
      accentTheme: 'amber',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildSingularPluralDemonstrativeQuestions({
        prefix: 't47',
        items: NEUTER_PLURAL_OBJECTS,
        sgPron: 'तत्',
        sgPronIast: 'tat',
        sgQuestion: 'तत् किम्?',
        plPron: 'तानि',
        plPronIast: 'tāni',
        plQuestion: 'तानि कानि?',
        isNearby: false,
        grammarTip: 'Use तत् for 1 distant neuter object and तानि for 3+ distant neuter objects',
      }),
      updatedAt: NOW_ISO,
    }),
  ];
}
