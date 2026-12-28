import type {
  AbhyasaBackdropId,
  AbhyasaContainerId,
  AbhyasaExercise,
  AbhyasaOption,
  AbhyasaQuestion,
} from './abhyasaTypes.ts';
import { validateAbhyasaExercise } from './abhyasaTypes.ts';

const NOW_ISO = '2026-12-03T00:00:00.000Z';

const BACKDROPS: AbhyasaBackdropId[] = [
  'garden',
  'courtyard',
  'schoolyard',
  'village',
  'riverside',
  'market',
  'park',
  'classroom',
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

function startsWithVowel(word: string): boolean {
  return /^[अआइईउऊऋएऐओऔ]/.test(word.trim());
}

function ahamForm(nextWord: string): string {
  return startsWithVowel(nextWord) ? `अहम् ${nextWord}` : `अहं ${nextWord}`;
}

function finalMSandhi(wordEndingInHalantM: string, nextWord: string): string {
  if (!wordEndingInHalantM.endsWith('म्')) return `${wordEndingInHalantM} ${nextWord}`;
  return startsWithVowel(nextWord)
    ? `${wordEndingInHalantM} ${nextWord}`
    : `${wordEndingInHalantM.slice(0, -2)}ं ${nextWord}`;
}

function withValidatedStatus(exercise: AbhyasaExercise): AbhyasaExercise {
  const report = validateAbhyasaExercise(exercise);
  return {
    ...exercise,
    status: report.validForPublish ? 'published' : 'draft',
  };
}

// =============================================================================
// SHARED VOCABULARY CATALOGS FOR SECTIONS 2 & 3 (100% VERIFIED SANSKRIT)
// =============================================================================

export interface EverydayObjectSeed {
  id: string;
  devanagari: string;
  iast: string;
  english: string;
  gender: 'masculine' | 'feminine' | 'neuter';
  pluralDev: string;
  pluralIast: string;
  genitiveDev: string;
  genitiveIast: string;
}

export const EVERYDAY_OBJECTS: EverydayObjectSeed[] = [
  // Masculine everyday objects (पुल्लिङ्गम्)
  { id: 'obj-dipah', devanagari: 'दीपः', iast: 'dīpaḥ', english: 'oil lamp', gender: 'masculine', pluralDev: 'दीपाः', pluralIast: 'dīpāḥ', genitiveDev: 'दीपस्य', genitiveIast: 'dīpasya' },
  { id: 'obj-chamasah', devanagari: 'चमसः', iast: 'camasaḥ', english: 'spoon', gender: 'masculine', pluralDev: 'चमसाः', pluralIast: 'camasāḥ', genitiveDev: 'चमसस्य', genitiveIast: 'camasasya' },
  { id: 'obj-syutah', devanagari: 'स्यूतः', iast: 'syūtaḥ', english: 'school bag', gender: 'masculine', pluralDev: 'स्यूताः', pluralIast: 'syūtāḥ', genitiveDev: 'स्यूतस्य', genitiveIast: 'syūtasya' },
  { id: 'obj-ghatah', devanagari: 'घटः', iast: 'ghaṭaḥ', english: 'water pot', gender: 'masculine', pluralDev: 'घटाः', pluralIast: 'ghaṭāḥ', genitiveDev: 'घटस्य', genitiveIast: 'ghaṭasya' },
  { id: 'obj-darpana', devanagari: 'दर्पणः', iast: 'darpaṇaḥ', english: 'mirror', gender: 'masculine', pluralDev: 'दर्पणाः', pluralIast: 'darpaṇāḥ', genitiveDev: 'दर्पणस्य', genitiveIast: 'darpaṇasya' },
  { id: 'obj-vrkshah', devanagari: 'वृक्षः', iast: 'vṛkṣaḥ', english: 'tree', gender: 'masculine', pluralDev: 'वृक्षाः', pluralIast: 'vṛkṣāḥ', genitiveDev: 'वृक्षस्य', genitiveIast: 'vṛkṣasya' },
  { id: 'obj-suryah', devanagari: 'सूर्यः', iast: 'sūryaḥ', english: 'sun', gender: 'masculine', pluralDev: 'सूर्याः', pluralIast: 'sūryāḥ', genitiveDev: 'सूर्यस्य', genitiveIast: 'sūryasya' },
  { id: 'obj-akasha', devanagari: 'आकाशः', iast: 'ākāśaḥ', english: 'sky', gender: 'masculine', pluralDev: 'आकाशाः', pluralIast: 'ākāśāḥ', genitiveDev: 'आकाशस्य', genitiveIast: 'ākāśasya' },

  // Feminine everyday objects (स्त्रीलिङ्गम्)
  { id: 'obj-ghati', devanagari: 'घटी', iast: 'ghaṭī', english: 'clock', gender: 'feminine', pluralDev: 'घट्यः', pluralIast: 'ghaṭyaḥ', genitiveDev: 'घट्याः', genitiveIast: 'ghaṭyāḥ' },
  { id: 'obj-lekhani', devanagari: 'लेखनी', iast: 'lekhanī', english: 'pen', gender: 'feminine', pluralDev: 'लेखन्यः', pluralIast: 'lekhanyaḥ', genitiveDev: 'लेखन्याः', genitiveIast: 'lekhanyāḥ' },
  { id: 'obj-utpithika', devanagari: 'उत्पीठिका', iast: 'utpīṭhikā', english: 'table', gender: 'feminine', pluralDev: 'उत्पीठिकाः', pluralIast: 'utpīṭhikāḥ', genitiveDev: 'उत्पीठिकायाः', genitiveIast: 'utpīṭhikāyāḥ' },
  { id: 'obj-kunchika', devanagari: 'कुञ्चिका', iast: 'kuñcikā', english: 'key', gender: 'feminine', pluralDev: 'कुञ्चिकाः', pluralIast: 'kuñcikāḥ', genitiveDev: 'कुञ्चिकायाः', genitiveIast: 'kuñcikāyāḥ' },
  { id: 'obj-petika', devanagari: 'पेटिका', iast: 'peṭikā', english: 'box', gender: 'feminine', pluralDev: 'पेटिकाः', pluralIast: 'peṭikāḥ', genitiveDev: 'पेटिकायाः', genitiveIast: 'peṭikāyāḥ' },
  { id: 'obj-naukah', devanagari: 'नौका', iast: 'naukā', english: 'boat', gender: 'feminine', pluralDev: 'नौकाः', pluralIast: 'naukāḥ', genitiveDev: 'नौकायाः', genitiveIast: 'naukāyāḥ' },
  { id: 'obj-mala', devanagari: 'माला', iast: 'mālā', english: 'garland', gender: 'feminine', pluralDev: 'मालाः', pluralIast: 'mālāḥ', genitiveDev: 'मालायाः', genitiveIast: 'mālāyāḥ' },

  // Neuter everyday objects (नपुंसकलिङ्गम्)
  { id: 'obj-pustakam', devanagari: 'पुस्तकम्', iast: 'pustakam', english: 'book', gender: 'neuter', pluralDev: 'पुस्तकानि', pluralIast: 'pustakāni', genitiveDev: 'पुस्तकस्य', genitiveIast: 'pustakasya' },
  { id: 'obj-phalam', devanagari: 'फलम्', iast: 'phalam', english: 'fruit', gender: 'neuter', pluralDev: 'फलानि', pluralIast: 'phalāni', genitiveDev: 'फलस्य', genitiveIast: 'phalasya' },
  { id: 'obj-pushpam', devanagari: 'पुष्पम्', iast: 'puṣpam', english: 'flower', gender: 'neuter', pluralDev: 'पुष्पाणि', pluralIast: 'puṣpāṇi', genitiveDev: 'पुष्पस्य', genitiveIast: 'puṣpasya' },
  { id: 'obj-griham', devanagari: 'गृहम्', iast: 'gṛham', english: 'house', gender: 'neuter', pluralDev: 'गृहाणि', pluralIast: 'gṛhāṇi', genitiveDev: 'गृहस्य', genitiveIast: 'gṛhasya' },
  { id: 'obj-vahanam', devanagari: 'वाहनम्', iast: 'vāhanam', english: 'car', gender: 'neuter', pluralDev: 'वाहनानि', pluralIast: 'vāhanāni', genitiveDev: 'वाहनस्य', genitiveIast: 'vāhanasya' },
  { id: 'obj-kandukam', devanagari: 'कन्दुकम्', iast: 'kandukam', english: 'ball', gender: 'neuter', pluralDev: 'कन्दुकानि', pluralIast: 'kandukāni', genitiveDev: 'कन्दुकस्य', genitiveIast: 'kandukasya' },
  { id: 'obj-kamalam', devanagari: 'कमलम्', iast: 'kamalam', english: 'lotus', gender: 'neuter', pluralDev: 'कमलानि', pluralIast: 'kamalāni', genitiveDev: 'कमलस्य', genitiveIast: 'kamalasya' },
  { id: 'obj-chhatram', devanagari: 'छत्रम्', iast: 'chatram', english: 'umbrella', gender: 'neuter', pluralDev: 'छत्राणि', pluralIast: 'chatrāṇi', genitiveDev: 'छत्रस्य', genitiveIast: 'chatrasya' },
  { id: 'obj-chakram', devanagari: 'चक्रम्', iast: 'cakram', english: 'wheel', gender: 'neuter', pluralDev: 'चक्राणि', pluralIast: 'cakrāṇi', genitiveDev: 'चक्रस्य', genitiveIast: 'cakrasya' },
  { id: 'obj-upanetram', devanagari: 'उपनेत्रम्', iast: 'upanetram', english: 'eyeglasses', gender: 'neuter', pluralDev: 'उपनेत्राणि', pluralIast: 'upanetrāṇi', genitiveDev: 'उपनेत्रस्य', genitiveIast: 'upanetrasya' },
  { id: 'obj-sanganakam', devanagari: 'सङ्गणकम्', iast: 'saṅgaṇakam', english: 'computer', gender: 'neuter', pluralDev: 'सङ्गणकानि', pluralIast: 'saṅgaṇakāni', genitiveDev: 'सङ्गणकस्य', genitiveIast: 'saṅgaṇakasya' },
  { id: 'obj-dvaram', devanagari: 'द्वारम्', iast: 'dvāram', english: 'door', gender: 'neuter', pluralDev: 'द्वाराणि', pluralIast: 'dvārāṇi', genitiveDev: 'द्वारस्य', genitiveIast: 'dvārasya' },
  { id: 'obj-patram', devanagari: 'पत्रम्', iast: 'patram', english: 'leaf', gender: 'neuter', pluralDev: 'पत्राणि', pluralIast: 'patrāṇi', genitiveDev: 'पत्रस्य', genitiveIast: 'patrasya' },
  { id: 'obj-patram-vessel', devanagari: 'पात्रम्', iast: 'pātram', english: 'bowl', gender: 'neuter', pluralDev: 'पात्राणि', pluralIast: 'pātrāṇi', genitiveDev: 'पात्रस्य', genitiveIast: 'pātrasya' },
  { id: 'obj-vastram', devanagari: 'वस्त्रम्', iast: 'vastram', english: 'cloth', gender: 'neuter', pluralDev: 'वस्त्राणि', pluralIast: 'vastrāṇi', genitiveDev: 'वस्त्रस्य', genitiveIast: 'vastrasya' },
  { id: 'obj-asanam', devanagari: 'आसनम्', iast: 'āsanam', english: 'chair', gender: 'neuter', pluralDev: 'आसनानि', pluralIast: 'āsanāni', genitiveDev: 'आसनस्य', genitiveIast: 'āsanasya' },
  { id: 'obj-mandiram', devanagari: 'मन्दिरम्', iast: 'mandiram', english: 'temple', gender: 'neuter', pluralDev: 'मन्दिराणि', pluralIast: 'mandirāṇi', genitiveDev: 'मन्दिरस्य', genitiveIast: 'mandirasya' },
  { id: 'obj-kankanam', devanagari: 'कङ्कणम्', iast: 'kaṅkaṇam', english: 'bangle', gender: 'neuter', pluralDev: 'कङ्कणानि', pluralIast: 'kaṅkaṇāni', genitiveDev: 'कङ्कणस्य', genitiveIast: 'kaṅkaṇasya' },
  { id: 'obj-chitram', devanagari: 'चित्रम्', iast: 'citram', english: 'painting', gender: 'neuter', pluralDev: 'चित्राणि', pluralIast: 'citrāṇi', genitiveDev: 'चित्रस्य', genitiveIast: 'citrasya' },
  { id: 'obj-vyajanam', devanagari: 'व्यजनम्', iast: 'vyajanam', english: 'fan', gender: 'neuter', pluralDev: 'व्यजनानि', pluralIast: 'vyajanāni', genitiveDev: 'व्यजनस्य', genitiveIast: 'vyajanasya' },
];

// =============================================================================
// SECTION 2.1: अहम्, भवान्, भवती (25 Verified Visual Questions)
// =============================================================================

interface RoleEntry {
  id: string;
  dev: string;
  iast: string;
  en: string;
  gender: 'male' | 'female';
}

const ROLE_ENTRIES_26: RoleEntry[] = [
  { id: 'male-balakah', dev: 'बालकः', iast: 'bālakaḥ', en: 'boy', gender: 'male' },
  { id: 'male-shikshakah', dev: 'शिक्षकः', iast: 'śikṣakaḥ', en: 'teacher', gender: 'male' },
  { id: 'male-vaidyah', dev: 'वैद्यः', iast: 'vaidyaḥ', en: 'doctor', gender: 'male' },
  { id: 'male-arakshakah', dev: 'आरक्षकः', iast: 'ārakṣakaḥ', en: 'police officer', gender: 'male' },
  { id: 'male-krishakah', dev: 'कृषकः', iast: 'kṛṣakaḥ', en: 'farmer', gender: 'male' },
  { id: 'male-gayakah', dev: 'गायकः', iast: 'gāyakaḥ', en: 'singer', gender: 'male' },
  { id: 'male-lekhakah', dev: 'लेखकः', iast: 'lekhakaḥ', en: 'writer', gender: 'male' },
  { id: 'male-chalakah', dev: 'चालकः', iast: 'cālakaḥ', en: 'driver', gender: 'male' },
  { id: 'male-chitrakarah', dev: 'चित्रकारः', iast: 'citrakāraḥ', en: 'painter', gender: 'male' },
  { id: 'male-pachakah', dev: 'पाचकः', iast: 'pācakaḥ', en: 'chef', gender: 'male' },
  { id: 'male-sainikah', dev: 'सैनिकः', iast: 'sainikaḥ', en: 'soldier', gender: 'male' },
  { id: 'male-kridakah', dev: 'क्रीडकः', iast: 'krīḍakaḥ', en: 'player', gender: 'male' },
  { id: 'male-vaijnanikah', dev: 'वैज्ञानिकः', iast: 'vaijñānikaḥ', en: 'scientist', gender: 'male' },
  { id: 'female-balika', dev: 'बालिका', iast: 'bālikā', en: 'girl', gender: 'female' },
  { id: 'female-shikshika', dev: 'शिक्षिका', iast: 'śikṣikā', en: 'teacher', gender: 'female' },
  { id: 'female-vaidya', dev: 'वैद्या', iast: 'vaidyā', en: 'doctor', gender: 'female' },
  { id: 'female-gayika', dev: 'गायिका', iast: 'gāyikā', en: 'singer', gender: 'female' },
  { id: 'female-nartaki', dev: 'नर्तकी', iast: 'nartakī', en: 'dancer', gender: 'female' },
  { id: 'female-chhatra', dev: 'छात्रा', iast: 'chātrā', en: 'student', gender: 'female' },
  { id: 'female-lekhika', dev: 'लेखिका', iast: 'lekhikā', en: 'writer', gender: 'female' },
  { id: 'female-pachika', dev: 'पाचिका', iast: 'pācikā', en: 'chef', gender: 'female' },
  { id: 'female-krishika', dev: 'कृषिका', iast: 'kṛṣikā', en: 'farmer', gender: 'female' },
  { id: 'female-arakshika', dev: 'आरक्षिका', iast: 'ārakṣikā', en: 'police officer', gender: 'female' },
  { id: 'female-adhyapika', dev: 'अध्यापिका', iast: 'adhyāpikā', en: 'professor', gender: 'female' },
  { id: 'female-vaijnanika', dev: 'वैज्ञानिका', iast: 'vaijñānikā', en: 'scientist', gender: 'female' },
];

function buildTopic26Questions(): AbhyasaQuestion[] {
  const males = ROLE_ENTRIES_26.filter((r) => r.gender === 'male');
  const females = ROLE_ENTRIES_26.filter((r) => r.gender === 'female');
  const questions: AbhyasaQuestion[] = [];

  for (let i = 0; i < 25; i++) {
    const qNum = i + 1;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const pattern = i % 3; // 0 = अहम् (self), 1 = भवान् (male you), 2 = भवती (female you)

    if (pattern === 0) {
      const role = ROLE_ENTRIES_26[i % ROLE_ENTRIES_26.length];
      const altM = males[(i + 2) % males.length];
      const altF = females[(i + 3) % females.length];
      const altSelf = ROLE_ENTRIES_26[(i + 7) % ROLE_ENTRIES_26.length];
      const correctSentence = `${ahamForm(role.dev)}।`;

      const rawOptions: AbhyasaOption[] = [
        {
          id: `t26-q${qNum}-a`,
          sentence: correctSentence,
          iast: `aham ${role.iast}.`,
          englishHint: `I am a ${role.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'self-role',
            subjectId: role.id,
            settingId: setting,
            alt: `Person pointing to self saying I am a ${role.en}`,
          },
        },
        {
          id: `t26-q${qNum}-b`,
          sentence: `भवान् ${altM.dev}।`,
          iast: `bhavān ${altM.iast}.`,
          englishHint: `You (respectful, male) are a ${altM.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'address-male',
            subjectId: altM.id,
            settingId: 'courtyard',
            alt: `Child respectfully addressing a male ${altM.en}`,
          },
        },
        {
          id: `t26-q${qNum}-c`,
          sentence: `भवती ${altF.dev}।`,
          iast: `bhavatī ${altF.iast}.`,
          englishHint: `You (respectful, female) are a ${altF.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'address-female',
            subjectId: altF.id,
            settingId: 'garden',
            alt: `Child respectfully addressing a female ${altF.en}`,
          },
        },
        {
          id: `t26-q${qNum}-d`,
          sentence: `${ahamForm(altSelf.dev)}।`,
          iast: `aham ${altSelf.iast}.`,
          englishHint: `I am a ${altSelf.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'self-role',
            subjectId: altSelf.id,
            settingId: 'park',
            alt: `Person pointing to self saying I am a ${altSelf.en}`,
          },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i);
      questions.push({
        id: `t26-q-${qNum}`,
        order: qNum,
        questionSentence: role.gender === 'male' ? 'भवान् कः?' : 'भवती का?',
        questionIast: role.gender === 'male' ? 'bhavān kaḥ?' : 'bhavatī kā?',
        instructionEn: 'Look at the golden arrows pointing inward to the speaker. Pick the matching "अहम् (I)" card.',
        audioText: role.gender === 'male' ? 'भवान् कः?' : 'भवती का?',
        questionMedia: {
          type: 'illustration',
          spatialMode: 'dialogue',
          dialoguePose: 'self-role',
          subjectId: role.id,
          settingId: setting,
          alt: `Speaker pointing to self as a ${role.en}`,
          animatedClip: i === 0,
        },
        options,
        correctIndex,
        grammarNote: `Use अहम् / अहं for "I" regardless of gender: "${correctSentence}" (I am a ${role.en}).`,
      });
    } else if (pattern === 1) {
      const m = males[Math.floor(i / 3) % males.length];
      const m2 = males[(Math.floor(i / 3) + 4) % males.length];
      const f1 = females[Math.floor(i / 3) % females.length];
      const correctSentence = `भवान् ${m.dev}।`;

      const rawOptions: AbhyasaOption[] = [
        {
          id: `t26-q${qNum}-a`,
          sentence: correctSentence,
          iast: `bhavān ${m.iast}.`,
          englishHint: `You (male) are a ${m.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'address-male',
            subjectId: m.id,
            settingId: setting,
            alt: `Speaker addressing a male ${m.en}`,
          },
        },
        {
          id: `t26-q${qNum}-b`,
          sentence: `भवती ${f1.dev}।`,
          iast: `bhavatī ${f1.iast}.`,
          englishHint: `You (female) are a ${f1.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'address-female',
            subjectId: f1.id,
            settingId: 'schoolyard',
            alt: `Speaker addressing a female ${f1.en}`,
          },
        },
        {
          id: `t26-q${qNum}-c`,
          sentence: `${ahamForm(m.dev)}।`,
          iast: `aham ${m.iast}.`,
          englishHint: `I am a ${m.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'self-role',
            subjectId: m.id,
            settingId: 'courtyard',
            alt: `Male ${m.en} pointing to himself`,
          },
        },
        {
          id: `t26-q${qNum}-d`,
          sentence: `भवान् ${m2.dev}।`,
          iast: `bhavān ${m2.iast}.`,
          englishHint: `You (male) are a ${m2.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'address-male',
            subjectId: m2.id,
            settingId: 'village',
            alt: `Speaker addressing a male ${m2.en}`,
          },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 1);
      questions.push({
        id: `t26-q-${qNum}`,
        order: qNum,
        questionSentence: 'भवान् कः?',
        questionIast: 'bhavān kaḥ?',
        instructionEn: 'The child is respectfully addressing a MAN/BOY in front of them. Pick the matching "भवान्" sentence.',
        audioText: 'भवान् कः?',
        questionMedia: {
          type: 'illustration',
          spatialMode: 'dialogue',
          dialoguePose: 'address-male',
          subjectId: m.id,
          settingId: setting,
          alt: `Child addressing a male ${m.en}`,
        },
        options,
        correctIndex,
        grammarNote: `Use भवान् (respectful "you") when speaking directly to a boy or man: "${correctSentence}"`,
      });
    } else {
      const f = females[Math.floor(i / 3) % females.length];
      const f2 = females[(Math.floor(i / 3) + 5) % females.length];
      const m1 = males[Math.floor(i / 3) % males.length];
      const correctSentence = `भवती ${f.dev}।`;

      const rawOptions: AbhyasaOption[] = [
        {
          id: `t26-q${qNum}-a`,
          sentence: correctSentence,
          iast: `bhavatī ${f.iast}.`,
          englishHint: `You (female) are a ${f.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'address-female',
            subjectId: f.id,
            settingId: setting,
            alt: `Speaker addressing a female ${f.en}`,
          },
        },
        {
          id: `t26-q${qNum}-b`,
          sentence: `भवान् ${m1.dev}।`,
          iast: `bhavān ${m1.iast}.`,
          englishHint: `You (male) are a ${m1.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'address-male',
            subjectId: m1.id,
            settingId: 'park',
            alt: `Speaker addressing a male ${m1.en}`,
          },
        },
        {
          id: `t26-q${qNum}-c`,
          sentence: `${ahamForm(f.dev)}।`,
          iast: `aham ${f.iast}.`,
          englishHint: `I am a ${f.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'self-role',
            subjectId: f.id,
            settingId: 'garden',
            alt: `Female ${f.en} pointing to herself`,
          },
        },
        {
          id: `t26-q${qNum}-d`,
          sentence: `भवती ${f2.dev}।`,
          iast: `bhavatī ${f2.iast}.`,
          englishHint: `You (female) are a ${f2.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            dialoguePose: 'address-female',
            subjectId: f2.id,
            settingId: 'classroom',
            alt: `Speaker addressing a female ${f2.en}`,
          },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 2);
      questions.push({
        id: `t26-q-${qNum}`,
        order: qNum,
        questionSentence: 'भवती का?',
        questionIast: 'bhavatī kā?',
        instructionEn: 'The child is respectfully addressing a WOMAN/GIRL in front of them. Pick the matching "भवती" sentence.',
        audioText: 'भवती का?',
        questionMedia: {
          type: 'illustration',
          spatialMode: 'dialogue',
          dialoguePose: 'address-female',
          subjectId: f.id,
          settingId: setting,
          alt: `Child addressing a female ${f.en}`,
        },
        options,
        correctIndex,
        grammarNote: `Use भवती (respectful "you") when speaking directly to a girl or woman: "${correctSentence}"`,
      });
    }
  }

  return questions;
}

// =============================================================================
// SECTION 2.7: आम्, न, वा (25 Verified Visual Confirmation / Negation / Question)
// =============================================================================

interface ConfirmSeed {
  pronoun: 'सः' | 'सा' | 'तत्';
  pronounIast: 'saḥ' | 'sā' | 'tat';
  subjectId: string;
  dev: string;
  iast: string;
  en: string;
  wrongId: string;
  wrongDev: string;
  wrongIast: string;
  wrongEn: string;
}

const CONFIRM_SEEDS_27: ConfirmSeed[] = [
  { pronoun: 'सः', pronounIast: 'saḥ', subjectId: 'male-vaidyah', dev: 'वैद्यः', iast: 'vaidyaḥ', en: 'doctor', wrongId: 'male-shikshakah', wrongDev: 'शिक्षकः', wrongIast: 'śikṣakaḥ', wrongEn: 'teacher' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-pustakam', dev: 'पुस्तकम्', iast: 'pustakam', en: 'book', wrongId: 'obj-phalam', wrongDev: 'फलम्', wrongIast: 'phalam', wrongEn: 'fruit' },
  { pronoun: 'सा', pronounIast: 'sā', subjectId: 'female-shikshika', dev: 'शिक्षिका', iast: 'śikṣikā', en: 'teacher', wrongId: 'female-gayika', wrongDev: 'गायिका', wrongIast: 'gāyikā', wrongEn: 'singer' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-kamalam', dev: 'कमलम्', iast: 'kamalam', en: 'lotus', wrongId: 'obj-patram', wrongDev: 'पत्रम्', wrongIast: 'patram', wrongEn: 'leaf' },
  { pronoun: 'सः', pronounIast: 'saḥ', subjectId: 'male-krishakah', dev: 'कृषकः', iast: 'kṛṣakaḥ', en: 'farmer', wrongId: 'male-arakshakah', wrongDev: 'आरक्षकः', wrongIast: 'ārakṣakaḥ', wrongEn: 'police officer' },
  { pronoun: 'सा', pronounIast: 'sā', subjectId: 'female-nartaki', dev: 'नर्तकी', iast: 'nartakī', en: 'dancer', wrongId: 'female-vaidya', wrongDev: 'वैद्या', wrongIast: 'vaidyā', wrongEn: 'doctor' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-vahanam', dev: 'वाहनम्', iast: 'vāhanam', en: 'car', wrongId: 'obj-vimanam', wrongDev: 'विमानम्', wrongIast: 'vimānam', wrongEn: 'airplane' },
  { pronoun: 'सः', pronounIast: 'saḥ', subjectId: 'male-pachakah', dev: 'पाचकः', iast: 'pācakaḥ', en: 'chef', wrongId: 'male-chitrakarah', wrongDev: 'चित्रकारः', wrongIast: 'citrakāraḥ', wrongEn: 'painter' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-chhatram', dev: 'छत्रम्', iast: 'chatram', en: 'umbrella', wrongId: 'obj-kandukam', wrongDev: 'कन्दुकम्', wrongIast: 'kandukam', wrongEn: 'ball' },
  { pronoun: 'सा', pronounIast: 'sā', subjectId: 'female-balika', dev: 'बालिका', iast: 'bālikā', en: 'girl', wrongId: 'female-rajni', wrongDev: 'राज्ञी', wrongIast: 'rājñī', wrongEn: 'queen' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-griham', dev: 'गृहम्', iast: 'gṛham', en: 'house', wrongId: 'obj-mandiram', wrongDev: 'मन्दिरम्', wrongIast: 'mandiram', wrongEn: 'temple' },
  { pronoun: 'सः', pronounIast: 'saḥ', subjectId: 'male-gayakah', dev: 'गायकः', iast: 'gāyakaḥ', en: 'singer', wrongId: 'male-sainikah', wrongDev: 'सैनिकः', wrongIast: 'sainikaḥ', wrongEn: 'soldier' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-phalam', dev: 'फलम्', iast: 'phalam', en: 'fruit', wrongId: 'obj-pushpam', wrongDev: 'पुष्पम्', wrongIast: 'puṣpam', wrongEn: 'flower' },
  { pronoun: 'सा', pronounIast: 'sā', subjectId: 'female-pachika', dev: 'पाचिका', iast: 'pācikā', en: 'chef', wrongId: 'female-lekhika', wrongDev: 'लेखिका', wrongIast: 'lekhikā', wrongEn: 'writer' },
  { pronoun: 'सः', pronounIast: 'saḥ', subjectId: 'male-chalakah', dev: 'चालकः', iast: 'cālakaḥ', en: 'driver', wrongId: 'male-kumbhakarah', wrongDev: 'कुम्भकारः', wrongIast: 'kumbhakāraḥ', wrongEn: 'potter' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-sanganakam', dev: 'सङ्गणकम्', iast: 'saṅgaṇakam', en: 'computer', wrongId: 'obj-chitram', wrongDev: 'चित्रम्', wrongIast: 'citram', wrongEn: 'painting' },
  { pronoun: 'सा', pronounIast: 'sā', subjectId: 'female-chhatra', dev: 'छात्रा', iast: 'chātrā', en: 'student', wrongId: 'female-arakshika', wrongDev: 'आरक्षिका', wrongIast: 'ārakṣikā', wrongEn: 'police officer' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-upanetram', dev: 'उपनेत्रम्', iast: 'upanetram', en: 'eyeglasses', wrongId: 'obj-chakram', wrongDev: 'चक्रम्', wrongIast: 'cakram', wrongEn: 'wheel' },
  { pronoun: 'सः', pronounIast: 'saḥ', subjectId: 'male-balakah', dev: 'बालकः', iast: 'bālakaḥ', en: 'boy', wrongId: 'male-raja', wrongDev: 'राजा', wrongIast: 'rājā', wrongEn: 'king' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-kandukam', dev: 'कन्दुकम्', iast: 'kandukam', en: 'ball', wrongId: 'obj-vastram', wrongDev: 'वस्त्रम्', wrongIast: 'vastram', wrongEn: 'cloth' },
  { pronoun: 'सा', pronounIast: 'sā', subjectId: 'female-vaidya', dev: 'वैद्या', iast: 'vaidyā', en: 'doctor', wrongId: 'female-krishika', wrongDev: 'कृषिका', wrongIast: 'kṛṣikā', wrongEn: 'farmer' },
  { pronoun: 'सः', pronounIast: 'saḥ', subjectId: 'male-vaijnanikah', dev: 'वैज्ञानिकः', iast: 'vaijñānikaḥ', en: 'scientist', wrongId: 'male-kridakah', wrongDev: 'क्रीडकः', wrongIast: 'krīḍakaḥ', wrongEn: 'player' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-mandiram', dev: 'मन्दिरम्', iast: 'mandiram', en: 'temple', wrongId: 'obj-udyanam', wrongDev: 'उद्यानम्', wrongIast: 'udyānam', wrongEn: 'garden' },
  { pronoun: 'सा', pronounIast: 'sā', subjectId: 'female-gayika', dev: 'गायिका', iast: 'gāyikā', en: 'singer', wrongId: 'female-chitrakartri', wrongDev: 'चित्रकर्त्री', wrongIast: 'citrakartrī', wrongEn: 'artist' },
  { pronoun: 'तत्', pronounIast: 'tat', subjectId: 'obj-pushpam', dev: 'पुष्पम्', iast: 'puṣpam', en: 'flower', wrongId: 'obj-bhojanam', wrongDev: 'भोजनम्', wrongIast: 'bhojanam', wrongEn: 'meal' },
];

function buildTopic27Questions(): AbhyasaQuestion[] {
  return CONFIRM_SEEDS_27.map((item, i) => {
    const qNum = i + 1;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const modeIndex = i % 3; // 0 = आम् (yes), 1 = न (no), 2 = वा? (question)
    const vaaWord = finalMSandhi(item.dev, 'वा?');
    const wrongVaaWord = finalMSandhi(item.wrongDev, 'वा?');

    if (modeIndex === 0) {
      // Confirm YES (आम्)
      const qSentence = `${item.pronoun} ${vaaWord}`;
      const correctSentence = `आम्, ${item.pronoun} ${item.dev}।`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t27-q${qNum}-a`,
          sentence: correctSentence,
          iast: `ām, ${item.pronounIast} ${item.iast}.`,
          englishHint: `Yes, that is a ${item.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'confirm-yes',
            subjectId: item.subjectId,
            settingId: setting,
            alt: `Green check confirming ${item.en}`,
          },
        },
        {
          id: `t27-q${qNum}-b`,
          sentence: `न, ${item.pronoun} ${item.wrongDev}।`,
          iast: `na, ${item.pronounIast} ${item.wrongIast}.`,
          englishHint: `No, that is a ${item.wrongEn}.`,
          media: {
            type: 'illustration',
            spatialMode: 'confirm-no',
            claimedSubjectId: item.subjectId,
            subjectId: item.wrongId,
            settingId: 'courtyard',
            alt: `Red cross rejecting ${item.en} in favor of ${item.wrongEn}`,
          },
        },
        {
          id: `t27-q${qNum}-c`,
          sentence: `${item.pronoun} ${wrongVaaWord}`,
          iast: `${item.pronounIast} ${item.wrongIast} vā?`,
          englishHint: `Is that a ${item.wrongEn}?`,
          media: {
            type: 'illustration',
            spatialMode: 'confirm-ask',
            subjectId: item.wrongId,
            settingId: 'garden',
            alt: `Question badge asking if it is a ${item.wrongEn}`,
          },
        },
        {
          id: `t27-q${qNum}-d`,
          sentence: `आम्, ${item.pronoun} ${item.wrongDev}।`,
          iast: `ām, ${item.pronounIast} ${item.wrongIast}.`,
          englishHint: `Yes, that is a ${item.wrongEn}.`,
          media: {
            type: 'illustration',
            spatialMode: 'confirm-yes',
            subjectId: item.wrongId,
            settingId: 'park',
            alt: `Green check confirming ${item.wrongEn}`,
          },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i);
      return {
        id: `t27-q-${qNum}`,
        order: qNum,
        questionSentence: qSentence,
        questionIast: `${item.pronounIast} ${item.iast} vā?`,
        instructionEn: 'The picture matches with a green checkmark! Pick the matching "आम् (Yes)" sentence.',
        audioText: qSentence,
        questionMedia: {
          type: 'illustration',
          spatialMode: 'confirm-yes',
          subjectId: item.subjectId,
          settingId: setting,
          alt: `Scene showing ${item.en} with a green checkmark`,
          animatedClip: i === 0,
        },
        options,
        correctIndex,
        grammarNote: `Use आम् (Yes) when the question matches what you see: "${correctSentence}"`,
      };
    }

    if (modeIndex === 1) {
      // Negate & Correct (न)
      const qSentence = `${item.pronoun} ${wrongVaaWord}`;
      const correctSentence = `न, ${item.pronoun} ${item.dev}।`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t27-q${qNum}-a`,
          sentence: correctSentence,
          iast: `na, ${item.pronounIast} ${item.iast}.`,
          englishHint: `No, that is a ${item.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'confirm-no',
            claimedSubjectId: item.wrongId,
            subjectId: item.subjectId,
            settingId: setting,
            alt: `Red cross over ${item.wrongEn}, showing actual ${item.en}`,
          },
        },
        {
          id: `t27-q${qNum}-b`,
          sentence: `आम्, ${item.pronoun} ${item.wrongDev}।`,
          iast: `ām, ${item.pronounIast} ${item.wrongIast}.`,
          englishHint: `Yes, that is a ${item.wrongEn}.`,
          media: {
            type: 'illustration',
            spatialMode: 'confirm-yes',
            subjectId: item.wrongId,
            settingId: 'courtyard',
            alt: `Green check over ${item.wrongEn}`,
          },
        },
        {
          id: `t27-q${qNum}-c`,
          sentence: `आम्, ${item.pronoun} ${item.dev}।`,
          iast: `ām, ${item.pronounIast} ${item.iast}.`,
          englishHint: `Yes, that is a ${item.en}.`,
          media: {
            type: 'illustration',
            spatialMode: 'confirm-yes',
            subjectId: item.subjectId,
            settingId: 'garden',
            alt: `Green check over ${item.en}`,
          },
        },
        {
          id: `t27-q${qNum}-d`,
          sentence: `${item.pronoun} ${vaaWord}`,
          iast: `${item.pronounIast} ${item.iast} vā?`,
          englishHint: `Is that a ${item.en}?`,
          media: {
            type: 'illustration',
            spatialMode: 'confirm-ask',
            subjectId: item.subjectId,
            settingId: 'schoolyard',
            alt: `Question badge asking if it is a ${item.en}`,
          },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 1);
      return {
        id: `t27-q-${qNum}`,
        order: qNum,
        questionSentence: qSentence,
        questionIast: `${item.pronounIast} ${item.wrongIast} vā?`,
        instructionEn: `Look at the red cross — it is NOT a ${item.wrongEn}! Pick the matching "न (No)" correction.`,
        audioText: qSentence,
        questionMedia: {
          type: 'illustration',
          spatialMode: 'confirm-no',
          claimedSubjectId: item.wrongId,
          subjectId: item.subjectId,
          settingId: setting,
          alt: `Comparison rejecting ${item.wrongEn} and pointing to actual ${item.en}`,
        },
        options,
        correctIndex,
        grammarNote: `Use न (No) to gently correct a mismatch: "${correctSentence}"`,
      };
    }

    // Ask Yes/No Question with वा?
    const correctSentence = `${item.pronoun} ${vaaWord}`;
    const rawOptions: AbhyasaOption[] = [
      {
        id: `t27-q${qNum}-a`,
        sentence: correctSentence,
        iast: `${item.pronounIast} ${item.iast} vā?`,
        englishHint: `Is that a ${item.en}?`,
        media: {
          type: 'illustration',
          spatialMode: 'confirm-ask',
          subjectId: item.subjectId,
          settingId: setting,
          alt: `Question bubble asking if it is a ${item.en}`,
        },
      },
      {
        id: `t27-q${qNum}-b`,
        sentence: `${item.pronoun} ${wrongVaaWord}`,
        iast: `${item.pronounIast} ${item.wrongIast} vā?`,
        englishHint: `Is that a ${item.wrongEn}?`,
        media: {
          type: 'illustration',
          spatialMode: 'confirm-ask',
          subjectId: item.wrongId,
          settingId: 'park',
          alt: `Question bubble asking if it is a ${item.wrongEn}`,
        },
      },
      {
        id: `t27-q${qNum}-c`,
        sentence: `आम्, ${item.pronoun} ${item.dev}।`,
        iast: `ām, ${item.pronounIast} ${item.iast}.`,
        englishHint: `Yes, that is a ${item.en}.`,
        media: {
          type: 'illustration',
          spatialMode: 'confirm-yes',
          subjectId: item.subjectId,
          settingId: 'courtyard',
          alt: `Green check confirming ${item.en}`,
        },
      },
      {
        id: `t27-q${qNum}-d`,
        sentence: `न, ${item.pronoun} ${item.wrongDev}।`,
        iast: `na, ${item.pronounIast} ${item.wrongIast}.`,
        englishHint: `No, that is a ${item.wrongEn}.`,
        media: {
          type: 'illustration',
          spatialMode: 'confirm-no',
          claimedSubjectId: item.subjectId,
          subjectId: item.wrongId,
          settingId: 'garden',
          alt: `Red cross showing ${item.wrongEn} instead`,
        },
      },
    ];
    const { options, correctIndex } = rotateOptions(rawOptions, i + 2);
    return {
      id: `t27-q-${qNum}`,
      order: qNum,
      questionSentence: 'चित्रं दृष्ट्वा प्रश्नं चिनुत।',
      questionIast: 'citraṁ dṛṣṭvā praśnaṁ cinuta.',
      instructionEn: 'Look at the golden question mark! Pick the matching yes/no question ending in "वा?".',
      audioText: 'चित्रं दृष्ट्वा प्रश्नं चिनुत।',
      questionMedia: {
        type: 'illustration',
        spatialMode: 'confirm-ask',
        subjectId: item.subjectId,
        settingId: setting,
        alt: `Child asking whether the subject is a ${item.en}`,
      },
      options,
      correctIndex,
      grammarNote: `Add वा? at the end of a Sanskrit sentence to turn it into a Yes/No question: "${correctSentence}"`,
    };
  });
}

// =============================================================================
// SECTION 3.1: वस्तूनां नामानि (25 Everyday Objects — Masculine, Feminine, Neuter)
// =============================================================================

function pronounForGender(gender: 'masculine' | 'feminine' | 'neuter', nearby: boolean): [string, string] {
  if (gender === 'masculine') return nearby ? ['एषः', 'eṣaḥ'] : ['सः', 'saḥ'];
  if (gender === 'feminine') return nearby ? ['एषा', 'eṣā'] : ['सा', 'sā'];
  return nearby ? ['एतत्', 'etat'] : ['तत्', 'tat'];
}

function buildTopic31Questions(): AbhyasaQuestion[] {
  const pool = EVERYDAY_OBJECTS.slice(0, 25);
  return pool.map((obj, i) => {
    const qNum = i + 1;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const nearby = i % 2 === 0;
    const [pron, pronIast] = pronounForGender(obj.gender, nearby);
    const questionWord =
      obj.gender === 'masculine'
        ? nearby
          ? 'एषः कः?'
          : 'सः कः?'
        : obj.gender === 'feminine'
          ? nearby
            ? 'एषा का?'
            : 'सा का?'
          : nearby
            ? 'एतत् किम्?'
            : 'तत् किम्?';

    const d1 = pool[(i + 3) % pool.length];
    const d2 = pool[(i + 9) % pool.length];
    const d3 = pool[(i + 16) % pool.length];
    const [p1, pi1] = pronounForGender(d1.gender, nearby);
    const [p2, pi2] = pronounForGender(d2.gender, nearby);
    const [p3, pi3] = pronounForGender(d3.gender, nearby);

    const rawOptions: AbhyasaOption[] = [
      {
        id: `t31-q${qNum}-a`,
        sentence: `${pron} ${obj.devanagari}।`,
        iast: `${pronIast} ${obj.iast}.`,
        englishHint: `${nearby ? 'This' : 'That'} is a ${obj.english}.`,
        media: {
          type: 'illustration',
          spatialMode: 'portrait',
          subjectId: obj.id,
          alt: `Picture of ${obj.english}`,
        },
      },
      {
        id: `t31-q${qNum}-b`,
        sentence: `${p1} ${d1.devanagari}।`,
        iast: `${pi1} ${d1.iast}.`,
        englishHint: `${nearby ? 'This' : 'That'} is a ${d1.english}.`,
        media: {
          type: 'illustration',
          spatialMode: 'portrait',
          subjectId: d1.id,
          alt: `Picture of ${d1.english}`,
        },
      },
      {
        id: `t31-q${qNum}-c`,
        sentence: `${p2} ${d2.devanagari}।`,
        iast: `${pi2} ${d2.iast}.`,
        englishHint: `${nearby ? 'This' : 'That'} is a ${d2.english}.`,
        media: {
          type: 'illustration',
          spatialMode: 'portrait',
          subjectId: d2.id,
          alt: `Picture of ${d2.english}`,
        },
      },
      {
        id: `t31-q${qNum}-d`,
        sentence: `${p3} ${d3.devanagari}।`,
        iast: `${pi3} ${d3.iast}.`,
        englishHint: `${nearby ? 'This' : 'That'} is a ${d3.english}.`,
        media: {
          type: 'illustration',
          spatialMode: 'portrait',
          subjectId: d3.id,
          alt: `Picture of ${d3.english}`,
        },
      },
    ];

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    return {
      id: `t31-q-${qNum}`,
      order: qNum,
      questionSentence: questionWord,
      instructionEn: `Identify this everyday object and pick its matching Sanskrit name card.`,
      audioText: questionWord,
      questionMedia: {
        type: 'illustration',
        spatialMode: nearby ? 'nearby' : 'distant',
        subjectId: obj.id,
        settingId: setting,
        alt: `Scene pointing to a ${obj.english}`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `${obj.devanagari} (${obj.english}) — "${pron} ${obj.devanagari}।"`,
    };
  });
}

// =============================================================================
// SECTION 3.2: अस्ति, नास्ति (25 Presence & Absence Visual Scenes)
// =============================================================================

interface PresenceSeed {
  containerId: AbhyasaContainerId;
  locativeDev: string;
  locativeIast: string;
  locativeEn: string;
  subjectId: string;
  subjectDev: string;
  subjectIast: string;
  subjectEn: string;
  altSubjectId: string;
  altSubjectDev: string;
  altSubjectIast: string;
  altSubjectEn: string;
  present: boolean;
}

const PRESENCE_SEEDS_32: PresenceSeed[] = [
  { containerId: 'table', locativeDev: 'उत्पीठिकायां', locativeIast: 'utpīṭhikāyāṁ', locativeEn: 'on the table', subjectId: 'obj-pustakam', subjectDev: 'पुस्तकम्', subjectIast: 'pustakam', subjectEn: 'book', altSubjectId: 'obj-phalam', altSubjectDev: 'फलम्', altSubjectIast: 'phalam', altSubjectEn: 'fruit', present: true },
  { containerId: 'table', locativeDev: 'उत्पीठिकायां', locativeIast: 'utpīṭhikāyāṁ', locativeEn: 'on the table', subjectId: 'obj-dipah', subjectDev: 'दीपः', subjectIast: 'dīpaḥ', subjectEn: 'lamp', altSubjectId: 'obj-ghati', altSubjectDev: 'घटी', altSubjectIast: 'ghaṭī', altSubjectEn: 'clock', present: false },
  { containerId: 'bowl', locativeDev: 'पात्रे', locativeIast: 'pātre', locativeEn: 'in the bowl', subjectId: 'obj-jalam', subjectDev: 'जलम्', subjectIast: 'jalam', subjectEn: 'water', altSubjectId: 'obj-phalam', altSubjectDev: 'फलम्', altSubjectIast: 'phalam', altSubjectEn: 'fruit', present: true },
  { containerId: 'bowl', locativeDev: 'पात्रे', locativeIast: 'pātre', locativeEn: 'in the bowl', subjectId: 'obj-bhojanam', subjectDev: 'भोजनम्', subjectIast: 'bhojanam', subjectEn: 'meal', altSubjectId: 'obj-jalam', altSubjectDev: 'जलम्', altSubjectIast: 'jalam', altSubjectEn: 'water', present: false },
  { containerId: 'basket', locativeDev: 'करण्डे', locativeIast: 'karaṇḍe', locativeEn: 'in the basket', subjectId: 'obj-phalam', subjectDev: 'फलम्', subjectIast: 'phalam', subjectEn: 'fruit', altSubjectId: 'obj-pushpam', altSubjectDev: 'पुष्पम्', altSubjectIast: 'puṣpam', altSubjectEn: 'flower', present: true },
  { containerId: 'basket', locativeDev: 'करण्डे', locativeIast: 'karaṇḍe', locativeEn: 'in the basket', subjectId: 'obj-pushpam', subjectDev: 'पुष्पम्', subjectIast: 'puṣpam', subjectEn: 'flower', altSubjectId: 'obj-kandukam', altSubjectDev: 'कन्दुकम्', altSubjectIast: 'kandukam', altSubjectEn: 'ball', present: false },
  { containerId: 'pond', locativeDev: 'सरोवरे', locativeIast: 'sarovare', locativeEn: 'in the pond', subjectId: 'obj-kamalam', subjectDev: 'कमलम्', subjectIast: 'kamalam', subjectEn: 'lotus', altSubjectId: 'obj-naukah', altSubjectDev: 'नौका', altSubjectIast: 'naukā', altSubjectEn: 'boat', present: true },
  { containerId: 'pond', locativeDev: 'सरोवरे', locativeIast: 'sarovare', locativeEn: 'in the pond', subjectId: 'obj-naukah', subjectDev: 'नौका', subjectIast: 'naukā', subjectEn: 'boat', altSubjectId: 'obj-kamalam', altSubjectDev: 'कमलम्', altSubjectIast: 'kamalam', altSubjectEn: 'lotus', present: false },
  { containerId: 'bag', locativeDev: 'स्यूते', locativeIast: 'syūte', locativeEn: 'in the bag', subjectId: 'obj-lekhani', subjectDev: 'लेखनी', subjectIast: 'lekhanī', subjectEn: 'pen', altSubjectId: 'obj-pustakam', altSubjectDev: 'पुस्तकम्', altSubjectIast: 'pustakam', altSubjectEn: 'book', present: true },
  { containerId: 'bag', locativeDev: 'स्यूते', locativeIast: 'syūte', locativeEn: 'in the bag', subjectId: 'obj-upanetram', subjectDev: 'उपनेत्रम्', subjectIast: 'upanetram', subjectEn: 'eyeglasses', altSubjectId: 'obj-kunchika', altSubjectDev: 'कुञ्चिका', altSubjectIast: 'kuñcikā', altSubjectEn: 'key', present: false },
  { containerId: 'room', locativeDev: 'प्रकोष्ठे', locativeIast: 'prakoṣṭhe', locativeEn: 'in the room', subjectId: 'male-shikshakah', subjectDev: 'शिक्षकः', subjectIast: 'śikṣakaḥ', subjectEn: 'teacher', altSubjectId: 'male-balakah', altSubjectDev: 'बालकः', altSubjectIast: 'bālakaḥ', altSubjectEn: 'boy', present: true },
  { containerId: 'room', locativeDev: 'प्रकोष्ठे', locativeIast: 'prakoṣṭhe', locativeEn: 'in the room', subjectId: 'obj-sanganakam', subjectDev: 'सङ्गणकम्', subjectIast: 'saṅgaṇakam', subjectEn: 'computer', altSubjectId: 'obj-vyajanam', altSubjectDev: 'व्यजनम्', altSubjectIast: 'vyajanam', altSubjectEn: 'fan', present: false },
  { containerId: 'tree', locativeDev: 'वृक्षे', locativeIast: 'vṛkṣe', locativeEn: 'on the tree', subjectId: 'obj-patram', subjectDev: 'पत्रम्', subjectIast: 'patram', subjectEn: 'leaf', altSubjectId: 'obj-phalam', altSubjectDev: 'फलम्', altSubjectIast: 'phalam', altSubjectEn: 'fruit', present: true },
  { containerId: 'tree', locativeDev: 'वृक्षे', locativeIast: 'vṛkṣe', locativeEn: 'on the tree', subjectId: 'obj-phalam', subjectDev: 'फलम्', subjectIast: 'phalam', subjectEn: 'fruit', altSubjectId: 'obj-pushpam', altSubjectDev: 'पुष्पम्', altSubjectIast: 'puṣpam', altSubjectEn: 'flower', present: false },
  { containerId: 'hand', locativeDev: 'हस्ते', locativeIast: 'haste', locativeEn: 'in the hand', subjectId: 'obj-kunchika', subjectDev: 'कुञ्चिका', subjectIast: 'kuñcikā', subjectEn: 'key', altSubjectId: 'obj-kankanam', altSubjectDev: 'कङ्कणम्', altSubjectIast: 'kaṅkaṇam', altSubjectEn: 'bangle', present: true },
  { containerId: 'hand', locativeDev: 'हस्ते', locativeIast: 'haste', locativeEn: 'in the hand', subjectId: 'obj-chamasah', subjectDev: 'चमसः', subjectIast: 'camasaḥ', subjectEn: 'spoon', altSubjectId: 'obj-lekhani', altSubjectDev: 'लेखनी', altSubjectIast: 'lekhanī', altSubjectEn: 'pen', present: false },
  { containerId: 'table', locativeDev: 'उत्पीठिकायां', locativeIast: 'utpīṭhikāyāṁ', locativeEn: 'on the table', subjectId: 'obj-ghati', subjectDev: 'घटी', subjectIast: 'ghaṭī', subjectEn: 'clock', altSubjectId: 'obj-darpana', altSubjectDev: 'दर्पणः', altSubjectIast: 'darpaṇaḥ', altSubjectEn: 'mirror', present: true },
  { containerId: 'table', locativeDev: 'उत्पीठिकायां', locativeIast: 'utpīṭhikāyāṁ', locativeEn: 'on the table', subjectId: 'obj-chhatram', subjectDev: 'छत्रम्', subjectIast: 'chatram', subjectEn: 'umbrella', altSubjectId: 'obj-pustakam', altSubjectDev: 'पुस्तकम्', altSubjectIast: 'pustakam', altSubjectEn: 'book', present: false },
  { containerId: 'room', locativeDev: 'प्रकोष्ठे', locativeIast: 'prakoṣṭhe', locativeEn: 'in the room', subjectId: 'obj-asanam', subjectDev: 'आसनम्', subjectIast: 'āsanam', subjectEn: 'chair', altSubjectId: 'obj-chitram', altSubjectDev: 'चित्रम्', altSubjectIast: 'citram', altSubjectEn: 'painting', present: true },
  { containerId: 'room', locativeDev: 'प्रकोष्ठे', locativeIast: 'prakoṣṭhe', locativeEn: 'in the room', subjectId: 'female-balika', subjectDev: 'बालिका', subjectIast: 'bālikā', subjectEn: 'girl', altSubjectId: 'female-shikshika', altSubjectDev: 'शिक्षिका', altSubjectIast: 'śikṣikā', altSubjectEn: 'teacher', present: false },
  { containerId: 'bag', locativeDev: 'स्यूते', locativeIast: 'syūte', locativeEn: 'in the bag', subjectId: 'obj-kandukam', subjectDev: 'कन्दुकम्', subjectIast: 'kandukam', subjectEn: 'ball', altSubjectId: 'obj-vastram', altSubjectDev: 'वस्त्रम्', altSubjectIast: 'vastram', altSubjectEn: 'cloth', present: true },
  { containerId: 'bag', locativeDev: 'स्यूते', locativeIast: 'syūte', locativeEn: 'in the bag', subjectId: 'obj-darpana', subjectDev: 'दर्पणः', subjectIast: 'darpaṇaḥ', subjectEn: 'mirror', altSubjectId: 'obj-lekhani', altSubjectDev: 'लेखनी', altSubjectIast: 'lekhanī', altSubjectEn: 'pen', present: false },
  { containerId: 'basket', locativeDev: 'करण्डे', locativeIast: 'karaṇḍe', locativeEn: 'in the basket', subjectId: 'obj-mala', subjectDev: 'माला', subjectIast: 'mālā', subjectEn: 'garland', altSubjectId: 'obj-patram', altSubjectDev: 'पत्रम्', altSubjectIast: 'patram', altSubjectEn: 'leaf', present: true },
  { containerId: 'bowl', locativeDev: 'पात्रे', locativeIast: 'pātre', locativeEn: 'in the bowl', subjectId: 'obj-chamasah', subjectDev: 'चमसः', subjectIast: 'camasaḥ', subjectEn: 'spoon', altSubjectId: 'obj-jalam', altSubjectDev: 'जलम्', altSubjectIast: 'jalam', altSubjectEn: 'water', present: false },
  { containerId: 'hand', locativeDev: 'हस्ते', locativeIast: 'haste', locativeEn: 'in the hand', subjectId: 'obj-dipah', subjectDev: 'दीपः', subjectIast: 'dīpaḥ', subjectEn: 'lamp', altSubjectId: 'obj-pushpam', altSubjectDev: 'पुष्पम्', altSubjectIast: 'puṣpam', altSubjectEn: 'flower', present: true },
];

function buildTopic32Questions(): AbhyasaQuestion[] {
  return PRESENCE_SEEDS_32.map((item, i) => {
    const qNum = i + 1;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const presentSent = `${item.locativeDev} ${finalMSandhi(item.subjectDev, 'अस्ति।')}`;
    const absentSent = `${item.locativeDev} ${finalMSandhi(item.subjectDev, 'नास्ति।')}`;
    const altPresentSent = `${item.locativeDev} ${finalMSandhi(item.altSubjectDev, 'अस्ति।')}`;
    const altAbsentSent = `${item.locativeDev} ${finalMSandhi(item.altSubjectDev, 'नास्ति।')}`;

    const correctSent = item.present ? presentSent : absentSent;
    const oppositeSent = item.present ? absentSent : presentSent;

    const rawOptions: AbhyasaOption[] = [
      {
        id: `t32-q${qNum}-a`,
        sentence: correctSent,
        iast: `${item.locativeIast} ${item.subjectIast} ${item.present ? 'asti' : 'nāsti'}.`,
        englishHint: item.present
          ? `There is a ${item.subjectEn} ${item.locativeEn}.`
          : `There is no ${item.subjectEn} ${item.locativeEn}.`,
        media: {
          type: 'illustration',
          spatialMode: item.present ? 'presence-yes' : 'presence-no',
          containerId: item.containerId,
          subjectId: item.subjectId,
          settingId: setting,
          alt: `${item.subjectEn} ${item.present ? 'present' : 'absent'} ${item.locativeEn}`,
        },
      },
      {
        id: `t32-q${qNum}-b`,
        sentence: oppositeSent,
        iast: `${item.locativeIast} ${item.subjectIast} ${item.present ? 'nāsti' : 'asti'}.`,
        englishHint: item.present
          ? `There is no ${item.subjectEn} ${item.locativeEn}.`
          : `There is a ${item.subjectEn} ${item.locativeEn}.`,
        media: {
          type: 'illustration',
          spatialMode: item.present ? 'presence-no' : 'presence-yes',
          containerId: item.containerId,
          subjectId: item.subjectId,
          settingId: 'courtyard',
          alt: `${item.subjectEn} ${item.present ? 'absent' : 'present'} ${item.locativeEn}`,
        },
      },
      {
        id: `t32-q${qNum}-c`,
        sentence: altPresentSent,
        iast: `${item.locativeIast} ${item.altSubjectIast} asti.`,
        englishHint: `There is a ${item.altSubjectEn} ${item.locativeEn}.`,
        media: {
          type: 'illustration',
          spatialMode: 'presence-yes',
          containerId: item.containerId,
          subjectId: item.altSubjectId,
          settingId: 'garden',
          alt: `${item.altSubjectEn} present ${item.locativeEn}`,
        },
      },
      {
        id: `t32-q${qNum}-d`,
        sentence: altAbsentSent,
        iast: `${item.locativeIast} ${item.altSubjectIast} nāsti.`,
        englishHint: `There is no ${item.altSubjectEn} ${item.locativeEn}.`,
        media: {
          type: 'illustration',
          spatialMode: 'presence-no',
          containerId: item.containerId,
          subjectId: item.altSubjectId,
          settingId: 'park',
          alt: `${item.altSubjectEn} absent ${item.locativeEn}`,
        },
      },
    ];

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    return {
      id: `t32-q-${qNum}`,
      order: qNum,
      questionSentence: `${item.locativeDev} ${finalMSandhi(item.subjectDev, 'अस्ति वा?')}`,
      questionIast: `${item.locativeIast} ${item.subjectIast} asti vā?`,
      instructionEn: item.present
        ? `Look closely: the ${item.subjectEn} IS there! Choose the matching "अस्ति" sentence.`
        : `Look closely: the spot is EMPTY — no ${item.subjectEn}! Choose the matching "नास्ति" sentence.`,
      audioText: `${item.locativeDev} ${finalMSandhi(item.subjectDev, 'अस्ति वा?')}`,
      questionMedia: {
        type: 'illustration',
        spatialMode: item.present ? 'presence-yes' : 'presence-no',
        containerId: item.containerId,
        subjectId: item.subjectId,
        settingId: setting,
        alt: `Visual scene showing ${item.subjectEn} ${item.present ? 'present' : 'absent'} ${item.locativeEn}`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: item.present
        ? `अस्ति means "is present": "${correctSent}"`
        : `नास्ति (न + अस्ति) means "is not present": "${correctSent}"`,
    };
  });
}

// =============================================================================
// SECTION 3.3: अत्र, तत्र, कुत्र, अन्यत्र, सर्वत्र (25 Location & Position Scenes)
// =============================================================================

interface LocTarget {
  id: string;
  dev: string;
  iast: string;
  en: string;
}

const LOC_TARGETS_33: LocTarget[] = [
  { id: 'obj-pustakam', dev: 'पुस्तकम्', iast: 'pustakam', en: 'book' },
  { id: 'obj-griham', dev: 'गृहम्', iast: 'gṛham', en: 'house' },
  { id: 'obj-kandukam', dev: 'कन्दुकम्', iast: 'kandukam', en: 'ball' },
  { id: 'obj-chhatram', dev: 'छत्रम्', iast: 'chatram', en: 'umbrella' },
  { id: 'obj-vayuh', dev: 'वायुः', iast: 'vāyuḥ', en: 'air' },
  { id: 'obj-dipah', dev: 'दीपः', iast: 'dīpaḥ', en: 'lamp' },
  { id: 'obj-mandiram', dev: 'मन्दिरम्', iast: 'mandiram', en: 'temple' },
  { id: 'obj-lekhani', dev: 'लेखनी', iast: 'lekhanī', en: 'pen' },
  { id: 'obj-syutah', dev: 'स्यूतः', iast: 'syūtaḥ', en: 'bag' },
  { id: 'obj-akasha', dev: 'आकाशः', iast: 'ākāśaḥ', en: 'sky' },
  { id: 'obj-ghati', dev: 'घटी', iast: 'ghaṭī', en: 'clock' },
  { id: 'obj-vrkshah', dev: 'वृक्षः', iast: 'vṛkṣaḥ', en: 'tree' },
  { id: 'obj-kunchika', dev: 'कुञ्चिका', iast: 'kuñcikā', en: 'key' },
  { id: 'obj-upanetram', dev: 'उपनेत्रम्', iast: 'upanetram', en: 'eyeglasses' },
  { id: 'obj-jalam', dev: 'जलम्', iast: 'jalam', en: 'water' },
  { id: 'obj-phalam', dev: 'फलम्', iast: 'phalam', en: 'fruit' },
  { id: 'obj-vahanam', dev: 'वाहनम्', iast: 'vāhanam', en: 'car' },
  { id: 'obj-ghatah', dev: 'घटः', iast: 'ghaṭaḥ', en: 'pot' },
  { id: 'obj-petika', dev: 'पेटिका', iast: 'peṭikā', en: 'box' },
  { id: 'obj-suryah', dev: 'सूर्यः', iast: 'sūryaḥ', en: 'sunlight / sun' },
  { id: 'obj-pushpam', dev: 'पुष्पम्', iast: 'puṣpam', en: 'flower' },
  { id: 'obj-naukah', dev: 'नौका', iast: 'naukā', en: 'boat' },
  { id: 'obj-chamasah', dev: 'चमसः', iast: 'camasaḥ', en: 'spoon' },
  { id: 'obj-darpana', dev: 'दर्पणः', iast: 'darpaṇaḥ', en: 'mirror' },
  { id: 'obj-patram', dev: 'पत्रम्', iast: 'patram', en: 'leaf' },
];

const LOC_MODES_33 = [
  { key: 'location-here' as const, word: 'अत्र', iast: 'atra', en: 'here', q: false },
  { key: 'location-there' as const, word: 'तत्र', iast: 'tatra', en: 'there', q: false },
  { key: 'location-where' as const, word: 'कुत्र', iast: 'kutra', en: 'where?', q: true },
  { key: 'location-elsewhere' as const, word: 'अन्यत्र', iast: 'anyatra', en: 'elsewhere', q: false },
  { key: 'location-everywhere' as const, word: 'सर्वत्र', iast: 'sarvatra', en: 'everywhere', q: false },
];

function buildTopic33Questions(): AbhyasaQuestion[] {
  return LOC_TARGETS_33.map((target, i) => {
    const qNum = i + 1;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const correctLoc = LOC_MODES_33[i % 5];
    const distractors = LOC_MODES_33.filter((m) => m.key !== correctLoc.key).slice(0, 3);

    const makeSentence = (loc: (typeof LOC_MODES_33)[number]) => {
      const joined = finalMSandhi(target.dev, loc.word);
      return loc.q ? `${joined} अस्ति?` : `${joined} अस्ति।`;
    };

    const rawOptions: AbhyasaOption[] = [correctLoc, ...distractors].map((loc, idx) => ({
      id: `t33-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: makeSentence(loc),
      iast: `${target.iast} ${loc.iast} asti${loc.q ? '?' : '.'}`,
      englishHint: loc.q
        ? `Where is the ${target.en}?`
        : `The ${target.en} is ${loc.en}.`,
      media: {
        type: 'illustration',
        spatialMode: loc.key,
        subjectId: target.id,
        settingId: setting,
        alt: `Scene showing ${target.en} ${loc.en}`,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    const questionSentence =
      correctLoc.q
        ? 'चित्रं दृष्ट्वा प्रश्नं चिनुत।'
        : `${finalMSandhi(target.dev, 'कुत्र')} अस्ति?`;

    return {
      id: `t33-q-${qNum}`,
      order: qNum,
      questionSentence,
      questionIast: correctLoc.q
        ? 'citraṁ dṛṣṭvā praśnaṁ cinuta.'
        : `${target.iast} kutra asti?`,
      instructionEn: `Look at where the ${target.en} is placed in the scene (${correctLoc.en}). Tap the matching location card.`,
      audioText: questionSentence,
      questionMedia: {
        type: 'illustration',
        spatialMode: correctLoc.key,
        subjectId: target.id,
        settingId: setting,
        alt: `Location diagram for ${target.en} (${correctLoc.en})`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `${correctLoc.word} means "${correctLoc.en}": "${makeSentence(correctLoc)}"`,
    };
  });
}

// =============================================================================
// SECTION 3.4: तस्य, एतस्य, कस्य (25 Masculine/Neuter Genitive Scenes)
// =============================================================================

interface OwnerSeed {
  id: string;
  dev: string;
  genDev: string;
  genIast: string;
  en: string;
}

const MALE_OWNERS_34: OwnerSeed[] = [
  { id: 'male-balakah', dev: 'बालकः', genDev: 'बालकस्य', genIast: 'bālakasya', en: 'boy' },
  { id: 'male-shikshakah', dev: 'शिक्षकः', genDev: 'शिक्षकस्य', genIast: 'śikṣakasya', en: 'teacher' },
  { id: 'male-vaidyah', dev: 'वैद्यः', genDev: 'वैद्यस्य', genIast: 'vaidyasya', en: 'doctor' },
  { id: 'male-krishakah', dev: 'कृषकः', genDev: 'कृषकस्य', genIast: 'kṛṣakasya', en: 'farmer' },
  { id: 'male-gayakah', dev: 'गायकः', genDev: 'गायकस्य', genIast: 'gāyakasya', en: 'singer' },
  { id: 'male-lekhakah', dev: 'लेखकः', genDev: 'लेखकस्य', genIast: 'lekhakasya', en: 'writer' },
  { id: 'male-chalakah', dev: 'चालकः', genDev: 'चालकस्य', genIast: 'cālakasya', en: 'driver' },
  { id: 'male-pachakah', dev: 'पाचकः', genDev: 'पाचकस्य', genIast: 'pācakasya', en: 'chef' },
  { id: 'male-chitrakarah', dev: 'चित्रकारः', genDev: 'चित्रकारस्य', genIast: 'citrakārasya', en: 'painter' },
  { id: 'male-sainikah', dev: 'सैनिकः', genDev: 'सैनिकस्य', genIast: 'sainikasya', en: 'soldier' },
  { id: 'male-arakshakah', dev: 'आरक्षकः', genDev: 'आरक्षकस्य', genIast: 'ārakṣakasya', en: 'police officer' },
  { id: 'male-kridakah', dev: 'क्रीडकः', genDev: 'क्रीडकस्य', genIast: 'krīḍakasya', en: 'player' },
  { id: 'male-vaijnanikah', dev: 'वैज्ञानिकः', genDev: 'वैज्ञानिकस्य', genIast: 'vaijñānikasya', en: 'scientist' },
];

const OWNED_ITEMS_34 = EVERYDAY_OBJECTS.slice(0, 25);

function buildTopic34Questions(): AbhyasaQuestion[] {
  const questions: AbhyasaQuestion[] = [];
  for (let i = 0; i < 25; i++) {
    const qNum = i + 1;
    const owner = MALE_OWNERS_34[i % MALE_OWNERS_34.length];
    const item = OWNED_ITEMS_34[i % OWNED_ITEMS_34.length];
    const altItem = OWNED_ITEMS_34[(i + 5) % OWNED_ITEMS_34.length];
    const setting = BACKDROPS[i % BACKDROPS.length];
    const pattern = i % 3; // 0 = तस्य (far), 1 = एतस्य (near), 2 = कस्य (whose?)

    if (pattern === 0) {
      const correctSent = `तस्य ${finalMSandhi(item.devanagari, 'अस्ति।')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t34-q${qNum}-a`,
          sentence: correctSent,
          iast: `tasya ${item.iast} asti.`,
          englishHint: `That is his (far) ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: item.id, settingId: setting, alt: `Distant ${owner.en} with ${item.english}` },
        },
        {
          id: `t34-q${qNum}-b`,
          sentence: `एतस्य ${finalMSandhi(item.devanagari, 'अस्ति।')}`,
          iast: `etasya ${item.iast} asti.`,
          englishHint: `This is his (near) ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: item.id, settingId: 'courtyard', alt: `Nearby ${owner.en} with ${item.english}` },
        },
        {
          id: `t34-q${qNum}-c`,
          sentence: `कस्य ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
          iast: `kasya ${item.iast} asti?`,
          englishHint: `Whose ${item.english} is it?`,
          media: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: item.id, settingId: 'park', alt: `Question whose ${item.english}` },
        },
        {
          id: `t34-q${qNum}-d`,
          sentence: `तस्य ${finalMSandhi(altItem.devanagari, 'अस्ति।')}`,
          iast: `tasya ${altItem.iast} asti.`,
          englishHint: `That is his (far) ${altItem.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: altItem.id, settingId: 'garden', alt: `Distant ${owner.en} with ${altItem.english}` },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i);
      questions.push({
        id: `t34-q-${qNum}`,
        order: qNum,
        questionSentence: `कस्य ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
        questionIast: `kasya ${item.iast} asti?`,
        instructionEn: `The ${owner.en} is FAR away with his ${item.english}. Pick the matching "तस्य" sentence.`,
        audioText: `कस्य ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
        questionMedia: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: item.id, settingId: setting, alt: `Far ${owner.en} owning ${item.english}`, animatedClip: i === 0 },
        options,
        correctIndex,
        grammarNote: `Use तस्य for a distant boy/man/neuter object ("his / its"): "${correctSent}"`,
      });
    } else if (pattern === 1) {
      const correctSent = `एतस्य ${finalMSandhi(item.devanagari, 'अस्ति।')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t34-q${qNum}-a`,
          sentence: correctSent,
          iast: `etasya ${item.iast} asti.`,
          englishHint: `This is his (nearby) ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: item.id, settingId: setting, alt: `Nearby ${owner.en} with ${item.english}` },
        },
        {
          id: `t34-q${qNum}-b`,
          sentence: `तस्य ${finalMSandhi(item.devanagari, 'अस्ति।')}`,
          iast: `tasya ${item.iast} asti.`,
          englishHint: `That is his (distant) ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: item.id, settingId: 'village', alt: `Distant ${owner.en} with ${item.english}` },
        },
        {
          id: `t34-q${qNum}-c`,
          sentence: `कस्य ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
          iast: `kasya ${item.iast} asti?`,
          englishHint: `Whose ${item.english} is it?`,
          media: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: item.id, settingId: 'schoolyard', alt: `Question whose ${item.english}` },
        },
        {
          id: `t34-q${qNum}-d`,
          sentence: `एतस्य ${finalMSandhi(altItem.devanagari, 'अस्ति।')}`,
          iast: `etasya ${altItem.iast} asti.`,
          englishHint: `This is his (nearby) ${altItem.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: altItem.id, settingId: 'classroom', alt: `Nearby ${owner.en} with ${altItem.english}` },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 1);
      questions.push({
        id: `t34-q-${qNum}`,
        order: qNum,
        questionSentence: `कस्य ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
        questionIast: `kasya ${item.iast} asti?`,
        instructionEn: `The ${owner.en} is RIGHT HERE nearby with his ${item.english}. Pick the matching "एतस्य" sentence.`,
        audioText: `कस्य ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
        questionMedia: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: item.id, settingId: setting, alt: `Nearby ${owner.en} owning ${item.english}` },
        options,
        correctIndex,
        grammarNote: `Use एतस्य for a nearby boy/man/neuter object ("this one's"): "${correctSent}"`,
      });
    } else {
      const correctSent = `कस्य ${finalMSandhi(item.devanagari, 'अस्ति?')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t34-q${qNum}-a`,
          sentence: correctSent,
          iast: `kasya ${item.iast} asti?`,
          englishHint: `Whose ${item.english} is this?`,
          media: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: item.id, settingId: setting, alt: `Asking whose ${item.english}` },
        },
        {
          id: `t34-q${qNum}-b`,
          sentence: `कस्य ${finalMSandhi(altItem.devanagari, 'अस्ति?')}`,
          iast: `kasya ${altItem.iast} asti?`,
          englishHint: `Whose ${altItem.english} is this?`,
          media: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: altItem.id, settingId: 'garden', alt: `Asking whose ${altItem.english}` },
        },
        {
          id: `t34-q${qNum}-c`,
          sentence: `तस्य ${finalMSandhi(item.devanagari, 'अस्ति।')}`,
          iast: `tasya ${item.iast} asti.`,
          englishHint: `That is his ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: item.id, settingId: 'courtyard', alt: `Distant ${owner.en} with ${item.english}` },
        },
        {
          id: `t34-q${qNum}-d`,
          sentence: `एतस्य ${finalMSandhi(item.devanagari, 'अस्ति।')}`,
          iast: `etasya ${item.iast} asti.`,
          englishHint: `This is his ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: item.id, settingId: 'park', alt: `Nearby ${owner.en} with ${item.english}` },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 2);
      questions.push({
        id: `t34-q-${qNum}`,
        order: qNum,
        questionSentence: 'चित्रं दृष्ट्वा प्रश्नं चिनुत।',
        questionIast: 'citraṁ dṛṣṭvā praśnaṁ cinuta.',
        instructionEn: `We see a mystery "?" linked to a ${item.english}. Choose the matching "कस्य (whose?)" question.`,
        audioText: 'चित्रं दृष्ट्वा प्रश्नं चिनुत।',
        questionMedia: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: item.id, settingId: setting, alt: `Mystery male owner asking whose ${item.english}` },
        options,
        correctIndex,
        grammarNote: `Use कस्य ("whose?") when asking about a masculine or neuter owner: "${correctSent}"`,
      });
    }
  }
  return questions;
}

// =============================================================================
// SECTION 3.5: तस्याः, एतस्याः, कस्याः (25 Feminine Genitive Scenes)
// =============================================================================

const FEMALE_OWNERS_35: OwnerSeed[] = [
  { id: 'female-balika', dev: 'बालिका', genDev: 'बालिकायाः', genIast: 'bālikāyāḥ', en: 'girl' },
  { id: 'female-shikshika', dev: 'शिक्षिका', genDev: 'शिक्षिकायाः', genIast: 'śikṣikāyāḥ', en: 'teacher' },
  { id: 'female-vaidya', dev: 'वैद्या', genDev: 'वैद्यायाः', genIast: 'vaidyāyāḥ', en: 'doctor' },
  { id: 'female-gayika', dev: 'गायिका', genDev: 'गायिकायाः', genIast: 'gāyikāyāḥ', en: 'singer' },
  { id: 'female-nartaki', dev: 'नर्तकी', genDev: 'नर्तक्याः', genIast: 'nartakyāḥ', en: 'dancer' },
  { id: 'female-chhatra', dev: 'छात्रा', genDev: 'छात्रायाः', genIast: 'chātrāyāḥ', en: 'student' },
  { id: 'female-lekhika', dev: 'लेखिका', genDev: 'लेखिकायाः', genIast: 'lekhikāyāḥ', en: 'writer' },
  { id: 'female-pachika', dev: 'पाचिका', genDev: 'पाचिकायाः', genIast: 'pācikāyāḥ', en: 'chef' },
  { id: 'female-rajni', dev: 'राज्ञी', genDev: 'राज्ञ्याः', genIast: 'rājñyāḥ', en: 'queen' },
  { id: 'female-sakhi', dev: 'सखी', genDev: 'सख्याः', genIast: 'sakhyāḥ', en: 'friend' },
  { id: 'female-bhagini', dev: 'भगिनी', genDev: 'भगिन्याः', genIast: 'bhaginyāḥ', en: 'sister' },
  { id: 'female-pitamahi', dev: 'पितामही', genDev: 'पितामह्याः', genIast: 'pitāmahyāḥ', en: 'grandmother' },
  { id: 'female-malini', dev: 'मालिनी', genDev: 'मालिन्याः', genIast: 'mālinyāḥ', en: 'gardener' },
];

function buildTopic35Questions(): AbhyasaQuestion[] {
  const questions: AbhyasaQuestion[] = [];
  for (let i = 0; i < 25; i++) {
    const qNum = i + 1;
    const owner = FEMALE_OWNERS_35[i % FEMALE_OWNERS_35.length];
    const item = OWNED_ITEMS_34[(i + 7) % OWNED_ITEMS_34.length];
    const altItem = OWNED_ITEMS_34[(i + 12) % OWNED_ITEMS_34.length];
    const setting = BACKDROPS[i % BACKDROPS.length];
    const pattern = i % 3; // 0 = तस्याः (far), 1 = एतस्याः (near), 2 = कस्याः (whose?)

    if (pattern === 0) {
      const correctSent = `तस्याः ${finalMSandhi(item.devanagari, 'अस्ति।')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t35-q${qNum}-a`,
          sentence: correctSent,
          iast: `tasyāḥ ${item.iast} asti.`,
          englishHint: `That is her (far) ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: item.id, settingId: setting, alt: `Distant female ${owner.en} with ${item.english}` },
        },
        {
          id: `t35-q${qNum}-b`,
          sentence: `एतस्याः ${finalMSandhi(item.devanagari, 'अस्ति।')}`,
          iast: `etasyāḥ ${item.iast} asti.`,
          englishHint: `This is her (nearby) ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: item.id, settingId: 'courtyard', alt: `Nearby female ${owner.en} with ${item.english}` },
        },
        {
          id: `t35-q${qNum}-c`,
          sentence: `कस्याः ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
          iast: `kasyāḥ ${item.iast} asti?`,
          englishHint: `Whose (female) ${item.english} is it?`,
          media: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: item.id, settingId: 'garden', alt: `Asking whose female ${item.english}` },
        },
        {
          id: `t35-q${qNum}-d`,
          sentence: `तस्याः ${finalMSandhi(altItem.devanagari, 'अस्ति।')}`,
          iast: `tasyāḥ ${altItem.iast} asti.`,
          englishHint: `That is her (far) ${altItem.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: altItem.id, settingId: 'park', alt: `Distant female ${owner.en} with ${altItem.english}` },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i);
      questions.push({
        id: `t35-q-${qNum}`,
        order: qNum,
        questionSentence: `कस्याः ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
        questionIast: `kasyāḥ ${item.iast} asti?`,
        instructionEn: `The ${owner.en} is FAR away with her ${item.english}. Pick the matching "तस्याः" sentence.`,
        audioText: `कस्याः ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
        questionMedia: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: item.id, settingId: setting, alt: `Far ${owner.en} owning ${item.english}`, animatedClip: i === 0 },
        options,
        correctIndex,
        grammarNote: `Use तस्याः ("her") for a distant girl or woman: "${correctSent}"`,
      });
    } else if (pattern === 1) {
      const correctSent = `एतस्याः ${finalMSandhi(item.devanagari, 'अस्ति।')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t35-q${qNum}-a`,
          sentence: correctSent,
          iast: `etasyāḥ ${item.iast} asti.`,
          englishHint: `This is her (nearby) ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: item.id, settingId: setting, alt: `Nearby ${owner.en} with ${item.english}` },
        },
        {
          id: `t35-q${qNum}-b`,
          sentence: `तस्याः ${finalMSandhi(item.devanagari, 'अस्ति।')}`,
          iast: `tasyāḥ ${item.iast} asti.`,
          englishHint: `That is her (far) ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: item.id, settingId: 'village', alt: `Far ${owner.en} with ${item.english}` },
        },
        {
          id: `t35-q${qNum}-c`,
          sentence: `कस्याः ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
          iast: `kasyāḥ ${item.iast} asti?`,
          englishHint: `Whose (female) ${item.english} is it?`,
          media: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: item.id, settingId: 'classroom', alt: `Asking whose female ${item.english}` },
        },
        {
          id: `t35-q${qNum}-d`,
          sentence: `एतस्याः ${finalMSandhi(altItem.devanagari, 'अस्ति।')}`,
          iast: `etasyāḥ ${altItem.iast} asti.`,
          englishHint: `This is her (nearby) ${altItem.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: altItem.id, settingId: 'schoolyard', alt: `Nearby ${owner.en} with ${altItem.english}` },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 1);
      questions.push({
        id: `t35-q-${qNum}`,
        order: qNum,
        questionSentence: `कस्याः ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
        questionIast: `kasyāḥ ${item.iast} asti?`,
        instructionEn: `The ${owner.en} is RIGHT HERE nearby with her ${item.english}. Pick the matching "एतस्याः" sentence.`,
        audioText: `कस्याः ${finalMSandhi(item.devanagari, 'अस्ति?')}`,
        questionMedia: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: item.id, settingId: setting, alt: `Nearby ${owner.en} owning ${item.english}` },
        options,
        correctIndex,
        grammarNote: `Use एतस्याः ("this girl's / this woman's") when she is nearby: "${correctSent}"`,
      });
    } else {
      const correctSent = `कस्याः ${finalMSandhi(item.devanagari, 'अस्ति?')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t35-q${qNum}-a`,
          sentence: correctSent,
          iast: `kasyāḥ ${item.iast} asti?`,
          englishHint: `Whose (female) ${item.english} is this?`,
          media: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: item.id, settingId: setting, alt: `Asking whose female ${item.english}` },
        },
        {
          id: `t35-q${qNum}-b`,
          sentence: `कस्याः ${finalMSandhi(altItem.devanagari, 'अस्ति?')}`,
          iast: `kasyāḥ ${altItem.iast} asti?`,
          englishHint: `Whose (female) ${altItem.english} is this?`,
          media: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: altItem.id, settingId: 'garden', alt: `Asking whose female ${altItem.english}` },
        },
        {
          id: `t35-q${qNum}-c`,
          sentence: `तस्याः ${finalMSandhi(item.devanagari, 'अस्ति।')}`,
          iast: `tasyāḥ ${item.iast} asti.`,
          englishHint: `That is her ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'far', ownerId: owner.id, subjectId: item.id, settingId: 'courtyard', alt: `Distant ${owner.en} with ${item.english}` },
        },
        {
          id: `t35-q${qNum}-d`,
          sentence: `एतस्याः ${finalMSandhi(item.devanagari, 'अस्ति।')}`,
          iast: `etasyāḥ ${item.iast} asti.`,
          englishHint: `This is her ${item.english}.`,
          media: { type: 'illustration', spatialMode: 'possession', proximity: 'near', ownerId: owner.id, subjectId: item.id, settingId: 'park', alt: `Nearby ${owner.en} with ${item.english}` },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 2);
      questions.push({
        id: `t35-q-${qNum}`,
        order: qNum,
        questionSentence: 'चित्रं दृष्ट्वा प्रश्नं चिनुत।',
        questionIast: 'citraṁ dṛṣṭvā praśnaṁ cinuta.',
        instructionEn: `A rose mystery "?" asks which girl or woman owns the ${item.english}. Pick the matching "कस्याः" question.`,
        audioText: 'चित्रं दृष्ट्वा प्रश्नं चिनुत।',
        questionMedia: { type: 'illustration', spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: item.id, settingId: setting, alt: `Mystery female owner asking whose ${item.english}` },
        options,
        correctIndex,
        grammarNote: `Use कस्याः ("whose?") when asking about a female owner: "${correctSent}"`,
      });
    }
  }
  return questions;
}

// =============================================================================
// SECTION 3.6: रामः – रामस्य, पुस्तकम् – पुस्तकस्य (25 Masc/Neuter Genitive Pairs)
// =============================================================================

interface GenPair36 {
  ownerId: string;
  nomDev: string;
  genDev: string;
  genIast: string;
  ownerEn: string;
  itemId: string;
  itemDev: string;
  itemIast: string;
  itemEn: string;
}

const GEN_PAIRS_36: GenPair36[] = [
  { ownerId: 'male-balakah', nomDev: 'रामः', genDev: 'रामस्य', genIast: 'rāmasya', ownerEn: 'Rāma', itemId: 'obj-kandukam', itemDev: 'कन्दुकम्', itemIast: 'kandukam', itemEn: 'ball' },
  { ownerId: 'obj-pustakam', nomDev: 'पुस्तकम्', genDev: 'पुस्तकस्य', genIast: 'pustakasya', ownerEn: 'book', itemId: 'obj-patram', itemDev: 'पत्रम्', itemIast: 'patram', itemEn: 'page / leaf' },
  { ownerId: 'male-shikshakah', nomDev: 'शिक्षकः', genDev: 'शिक्षकस्य', genIast: 'śikṣakasya', ownerEn: 'teacher', itemId: 'obj-lekhani', itemDev: 'लेखनी', itemIast: 'lekhanī', itemEn: 'pen' },
  { ownerId: 'obj-vahanam', nomDev: 'वाहनम्', genDev: 'वाहनस्य', genIast: 'vāhanasya', ownerEn: 'car', itemId: 'obj-chakram', itemDev: 'चक्रम्', itemIast: 'cakram', itemEn: 'wheel' },
  { ownerId: 'male-vaidyah', nomDev: 'वैद्यः', genDev: 'वैद्यस्य', genIast: 'vaidyasya', ownerEn: 'doctor', itemId: 'obj-syutah', itemDev: 'स्यूतः', itemIast: 'syūtaḥ', itemEn: 'bag' },
  { ownerId: 'obj-griham', nomDev: 'गृहम्', genDev: 'गृहस्य', genIast: 'gṛhasya', ownerEn: 'house', itemId: 'obj-dvaram', itemDev: 'द्वारम्', itemIast: 'dvāram', itemEn: 'door' },
  { ownerId: 'male-balakah', nomDev: 'कृष्णः', genDev: 'कृष्णस्य', genIast: 'kṛṣṇasya', ownerEn: 'Kṛṣṇa', itemId: 'obj-pustakam', itemDev: 'पुस्तकम्', itemIast: 'pustakam', itemEn: 'book' },
  { ownerId: 'obj-vrkshah', nomDev: 'वृक्षः', genDev: 'वृक्षस्य', genIast: 'vṛkṣasya', ownerEn: 'tree', itemId: 'obj-phalam', itemDev: 'फलम्', itemIast: 'phalam', itemEn: 'fruit' },
  { ownerId: 'male-krishakah', nomDev: 'कृषकः', genDev: 'कृषकस्य', genIast: 'kṛṣakasya', ownerEn: 'farmer', itemId: 'obj-chhatram', itemDev: 'छत्रम्', itemIast: 'chatram', itemEn: 'umbrella' },
  { ownerId: 'obj-mandiram', nomDev: 'मन्दिरम्', genDev: 'मन्दिरस्य', genIast: 'mandirasya', ownerEn: 'temple', itemId: 'obj-dipah', itemDev: 'दीपः', itemIast: 'dīpaḥ', itemEn: 'lamp' },
  { ownerId: 'male-balakah', nomDev: 'अर्जुनः', genDev: 'अर्जुनस्य', genIast: 'arjunasya', ownerEn: 'Arjuna', itemId: 'obj-sanganakam', itemDev: 'सङ्गणकम्', itemIast: 'saṅgaṇakam', itemEn: 'computer' },
  { ownerId: 'obj-udyanam', nomDev: 'उद्यानम्', genDev: 'उद्यानस्य', genIast: 'udyānasya', ownerEn: 'garden', itemId: 'obj-pushpam', itemDev: 'पुष्पम्', itemIast: 'puṣpam', itemEn: 'flower' },
  { ownerId: 'male-pachakah', nomDev: 'पाचकः', genDev: 'पाचकस्य', genIast: 'pācakasya', ownerEn: 'chef', itemId: 'obj-chamasah', itemDev: 'चमसः', itemIast: 'camasaḥ', itemEn: 'spoon' },
  { ownerId: 'obj-ghatah', nomDev: 'घटः', genDev: 'घटस्य', genIast: 'ghaṭasya', ownerEn: 'water pot', itemId: 'obj-jalam', itemDev: 'जलम्', itemIast: 'jalam', itemEn: 'water' },
  { ownerId: 'male-chalakah', nomDev: 'चालकः', genDev: 'चालकस्य', genIast: 'cālakasya', ownerEn: 'driver', itemId: 'obj-vahanam', itemDev: 'वाहनम्', itemIast: 'vāhanam', itemEn: 'car' },
  { ownerId: 'obj-syutah', nomDev: 'स्यूतः', genDev: 'स्यूतस्य', genIast: 'syūtasya', ownerEn: 'school bag', itemId: 'obj-pustakam', itemDev: 'पुस्तकम्', itemIast: 'pustakam', itemEn: 'book' },
  { ownerId: 'male-lekhakah', nomDev: 'लेखकः', genDev: 'लेखकस्य', genIast: 'lekhakasya', ownerEn: 'writer', itemId: 'obj-upanetram', itemDev: 'उपनेत्रम्', itemIast: 'upanetram', itemEn: 'eyeglasses' },
  { ownerId: 'obj-kamalam', nomDev: 'कमलम्', genDev: 'कमलस्य', genIast: 'kamalasya', ownerEn: 'lotus', itemId: 'obj-patram', itemDev: 'पत्रम्', itemIast: 'patram', itemEn: 'leaf' },
  { ownerId: 'male-chitrakarah', nomDev: 'चित्रकारः', genDev: 'चित्रकारस्य', genIast: 'citrakārasya', ownerEn: 'painter', itemId: 'obj-chitram', itemDev: 'चित्रम्', itemIast: 'citram', itemEn: 'painting' },
  { ownerId: 'obj-patram-vessel', nomDev: 'पात्रम्', genDev: 'पात्रस्य', genIast: 'pātrasya', ownerEn: 'bowl', itemId: 'obj-bhojanam', itemDev: 'भोजनम्', itemIast: 'bhojanam', itemEn: 'meal' },
  { ownerId: 'male-balakah', nomDev: 'मोहनः', genDev: 'मोहनस्य', genIast: 'mohanasya', ownerEn: 'Mohana', itemId: 'obj-ghati', itemDev: 'घटी', itemIast: 'ghaṭī', itemEn: 'clock' },
  { ownerId: 'obj-vimanam', nomDev: 'विमानम्', genDev: 'विमानस्य', genIast: 'vimānasya', ownerEn: 'airplane', itemId: 'obj-chakram', itemDev: 'चक्रम्', itemIast: 'cakram', itemEn: 'wheel' },
  { ownerId: 'male-arakshakah', nomDev: 'आरक्षकः', genDev: 'आरक्षकस्य', genIast: 'ārakṣakasya', ownerEn: 'police officer', itemId: 'obj-kunchika', itemDev: 'कुञ्चिका', itemIast: 'kuñcikā', itemEn: 'key' },
  { ownerId: 'obj-vrkshah', nomDev: 'वृक्षः', genDev: 'वृक्षस्य', genIast: 'vṛkṣasya', ownerEn: 'tree', itemId: 'obj-pushpam', itemDev: 'पुष्पम्', itemIast: 'puṣpam', itemEn: 'flower' },
  { ownerId: 'male-balakah', nomDev: 'गणेशः', genDev: 'गणेशस्य', genIast: 'gaṇeśasya', ownerEn: 'Gaṇeśa', itemId: 'obj-mala', itemDev: 'माला', itemIast: 'mālā', itemEn: 'garland' },
];

function buildTopic36Questions(): AbhyasaQuestion[] {
  return GEN_PAIRS_36.map((pair, i) => {
    const qNum = i + 1;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const d1 = GEN_PAIRS_36[(i + 3) % GEN_PAIRS_36.length];
    const d2 = GEN_PAIRS_36[(i + 9) % GEN_PAIRS_36.length];
    const d3 = GEN_PAIRS_36[(i + 15) % GEN_PAIRS_36.length];

    const makeSent = (p: GenPair36) => `${p.genDev} ${finalMSandhi(p.itemDev, 'अस्ति।')}`;
    const rawOptions: AbhyasaOption[] = [pair, d1, d2, d3].map((p, idx) => ({
      id: `t36-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: makeSent(p),
      iast: `${p.genIast} ${p.itemIast} asti.`,
      englishHint: `It is ${p.ownerEn}'s ${p.itemEn}.`,
      media: {
        type: 'illustration',
        spatialMode: 'possession',
        proximity: 'pair',
        ownerId: p.ownerId,
        subjectId: p.itemId,
        settingId: setting,
        characterVariant: idx,
        alt: `${p.ownerEn} linked to ${p.itemEn}`,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    return {
      id: `t36-q-${qNum}`,
      order: qNum,
      questionSentence: `${pair.nomDev} — कस्य ${finalMSandhi(pair.itemDev, 'अस्ति?')}`,
      questionIast: `${pair.genIast.replace(/sya$/, '')} — kasya ${pair.itemIast} asti?`,
      instructionEn: `Change "${pair.nomDev}" to its "-स्य" (of / belonging to) form and pick the matching picture card.`,
      audioText: `${pair.nomDev}। कस्य ${finalMSandhi(pair.itemDev, 'अस्ति?')}`,
      questionMedia: {
        type: 'illustration',
        spatialMode: 'possession',
        proximity: 'pair',
        ownerId: pair.ownerId,
        subjectId: pair.itemId,
        settingId: setting,
        alt: `Relationship showing ${pair.ownerEn} -> ${pair.itemEn}`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `${pair.nomDev} → ${pair.genDev} (masculine/neuter -अः / -अम् takes -स्य): "${makeSent(pair)}"`,
    };
  });
}

// =============================================================================
// SECTION 3.7: सीता – सीतायाः, जननी – जनन्याः (25 Feminine Genitive Pairs)
// =============================================================================

const GEN_PAIRS_37: GenPair36[] = [
  { ownerId: 'female-balika', nomDev: 'सीता', genDev: 'सीतायाः', genIast: 'sītāyāḥ', ownerEn: 'Sītā', itemId: 'obj-pushpam', itemDev: 'पुष्पम्', itemIast: 'puṣpam', itemEn: 'flower' },
  { ownerId: 'female-mata', nomDev: 'जननी', genDev: 'जनन्याः', genIast: 'jananyāḥ', ownerEn: 'mother', itemId: 'obj-bhojanam', itemDev: 'भोजनम्', itemIast: 'bhojanam', itemEn: 'meal' },
  { ownerId: 'female-shikshika', nomDev: 'शिक्षिका', genDev: 'शिक्षिकायाः', genIast: 'śikṣikāyāḥ', ownerEn: 'teacher', itemId: 'obj-pustakam', itemDev: 'पुस्तकम्', itemIast: 'pustakam', itemEn: 'book' },
  { ownerId: 'female-bhagini', nomDev: 'भगिनी', genDev: 'भगिन्याः', genIast: 'bhaginyāḥ', ownerEn: 'sister', itemId: 'obj-kankanam', itemDev: 'कङ्कणम्', itemIast: 'kaṅkaṇam', itemEn: 'bangle' },
  { ownerId: 'female-balika', nomDev: 'राधा', genDev: 'राधायाः', genIast: 'rādhāyāḥ', ownerEn: 'Rādhā', itemId: 'obj-mala', itemDev: 'माला', itemIast: 'mālā', itemEn: 'garland' },
  { ownerId: 'female-nartaki', nomDev: 'नर्तकी', genDev: 'नर्तक्याः', genIast: 'nartakyāḥ', ownerEn: 'dancer', itemId: 'obj-vastram', itemDev: 'वस्त्रम्', itemIast: 'vastram', itemEn: 'dress / cloth' },
  { ownerId: 'female-chhatra', nomDev: 'छात्रा', genDev: 'छात्रायाः', genIast: 'chātrāyāḥ', ownerEn: 'girl student', itemId: 'obj-syutah', itemDev: 'स्यूतः', itemIast: 'syūtaḥ', itemEn: 'school bag' },
  { ownerId: 'female-rajni', nomDev: 'राज्ञी', genDev: 'राज्ञ्याः', genIast: 'rājñyāḥ', ownerEn: 'queen', itemId: 'obj-griham', itemDev: 'गृहम्', itemIast: 'gṛham', itemEn: 'palace / house' },
  { ownerId: 'female-balika', nomDev: 'गीता', genDev: 'गीतायाः', genIast: 'gītāyāḥ', ownerEn: 'Gītā', itemId: 'obj-lekhani', itemDev: 'लेखनी', itemIast: 'lekhanī', itemEn: 'pen' },
  { ownerId: 'female-sakhi', nomDev: 'सखी', genDev: 'सख्याः', genIast: 'sakhyāḥ', ownerEn: 'friend', itemId: 'obj-chhatram', itemDev: 'छत्रम्', itemIast: 'chatram', itemEn: 'umbrella' },
  { ownerId: 'female-vaidya', nomDev: 'वैद्या', genDev: 'वैद्यायाः', genIast: 'vaidyāyāḥ', ownerEn: 'doctor', itemId: 'obj-ghati', itemDev: 'घटी', itemIast: 'ghaṭī', itemEn: 'clock' },
  { ownerId: 'female-pitamahi', nomDev: 'पितामही', genDev: 'पितामह्याः', genIast: 'pitāmahyāḥ', ownerEn: 'grandmother', itemId: 'obj-upanetram', itemDev: 'उपनेत्रम्', itemIast: 'upanetram', itemEn: 'eyeglasses' },
  { ownerId: 'female-balika', nomDev: 'लता', genDev: 'लतायाः', genIast: 'latāyāḥ', ownerEn: 'Latā', itemId: 'obj-phalam', itemDev: 'फलम्', itemIast: 'phalam', itemEn: 'fruit' },
  { ownerId: 'female-malini', nomDev: 'मालिनी', genDev: 'मालिन्याः', genIast: 'mālinyāḥ', ownerEn: 'gardener', itemId: 'obj-kamalam', itemDev: 'कमलम्', itemIast: 'kamalam', itemEn: 'lotus' },
  { ownerId: 'female-gayika', nomDev: 'गायिका', genDev: 'गायिकायाः', genIast: 'gāyikāyāḥ', ownerEn: 'singer', itemId: 'obj-dipah', itemDev: 'दीपः', itemIast: 'dīpaḥ', itemEn: 'lamp' },
  { ownerId: 'female-mata', nomDev: 'जननी', genDev: 'जनन्याः', genIast: 'jananyāḥ', ownerEn: 'mother', itemId: 'obj-petika', itemDev: 'पेटिका', itemIast: 'peṭikā', itemEn: 'box' },
  { ownerId: 'female-pachika', nomDev: 'पाचिका', genDev: 'पाचिकायाः', genIast: 'pācikāyāḥ', ownerEn: 'chef', itemId: 'obj-patram-vessel', itemDev: 'पात्रम्', itemIast: 'pātram', itemEn: 'bowl' },
  { ownerId: 'obj-ghati', nomDev: 'घटी', genDev: 'घट्याः', genIast: 'ghaṭyāḥ', ownerEn: 'clock', itemId: 'obj-chakram', itemDev: 'चक्रम्', itemIast: 'cakram', itemEn: 'wheel' },
  { ownerId: 'female-lekhika', nomDev: 'लेखिका', genDev: 'लेखिकायाः', genIast: 'lekhikāyāḥ', ownerEn: 'writer', itemId: 'obj-sanganakam', itemDev: 'सङ्गणकम्', itemIast: 'saṅgaṇakam', itemEn: 'computer' },
  { ownerId: 'female-bhagini', nomDev: 'भगिनी', genDev: 'भगिन्याः', genIast: 'bhaginyāḥ', ownerEn: 'sister', itemId: 'obj-kandukam', itemDev: 'कन्दुकम्', itemIast: 'kandukam', itemEn: 'ball' },
  { ownerId: 'female-balika', nomDev: 'मीरा', genDev: 'मीरायाः', genIast: 'mīrāyāḥ', ownerEn: 'Mīrā', itemId: 'obj-chitram', itemDev: 'चित्रम्', itemIast: 'citram', itemEn: 'painting' },
  { ownerId: 'obj-naukah', nomDev: 'नौका', genDev: 'नौकायाः', genIast: 'naukāyāḥ', ownerEn: 'boat', itemId: 'obj-jalam', itemDev: 'जलम्', itemIast: 'jalam', itemEn: 'water' },
  { ownerId: 'female-adhyapika', nomDev: 'अध्यापिका', genDev: 'अध्यापिकायाः', genIast: 'adhyāpikāyāḥ', ownerEn: 'professor', itemId: 'obj-utpithika', itemDev: 'उत्पीठिका', itemIast: 'utpīṭhikā', itemEn: 'table' },
  { ownerId: 'female-nartaki', nomDev: 'नर्तकी', genDev: 'नर्तक्याः', genIast: 'nartakyāḥ', ownerEn: 'dancer', itemId: 'obj-mala', itemDev: 'माला', itemIast: 'mālā', itemEn: 'garland' },
  { ownerId: 'female-balika', nomDev: 'बालिका', genDev: 'बालिकायाः', genIast: 'bālikāyāḥ', ownerEn: 'girl', itemId: 'obj-darpana', itemDev: 'दर्पणः', itemIast: 'darpaṇaḥ', itemEn: 'mirror' },
];

function buildTopic37Questions(): AbhyasaQuestion[] {
  return GEN_PAIRS_37.map((pair, i) => {
    const qNum = i + 1;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const d1 = GEN_PAIRS_37[(i + 4) % GEN_PAIRS_37.length];
    const d2 = GEN_PAIRS_37[(i + 10) % GEN_PAIRS_37.length];
    const d3 = GEN_PAIRS_37[(i + 16) % GEN_PAIRS_37.length];

    const makeSent = (p: GenPair36) => `${p.genDev} ${finalMSandhi(p.itemDev, 'अस्ति।')}`;
    const rawOptions: AbhyasaOption[] = [pair, d1, d2, d3].map((p, idx) => ({
      id: `t37-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: makeSent(p),
      iast: `${p.genIast} ${p.itemIast} asti.`,
      englishHint: `It is ${p.ownerEn}'s ${p.itemEn}.`,
      media: {
        type: 'illustration',
        spatialMode: 'possession',
        proximity: 'pair',
        ownerId: p.ownerId,
        subjectId: p.itemId,
        settingId: setting,
        characterVariant: idx,
        alt: `${p.ownerEn} linked to ${p.itemEn}`,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    const isIka = pair.nomDev.endsWith('ी');
    return {
      id: `t37-q-${qNum}`,
      order: qNum,
      questionSentence: `${pair.nomDev} — कस्याः ${finalMSandhi(pair.itemDev, 'अस्ति?')}`,
      instructionEn: `Change "${pair.nomDev}" to its feminine possessive form (${isIka ? '-ई → -्याः' : '-आ → -आयाः'}) and tap the matching card.`,
      audioText: `${pair.nomDev}। कस्याः ${finalMSandhi(pair.itemDev, 'अस्ति?')}`,
      questionMedia: {
        type: 'illustration',
        spatialMode: 'possession',
        proximity: 'pair',
        ownerId: pair.ownerId,
        subjectId: pair.itemId,
        settingId: setting,
        alt: `Relationship showing ${pair.ownerEn} -> ${pair.itemEn}`,
        animatedClip: i === 0,
      },
      options,
      correctIndex,
      grammarNote: `${pair.nomDev} → ${pair.genDev} (${isIka ? 'ई-ending feminine nouns take -्याः' : 'आ-ending feminine nouns take -याः'}): "${makeSent(pair)}"`,
    };
  });
}

// =============================================================================
// EXPORT SECTION 2 (2 TOPICS) & SECTION 3 (7 TOPICS)
// =============================================================================

export function createSection2Exercises(): AbhyasaExercise[] {
  return [
    withValidatedStatus({
      id: 'aham-bhavan-bhavati',
      number: 6,
      section: 2,
      code: '2.1',
      titleDevanagari: 'अहम्, भवान्, भवती',
      titleEnglish: 'I and Respectful You (Male & Female)',
      subtitle: '25 visual dialogues distinguishing अहम् (I), भवान् (you – male), and भवती (you – female)',
      coverImageUrl: '/src/assets/images/abhyasa_aham_bhavan_bhavati_1798087526188.jpg',
      accentTheme: 'sky',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic26Questions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'aam-na-vaa',
      number: 7,
      section: 2,
      code: '2.2',
      titleDevanagari: 'आम्, न, वा',
      titleEnglish: 'Yes, No, and Question Particle (वा?)',
      subtitle: '25 visual confirmation, negation, and yes/no question scenes using आम्, न, and वा?',
      coverImageUrl: '/src/assets/images/abhyasa_aam_na_vaa_1798087528117.jpg',
      accentTheme: 'amber',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic27Questions(),
      updatedAt: NOW_ISO,
    }),
  ];
}

export function createSection3Exercises(): AbhyasaExercise[] {
  return [
    withValidatedStatus({
      id: 'vastunam-namani',
      number: 8,
      section: 3,
      code: '3.1',
      titleDevanagari: 'वस्तूनां नामानि',
      titleEnglish: 'Names of Everyday Objects',
      subtitle: '25 visual object-naming scenes covering masculine, feminine, and neuter everyday items',
      coverImageUrl: '/src/assets/images/abhyasa_everyday_objects_1798087527654.jpg',
      accentTheme: 'amber',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic31Questions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'asti-nasti',
      number: 9,
      section: 3,
      code: '3.2',
      titleDevanagari: 'अस्ति, नास्ति',
      titleEnglish: 'Presence and Absence (Is / Is Not)',
      subtitle: '25 clear visual container scenes teaching अस्ति (present) and नास्ति (absent)',
      coverImageUrl: '/src/assets/images/abhyasa_asti_nasti_compare_1798080229740.jpg',
      accentTheme: 'emerald',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic32Questions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'atra-tatra-kutra',
      number: 10,
      section: 3,
      code: '3.3',
      titleDevanagari: 'अत्र, तत्र, कुत्र, अन्यत्र, सर्वत्र',
      titleEnglish: 'Here, There, Where, Elsewhere, Everywhere',
      subtitle: '25 spatial location scenes contrasting अत्र, तत्र, कुत्र, अन्यत्र, and सर्वत्र',
      coverImageUrl: '/src/assets/images/abhyasa_atra_tatra_kutra_1798080229504.jpg',
      accentTheme: 'sky',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic33Questions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'tasya-etasya-kasya',
      number: 11,
      section: 3,
      code: '3.4',
      titleDevanagari: 'तस्य, एतस्य, कस्य',
      titleEnglish: 'His / Its (Far, Near & Whose?)',
      subtitle: '25 visual ownership scenes teaching masculine & neuter genitives तस्य, एतस्य, and कस्य',
      coverImageUrl: '/src/assets/images/abhyasa_possession_link_1798087529963.jpg',
      accentTheme: 'violet',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic34Questions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'tasyah-etasyah-kasyah',
      number: 12,
      section: 3,
      code: '3.5',
      titleDevanagari: 'तस्याः, एतस्याः, कस्याः',
      titleEnglish: 'Her (Far, Near & Whose?)',
      subtitle: '25 visual ownership scenes teaching feminine genitives तस्याः, एतस्याः, and कस्याः',
      coverImageUrl: '/src/assets/images/abhyasa_possession_link_1798087529963.jpg',
      accentTheme: 'rose',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic35Questions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'ramah-ramasya-pustakam-pustakasya',
      number: 13,
      section: 3,
      code: '3.6',
      titleDevanagari: 'रामः – रामस्य, पुस्तकम् – पुस्तकस्य',
      titleEnglish: 'Masculine & Neuter Nominative to Genitive (-स्य)',
      subtitle: '25 visual relationship scenes teaching रामः → रामस्य and पुस्तकम् → पुस्तकस्य',
      coverImageUrl: '/src/assets/images/abhyasa_possession_link_1798087529963.jpg',
      accentTheme: 'teal',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic36Questions(),
      updatedAt: NOW_ISO,
    }),
    withValidatedStatus({
      id: 'sita-sitayah-janani-jananyah',
      number: 14,
      section: 3,
      code: '3.7',
      titleDevanagari: 'सीता – सीतायाः, जननी – जनन्याः',
      titleEnglish: 'Feminine Nominative to Genitive (-आयाः / -्याः)',
      subtitle: '25 visual relationship scenes teaching सीता → सीतायाः and जननी → जनन्याः',
      coverImageUrl: '/src/assets/images/abhyasa_possession_link_1798087529963.jpg',
      accentTheme: 'orange',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic37Questions(),
      updatedAt: NOW_ISO,
    }),
  ];
}
