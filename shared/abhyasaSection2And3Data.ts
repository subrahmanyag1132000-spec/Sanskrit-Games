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
  useAtra: boolean;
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
  // 15 familiar everyday objects + 10 cute animals/birds = 25 unique targets (13 अस्ति, 12 नास्ति)
  // Direct pattern (<subj> अस्ति वा?) & simple अत्र pattern (अत्र <subj> अस्ति वा?) — NO locatives, NO dvivachana!
  { useAtra: false, subjectId: 'obj-pustakam', subjectDev: 'पुस्तकम्', subjectIast: 'pustakam', subjectEn: 'book', altSubjectId: 'obj-lekhani', altSubjectDev: 'लेखनी', altSubjectIast: 'lekhanī', altSubjectEn: 'pen', present: true },
  { useAtra: false, subjectId: 'obj-lekhani', subjectDev: 'लेखनी', subjectIast: 'lekhanī', subjectEn: 'pen', altSubjectId: 'obj-pustakam', altSubjectDev: 'पुस्तकम्', altSubjectIast: 'pustakam', altSubjectEn: 'book', present: false },
  { useAtra: true, subjectId: 'obj-phalam', subjectDev: 'फलम्', subjectIast: 'phalam', subjectEn: 'fruit', altSubjectId: 'obj-pushpam', altSubjectDev: 'पुष्पम्', altSubjectIast: 'puṣpam', altSubjectEn: 'flower', present: true },
  { useAtra: false, subjectId: 'obj-ghatah', subjectDev: 'घटः', subjectIast: 'ghaṭaḥ', subjectEn: 'pot', altSubjectId: 'obj-dipah', altSubjectDev: 'दीपः', altSubjectIast: 'dīpaḥ', altSubjectEn: 'lamp', present: false },
  { useAtra: false, subjectId: 'obj-kandukam', subjectDev: 'कन्दुकः', subjectIast: 'kandukaḥ', subjectEn: 'ball', altSubjectId: 'obj-chakram', altSubjectDev: 'चक्रम्', altSubjectIast: 'cakram', altSubjectEn: 'wheel', present: true },
  { useAtra: false, subjectId: 'ani-shunakah', subjectDev: 'शुनकः', subjectIast: 'śunakaḥ', subjectEn: 'dog', altSubjectId: 'ani-bidalah', altSubjectDev: 'बिडालः', altSubjectIast: 'biḍālaḥ', altSubjectEn: 'cat', present: true },
  { useAtra: true, subjectId: 'ani-bidalah', subjectDev: 'बिडालः', subjectIast: 'biḍālaḥ', subjectEn: 'cat', altSubjectId: 'ani-shunakah', altSubjectDev: 'शुनकः', altSubjectIast: 'śunakaḥ', altSubjectEn: 'dog', present: false },
  { useAtra: true, subjectId: 'obj-pushpam', subjectDev: 'पुष्पम्', subjectIast: 'puṣpam', subjectEn: 'flower', altSubjectId: 'obj-kamalam', altSubjectDev: 'कमलम्', altSubjectIast: 'kamalam', altSubjectEn: 'lotus', present: false },
  { useAtra: false, subjectId: 'ani-gajah', subjectDev: 'गजः', subjectIast: 'gajaḥ', subjectEn: 'elephant', altSubjectId: 'ani-simhah', altSubjectDev: 'सिंहः', altSubjectIast: 'siṁhaḥ', altSubjectEn: 'lion', present: true },
  { useAtra: false, subjectId: 'obj-dipah', subjectDev: 'दीपः', subjectIast: 'dīpaḥ', subjectEn: 'lamp', altSubjectId: 'obj-ghatah', altSubjectDev: 'घटः', altSubjectIast: 'ghaṭaḥ', altSubjectEn: 'pot', present: false },
  { useAtra: true, subjectId: 'ani-dhenuh', subjectDev: 'धेनुः', subjectIast: 'dhenuḥ', subjectEn: 'cow', altSubjectId: 'ani-ashvah', altSubjectDev: 'अश्वः', altSubjectIast: 'aśvaḥ', altSubjectEn: 'horse', present: true },
  { useAtra: false, subjectId: 'obj-chhatram', subjectDev: 'छत्रम्', subjectIast: 'chatram', subjectEn: 'umbrella', altSubjectId: 'obj-syutah', altSubjectDev: 'स्यूतः', altSubjectIast: 'syūtaḥ', altSubjectEn: 'bag', present: false },
  { useAtra: false, subjectId: 'ani-mayurah', subjectDev: 'मयूरः', subjectIast: 'mayūraḥ', subjectEn: 'peacock', altSubjectId: 'ani-shukah', altSubjectDev: 'शुकः', altSubjectIast: 'śukaḥ', altSubjectEn: 'parrot', present: true },
  { useAtra: true, subjectId: 'obj-chamasah', subjectDev: 'चमसः', subjectIast: 'camasaḥ', subjectEn: 'spoon', altSubjectId: 'obj-kunchika', altSubjectDev: 'कुञ्चिका', altSubjectIast: 'kuñcikā', altSubjectEn: 'key', present: true },
  { useAtra: false, subjectId: 'ani-ashvah', subjectDev: 'अश्वः', subjectIast: 'aśvaḥ', subjectEn: 'horse', altSubjectId: 'ani-dhenuh', altSubjectDev: 'धेनुः', altSubjectIast: 'dhenuḥ', altSubjectEn: 'cow', present: false },
  { useAtra: false, subjectId: 'obj-syutah', subjectDev: 'स्यूतः', subjectIast: 'syūtaḥ', subjectEn: 'bag', altSubjectId: 'obj-chhatram', altSubjectDev: 'छत्रम्', altSubjectIast: 'chatram', altSubjectEn: 'umbrella', present: false },
  { useAtra: true, subjectId: 'ani-shashakah', subjectDev: 'शशकः', subjectIast: 'śaśakaḥ', subjectEn: 'rabbit', altSubjectId: 'ani-vanarah', altSubjectDev: 'वानरः', altSubjectIast: 'vānaraḥ', altSubjectEn: 'monkey', present: true },
  { useAtra: false, subjectId: 'obj-ghati', subjectDev: 'घटी', subjectIast: 'ghaṭī', subjectEn: 'clock', altSubjectId: 'obj-darpana', altSubjectDev: 'दर्पणः', altSubjectIast: 'darpaṇaḥ', altSubjectEn: 'mirror', present: true },
  { useAtra: false, subjectId: 'ani-simhah', subjectDev: 'सिंहः', subjectIast: 'siṁhaḥ', subjectEn: 'lion', altSubjectId: 'ani-gajah', altSubjectDev: 'गजः', altSubjectIast: 'gajaḥ', altSubjectEn: 'elephant', present: false },
  { useAtra: true, subjectId: 'obj-naukah', subjectDev: 'नौका', subjectIast: 'naukā', subjectEn: 'boat', altSubjectId: 'obj-vimanam', altSubjectDev: 'विमानम्', altSubjectIast: 'vimānam', altSubjectEn: 'airplane', present: false },
  { useAtra: false, subjectId: 'ani-shukah', subjectDev: 'शुकः', subjectIast: 'śukaḥ', subjectEn: 'parrot', altSubjectId: 'ani-mayurah', altSubjectDev: 'मयूरः', altSubjectIast: 'mayūraḥ', altSubjectEn: 'peacock', present: true },
  { useAtra: false, subjectId: 'obj-darpana', subjectDev: 'दर्पणः', subjectIast: 'darpaṇaḥ', subjectEn: 'mirror', altSubjectId: 'obj-ghati', altSubjectDev: 'घटी', altSubjectIast: 'ghaṭī', altSubjectEn: 'clock', present: false },
  { useAtra: true, subjectId: 'ani-vanarah', subjectDev: 'वानरः', subjectIast: 'vānaraḥ', subjectEn: 'monkey', altSubjectId: 'ani-shashakah', altSubjectDev: 'शशकः', altSubjectIast: 'śaśakaḥ', altSubjectEn: 'rabbit', present: true },
  { useAtra: false, subjectId: 'obj-kamalam', subjectDev: 'कमलम्', subjectIast: 'kamalam', subjectEn: 'lotus', altSubjectId: 'obj-patram', altSubjectDev: 'पत्रम्', altSubjectIast: 'patram', altSubjectEn: 'leaf', present: false },
  { useAtra: true, subjectId: 'obj-vrkshah', subjectDev: 'वृक्षः', subjectIast: 'vṛkṣaḥ', subjectEn: 'tree', altSubjectId: 'obj-griham', altSubjectDev: 'गृहम्', altSubjectIast: 'gṛham', altSubjectEn: 'house', present: true },
];

function buildTopic32Questions(): AbhyasaQuestion[] {
  return PRESENCE_SEEDS_32.map((item, i) => {
    const qNum = i + 1;
    const prefixDev = item.useAtra ? 'अत्र ' : '';
    const prefixIast = item.useAtra ? 'atra ' : '';
    const whereEn = item.useAtra ? ' here' : '';
    const prox = item.useAtra ? ('near' as const) : undefined;
    const setting = 'courtyard' as const;

    const presentSent = `आम्, ${prefixDev}${finalMSandhi(item.subjectDev, 'अस्ति।')}`;
    const absentSent = `न, ${prefixDev}${finalMSandhi(item.subjectDev, 'नास्ति।')}`;
    const altPresentSent = `आम्, ${prefixDev}${finalMSandhi(item.altSubjectDev, 'अस्ति।')}`;
    const altAbsentSent = `न, ${prefixDev}${finalMSandhi(item.altSubjectDev, 'नास्ति।')}`;

    const correctSent = item.present ? presentSent : absentSent;
    const oppositeSent = item.present ? absentSent : presentSent;

    const qUrl = `/assets/abhyasa-l9/s-q-t32s-q-${qNum}.webp`;
    const tag = item.useAtra ? 'here' : 'std';
    const optUrl = (yes: boolean, subjId: string) =>
      `/assets/abhyasa-l9/s-opt-${yes ? 'yes' : 'no'}-${tag}-${subjId}.webp`;

    const rawOptions: AbhyasaOption[] = [
      {
        id: `t32s-q${qNum}-a`,
        sentence: correctSent,
        iast: `${item.present ? 'ām' : 'na'}, ${prefixIast}${item.subjectIast} ${item.present ? 'asti' : 'nāsti'}.`,
        englishHint: item.present
          ? `Yes, the ${item.subjectEn} is${whereEn}.`
          : `No, the ${item.subjectEn} is not${whereEn}.`,
        media: {
          type: 'image',
          url: optUrl(item.present, item.subjectId),
          spatialMode: item.present ? 'presence-yes' : 'presence-no',
          proximity: prox,
          subjectId: item.subjectId,
          settingId: setting,
          alt: `${item.subjectEn} ${item.present ? 'present' : 'absent'}${whereEn}`,
          animatedClip: true,
        },
      },
      {
        id: `t32s-q${qNum}-b`,
        sentence: oppositeSent,
        iast: `${item.present ? 'na' : 'ām'}, ${prefixIast}${item.subjectIast} ${item.present ? 'nāsti' : 'asti'}.`,
        englishHint: item.present
          ? `No, the ${item.subjectEn} is not${whereEn}.`
          : `Yes, the ${item.subjectEn} is${whereEn}.`,
        media: {
          type: 'image',
          url: optUrl(!item.present, item.subjectId),
          spatialMode: item.present ? 'presence-no' : 'presence-yes',
          proximity: prox,
          subjectId: item.subjectId,
          settingId: setting,
          alt: `${item.subjectEn} ${item.present ? 'absent' : 'present'}${whereEn}`,
          animatedClip: true,
        },
      },
      {
        id: `t32s-q${qNum}-c`,
        sentence: altPresentSent,
        iast: `ām, ${prefixIast}${item.altSubjectIast} asti.`,
        englishHint: `Yes, the ${item.altSubjectEn} is${whereEn}.`,
        media: {
          type: 'image',
          url: optUrl(true, item.altSubjectId),
          spatialMode: 'presence-yes',
          proximity: prox,
          subjectId: item.altSubjectId,
          settingId: setting,
          alt: `${item.altSubjectEn} present${whereEn}`,
          animatedClip: true,
        },
      },
      {
        id: `t32s-q${qNum}-d`,
        sentence: altAbsentSent,
        iast: `na, ${prefixIast}${item.altSubjectIast} nāsti.`,
        englishHint: `No, the ${item.altSubjectEn} is not${whereEn}.`,
        media: {
          type: 'image',
          url: optUrl(false, item.altSubjectId),
          spatialMode: 'presence-no',
          proximity: prox,
          subjectId: item.altSubjectId,
          settingId: setting,
          alt: `${item.altSubjectEn} absent${whereEn}`,
          animatedClip: true,
        },
      },
    ];

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    const questionSentence = `${prefixDev}${finalMSandhi(item.subjectDev, 'अस्ति वा?')}`;
    return {
      id: `t32s-q-${qNum}`,
      order: qNum,
      questionSentence,
      questionIast: `${prefixIast}${item.subjectIast} asti vā?`,
      instructionEn: item.present
        ? `Look! The ${item.subjectEn} IS${whereEn}. Choose the matching "आम् ... अस्ति" answer.`
        : `Look! The ${item.subjectEn} is NOT${whereEn}. Choose the matching "न ... नास्ति" answer.`,
      audioText: questionSentence,
      questionMedia: {
        type: 'image',
        url: qUrl,
        spatialMode: item.present ? 'presence-yes' : 'presence-no',
        proximity: prox,
        subjectId: item.subjectId,
        settingId: setting,
        alt: `Clear scene showing ${item.subjectEn} ${item.present ? 'present' : 'absent'}${whereEn}`,
        animatedClip: true,
      },
      options,
      correctIndex,
      grammarNote: item.present
        ? `अस्ति means "is": "${correctSent}"`
        : `नास्ति means "is not": "${correctSent}"`,
    };
  });
}

// =============================================================================
// SECTION 3.3: अत्र, तत्र, कुत्र, अन्यत्र, सर्वत्र (25 Location & Position Scenes)
// =============================================================================

interface LocSeed33 {
  id: string;
  dev: string;
  iast: string;
  en: string;
  modeKey: 'location-here' | 'location-there' | 'location-where' | 'location-elsewhere' | 'location-everywhere';
  setting: AbhyasaBackdropId;
}

const LOC_SEEDS_33: LocSeed33[] = [
  // 18 familiar everyday objects/nature + 7 adorable animals = 25 unique targets
  // Balanced: 6 अत्र, 6 तत्र, 5 कुत्र, 5 अन्यत्र, 3 सर्वत्र (all logically natural & child-true!)
  { id: 'obj-pustakam', dev: 'पुस्तकम्', iast: 'pustakam', en: 'book', modeKey: 'location-here', setting: 'garden' },
  { id: 'obj-griham', dev: 'गृहम्', iast: 'gṛham', en: 'house', modeKey: 'location-there', setting: 'courtyard' },
  { id: 'obj-kandukam', dev: 'कन्दुकः', iast: 'kandukaḥ', en: 'ball', modeKey: 'location-where', setting: 'schoolyard' },
  { id: 'obj-chhatram', dev: 'छत्रम्', iast: 'chatram', en: 'umbrella', modeKey: 'location-elsewhere', setting: 'village' },
  { id: 'obj-vayuh', dev: 'वायुः', iast: 'vāyuḥ', en: 'air', modeKey: 'location-everywhere', setting: 'riverside' },
  { id: 'ani-shunakah', dev: 'शुनकः', iast: 'śunakaḥ', en: 'dog', modeKey: 'location-here', setting: 'park' },
  { id: 'obj-vrkshah', dev: 'वृक्षः', iast: 'vṛkṣaḥ', en: 'tree', modeKey: 'location-there', setting: 'garden' },
  { id: 'obj-lekhani', dev: 'लेखनी', iast: 'lekhanī', en: 'pen', modeKey: 'location-where', setting: 'classroom' },
  { id: 'obj-syutah', dev: 'स्यूतः', iast: 'syūtaḥ', en: 'bag', modeKey: 'location-elsewhere', setting: 'schoolyard' },
  { id: 'obj-phalam', dev: 'फलम्', iast: 'phalam', en: 'fruit', modeKey: 'location-here', setting: 'market' },
  { id: 'ani-dhenuh', dev: 'धेनुः', iast: 'dhenuḥ', en: 'cow', modeKey: 'location-there', setting: 'village' },
  { id: 'obj-kunchika', dev: 'कुञ्चिका', iast: 'kuñcikā', en: 'key', modeKey: 'location-where', setting: 'courtyard' },
  { id: 'ani-bidalah', dev: 'बिडालः', iast: 'biḍālaḥ', en: 'cat', modeKey: 'location-elsewhere', setting: 'park' },
  { id: 'obj-dipah', dev: 'दीपः', iast: 'dīpaḥ', en: 'lamp', modeKey: 'location-here', setting: 'courtyard' },
  { id: 'obj-akasha', dev: 'आकाशः', iast: 'ākāśaḥ', en: 'sky', modeKey: 'location-everywhere', setting: 'riverside' },
  { id: 'ani-gajah', dev: 'गजः', iast: 'gajaḥ', en: 'elephant', modeKey: 'location-there', setting: 'village' },
  { id: 'obj-ghatah', dev: 'घटः', iast: 'ghaṭaḥ', en: 'pot', modeKey: 'location-where', setting: 'market' },
  { id: 'obj-ghati', dev: 'घटी', iast: 'ghaṭī', en: 'clock', modeKey: 'location-elsewhere', setting: 'classroom' },
  { id: 'obj-pushpam', dev: 'पुष्पम्', iast: 'puṣpam', en: 'flower', modeKey: 'location-here', setting: 'garden' },
  { id: 'obj-naukah', dev: 'नौका', iast: 'naukā', en: 'boat', modeKey: 'location-there', setting: 'riverside' },
  { id: 'obj-chamasah', dev: 'चमसः', iast: 'camasaḥ', en: 'spoon', modeKey: 'location-where', setting: 'courtyard' },
  { id: 'ani-mayurah', dev: 'मयूरः', iast: 'mayūraḥ', en: 'peacock', modeKey: 'location-elsewhere', setting: 'garden' },
  { id: 'ani-shashakah', dev: 'शशकः', iast: 'śaśakaḥ', en: 'rabbit', modeKey: 'location-here', setting: 'park' },
  { id: 'ani-ashvah', dev: 'अश्वः', iast: 'aśvaḥ', en: 'horse', modeKey: 'location-there', setting: 'schoolyard' },
  { id: 'obj-prakashah', dev: 'प्रकाशः', iast: 'prakāśaḥ', en: 'light', modeKey: 'location-everywhere', setting: 'village' },
];

const LOC_MODES_33 = [
  { key: 'location-here' as const, short: 'here', word: 'अत्र', iast: 'atra', en: 'here', q: false },
  { key: 'location-there' as const, short: 'there', word: 'तत्र', iast: 'tatra', en: 'there', q: false },
  { key: 'location-where' as const, short: 'where', word: 'कुत्र', iast: 'kutra', en: 'where?', q: true },
  { key: 'location-elsewhere' as const, short: 'else', word: 'अन्यत्र', iast: 'anyatra', en: 'elsewhere', q: false },
  { key: 'location-everywhere' as const, short: 'every', word: 'सर्वत्र', iast: 'sarvatra', en: 'everywhere', q: false },
];

function buildTopic33Questions(): AbhyasaQuestion[] {
  return LOC_SEEDS_33.map((target, i) => {
    const qNum = i + 1;
    const correctLoc = LOC_MODES_33.find((m) => m.key === target.modeKey)!;
    // Choose natural distractors (avoid सर्वत्र distractors on regular toys so options stay realistic)
    const pool =
      correctLoc.key === 'location-everywhere'
        ? LOC_MODES_33.filter((m) => m.key !== correctLoc.key).slice(0, 3)
        : LOC_MODES_33.filter((m) => m.key !== correctLoc.key && m.key !== 'location-everywhere');
    const distractors = pool.slice(0, 3);

    const makeSentence = (loc: (typeof LOC_MODES_33)[number]) => {
      const joined = finalMSandhi(target.dev, loc.word);
      return loc.q ? `${joined} अस्ति?` : `${joined} अस्ति।`;
    };

    const qUrl = `/assets/abhyasa-l10/s-q-t33s-q-${qNum}.webp`;
    const rawOptions: AbhyasaOption[] = [correctLoc, ...distractors].map((loc, idx) => ({
      id: `t33s-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: makeSentence(loc),
      iast: `${target.iast} ${loc.iast} asti${loc.q ? '?' : '.'}`,
      englishHint: loc.q
        ? `Where is the ${target.en}?`
        : `The ${target.en} is ${loc.en}.`,
      media: {
        type: 'image',
        url: `/assets/abhyasa-l10/s-opt-${loc.short}-${target.id}.webp`,
        spatialMode: loc.key,
        subjectId: target.id,
        settingId: target.setting,
        alt: `Scene showing ${target.en} ${loc.en}`,
        animatedClip: true,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    const questionSentence = correctLoc.q
      ? 'प्रश्नः कः?'
      : `${finalMSandhi(target.dev, 'कुत्र')} अस्ति?`;

    return {
      id: `t33s-q-${qNum}`,
      order: qNum,
      questionSentence,
      questionIast: correctLoc.q ? 'praśnaḥ kaḥ?' : `${target.iast} kutra asti?`,
      instructionEn: correctLoc.q
        ? `The boy is looking for the ${target.en}. Pick the matching "कुत्र" question!`
        : `Look at where the ${target.en} is (${correctLoc.en}). Choose the matching sentence!`,
      audioText: questionSentence,
      questionMedia: {
        type: 'image',
        url: qUrl,
        spatialMode: correctLoc.key,
        subjectId: target.id,
        settingId: target.setting,
        alt: `Clear scene showing ${target.en} (${correctLoc.en})`,
        animatedClip: true,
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

interface PossSeed34 {
  ownerId: string;
  ownerEn: string;
  subjectId: string;
  dev: string;
  iast: string;
  en: string;
  altId: string;
  altDev: string;
  altIast: string;
  altEn: string;
  mode: 'far' | 'near' | 'ask';
  setting: AbhyasaBackdropId;
}

const POSS_SEEDS_34: PossSeed34[] = [
  // 25 unique familiar everyday items paired naturally with male owners
  // Balanced: 9 तस्य (far), 9 एतस्य (near), 7 कस्य (ask)
  { ownerId: 'male-balakah', ownerEn: 'boy', subjectId: 'obj-pustakam', dev: 'पुस्तकम्', iast: 'pustakam', en: 'book', altId: 'obj-kandukam', altDev: 'कन्दुकः', altIast: 'kandukaḥ', altEn: 'ball', mode: 'far', setting: 'garden' },
  { ownerId: 'male-shikshakah', ownerEn: 'teacher', subjectId: 'obj-lekhani', dev: 'लेखनी', iast: 'lekhanī', en: 'pen', altId: 'obj-pustakam', altDev: 'पुस्तकम्', altIast: 'pustakam', altEn: 'book', mode: 'near', setting: 'classroom' },
  { ownerId: 'male-kridakah', ownerEn: 'player', subjectId: 'obj-kandukam', dev: 'कन्दुकः', iast: 'kandukaḥ', en: 'ball', altId: 'obj-chhatram', altDev: 'छत्रम्', altIast: 'chatram', altEn: 'umbrella', mode: 'ask', setting: 'schoolyard' },
  { ownerId: 'male-krishakah', ownerEn: 'farmer', subjectId: 'obj-phalam', dev: 'फलम्', iast: 'phalam', en: 'fruit', altId: 'obj-ghatah', altDev: 'घटः', altIast: 'ghaṭaḥ', altEn: 'pot', mode: 'far', setting: 'village' },
  { ownerId: 'male-balakah', ownerEn: 'boy', subjectId: 'obj-syutah', dev: 'स्यूतः', iast: 'syūtaḥ', en: 'bag', altId: 'obj-lekhani', altDev: 'लेखनी', altIast: 'lekhanī', altEn: 'pen', mode: 'near', setting: 'courtyard' },
  { ownerId: 'male-vaidyah', ownerEn: 'doctor', subjectId: 'obj-chhatram', dev: 'छत्रम्', iast: 'chatram', en: 'umbrella', altId: 'obj-ghati', altDev: 'घटी', altIast: 'ghaṭī', altEn: 'clock', mode: 'ask', setting: 'park' },
  { ownerId: 'male-chalakah', ownerEn: 'driver', subjectId: 'obj-vahanam', dev: 'वाहनम्', iast: 'vāhanam', en: 'car', altId: 'obj-kunchika', altDev: 'कुञ्चिका', altIast: 'kuñcikā', altEn: 'key', mode: 'far', setting: 'market' },
  { ownerId: 'male-pachakah', ownerEn: 'chef', subjectId: 'obj-chamasah', dev: 'चमसः', iast: 'camasaḥ', en: 'spoon', altId: 'obj-phalam', altDev: 'फलम्', altIast: 'phalam', altEn: 'fruit', mode: 'near', setting: 'courtyard' },
  { ownerId: 'male-arakshakah', ownerEn: 'police officer', subjectId: 'obj-kunchika', dev: 'कुञ्चिका', iast: 'kuñcikā', en: 'key', altId: 'obj-dipah', altDev: 'दीपः', altIast: 'dīpaḥ', altEn: 'lamp', mode: 'ask', setting: 'village' },
  { ownerId: 'male-chitrakarah', ownerEn: 'painter', subjectId: 'obj-chitram', dev: 'चित्रम्', iast: 'citram', en: 'picture', altId: 'obj-pushpam', altDev: 'पुष्पम्', altIast: 'puṣpam', altEn: 'flower', mode: 'far', setting: 'classroom' },
  { ownerId: 'male-gayakah', ownerEn: 'singer', subjectId: 'obj-mala', dev: 'माला', iast: 'mālā', en: 'garland', altId: 'obj-pushpam', altDev: 'पुष्पम्', altIast: 'puṣpam', altEn: 'flower', mode: 'near', setting: 'garden' },
  { ownerId: 'male-shikshakah', ownerEn: 'teacher', subjectId: 'obj-ghati', dev: 'घटी', iast: 'ghaṭī', en: 'clock', altId: 'obj-syutah', altDev: 'स्यूतः', altIast: 'syūtaḥ', altEn: 'bag', mode: 'ask', setting: 'schoolyard' },
  { ownerId: 'male-krishakah', ownerEn: 'farmer', subjectId: 'obj-ghatah', dev: 'घटः', iast: 'ghaṭaḥ', en: 'pot', altId: 'obj-phalam', altDev: 'फलम्', altIast: 'phalam', altEn: 'fruit', mode: 'far', setting: 'riverside' },
  { ownerId: 'male-sainikah', ownerEn: 'soldier', subjectId: 'obj-dipah', dev: 'दीपः', iast: 'dīpaḥ', en: 'lamp', altId: 'obj-vastram', altDev: 'वस्त्रम्', altIast: 'vastram', altEn: 'cloth', mode: 'near', setting: 'courtyard' },
  { ownerId: 'male-balakah', ownerEn: 'boy', subjectId: 'obj-naukah', dev: 'नौका', iast: 'naukā', en: 'boat', altId: 'obj-kandukam', altDev: 'कन्दुकः', altIast: 'kandukaḥ', altEn: 'ball', mode: 'ask', setting: 'riverside' },
  { ownerId: 'male-lekhakah', ownerEn: 'writer', subjectId: 'obj-asanam', dev: 'आसनम्', iast: 'āsanam', en: 'chair', altId: 'obj-pustakam', altDev: 'पुस्तकम्', altIast: 'pustakam', altEn: 'book', mode: 'far', setting: 'classroom' },
  { ownerId: 'male-chitrakarah', ownerEn: 'painter', subjectId: 'obj-pushpam', dev: 'पुष्पम्', iast: 'puṣpam', en: 'flower', altId: 'obj-kamalam', altDev: 'कमलम्', altIast: 'kamalam', altEn: 'lotus', mode: 'near', setting: 'park' },
  { ownerId: 'male-chalakah', ownerEn: 'driver', subjectId: 'obj-chakram', dev: 'चक्रम्', iast: 'cakram', en: 'wheel', altId: 'obj-vahanam', altDev: 'वाहनम्', altIast: 'vāhanam', altEn: 'car', mode: 'ask', setting: 'market' },
  { ownerId: 'male-kridakah', ownerEn: 'player', subjectId: 'obj-vastram', dev: 'वस्त्रम्', iast: 'vastram', en: 'cloth', altId: 'obj-kandukam', altDev: 'कन्दुकः', altIast: 'kandukaḥ', altEn: 'ball', mode: 'far', setting: 'park' },
  { ownerId: 'male-vaijnanikah', ownerEn: 'scientist', subjectId: 'obj-vyajanam', dev: 'व्यजनम्', iast: 'vyajanam', en: 'fan', altId: 'obj-dipah', altDev: 'दीपः', altIast: 'dīpaḥ', altEn: 'lamp', mode: 'near', setting: 'classroom' },
  { ownerId: 'male-gayakah', ownerEn: 'singer', subjectId: 'obj-kamalam', dev: 'कमलम्', iast: 'kamalam', en: 'lotus', altId: 'obj-mala', altDev: 'माला', altIast: 'mālā', altEn: 'garland', mode: 'ask', setting: 'riverside' },
  { ownerId: 'male-vaidyah', ownerEn: 'doctor', subjectId: 'obj-griham', dev: 'गृहम्', iast: 'gṛham', en: 'house', altId: 'obj-chhatram', altDev: 'छत्रम्', altIast: 'chatram', altEn: 'umbrella', mode: 'far', setting: 'village' },
  { ownerId: 'male-arakshakah', ownerEn: 'police officer', subjectId: 'obj-darpana', dev: 'दर्पणः', iast: 'darpaṇaḥ', en: 'mirror', altId: 'obj-ghati', altDev: 'घटी', altIast: 'ghaṭī', altEn: 'clock', mode: 'near', setting: 'courtyard' },
  { ownerId: 'male-pachakah', ownerEn: 'chef', subjectId: 'obj-bhojanam', dev: 'भोजनम्', iast: 'bhojanam', en: 'food', altId: 'obj-chamasah', altDev: 'चमसः', altIast: 'camasaḥ', altEn: 'spoon', mode: 'far', setting: 'market' },
  { ownerId: 'male-sainikah', ownerEn: 'soldier', subjectId: 'obj-jalam', dev: 'जलम्', iast: 'jalam', en: 'water', altId: 'obj-ghatah', altDev: 'घटः', altIast: 'ghaṭaḥ', altEn: 'pot', mode: 'near', setting: 'garden' },
];

function buildTopic34Questions(): AbhyasaQuestion[] {
  return POSS_SEEDS_34.map((s, i) => {
    const qNum = i + 1;
    const qId = `t34s-q-${qNum}`;
    const qUrl = `/assets/abhyasa-l11/s-q-${qId}.webp`;
    const optUrl = (kind: 'far' | 'near' | 'ask', subjId: string) =>
      kind === 'ask'
        ? `/assets/abhyasa-l11/s-opt-ask-${s.setting}-${subjId}.webp`
        : `/assets/abhyasa-l11/s-opt-${kind}-${s.setting}-${s.ownerId}-${subjId}.webp`;

    if (s.mode === 'far') {
      const correctSent = `तस्य ${finalMSandhi(s.dev, 'अस्ति।')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t34s-q${qNum}-a`,
          sentence: correctSent,
          iast: `tasya ${s.iast} asti.`,
          englishHint: `That is his (far) ${s.en}.`,
          media: { type: 'image', url: optUrl('far', s.subjectId), spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Far ${s.ownerEn} with ${s.en}`, animatedClip: true },
        },
        {
          id: `t34s-q${qNum}-b`,
          sentence: `एतस्य ${finalMSandhi(s.dev, 'अस्ति।')}`,
          iast: `etasya ${s.iast} asti.`,
          englishHint: `This is his (near) ${s.en}.`,
          media: { type: 'image', url: optUrl('near', s.subjectId), spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Nearby ${s.ownerEn} with ${s.en}`, animatedClip: true },
        },
        {
          id: `t34s-q${qNum}-c`,
          sentence: `कस्य ${finalMSandhi(s.dev, 'अस्ति?')}`,
          iast: `kasya ${s.iast} asti?`,
          englishHint: `Whose ${s.en} is it?`,
          media: { type: 'image', url: optUrl('ask', s.subjectId), spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: s.subjectId, settingId: s.setting, alt: `Asking whose ${s.en}`, animatedClip: true },
        },
        {
          id: `t34s-q${qNum}-d`,
          sentence: `तस्य ${finalMSandhi(s.altDev, 'अस्ति।')}`,
          iast: `tasya ${s.altIast} asti.`,
          englishHint: `That is his (far) ${s.altEn}.`,
          media: { type: 'image', url: optUrl('far', s.altId), spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.altId, settingId: s.setting, alt: `Far ${s.ownerEn} with ${s.altEn}`, animatedClip: true },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i);
      const qSent = `कस्य ${finalMSandhi(s.dev, 'अस्ति?')}`;
      return {
        id: qId,
        order: qNum,
        questionSentence: qSent,
        questionIast: `kasya ${s.iast} asti?`,
        instructionEn: `The ${s.ownerEn} is FAR away with his ${s.en}. Pick the matching "तस्य" sentence.`,
        audioText: qSent,
        questionMedia: { type: 'image', url: qUrl, spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Far ${s.ownerEn} owning ${s.en}`, animatedClip: true },
        options,
        correctIndex,
        grammarNote: `तस्य means "his" (far away): "${correctSent}"`,
      };
    }

    if (s.mode === 'near') {
      const correctSent = `एतस्य ${finalMSandhi(s.dev, 'अस्ति।')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t34s-q${qNum}-a`,
          sentence: correctSent,
          iast: `etasya ${s.iast} asti.`,
          englishHint: `This is his (near) ${s.en}.`,
          media: { type: 'image', url: optUrl('near', s.subjectId), spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Nearby ${s.ownerEn} with ${s.en}`, animatedClip: true },
        },
        {
          id: `t34s-q${qNum}-b`,
          sentence: `तस्य ${finalMSandhi(s.dev, 'अस्ति।')}`,
          iast: `tasya ${s.iast} asti.`,
          englishHint: `That is his (far) ${s.en}.`,
          media: { type: 'image', url: optUrl('far', s.subjectId), spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Far ${s.ownerEn} with ${s.en}`, animatedClip: true },
        },
        {
          id: `t34s-q${qNum}-c`,
          sentence: `कस्य ${finalMSandhi(s.dev, 'अस्ति?')}`,
          iast: `kasya ${s.iast} asti?`,
          englishHint: `Whose ${s.en} is it?`,
          media: { type: 'image', url: optUrl('ask', s.subjectId), spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: s.subjectId, settingId: s.setting, alt: `Asking whose ${s.en}`, animatedClip: true },
        },
        {
          id: `t34s-q${qNum}-d`,
          sentence: `एतस्य ${finalMSandhi(s.altDev, 'अस्ति।')}`,
          iast: `etasya ${s.altIast} asti.`,
          englishHint: `This is his (near) ${s.altEn}.`,
          media: { type: 'image', url: optUrl('near', s.altId), spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.altId, settingId: s.setting, alt: `Nearby ${s.ownerEn} with ${s.altEn}`, animatedClip: true },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 1);
      const qSent = `कस्य ${finalMSandhi(s.dev, 'अस्ति?')}`;
      return {
        id: qId,
        order: qNum,
        questionSentence: qSent,
        questionIast: `kasya ${s.iast} asti?`,
        instructionEn: `The ${s.ownerEn} is RIGHT HERE nearby with his ${s.en}. Pick the matching "एतस्य" sentence.`,
        audioText: qSent,
        questionMedia: { type: 'image', url: qUrl, spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Nearby ${s.ownerEn} owning ${s.en}`, animatedClip: true },
        options,
        correctIndex,
        grammarNote: `एतस्य means "his" (nearby): "${correctSent}"`,
      };
    }

    // ask (कस्य)
    const correctSent = `कस्य ${finalMSandhi(s.dev, 'अस्ति?')}`;
    const rawOptions: AbhyasaOption[] = [
      {
        id: `t34s-q${qNum}-a`,
        sentence: correctSent,
        iast: `kasya ${s.iast} asti?`,
        englishHint: `Whose ${s.en} is this?`,
        media: { type: 'image', url: optUrl('ask', s.subjectId), spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: s.subjectId, settingId: s.setting, alt: `Asking whose ${s.en}`, animatedClip: true },
      },
      {
        id: `t34s-q${qNum}-b`,
        sentence: `कस्य ${finalMSandhi(s.altDev, 'अस्ति?')}`,
        iast: `kasya ${s.altIast} asti?`,
        englishHint: `Whose ${s.altEn} is this?`,
        media: { type: 'image', url: optUrl('ask', s.altId), spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: s.altId, settingId: s.setting, alt: `Asking whose ${s.altEn}`, animatedClip: true },
      },
      {
        id: `t34s-q${qNum}-c`,
        sentence: `तस्य ${finalMSandhi(s.dev, 'अस्ति।')}`,
        iast: `tasya ${s.iast} asti.`,
        englishHint: `That is his (far) ${s.en}.`,
        media: { type: 'image', url: optUrl('far', s.subjectId), spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Far ${s.ownerEn} with ${s.en}`, animatedClip: true },
      },
      {
        id: `t34s-q${qNum}-d`,
        sentence: `एतस्य ${finalMSandhi(s.dev, 'अस्ति।')}`,
        iast: `etasya ${s.iast} asti.`,
        englishHint: `This is his (near) ${s.en}.`,
        media: { type: 'image', url: optUrl('near', s.subjectId), spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Nearby ${s.ownerEn} with ${s.en}`, animatedClip: true },
      },
    ];
    const { options, correctIndex } = rotateOptions(rawOptions, i + 2);
    return {
      id: qId,
      order: qNum,
      questionSentence: 'प्रश्नः कः?',
      questionIast: 'praśnaḥ kaḥ?',
      instructionEn: `Pick the matching "कस्य" (whose?) question for the ${s.en}!`,
      audioText: 'प्रश्नः कः?',
      questionMedia: { type: 'image', url: qUrl, spatialMode: 'possession-ask', speakerRole: 'boy', subjectId: s.subjectId, settingId: s.setting, alt: `Mystery owner asking whose ${s.en}`, animatedClip: true },
      options,
      correctIndex,
      grammarNote: `कस्य means "whose?": "${correctSent}"`,
    };
  });
}

// =============================================================================
// SECTION 3.5: तस्याः, एतस्याः, कस्याः (25 Feminine Genitive Scenes)
// =============================================================================

interface PossSeed35 {
  ownerId: string;
  ownerEn: string;
  subjectId: string;
  dev: string;
  iast: string;
  en: string;
  altId: string;
  altDev: string;
  altIast: string;
  altEn: string;
  mode: 'far' | 'near' | 'ask';
  setting: AbhyasaBackdropId;
}

const POSS_SEEDS_35: PossSeed35[] = [
  // 25 unique familiar everyday items paired naturally with female owners
  // Balanced: 9 तस्याः (far), 9 एतस्याः (near), 7 कस्याः (ask)
  { ownerId: 'female-balika', ownerEn: 'girl', subjectId: 'obj-pustakam', dev: 'पुस्तकम्', iast: 'pustakam', en: 'book', altId: 'obj-kandukam', altDev: 'कन्दुकः', altIast: 'kandukaḥ', altEn: 'ball', mode: 'far', setting: 'garden' },
  { ownerId: 'female-shikshika', ownerEn: 'teacher', subjectId: 'obj-lekhani', dev: 'लेखनी', iast: 'lekhanī', en: 'pen', altId: 'obj-pustakam', altDev: 'पुस्तकम्', altIast: 'pustakam', altEn: 'book', mode: 'near', setting: 'classroom' },
  { ownerId: 'female-chhatra', ownerEn: 'student', subjectId: 'obj-syutah', dev: 'स्यूतः', iast: 'syūtaḥ', en: 'bag', altId: 'obj-lekhani', altDev: 'लेखनी', altIast: 'lekhanī', altEn: 'pen', mode: 'ask', setting: 'schoolyard' },
  { ownerId: 'female-pachika', ownerEn: 'chef', subjectId: 'obj-chamasah', dev: 'चमसः', iast: 'camasaḥ', en: 'spoon', altId: 'obj-bhojanam', altDev: 'भोजनम्', altIast: 'bhojanam', altEn: 'food', mode: 'far', setting: 'courtyard' },
  { ownerId: 'female-malini', ownerEn: 'gardener', subjectId: 'obj-pushpam', dev: 'पुष्पम्', iast: 'puṣpam', en: 'flower', altId: 'obj-kamalam', altDev: 'कमलम्', altIast: 'kamalam', altEn: 'lotus', mode: 'near', setting: 'garden' },
  { ownerId: 'female-sakhi', ownerEn: 'friend', subjectId: 'obj-kandukam', dev: 'कन्दुकः', iast: 'kandukaḥ', en: 'ball', altId: 'obj-chhatram', altDev: 'छत्रम्', altIast: 'chatram', altEn: 'umbrella', mode: 'ask', setting: 'park' },
  { ownerId: 'female-vaidya', ownerEn: 'doctor', subjectId: 'obj-chhatram', dev: 'छत्रम्', iast: 'chatram', en: 'umbrella', altId: 'obj-ghati', altDev: 'घटी', altIast: 'ghaṭī', altEn: 'clock', mode: 'far', setting: 'village' },
  { ownerId: 'female-gayika', ownerEn: 'singer', subjectId: 'obj-mala', dev: 'माला', iast: 'mālā', en: 'garland', altId: 'obj-pushpam', altDev: 'पुष्पम्', altIast: 'puṣpam', altEn: 'flower', mode: 'near', setting: 'courtyard' },
  { ownerId: 'female-mata', ownerEn: 'mother', subjectId: 'obj-kunchika', dev: 'कुञ्चिका', iast: 'kuñcikā', en: 'key', altId: 'obj-dipah', altDev: 'दीपः', altIast: 'dīpaḥ', altEn: 'lamp', mode: 'ask', setting: 'market' },
  { ownerId: 'female-chitrakartri', ownerEn: 'painter', subjectId: 'obj-chitram', dev: 'चित्रम्', iast: 'citram', en: 'picture', altId: 'obj-pushpam', altDev: 'पुष्पम्', altIast: 'puṣpam', altEn: 'flower', mode: 'far', setting: 'classroom' },
  { ownerId: 'female-nartaki', ownerEn: 'dancer', subjectId: 'obj-vastram', dev: 'वस्त्रम्', iast: 'vastram', en: 'cloth', altId: 'obj-mala', altDev: 'माला', altIast: 'mālā', altEn: 'garland', mode: 'near', setting: 'schoolyard' },
  { ownerId: 'female-pitamahi', ownerEn: 'grandmother', subjectId: 'obj-ghati', dev: 'घटी', iast: 'ghaṭī', en: 'clock', altId: 'obj-dipah', altDev: 'दीपः', altIast: 'dīpaḥ', altEn: 'lamp', mode: 'ask', setting: 'courtyard' },
  { ownerId: 'female-bhagini', ownerEn: 'sister', subjectId: 'obj-darpana', dev: 'दर्पणः', iast: 'darpaṇaḥ', en: 'mirror', altId: 'obj-vastram', altDev: 'वस्त्रम्', altIast: 'vastram', altEn: 'cloth', mode: 'far', setting: 'village' },
  { ownerId: 'female-lekhika', ownerEn: 'writer', subjectId: 'obj-asanam', dev: 'आसनम्', iast: 'āsanam', en: 'chair', altId: 'obj-pustakam', altDev: 'पुस्तकम्', altIast: 'pustakam', altEn: 'book', mode: 'near', setting: 'classroom' },
  { ownerId: 'female-rajni', ownerEn: 'queen', subjectId: 'obj-vahanam', dev: 'वाहनम्', iast: 'vāhanam', en: 'car', altId: 'obj-griham', altDev: 'गृहम्', altIast: 'gṛham', altEn: 'house', mode: 'ask', setting: 'market' },
  { ownerId: 'female-mata', ownerEn: 'mother', subjectId: 'obj-bhojanam', dev: 'भोजनम्', iast: 'bhojanam', en: 'food', altId: 'obj-phalam', altDev: 'फलम्', altIast: 'phalam', altEn: 'fruit', mode: 'far', setting: 'courtyard' },
  { ownerId: 'female-pachika', ownerEn: 'chef', subjectId: 'obj-jalam', dev: 'जलम्', iast: 'jalam', en: 'water', altId: 'obj-ghatah', altDev: 'घटः', altIast: 'ghaṭaḥ', altEn: 'pot', mode: 'near', setting: 'market' },
  { ownerId: 'female-balika', ownerEn: 'girl', subjectId: 'obj-phalam', dev: 'फलम्', iast: 'phalam', en: 'fruit', altId: 'obj-bhojanam', altDev: 'भोजनम्', altIast: 'bhojanam', altEn: 'food', mode: 'ask', setting: 'garden' },
  { ownerId: 'female-sevika', ownerEn: 'helper', subjectId: 'obj-ghatah', dev: 'घटः', iast: 'ghaṭaḥ', en: 'pot', altId: 'obj-jalam', altDev: 'जलम्', altIast: 'jalam', altEn: 'water', mode: 'far', setting: 'riverside' },
  { ownerId: 'female-pitamahi', ownerEn: 'grandmother', subjectId: 'obj-dipah', dev: 'दीपः', iast: 'dīpaḥ', en: 'lamp', altId: 'obj-mala', altDev: 'माला', altIast: 'mālā', altEn: 'garland', mode: 'near', setting: 'village' },
  { ownerId: 'female-sakhi', ownerEn: 'friend', subjectId: 'obj-naukah', dev: 'नौका', iast: 'naukā', en: 'boat', altId: 'obj-kandukam', altDev: 'कन्दुकः', altIast: 'kandukaḥ', altEn: 'ball', mode: 'ask', setting: 'riverside' },
  { ownerId: 'female-adhyapika', ownerEn: 'teacher', subjectId: 'obj-vyajanam', dev: 'व्यजनम्', iast: 'vyajanam', en: 'fan', altId: 'obj-asanam', altDev: 'आसनम्', altIast: 'āsanam', altEn: 'chair', mode: 'far', setting: 'classroom' },
  { ownerId: 'female-malini', ownerEn: 'gardener', subjectId: 'obj-kamalam', dev: 'कमलम्', iast: 'kamalam', en: 'lotus', altId: 'obj-pushpam', altDev: 'पुष्पम्', altIast: 'puṣpam', altEn: 'flower', mode: 'near', setting: 'riverside' },
  { ownerId: 'female-rajni', ownerEn: 'queen', subjectId: 'obj-griham', dev: 'गृहम्', iast: 'gṛham', en: 'house', altId: 'obj-vahanam', altDev: 'वाहनम्', altIast: 'vāhanam', altEn: 'car', mode: 'far', setting: 'park' },
  { ownerId: 'female-malini', ownerEn: 'gardener', subjectId: 'obj-patram', dev: 'पत्रम्', iast: 'patram', en: 'leaf', altId: 'obj-pushpam', altDev: 'पुष्पम्', altIast: 'puṣpam', altEn: 'flower', mode: 'near', setting: 'garden' },
];

function buildTopic35Questions(): AbhyasaQuestion[] {
  return POSS_SEEDS_35.map((s, i) => {
    const qNum = i + 1;
    const qId = `t35s-q-${qNum}`;
    const qUrl = `/assets/abhyasa-l12/s-q-${qId}.webp`;
    const optUrl = (kind: 'far' | 'near' | 'ask', subjId: string) =>
      kind === 'ask'
        ? `/assets/abhyasa-l12/s-opt-ask-${s.setting}-${subjId}.webp`
        : `/assets/abhyasa-l12/s-opt-${kind}-${s.setting}-${s.ownerId}-${subjId}.webp`;

    if (s.mode === 'far') {
      const correctSent = `तस्याः ${finalMSandhi(s.dev, 'अस्ति।')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t35s-q${qNum}-a`,
          sentence: correctSent,
          iast: `tasyāḥ ${s.iast} asti.`,
          englishHint: `That is her (far) ${s.en}.`,
          media: { type: 'image', url: optUrl('far', s.subjectId), spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Far ${s.ownerEn} with ${s.en}`, animatedClip: true },
        },
        {
          id: `t35s-q${qNum}-b`,
          sentence: `एतस्याः ${finalMSandhi(s.dev, 'अस्ति।')}`,
          iast: `etasyāḥ ${s.iast} asti.`,
          englishHint: `This is her (near) ${s.en}.`,
          media: { type: 'image', url: optUrl('near', s.subjectId), spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Nearby ${s.ownerEn} with ${s.en}`, animatedClip: true },
        },
        {
          id: `t35s-q${qNum}-c`,
          sentence: `कस्याः ${finalMSandhi(s.dev, 'अस्ति?')}`,
          iast: `kasyāḥ ${s.iast} asti?`,
          englishHint: `Whose ${s.en} is it?`,
          media: { type: 'image', url: optUrl('ask', s.subjectId), spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: s.subjectId, settingId: s.setting, alt: `Asking whose ${s.en}`, animatedClip: true },
        },
        {
          id: `t35s-q${qNum}-d`,
          sentence: `तस्याः ${finalMSandhi(s.altDev, 'अस्ति।')}`,
          iast: `tasyāḥ ${s.altIast} asti.`,
          englishHint: `That is her (far) ${s.altEn}.`,
          media: { type: 'image', url: optUrl('far', s.altId), spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.altId, settingId: s.setting, alt: `Far ${s.ownerEn} with ${s.altEn}`, animatedClip: true },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i);
      const qSent = `कस्याः ${finalMSandhi(s.dev, 'अस्ति?')}`;
      return {
        id: qId,
        order: qNum,
        questionSentence: qSent,
        questionIast: `kasyāḥ ${s.iast} asti?`,
        instructionEn: `The ${s.ownerEn} is FAR away with her ${s.en}. Pick the matching "तस्याः" sentence.`,
        audioText: qSent,
        questionMedia: { type: 'image', url: qUrl, spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Far ${s.ownerEn} owning ${s.en}`, animatedClip: true },
        options,
        correctIndex,
        grammarNote: `तस्याः means "her" (far away): "${correctSent}"`,
      };
    }

    if (s.mode === 'near') {
      const correctSent = `एतस्याः ${finalMSandhi(s.dev, 'अस्ति।')}`;
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t35s-q${qNum}-a`,
          sentence: correctSent,
          iast: `etasyāḥ ${s.iast} asti.`,
          englishHint: `This is her (near) ${s.en}.`,
          media: { type: 'image', url: optUrl('near', s.subjectId), spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Nearby ${s.ownerEn} with ${s.en}`, animatedClip: true },
        },
        {
          id: `t35s-q${qNum}-b`,
          sentence: `तस्याः ${finalMSandhi(s.dev, 'अस्ति।')}`,
          iast: `tasyāḥ ${s.iast} asti.`,
          englishHint: `That is her (far) ${s.en}.`,
          media: { type: 'image', url: optUrl('far', s.subjectId), spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Far ${s.ownerEn} with ${s.en}`, animatedClip: true },
        },
        {
          id: `t35s-q${qNum}-c`,
          sentence: `कस्याः ${finalMSandhi(s.dev, 'अस्ति?')}`,
          iast: `kasyāḥ ${s.iast} asti?`,
          englishHint: `Whose ${s.en} is it?`,
          media: { type: 'image', url: optUrl('ask', s.subjectId), spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: s.subjectId, settingId: s.setting, alt: `Asking whose ${s.en}`, animatedClip: true },
        },
        {
          id: `t35s-q${qNum}-d`,
          sentence: `एतस्याः ${finalMSandhi(s.altDev, 'अस्ति।')}`,
          iast: `etasyāḥ ${s.altIast} asti.`,
          englishHint: `This is her (near) ${s.altEn}.`,
          media: { type: 'image', url: optUrl('near', s.altId), spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.altId, settingId: s.setting, alt: `Nearby ${s.ownerEn} with ${s.altEn}`, animatedClip: true },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 1);
      const qSent = `कस्याः ${finalMSandhi(s.dev, 'अस्ति?')}`;
      return {
        id: qId,
        order: qNum,
        questionSentence: qSent,
        questionIast: `kasyāḥ ${s.iast} asti?`,
        instructionEn: `The ${s.ownerEn} is RIGHT HERE nearby with her ${s.en}. Pick the matching "एतस्याः" sentence.`,
        audioText: qSent,
        questionMedia: { type: 'image', url: qUrl, spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Nearby ${s.ownerEn} owning ${s.en}`, animatedClip: true },
        options,
        correctIndex,
        grammarNote: `एतस्याः means "her" (nearby): "${correctSent}"`,
      };
    }

    // ask (कस्याः)
    const correctSent = `कस्याः ${finalMSandhi(s.dev, 'अस्ति?')}`;
    const rawOptions: AbhyasaOption[] = [
      {
        id: `t35s-q${qNum}-a`,
        sentence: correctSent,
        iast: `kasyāḥ ${s.iast} asti?`,
        englishHint: `Whose ${s.en} is this?`,
        media: { type: 'image', url: optUrl('ask', s.subjectId), spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: s.subjectId, settingId: s.setting, alt: `Asking whose ${s.en}`, animatedClip: true },
      },
      {
        id: `t35s-q${qNum}-b`,
        sentence: `कस्याः ${finalMSandhi(s.altDev, 'अस्ति?')}`,
        iast: `kasyāḥ ${s.altIast} asti?`,
        englishHint: `Whose ${s.altEn} is this?`,
        media: { type: 'image', url: optUrl('ask', s.altId), spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: s.altId, settingId: s.setting, alt: `Asking whose ${s.altEn}`, animatedClip: true },
      },
      {
        id: `t35s-q${qNum}-c`,
        sentence: `तस्याः ${finalMSandhi(s.dev, 'अस्ति।')}`,
        iast: `tasyāḥ ${s.iast} asti.`,
        englishHint: `That is her (far) ${s.en}.`,
        media: { type: 'image', url: optUrl('far', s.subjectId), spatialMode: 'possession', proximity: 'far', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Far ${s.ownerEn} with ${s.en}`, animatedClip: true },
      },
      {
        id: `t35s-q${qNum}-d`,
        sentence: `एतस्याः ${finalMSandhi(s.dev, 'अस्ति।')}`,
        iast: `etasyāḥ ${s.iast} asti.`,
        englishHint: `This is her (near) ${s.en}.`,
        media: { type: 'image', url: optUrl('near', s.subjectId), spatialMode: 'possession', proximity: 'near', ownerId: s.ownerId, subjectId: s.subjectId, settingId: s.setting, alt: `Nearby ${s.ownerEn} with ${s.en}`, animatedClip: true },
      },
    ];
    const { options, correctIndex } = rotateOptions(rawOptions, i + 2);
    return {
      id: qId,
      order: qNum,
      questionSentence: 'प्रश्नः कः?',
      questionIast: 'praśnaḥ kaḥ?',
      instructionEn: `Pick the matching "कस्याः" (whose?) question for the ${s.en}!`,
      audioText: 'प्रश्नः कः?',
      questionMedia: { type: 'image', url: qUrl, spatialMode: 'possession-ask', speakerRole: 'girl', subjectId: s.subjectId, settingId: s.setting, alt: `Mystery female owner asking whose ${s.en}`, animatedClip: true },
      options,
      correctIndex,
      grammarNote: `कस्याः means "whose?" (female): "${correctSent}"`,
    };
  });
}

// =============================================================================
// SECTION 3.6: रामः – रामस्य, पुस्तकम् – पुस्तकस्य (25 Masc/Neuter Genitive Pairs)
// =============================================================================

interface GenPair36 {
  ownerId: string;
  nomDev: string;
  nomIast?: string;
  genDev: string;
  genIast: string;
  ownerEn: string;
  itemId: string;
  itemDev: string;
  itemIast: string;
  itemEn: string;
}

const GEN_PAIRS_36: GenPair36[] = [
  { ownerId: 'male-balakah', nomDev: 'रामः', nomIast: 'rāmaḥ', genDev: 'रामस्य', genIast: 'rāmasya', ownerEn: 'Rāma', itemId: 'obj-kandukam', itemDev: 'कन्दुकः', itemIast: 'kandukaḥ', itemEn: 'ball' },
  { ownerId: 'obj-pustakam', nomDev: 'पुस्तकम्', nomIast: 'pustakam', genDev: 'पुस्तकस्य', genIast: 'pustakasya', ownerEn: 'book', itemId: 'obj-chitram', itemDev: 'चित्रम्', itemIast: 'citram', itemEn: 'picture' },
  { ownerId: 'male-shikshakah', nomDev: 'शिक्षकः', nomIast: 'śikṣakaḥ', genDev: 'शिक्षकस्य', genIast: 'śikṣakasya', ownerEn: 'teacher', itemId: 'obj-lekhani', itemDev: 'लेखनी', itemIast: 'lekhanī', itemEn: 'pen' },
  { ownerId: 'obj-vahanam', nomDev: 'वाहनम्', nomIast: 'vāhanam', genDev: 'वाहनस्य', genIast: 'vāhanasya', ownerEn: 'car', itemId: 'obj-chakram', itemDev: 'चक्रम्', itemIast: 'cakram', itemEn: 'wheel' },
  { ownerId: 'male-vaidyah', nomDev: 'वैद्यः', nomIast: 'vaidyaḥ', genDev: 'वैद्यस्य', genIast: 'vaidyasya', ownerEn: 'doctor', itemId: 'obj-syutah', itemDev: 'स्यूतः', itemIast: 'syūtaḥ', itemEn: 'bag' },
  { ownerId: 'obj-griham', nomDev: 'गृहम्', nomIast: 'gṛham', genDev: 'गृहस्य', genIast: 'gṛhasya', ownerEn: 'house', itemId: 'obj-dvaram', itemDev: 'द्वारम्', itemIast: 'dvāram', itemEn: 'door' },
  { ownerId: 'male-krishakah', nomDev: 'कृषकः', nomIast: 'kṛṣakaḥ', genDev: 'कृषकस्य', genIast: 'kṛṣakasya', ownerEn: 'farmer', itemId: 'obj-phalam', itemDev: 'फलम्', itemIast: 'phalam', itemEn: 'fruit' },
  { ownerId: 'obj-vrkshah', nomDev: 'वृक्षः', nomIast: 'vṛkṣaḥ', genDev: 'वृक्षस्य', genIast: 'vṛkṣasya', ownerEn: 'tree', itemId: 'obj-patram', itemDev: 'पत्रम्', itemIast: 'patram', itemEn: 'leaf' },
  { ownerId: 'male-gayakah', nomDev: 'गायकः', nomIast: 'gāyakaḥ', genDev: 'गायकस्य', genIast: 'gāyakasya', ownerEn: 'singer', itemId: 'obj-mala', itemDev: 'माला', itemIast: 'mālā', itemEn: 'garland' },
  { ownerId: 'obj-mandiram', nomDev: 'मन्दिरम्', nomIast: 'mandiram', genDev: 'मन्दिरस्य', genIast: 'mandirasya', ownerEn: 'temple', itemId: 'obj-dipah', itemDev: 'दीपः', itemIast: 'dīpaḥ', itemEn: 'lamp' },
  { ownerId: 'male-lekhakah', nomDev: 'लेखकः', nomIast: 'lekhakaḥ', genDev: 'लेखकस्य', genIast: 'lekhakasya', ownerEn: 'writer', itemId: 'obj-upanetram', itemDev: 'उपनेत्रम्', itemIast: 'upanetram', itemEn: 'eyeglasses' },
  { ownerId: 'obj-udyanam', nomDev: 'उद्यानम्', nomIast: 'udyānam', genDev: 'उद्यानस्य', genIast: 'udyānasya', ownerEn: 'garden', itemId: 'obj-pushpam', itemDev: 'पुष्पम्', itemIast: 'puṣpam', itemEn: 'flower' },
  { ownerId: 'male-pachakah', nomDev: 'पाचकः', nomIast: 'pācakaḥ', genDev: 'पाचकस्य', genIast: 'pācakasya', ownerEn: 'chef', itemId: 'obj-chamasah', itemDev: 'चमसः', itemIast: 'camasaḥ', itemEn: 'spoon' },
  { ownerId: 'obj-ghatah', nomDev: 'घटः', nomIast: 'ghaṭaḥ', genDev: 'घटस्य', genIast: 'ghaṭasya', ownerEn: 'water pot', itemId: 'obj-jalam', itemDev: 'जलम्', itemIast: 'jalam', itemEn: 'water' },
  { ownerId: 'male-chalakah', nomDev: 'चालकः', nomIast: 'cālakaḥ', genDev: 'चालकस्य', genIast: 'cālakasya', ownerEn: 'driver', itemId: 'obj-vahanam', itemDev: 'वाहनम्', itemIast: 'vāhanam', itemEn: 'car' },
  { ownerId: 'obj-syutah', nomDev: 'स्यूतः', nomIast: 'syūtaḥ', genDev: 'स्यूतस्य', genIast: 'syūtasya', ownerEn: 'school bag', itemId: 'obj-pustakam', itemDev: 'पुस्तकम्', itemIast: 'pustakam', itemEn: 'book' },
  { ownerId: 'male-chitrakarah', nomDev: 'चित्रकारः', nomIast: 'citrakāraḥ', genDev: 'चित्रकारस्य', genIast: 'citrakārasya', ownerEn: 'painter', itemId: 'obj-chitram', itemDev: 'चित्रम्', itemIast: 'citram', itemEn: 'painting' },
  { ownerId: 'obj-kamalam', nomDev: 'कमलम्', nomIast: 'kamalam', genDev: 'कमलस्य', genIast: 'kamalasya', ownerEn: 'lotus', itemId: 'obj-patram', itemDev: 'पत्रम्', itemIast: 'patram', itemEn: 'leaf' },
  { ownerId: 'male-raja', nomDev: 'नृपः', nomIast: 'nṛpaḥ', genDev: 'नृपस्य', genIast: 'nṛpasya', ownerEn: 'king', itemId: 'obj-asanam', itemDev: 'आसनम्', itemIast: 'āsanam', itemEn: 'seat' },
  { ownerId: 'obj-patram-vessel', nomDev: 'पात्रम्', nomIast: 'pātram', genDev: 'पात्रस्य', genIast: 'pātrasya', ownerEn: 'bowl', itemId: 'obj-bhojanam', itemDev: 'भोजनम्', itemIast: 'bhojanam', itemEn: 'meal' },
  { ownerId: 'male-arakshakah', nomDev: 'आरक्षकः', nomIast: 'ārakṣakaḥ', genDev: 'आरक्षकस्य', genIast: 'ārakṣakasya', ownerEn: 'police officer', itemId: 'obj-kunchika', itemDev: 'कुञ्चिका', itemIast: 'kuñcikā', itemEn: 'key' },
  { ownerId: 'obj-vimanam', nomDev: 'विमानम्', nomIast: 'vimānam', genDev: 'विमानस्य', genIast: 'vimānasya', ownerEn: 'airplane', itemId: 'obj-chakram', itemDev: 'चक्रम्', itemIast: 'cakram', itemEn: 'wheel' },
  { ownerId: 'male-sevakah', nomDev: 'सेवकः', nomIast: 'sevakaḥ', genDev: 'सेवकस्य', genIast: 'sevakasya', ownerEn: 'helper', itemId: 'obj-chhatram', itemDev: 'छत्रम्', itemIast: 'chatram', itemEn: 'umbrella' },
  { ownerId: 'male-sainikah', nomDev: 'सैनिकः', nomIast: 'sainikaḥ', genDev: 'सैनिकस्य', genIast: 'sainikasya', ownerEn: 'soldier', itemId: 'obj-ghati', itemDev: 'घटी', itemIast: 'ghaṭī', itemEn: 'watch' },
  { ownerId: 'male-takshakah', nomDev: 'तक्षकः', nomIast: 'takṣakaḥ', genDev: 'तक्षकस्य', genIast: 'takṣakasya', ownerEn: 'carpenter', itemId: 'obj-utpithika', itemDev: 'उत्पीठिका', itemIast: 'utpīṭhikā', itemEn: 'table' },
];

function pickDistinctDistractors36(index: number): [GenPair36, GenPair36, GenPair36] {
  const chosen: GenPair36[] = [GEN_PAIRS_36[index]];
  const usedItems = new Set<string>([GEN_PAIRS_36[index].itemId]);
  const usedOwners = new Set<string>([GEN_PAIRS_36[index].ownerId]);
  const offsets = [5, 11, 17, 7, 13, 19, 3, 9, 15, 21, 2, 4, 6, 8, 10, 12];
  for (const off of offsets) {
    if (chosen.length === 4) break;
    const cand = GEN_PAIRS_36[(index + off) % GEN_PAIRS_36.length];
    if (usedOwners.has(cand.ownerId) || usedItems.has(cand.itemId)) continue;
    chosen.push(cand);
    usedOwners.add(cand.ownerId);
    usedItems.add(cand.itemId);
  }
  return [chosen[1], chosen[2], chosen[3]];
}

function buildTopic36Questions(): AbhyasaQuestion[] {
  return GEN_PAIRS_36.map((pair, i) => {
    const qNum = i + 1;
    const qId = `t36s-q-${qNum}`;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const [d1, d2, d3] = pickDistinctDistractors36(i);
    const optUrl = (p: GenPair36) =>
      `/assets/abhyasa-l13/s-opt-pair-${setting}-${p.ownerId}-${p.itemId}.webp`;
    const qUrl = `/assets/abhyasa-l13/s-q-${qId}.webp`;

    const makeSent = (p: GenPair36) => `${p.genDev} ${finalMSandhi(p.itemDev, 'अस्ति।')}`;
    const rawOptions: AbhyasaOption[] = [pair, d1, d2, d3].map((p, idx) => ({
      id: `t36s-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: makeSent(p),
      iast: `${p.genIast} ${p.itemIast} asti.`,
      englishHint: `It is ${p.ownerEn}'s ${p.itemEn}.`,
      media: {
        type: 'image',
        url: optUrl(p),
        spatialMode: 'possession',
        proximity: 'pair',
        ownerId: p.ownerId,
        subjectId: p.itemId,
        settingId: setting,
        alt: `${p.ownerEn} linked to ${p.itemEn}`,
        animatedClip: true,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    const qSent = `${pair.nomDev} — कस्य ${finalMSandhi(pair.itemDev, 'अस्ति?')}`;
    return {
      id: qId,
      order: qNum,
      questionSentence: qSent,
      questionIast: `${pair.nomIast} — kasya ${pair.itemIast} asti?`,
      instructionEn: `Change "${pair.nomDev}" to its "-स्य" (belonging to) form and pick the matching picture!`,
      audioText: `${pair.nomDev}। कस्य ${finalMSandhi(pair.itemDev, 'अस्ति?')}`,
      questionMedia: {
        type: 'image',
        url: qUrl,
        spatialMode: 'possession',
        proximity: 'pair',
        ownerId: pair.ownerId,
        subjectId: pair.itemId,
        settingId: setting,
        alt: `Relationship showing ${pair.ownerEn} to ${pair.itemEn}`,
        animatedClip: true,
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
  { ownerId: 'female-balika', nomDev: 'सीता', nomIast: 'sītā', genDev: 'सीतायाः', genIast: 'sītāyāḥ', ownerEn: 'Sītā', itemId: 'obj-pushpam', itemDev: 'पुष्पम्', itemIast: 'puṣpam', itemEn: 'flower' },
  { ownerId: 'female-mata', nomDev: 'जननी', nomIast: 'jananī', genDev: 'जनन्याः', genIast: 'jananyāḥ', ownerEn: 'mother', itemId: 'obj-bhojanam', itemDev: 'भोजनम्', itemIast: 'bhojanam', itemEn: 'meal' },
  { ownerId: 'female-shikshika', nomDev: 'शिक्षिका', nomIast: 'śikṣikā', genDev: 'शिक्षिकायाः', genIast: 'śikṣikāyāḥ', ownerEn: 'teacher', itemId: 'obj-pustakam', itemDev: 'पुस्तकम्', itemIast: 'pustakam', itemEn: 'book' },
  { ownerId: 'female-bhagini', nomDev: 'भगिनी', nomIast: 'bhaginī', genDev: 'भगिन्याः', genIast: 'bhaginyāḥ', ownerEn: 'sister', itemId: 'obj-petika', itemDev: 'पेटिका', itemIast: 'peṭikā', itemEn: 'box' },
  { ownerId: 'female-nartaki', nomDev: 'नर्तकी', nomIast: 'nartakī', genDev: 'नर्तक्याः', genIast: 'nartakyāḥ', ownerEn: 'dancer', itemId: 'obj-vastram', itemDev: 'वस्त्रम्', itemIast: 'vastram', itemEn: 'dress' },
  { ownerId: 'female-chhatra', nomDev: 'छात्रा', nomIast: 'chātrā', genDev: 'छात्रायाः', genIast: 'chātrāyāḥ', ownerEn: 'girl student', itemId: 'obj-syutah', itemDev: 'स्यूतः', itemIast: 'syūtaḥ', itemEn: 'school bag' },
  { ownerId: 'female-rajni', nomDev: 'राज्ञी', nomIast: 'rājñī', genDev: 'राज्ञ्याः', genIast: 'rājñyāḥ', ownerEn: 'queen', itemId: 'obj-griham', itemDev: 'गृहम्', itemIast: 'gṛham', itemEn: 'palace' },
  { ownerId: 'female-vaidya', nomDev: 'वैद्या', nomIast: 'vaidyā', genDev: 'वैद्यायाः', genIast: 'vaidyāyāḥ', ownerEn: 'doctor', itemId: 'obj-ghati', itemDev: 'घटी', itemIast: 'ghaṭī', itemEn: 'watch' },
  { ownerId: 'female-sakhi', nomDev: 'सखी', nomIast: 'sakhī', genDev: 'सख्याः', genIast: 'sakhyāḥ', ownerEn: 'friend', itemId: 'obj-chhatram', itemDev: 'छत्रम्', itemIast: 'chatram', itemEn: 'umbrella' },
  { ownerId: 'female-pitamahi', nomDev: 'पितामही', nomIast: 'pitāmahī', genDev: 'पितामह्याः', genIast: 'pitāmahyāḥ', ownerEn: 'grandmother', itemId: 'obj-upanetram', itemDev: 'उपनेत्रम्', itemIast: 'upanetram', itemEn: 'eyeglasses' },
  { ownerId: 'female-malini', nomDev: 'मालिनी', nomIast: 'mālinī', genDev: 'मालिन्याः', genIast: 'mālinyāḥ', ownerEn: 'gardener', itemId: 'obj-kamalam', itemDev: 'कमलम्', itemIast: 'kamalam', itemEn: 'lotus' },
  { ownerId: 'female-gayika', nomDev: 'गायिका', nomIast: 'gāyikā', genDev: 'गायिकायाः', genIast: 'gāyikāyāḥ', ownerEn: 'singer', itemId: 'obj-mala', itemDev: 'माला', itemIast: 'mālā', itemEn: 'garland' },
  { ownerId: 'female-pachika', nomDev: 'पाचिका', nomIast: 'pācikā', genDev: 'पाचिकायाः', genIast: 'pācikāyāḥ', ownerEn: 'chef', itemId: 'obj-chamasah', itemDev: 'चमसः', itemIast: 'camasaḥ', itemEn: 'spoon' },
  { ownerId: 'female-lekhika', nomDev: 'लेखिका', nomIast: 'lekhikā', genDev: 'लेखिकायाः', genIast: 'lekhikāyāḥ', ownerEn: 'writer', itemId: 'obj-lekhani', itemDev: 'लेखनी', itemIast: 'lekhanī', itemEn: 'pen' },
  { ownerId: 'female-sevika', nomDev: 'सेविका', nomIast: 'sevikā', genDev: 'सेविकायाः', genIast: 'sevikāyāḥ', ownerEn: 'helper', itemId: 'obj-patram-vessel', itemDev: 'पात्रम्', itemIast: 'pātram', itemEn: 'vessel' },
  { ownerId: 'female-krishika', nomDev: 'कृषिका', nomIast: 'kṛṣikā', genDev: 'कृषिकायाः', genIast: 'kṛṣikāyāḥ', ownerEn: 'farmer', itemId: 'obj-phalam', itemDev: 'फलम्', itemIast: 'phalam', itemEn: 'fruit' },
  { ownerId: 'female-chalika', nomDev: 'चालिका', nomIast: 'cālikā', genDev: 'चालिकायाः', genIast: 'cālikāyāḥ', ownerEn: 'driver', itemId: 'obj-vahanam', itemDev: 'वाहनम्', itemIast: 'vāhanam', itemEn: 'car' },
  { ownerId: 'female-kridika', nomDev: 'क्रीडिका', nomIast: 'krīḍikā', genDev: 'क्रीडिकायाः', genIast: 'krīḍikāyāḥ', ownerEn: 'athlete', itemId: 'obj-kandukam', itemDev: 'कन्दुकः', itemIast: 'kandukaḥ', itemEn: 'ball' },
  { ownerId: 'female-vaijnanika', nomDev: 'वैज्ञानिका', nomIast: 'vaijñānikā', genDev: 'वैज्ञानिकायाः', genIast: 'vaijñānikāyāḥ', ownerEn: 'scientist', itemId: 'obj-sanganakam', itemDev: 'सङ्गणकम्', itemIast: 'saṅgaṇakam', itemEn: 'computer' },
  { ownerId: 'female-arakshika', nomDev: 'आरक्षिका', nomIast: 'ārakṣikā', genDev: 'आरक्षिकायाः', genIast: 'ārakṣikāyāḥ', ownerEn: 'police officer', itemId: 'obj-kunchika', itemDev: 'कुञ्चिका', itemIast: 'kuñcikā', itemEn: 'key' },
  { ownerId: 'female-adhyapika', nomDev: 'अध्यापिका', nomIast: 'adhyāpikā', genDev: 'अध्यापिकायाः', genIast: 'adhyāpikāyāḥ', ownerEn: 'professor', itemId: 'obj-utpithika', itemDev: 'उत्पीठिका', itemIast: 'utpīṭhikā', itemEn: 'table' },
  { ownerId: 'female-vadika', nomDev: 'वादिका', nomIast: 'vādikā', genDev: 'वादिकायाः', genIast: 'vādikāyāḥ', ownerEn: 'musician', itemId: 'obj-dipah', itemDev: 'दीपः', itemIast: 'dīpaḥ', itemEn: 'lamp' },
  { ownerId: 'female-nayika', nomDev: 'नायिका', nomIast: 'nāyikā', genDev: 'नायिकायाः', genIast: 'nāyikāyāḥ', ownerEn: 'actress', itemId: 'obj-darpana', itemDev: 'दर्पणः', itemIast: 'darpaṇaḥ', itemEn: 'mirror' },
  { ownerId: 'obj-ghati', nomDev: 'घटी', nomIast: 'ghaṭī', genDev: 'घट्याः', genIast: 'ghaṭyāḥ', ownerEn: 'clock', itemId: 'obj-chakram', itemDev: 'चक्रम्', itemIast: 'cakram', itemEn: 'wheel' },
  { ownerId: 'obj-naukah', nomDev: 'नौका', nomIast: 'naukā', genDev: 'नौकायाः', genIast: 'naukāyāḥ', ownerEn: 'boat', itemId: 'obj-jalam', itemDev: 'जलम्', itemIast: 'jalam', itemEn: 'water' },
];

function pickDistinctDistractors37(index: number): [GenPair36, GenPair36, GenPair36] {
  const target = GEN_PAIRS_37[index];
  const chosen: GenPair36[] = [target];
  const usedEntities = new Set<string>([target.ownerId, target.itemId]);
  const offsets = [5, 11, 17, 7, 13, 19, 3, 9, 15, 21, 2, 4, 6, 8, 10, 12];
  for (const off of offsets) {
    if (chosen.length === 4) break;
    const cand = GEN_PAIRS_37[(index + off) % GEN_PAIRS_37.length];
    if (usedEntities.has(cand.ownerId) || usedEntities.has(cand.itemId)) continue;
    chosen.push(cand);
    usedEntities.add(cand.ownerId);
    usedEntities.add(cand.itemId);
  }
  return [chosen[1], chosen[2], chosen[3]];
}

function buildTopic37Questions(): AbhyasaQuestion[] {
  return GEN_PAIRS_37.map((pair, i) => {
    const qNum = i + 1;
    const qId = `t37s-q-${qNum}`;
    const setting = BACKDROPS[i % BACKDROPS.length];
    const [d1, d2, d3] = pickDistinctDistractors37(i);
    const optUrl = (p: GenPair36) =>
      `/assets/abhyasa-l14/s-opt-pair-${setting}-${p.ownerId}-${p.itemId}.webp`;
    const qUrl = `/assets/abhyasa-l14/s-q-${qId}.webp`;

    const makeSent = (p: GenPair36) => `${p.genDev} ${finalMSandhi(p.itemDev, 'अस्ति।')}`;
    const rawOptions: AbhyasaOption[] = [pair, d1, d2, d3].map((p, idx) => ({
      id: `t37s-q${qNum}-${String.fromCharCode(97 + idx)}`,
      sentence: makeSent(p),
      iast: `${p.genIast} ${p.itemIast} asti.`,
      englishHint: `It is ${p.ownerEn}'s ${p.itemEn}.`,
      media: {
        type: 'image',
        url: optUrl(p),
        spatialMode: 'possession',
        proximity: 'pair',
        ownerId: p.ownerId,
        subjectId: p.itemId,
        settingId: setting,
        alt: `${p.ownerEn} linked to ${p.itemEn}`,
        animatedClip: true,
      },
    }));

    const { options, correctIndex } = rotateOptions(rawOptions, i);
    const isIka = pair.nomDev.endsWith('ी');
    const qSent = `${pair.nomDev} — कस्याः ${finalMSandhi(pair.itemDev, 'अस्ति?')}`;
    return {
      id: qId,
      order: qNum,
      questionSentence: qSent,
      questionIast: `${pair.nomIast} — kasyāḥ ${pair.itemIast} asti?`,
      instructionEn: `Change "${pair.nomDev}" to its feminine possessive form (${isIka ? '-ई → -्याः' : '-आ → -आयाः'}) and pick the matching picture!`,
      audioText: `${pair.nomDev}। कस्याः ${finalMSandhi(pair.itemDev, 'अस्ति?')}`,
      questionMedia: {
        type: 'image',
        url: qUrl,
        spatialMode: 'possession',
        proximity: 'pair',
        ownerId: pair.ownerId,
        subjectId: pair.itemId,
        settingId: setting,
        alt: `Relationship showing ${pair.ownerEn} to ${pair.itemEn}`,
        animatedClip: true,
      },
      options,
      correctIndex,
      grammarNote: `${pair.nomDev} → ${pair.genDev} (${isIka ? 'feminine -ई takes -्याः' : 'feminine -आ takes -आयाः'}): "${makeSent(pair)}"`,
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
      subtitle: '25 simple scenes with everyday objects and animals teaching अस्ति (is) and नास्ति (is not)',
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
      subtitle: '25 simple scenes with objects and animals teaching अत्र (here), तत्र (there), कुत्र (where?), अन्यत्र (elsewhere), and सर्वत्र (everywhere)',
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
      subtitle: '25 simple picture scenes teaching तस्य (his, far), एतस्य (his, near), and कस्य (whose?)',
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
      subtitle: '25 simple picture scenes teaching तस्याः (her, far), एतस्याः (her, near), and कस्याः (whose?)',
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
      subtitle: '25 unique relationship scenes teaching रामः → रामस्य and पुस्तकम् → पुस्तकस्य',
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
      subtitle: '25 unique relationship scenes teaching सीता → सीतायाः and जननी → जनन्याः',
      coverImageUrl: '/src/assets/images/abhyasa_possession_link_1798087529963.jpg',
      accentTheme: 'orange',
      status: 'draft',
      targetQuestionCount: 25,
      questions: buildTopic37Questions(),
      updatedAt: NOW_ISO,
    }),
  ];
}
