import type {
  AbhyasaBackdropId,
  AbhyasaExercise,
  AbhyasaOption,
  AbhyasaQuestion,
  AyanamImportEntry,
} from './abhyasaTypes.ts';

const NOW_ISO = '2026-12-02T00:00:00.000Z';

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

interface RoleSeed {
  id: string;
  devanagari: string;
  iast: string;
  english: string;
}

// 25 Verified Masculine (पुंल्लिङ्गम् - एकवचनम्) subjects for सः कः? (and nearby एषः कः?)
export const MALE_SUBJECTS: RoleSeed[] = [
  { id: 'male-balakah', devanagari: 'बालकः', iast: 'bālakaḥ', english: 'young boy' },
  { id: 'male-vaidyah', devanagari: 'वैद्यः', iast: 'vaidyaḥ', english: 'male doctor' },
  { id: 'male-arakshakah', devanagari: 'आरक्षकः', iast: 'ārakṣakaḥ', english: 'police officer' },
  { id: 'male-shikshakah', devanagari: 'शिक्षकः', iast: 'śikṣakaḥ', english: 'male teacher' },
  { id: 'male-krishakah', devanagari: 'कृषकः', iast: 'kṛṣakaḥ', english: 'farmer' },
  { id: 'male-gayakah', devanagari: 'गायकः', iast: 'gāyakaḥ', english: 'male singer' },
  { id: 'male-lekhakah', devanagari: 'लेखकः', iast: 'lekhakaḥ', english: 'male writer' },
  { id: 'male-sevakah', devanagari: 'सेवकः', iast: 'sevakaḥ', english: 'helper' },
  { id: 'male-raja', devanagari: 'राजा', iast: 'rājā', english: 'king' },
  { id: 'male-sainikah', devanagari: 'सैनिकः', iast: 'sainikaḥ', english: 'soldier' },
  { id: 'male-chalakah', devanagari: 'चालकः', iast: 'cālakaḥ', english: 'driver' },
  { id: 'male-chitrakarah', devanagari: 'चित्रकारः', iast: 'citrakāraḥ', english: 'painter' },
  { id: 'male-pachakah', devanagari: 'पाचकः', iast: 'pācakaḥ', english: 'chef' },
  { id: 'male-takshakah', devanagari: 'तक्षकः', iast: 'takṣakaḥ', english: 'carpenter' },
  { id: 'male-shilpi', devanagari: 'शिल्पी', iast: 'śilpī', english: 'sculptor' },
  { id: 'male-napitah', devanagari: 'नापितः', iast: 'nāpitaḥ', english: 'barber' },
  { id: 'male-kumbhakarah', devanagari: 'कुम्भकारः', iast: 'kumbhakāraḥ', english: 'potter' },
  { id: 'male-sauchikah', devanagari: 'सौचिकः', iast: 'saucikaḥ', english: 'tailor' },
  { id: 'male-vaijnanikah', devanagari: 'वैज्ञानिकः', iast: 'vaijñānikaḥ', english: 'male scientist' },
  { id: 'male-kridakah', devanagari: 'क्रीडकः', iast: 'krīḍakaḥ', english: 'sports player' },
  { id: 'male-navikah', devanagari: 'नाविकः', iast: 'nāvikaḥ', english: 'boatman' },
  { id: 'male-mali', devanagari: 'माली', iast: 'mālī', english: 'gardener' },
  { id: 'male-vyapari', devanagari: 'व्यापारी', iast: 'vyāpārī', english: 'shopkeeper' },
  { id: 'male-dhivarah', devanagari: 'धीवरः', iast: 'dhīvaraḥ', english: 'fisherman' },
  { id: 'male-vadakah', devanagari: 'वादकः', iast: 'vādakaḥ', english: 'flute musician' },
];

// 25 Verified Feminine (स्त्रीलिङ्गम् - एकवचनम्) subjects for सा का? (and nearby एषा का?)
export const FEMALE_SUBJECTS: RoleSeed[] = [
  { id: 'female-balika', devanagari: 'बालिका', iast: 'bālikā', english: 'young girl' },
  { id: 'female-shikshika', devanagari: 'शिक्षिका', iast: 'śikṣikā', english: 'female teacher' },
  { id: 'female-vaidya', devanagari: 'वैद्या', iast: 'vaidyā', english: 'female doctor' },
  { id: 'female-sevika', devanagari: 'सेविका', iast: 'sevikā', english: 'female helper' },
  { id: 'female-lekhika', devanagari: 'लेखिका', iast: 'lekhikā', english: 'female writer' },
  { id: 'female-gayika', devanagari: 'गायिका', iast: 'gāyikā', english: 'female singer' },
  { id: 'female-nartaki', devanagari: 'नर्तकी', iast: 'nartakī', english: 'classical dancer' },
  { id: 'female-mata', devanagari: 'माता', iast: 'mātā', english: 'mother' },
  { id: 'female-chitrakartri', devanagari: 'चित्रकर्त्री', iast: 'citrakartrī', english: 'female artist' },
  { id: 'female-pachika', devanagari: 'पाचिका', iast: 'pācikā', english: 'female chef' },
  { id: 'female-krishika', devanagari: 'कृषिका', iast: 'kṛṣikā', english: 'female farmer' },
  { id: 'female-chalika', devanagari: 'चालिका', iast: 'cālikā', english: 'female driver' },
  { id: 'female-kridika', devanagari: 'क्रीडिका', iast: 'krīḍikā', english: 'female athlete' },
  { id: 'female-vaijnanika', devanagari: 'वैज्ञानिका', iast: 'vaijñānikā', english: 'female scientist' },
  { id: 'female-arakshika', devanagari: 'आरक्षिका', iast: 'ārakṣikā', english: 'female police officer' },
  { id: 'female-rajni', devanagari: 'राज्ञी', iast: 'rājñī', english: 'queen' },
  { id: 'female-adhyapika', devanagari: 'अध्यापिका', iast: 'adhyāpikā', english: 'school professor' },
  { id: 'female-chhatra', devanagari: 'छात्रा', iast: 'chātrā', english: 'girl student' },
  { id: 'female-sakhi', devanagari: 'सखी', iast: 'sakhī', english: 'friend' },
  { id: 'female-bhagini', devanagari: 'भगिनी', iast: 'bhaginī', english: 'sister' },
  { id: 'female-pitamahi', devanagari: 'पितामही', iast: 'pitāmahī', english: 'grandmother' },
  { id: 'female-kavayitri', devanagari: 'कवयित्री', iast: 'kavayitrī', english: 'poetess' },
  { id: 'female-vadika', devanagari: 'वादिका', iast: 'vādikā', english: 'veena musician' },
  { id: 'female-malini', devanagari: 'मालिनी', iast: 'mālinī', english: 'female gardener' },
  { id: 'female-nayika', devanagari: 'नायिका', iast: 'nāyikā', english: 'stage actress' },
];

// 25 Strictly Verified Neuter (नपुंसकलिङ्गम् - एकवचनम्) objects for तत् किम्? (and nearby एतत् किम्?)
export const NEUTER_SUBJECTS: RoleSeed[] = [
  { id: 'obj-pustakam', devanagari: 'पुस्तकम्', iast: 'pustakam', english: 'book' },
  { id: 'obj-phalam', devanagari: 'फलम्', iast: 'phalam', english: 'fruit' },
  { id: 'obj-pushpam', devanagari: 'पुष्पम्', iast: 'puṣpam', english: 'flower' },
  { id: 'obj-griham', devanagari: 'गृहम्', iast: 'gṛham', english: 'house' },
  { id: 'obj-vahanam', devanagari: 'वाहनम्', iast: 'vāhanam', english: 'car' },
  { id: 'obj-kandukam', devanagari: 'कन्दुकम्', iast: 'kandukam', english: 'ball' },
  { id: 'obj-kamalam', devanagari: 'कमलम्', iast: 'kamalam', english: 'lotus' },
  { id: 'obj-patram', devanagari: 'पत्रम्', iast: 'patram', english: 'leaf' },
  { id: 'obj-mandiram', devanagari: 'मन्दिरम्', iast: 'mandiram', english: 'temple' },
  { id: 'obj-udyanam', devanagari: 'उद्यानम्', iast: 'udyānam', english: 'garden' },
  { id: 'obj-vimanam', devanagari: 'विमानम्', iast: 'vimānam', english: 'airplane' },
  { id: 'obj-chhatram', devanagari: 'छत्रम्', iast: 'chatram', english: 'umbrella' },
  { id: 'obj-chakram', devanagari: 'चक्रम्', iast: 'cakram', english: 'wheel' },
  { id: 'obj-bhojanam', devanagari: 'भोजनम्', iast: 'bhojanam', english: 'meal' },
  { id: 'obj-jalam', devanagari: 'जलम्', iast: 'jalam', english: 'water' },
  { id: 'obj-vastram', devanagari: 'वस्त्रम्', iast: 'vastram', english: 'cloth' },
  { id: 'obj-vyajanam', devanagari: 'व्यजनम्', iast: 'vyajanam', english: 'fan' },
  { id: 'obj-asanam', devanagari: 'आसनम्', iast: 'āsanam', english: 'chair' },
  { id: 'obj-upanetram', devanagari: 'उपनेत्रम्', iast: 'upanetram', english: 'eyeglasses' },
  { id: 'obj-chitram', devanagari: 'चित्रम्', iast: 'citram', english: 'painting' },
  { id: 'obj-sanganakam', devanagari: 'सङ्गणकम्', iast: 'saṅgaṇakam', english: 'computer' },
  { id: 'obj-dvaram', devanagari: 'द्वारम्', iast: 'dvāram', english: 'door' },
  { id: 'obj-patram-vessel', devanagari: 'पात्रम्', iast: 'pātram', english: 'bowl' },
  { id: 'obj-kridanakam', devanagari: 'क्रीडनकम्', iast: 'krīḍanakam', english: 'toy' },
  { id: 'obj-kankanam', devanagari: 'कङ्कणम्', iast: 'kaṅkaṇam', english: 'bangle' },
];

function pickFourDistinctIndices(correctIdx: number, total: number, stepSeed: number): number[] {
  const chosen: number[] = [correctIdx];
  const offsets = [1 + (stepSeed % 3), 4 + (stepSeed % 5), 9 + (stepSeed % 7), 13, 17, 19];
  for (const off of offsets) {
    if (chosen.length >= 4) break;
    const candidate = (correctIdx + off) % total;
    if (!chosen.includes(candidate)) {
      chosen.push(candidate);
    }
  }
  return chosen;
}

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

// =============================================================================
// TOPIC 1: मम नाम, भवतः नाम, भवत्याः नाम (25 Visual Dialogue & Intro Questions)
// =============================================================================

interface NameCharacter {
  id: string;
  nameDev: string;
  nameIast: string;
  role: 'boy' | 'girl';
  variant: number;
}

const BOY_NAMES: NameCharacter[] = [
  { id: 'boy-rama', nameDev: 'रामः', nameIast: 'Rāmaḥ', role: 'boy', variant: 0 },
  { id: 'boy-krishna', nameDev: 'कृष्णः', nameIast: 'Kṛṣṇaḥ', role: 'boy', variant: 1 },
  { id: 'boy-arjun', nameDev: 'अर्जुनः', nameIast: 'Arjunaḥ', role: 'boy', variant: 2 },
  { id: 'boy-mohan', nameDev: 'मोहनः', nameIast: 'Mohanaḥ', role: 'boy', variant: 3 },
  { id: 'boy-ganesh', nameDev: 'गणेशः', nameIast: 'Gaṇeśaḥ', role: 'boy', variant: 4 },
  { id: 'boy-suresh', nameDev: 'सुरेशः', nameIast: 'Sureśaḥ', role: 'boy', variant: 5 },
  { id: 'boy-ravi', nameDev: 'रविः', nameIast: 'Raviḥ', role: 'boy', variant: 6 },
  { id: 'boy-kiran', nameDev: 'किरणः', nameIast: 'Kiraṇaḥ', role: 'boy', variant: 7 },
];

const GIRL_NAMES: NameCharacter[] = [
  { id: 'girl-sita', nameDev: 'सीता', nameIast: 'Sītā', role: 'girl', variant: 0 },
  { id: 'girl-radha', nameDev: 'राधा', nameIast: 'Rādhā', role: 'girl', variant: 1 },
  { id: 'girl-lata', nameDev: 'लता', nameIast: 'Latā', role: 'girl', variant: 2 },
  { id: 'girl-gita', nameDev: 'गीता', nameIast: 'Gītā', role: 'girl', variant: 3 },
  { id: 'girl-meera', nameDev: 'मीरा', nameIast: 'Mīrā', role: 'girl', variant: 4 },
  { id: 'girl-kavya', nameDev: 'काव्या', nameIast: 'Kāvyā', role: 'girl', variant: 5 },
  { id: 'girl-uma', nameDev: 'उमा', nameIast: 'Umā', role: 'girl', variant: 6 },
  { id: 'girl-priya', nameDev: 'प्रिया', nameIast: 'Priyā', role: 'girl', variant: 7 },
];

function buildTopic1Questions(): AbhyasaQuestion[] {
  const questions: AbhyasaQuestion[] = [];

  // Pattern A (Q1–Q7): Boys asking/introducing -> select the matching visual boy self-introduction / asking scene
  for (let i = 0; i < 7; i++) {
    const boy = BOY_NAMES[i % BOY_NAMES.length];
    const otherBoy = BOY_NAMES[(i + 2) % BOY_NAMES.length];
    const girl1 = GIRL_NAMES[i % GIRL_NAMES.length];
    const girl2 = GIRL_NAMES[(i + 3) % GIRL_NAMES.length];
    const setting = BACKDROPS[i % BACKDROPS.length];

    // Alternate between "Asking a boy his name (भवतः)" and "Boy introducing himself (मम नाम)"
    if (i % 2 === 0) {
      const speakerRole: 'boy' | 'girl' = i % 4 === 0 ? 'girl' : 'boy';
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t1-q${i + 1}-a`,
          sentence: 'भवतः नाम किम्?',
          iast: 'bhavataḥ nāma kim?',
          englishHint: 'What is your name? (asking a boy)',
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole,
            addresseeRole: 'boy',
            dialoguePose: 'ask-male',
            characterVariant: boy.variant,
            settingId: setting,
            alt: `Child asking a boy his name`,
          },
        },
        {
          id: `t1-q${i + 1}-b`,
          sentence: 'भवत्याः नाम किम्?',
          iast: 'bhavatyāḥ nāma kim?',
          englishHint: 'What is your name? (asking a girl)',
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'boy',
            addresseeRole: 'girl',
            dialoguePose: 'ask-female',
            characterVariant: girl1.variant,
            settingId: 'garden',
            alt: `Boy asking a girl her name`,
          },
        },
        {
          id: `t1-q${i + 1}-c`,
          sentence: `मम नाम ${girl2.nameDev}।`,
          iast: `mama nāma ${girl2.nameIast}.`,
          englishHint: `My name is ${girl2.nameIast}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'girl',
            dialoguePose: 'self-intro',
            characterVariant: girl2.variant,
            settingId: 'courtyard',
            alt: `Girl smiling and introducing herself`,
          },
        },
        {
          id: `t1-q${i + 1}-d`,
          sentence: `मम नाम ${otherBoy.nameDev}।`,
          iast: `mama nāma ${otherBoy.nameIast}.`,
          englishHint: `My name is ${otherBoy.nameIast}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'boy',
            dialoguePose: 'self-intro',
            characterVariant: otherBoy.variant,
            settingId: 'schoolyard',
            alt: `Boy waving and introducing himself`,
          },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 1);
      questions.push({
        id: `intro-q-${i + 1}`,
        order: i + 1,
        questionSentence: 'बालकं कथं पृच्छामः?',
        questionIast: 'bālakaṁ kathaṁ pṛcchāmaḥ?',
        instructionEn: 'Look at the scene: the speaker is asking a BOY his name. Pick the matching picture and sentence.',
        audioText: 'भवतः नाम किम्?',
        questionMedia: {
          type: 'illustration',
          spatialMode: 'dialogue',
          speakerRole,
          addresseeRole: 'boy',
          dialoguePose: 'ask-male',
          characterVariant: boy.variant,
          settingId: setting,
          alt: `Scene showing a ${speakerRole} respectfully asking a boy his name`,
          animatedClip: i === 0,
        },
        options,
        correctIndex,
        grammarNote: 'Use भवतः नाम किम्? when asking a boy or man his name.',
      });
    } else {
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t1-q${i + 1}-a`,
          sentence: `मम नाम ${boy.nameDev}।`,
          iast: `mama nāma ${boy.nameIast}.`,
          englishHint: `My name is ${boy.nameIast}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'boy',
            dialoguePose: 'self-intro',
            characterVariant: boy.variant,
            settingId: setting,
            alt: `Boy introducing himself as ${boy.nameIast}`,
          },
        },
        {
          id: `t1-q${i + 1}-b`,
          sentence: `मम नाम ${girl1.nameDev}।`,
          iast: `mama nāma ${girl1.nameIast}.`,
          englishHint: `My name is ${girl1.nameIast}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'girl',
            dialoguePose: 'self-intro',
            characterVariant: girl1.variant,
            settingId: 'garden',
            alt: `Girl introducing herself as ${girl1.nameIast}`,
          },
        },
        {
          id: `t1-q${i + 1}-c`,
          sentence: 'भवत्याः नाम किम्?',
          iast: 'bhavatyāḥ nāma kim?',
          englishHint: 'Asking a girl her name',
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'boy',
            addresseeRole: 'girl',
            dialoguePose: 'ask-female',
            characterVariant: girl2.variant,
            settingId: 'park',
            alt: `Boy asking a girl her name`,
          },
        },
        {
          id: `t1-q${i + 1}-d`,
          sentence: 'भवतः नाम किम्?',
          iast: 'bhavataḥ nāma kim?',
          englishHint: 'Asking a boy his name',
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'girl',
            addresseeRole: 'boy',
            dialoguePose: 'ask-male',
            characterVariant: otherBoy.variant,
            settingId: 'courtyard',
            alt: `Girl asking a boy his name`,
          },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, i + 2);
      questions.push({
        id: `intro-q-${i + 1}`,
        order: i + 1,
        questionSentence: 'भवतः नाम किम्?',
        questionIast: 'bhavataḥ nāma kim?',
        instructionEn: `Someone asks this boy: "भवतः नाम किम्?" Listen and tap his matching introduction card.`,
        audioText: `भवतः नाम किम्? मम नाम ${boy.nameDev}।`,
        questionMedia: {
          type: 'illustration',
          spatialMode: 'dialogue',
          speakerRole: 'boy',
          dialoguePose: 'self-intro',
          characterVariant: boy.variant,
          settingId: setting,
          alt: `Smiling boy waving to introduce himself`,
        },
        options,
        correctIndex,
        grammarNote: `A boy replies to "भवतः नाम किम्?" with "मम नाम ${boy.nameDev}।"`,
      });
    }
  }

  // Pattern B (Q8–Q15): Asking a GIRL her name (भवत्याः) & Girl self-introductions
  for (let j = 0; j < 8; j++) {
    const qNum = 8 + j;
    const girl = GIRL_NAMES[j % GIRL_NAMES.length];
    const otherGirl = GIRL_NAMES[(j + 3) % GIRL_NAMES.length];
    const boy1 = BOY_NAMES[j % BOY_NAMES.length];
    const boy2 = BOY_NAMES[(j + 4) % BOY_NAMES.length];
    const setting = BACKDROPS[(j + 2) % BACKDROPS.length];

    if (j % 2 === 0) {
      const speakerRole: 'boy' | 'girl' = j % 4 === 0 ? 'boy' : 'girl';
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t1-q${qNum}-a`,
          sentence: 'भवत्याः नाम किम्?',
          iast: 'bhavatyāḥ nāma kim?',
          englishHint: 'What is your name? (asking a girl)',
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole,
            addresseeRole: 'girl',
            dialoguePose: 'ask-female',
            characterVariant: girl.variant,
            settingId: setting,
            alt: `Child respectfully asking a girl her name`,
          },
        },
        {
          id: `t1-q${qNum}-b`,
          sentence: 'भवतः नाम किम्?',
          iast: 'bhavataḥ nāma kim?',
          englishHint: 'What is your name? (asking a boy)',
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'girl',
            addresseeRole: 'boy',
            dialoguePose: 'ask-male',
            characterVariant: boy1.variant,
            settingId: 'schoolyard',
            alt: `Girl asking a boy his name`,
          },
        },
        {
          id: `t1-q${qNum}-c`,
          sentence: `मम नाम ${boy2.nameDev}।`,
          iast: `mama nāma ${boy2.nameIast}.`,
          englishHint: `My name is ${boy2.nameIast}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'boy',
            dialoguePose: 'self-intro',
            characterVariant: boy2.variant,
            settingId: 'park',
            alt: `Boy introducing himself`,
          },
        },
        {
          id: `t1-q${qNum}-d`,
          sentence: `मम नाम ${otherGirl.nameDev}।`,
          iast: `mama nāma ${otherGirl.nameIast}.`,
          englishHint: `My name is ${otherGirl.nameIast}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'girl',
            dialoguePose: 'self-intro',
            characterVariant: otherGirl.variant,
            settingId: 'courtyard',
            alt: `Girl introducing herself`,
          },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, qNum);
      questions.push({
        id: `intro-q-${qNum}`,
        order: qNum,
        questionSentence: 'बालिकां कथं पृच्छामः?',
        questionIast: 'bālikāṁ kathaṁ pṛcchāmaḥ?',
        instructionEn: 'Look closely: the speaker is asking a GIRL her name. Choose the matching picture and Sanskrit question.',
        audioText: 'भवत्याः नाम किम्?',
        questionMedia: {
          type: 'illustration',
          spatialMode: 'dialogue',
          speakerRole,
          addresseeRole: 'girl',
          dialoguePose: 'ask-female',
          characterVariant: girl.variant,
          settingId: setting,
          alt: `Scene showing a ${speakerRole} asking a girl her name`,
        },
        options,
        correctIndex,
        grammarNote: 'Always use भवत्याः नाम किम्? when addressing a girl or woman.',
      });
    } else {
      const rawOptions: AbhyasaOption[] = [
        {
          id: `t1-q${qNum}-a`,
          sentence: `मम नाम ${girl.nameDev}।`,
          iast: `mama nāma ${girl.nameIast}.`,
          englishHint: `My name is ${girl.nameIast}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'girl',
            dialoguePose: 'self-intro',
            characterVariant: girl.variant,
            settingId: setting,
            alt: `Girl smiling and introducing herself as ${girl.nameIast}`,
          },
        },
        {
          id: `t1-q${qNum}-b`,
          sentence: `मम नाम ${boy1.nameDev}।`,
          iast: `mama nāma ${boy1.nameIast}.`,
          englishHint: `My name is ${boy1.nameIast}.`,
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'boy',
            dialoguePose: 'self-intro',
            characterVariant: boy1.variant,
            settingId: 'village',
            alt: `Boy introducing himself as ${boy1.nameIast}`,
          },
        },
        {
          id: `t1-q${qNum}-c`,
          sentence: 'भवतः नाम किम्?',
          iast: 'bhavataḥ nāma kim?',
          englishHint: 'Asking a boy his name',
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'boy',
            addresseeRole: 'boy',
            dialoguePose: 'ask-male',
            characterVariant: boy2.variant,
            settingId: 'schoolyard',
            alt: `Boy asking another boy his name`,
          },
        },
        {
          id: `t1-q${qNum}-d`,
          sentence: 'भवत्याः नाम किम्?',
          iast: 'bhavatyāḥ nāma kim?',
          englishHint: 'Asking a girl her name',
          media: {
            type: 'illustration',
            spatialMode: 'dialogue',
            speakerRole: 'girl',
            addresseeRole: 'girl',
            dialoguePose: 'ask-female',
            characterVariant: otherGirl.variant,
            settingId: 'garden',
            alt: `Girl asking another girl her name`,
          },
        },
      ];
      const { options, correctIndex } = rotateOptions(rawOptions, qNum + 1);
      questions.push({
        id: `intro-q-${qNum}`,
        order: qNum,
        questionSentence: 'भवत्याः नाम किम्?',
        questionIast: 'bhavatyāḥ nāma kim?',
        instructionEn: `Someone asks this girl: "भवत्याः नाम किम्?" Choose her matching picture and reply.`,
        audioText: `भवत्याः नाम किम्? मम नाम ${girl.nameDev}।`,
        questionMedia: {
          type: 'illustration',
          spatialMode: 'dialogue',
          speakerRole: 'girl',
          dialoguePose: 'self-intro',
          characterVariant: girl.variant,
          settingId: setting,
          alt: `Smiling girl waving to introduce herself`,
        },
        options,
        correctIndex,
        grammarNote: `A girl replies to "भवत्याः नाम किम्?" with "मम नाम ${girl.nameDev}।"`,
      });
    }
  }

  // Pattern C (Q16–Q25): Full Two-Person Conversation Identification (Boy+Girl, Boy+Boy, Girl+Girl, Teacher/Doctor)
  const convoConfigs: {
    questionSentence: string;
    questionIast: string;
    instructionEn: string;
    correctSentence: string;
    correctIast: string;
    correctPose: 'ask-male' | 'ask-female' | 'self-intro' | 'reply';
    speakerRole: 'boy' | 'girl';
    addresseeRole?: 'boy' | 'girl';
    variant: number;
    grammarNote: string;
    d1: { sentence: string; iast: string; speakerRole: 'boy' | 'girl'; addresseeRole?: 'boy' | 'girl'; pose: 'ask-male' | 'ask-female' | 'self-intro' | 'reply'; variant: number };
    d2: { sentence: string; iast: string; speakerRole: 'boy' | 'girl'; addresseeRole?: 'boy' | 'girl'; pose: 'ask-male' | 'ask-female' | 'self-intro' | 'reply'; variant: number };
    d3: { sentence: string; iast: string; speakerRole: 'boy' | 'girl'; addresseeRole?: 'boy' | 'girl'; pose: 'ask-male' | 'ask-female' | 'self-intro' | 'reply'; variant: number };
  }[] = [
    {
      questionSentence: 'मम नाम रामः। भवत्याः नाम किम्?',
      questionIast: 'mama nāma Rāmaḥ. bhavatyāḥ nāma kim?',
      instructionEn: 'Rama introduces himself and asks a girl her name. Pick the girl answering him.',
      correctSentence: 'मम नाम सीता।',
      correctIast: 'mama nāma Sītā.',
      correctPose: 'reply',
      speakerRole: 'girl',
      addresseeRole: 'boy',
      variant: 0,
      grammarNote: 'After a boy asks "भवत्याः नाम किम्?", the girl replies "मम नाम ___।"',
      d1: { sentence: 'मम नाम मोहनः।', iast: 'mama nāma Mohanaḥ.', speakerRole: 'boy', addresseeRole: 'boy', pose: 'reply', variant: 3 },
      d2: { sentence: 'भवतः नाम किम्?', iast: 'bhavataḥ nāma kim?', speakerRole: 'boy', addresseeRole: 'boy', pose: 'ask-male', variant: 1 },
      d3: { sentence: 'भवत्याः नाम किम्?', iast: 'bhavatyāḥ nāma kim?', speakerRole: 'boy', addresseeRole: 'girl', pose: 'ask-female', variant: 2 },
    },
    {
      questionSentence: 'मम नाम राधा। भवतः नाम किम्?',
      questionIast: 'mama nāma Rādhā. bhavataḥ nāma kim?',
      instructionEn: 'Radha introduces herself and asks a boy his name. Pick the boy answering her.',
      correctSentence: 'मम नाम कृष्णः।',
      correctIast: 'mama nāma Kṛṣṇaḥ.',
      correctPose: 'reply',
      speakerRole: 'boy',
      addresseeRole: 'girl',
      variant: 1,
      grammarNote: 'After a girl asks "भवतः नाम किम्?", the boy replies "मम नाम ___।"',
      d1: { sentence: 'मम नाम लता।', iast: 'mama nāma Latā.', speakerRole: 'girl', addresseeRole: 'girl', pose: 'reply', variant: 2 },
      d2: { sentence: 'भवत्याः नाम किम्?', iast: 'bhavatyāḥ nāma kim?', speakerRole: 'girl', addresseeRole: 'girl', pose: 'ask-female', variant: 4 },
      d3: { sentence: 'भवतः नाम किम्?', iast: 'bhavataḥ nāma kim?', speakerRole: 'girl', addresseeRole: 'boy', pose: 'ask-male', variant: 5 },
    },
    {
      questionSentence: 'द्वौ बालकौ वार्तालापं कुरुतः। प्रथमः बालकः किं पृच्छति?',
      questionIast: 'Two boys are talking. What does the first boy ask?',
      instructionEn: 'Two boys meet in the schoolyard! Which Sanskrit question does one boy ask the other?',
      correctSentence: 'भवतः नाम किम्?',
      correctIast: 'bhavataḥ nāma kim?',
      correctPose: 'ask-male',
      speakerRole: 'boy',
      addresseeRole: 'boy',
      variant: 2,
      grammarNote: 'When one boy asks another boy his name, he uses भवतः नाम किम्?',
      d1: { sentence: 'भवत्याः नाम किम्?', iast: 'bhavatyāḥ nāma kim?', speakerRole: 'boy', addresseeRole: 'girl', pose: 'ask-female', variant: 3 },
      d2: { sentence: 'मम नाम गीता।', iast: 'mama nāma Gītā.', speakerRole: 'girl', pose: 'self-intro', variant: 3 },
      d3: { sentence: 'मम नाम अर्जुनः।', iast: 'mama nāma Arjunaḥ.', speakerRole: 'boy', pose: 'self-intro', variant: 2 },
    },
    {
      questionSentence: 'द्वे बालिके वार्तालापं कुरुतः। प्रथमा बालिका किं पृच्छति?',
      questionIast: 'Two girls are talking. What does the first girl ask?',
      instructionEn: 'Two girls greet each other in the garden! Which Sanskrit question does one girl ask the other?',
      correctSentence: 'भवत्याः नाम किम्?',
      correctIast: 'bhavatyāḥ nāma kim?',
      correctPose: 'ask-female',
      speakerRole: 'girl',
      addresseeRole: 'girl',
      variant: 4,
      grammarNote: 'When one girl asks another girl her name, she uses भवत्याः नाम किम्?',
      d1: { sentence: 'भवतः नाम किम्?', iast: 'bhavataḥ nāma kim?', speakerRole: 'girl', addresseeRole: 'boy', pose: 'ask-male', variant: 4 },
      d2: { sentence: 'मम नाम गणेशः।', iast: 'mama nāma Gaṇeśaḥ.', speakerRole: 'boy', pose: 'self-intro', variant: 4 },
      d3: { sentence: 'मम नाम मीरा।', iast: 'mama nāma Mīrā.', speakerRole: 'girl', pose: 'self-intro', variant: 4 },
    },
    {
      questionSentence: 'नमस्ते! मम नाम सुरेशः।',
      questionIast: 'namaste! mama nāma Sureśaḥ.',
      instructionEn: 'Listen to the greeting! Pick the picture of the boy introducing himself as सुरेशः.',
      correctSentence: 'मम नाम सुरेशः।',
      correctIast: 'mama nāma Sureśaḥ.',
      correctPose: 'self-intro',
      speakerRole: 'boy',
      variant: 5,
      grammarNote: 'मम नाम सुरेशः। means "My name is Suresha."',
      d1: { sentence: 'मम नाम काव्या।', iast: 'mama nāma Kāvyā.', speakerRole: 'girl', pose: 'self-intro', variant: 5 },
      d2: { sentence: 'भवतः नाम किम्?', iast: 'bhavataḥ nāma kim?', speakerRole: 'girl', addresseeRole: 'boy', pose: 'ask-male', variant: 6 },
      d3: { sentence: 'भवत्याः नाम किम्?', iast: 'bhavatyāḥ nāma kim?', speakerRole: 'boy', addresseeRole: 'girl', pose: 'ask-female', variant: 6 },
    },
    {
      questionSentence: 'नमस्ते! मम नाम काव्या।',
      questionIast: 'namaste! mama nāma Kāvyā.',
      instructionEn: 'Listen to the greeting! Pick the picture of the girl introducing herself as काव्या.',
      correctSentence: 'मम नाम काव्या।',
      correctIast: 'mama nāma Kāvyā.',
      correctPose: 'self-intro',
      speakerRole: 'girl',
      variant: 5,
      grammarNote: 'मम नाम काव्या। means "My name is Kavya."',
      d1: { sentence: 'मम नाम रविः।', iast: 'mama nāma Raviḥ.', speakerRole: 'boy', pose: 'self-intro', variant: 6 },
      d2: { sentence: 'भवतः नाम किम्?', iast: 'bhavataḥ nāma kim?', speakerRole: 'boy', addresseeRole: 'boy', pose: 'ask-male', variant: 7 },
      d3: { sentence: 'भवत्याः नाम किम्?', iast: 'bhavatyāḥ nāma kim?', speakerRole: 'girl', addresseeRole: 'girl', pose: 'ask-female', variant: 7 },
    },
    {
      questionSentence: 'मम नाम उमा। भवतः नाम किम्?',
      questionIast: 'mama nāma Umā. bhavataḥ nāma kim?',
      instructionEn: 'Uma greets a boy and asks his name. Pick the boy giving his reply.',
      correctSentence: 'मम नाम रविः।',
      correctIast: 'mama nāma Raviḥ.',
      correctPose: 'reply',
      speakerRole: 'boy',
      addresseeRole: 'girl',
      variant: 6,
      grammarNote: 'Uma used भवतः because she is speaking to a boy.',
      d1: { sentence: 'मम नाम प्रिया।', iast: 'mama nāma Priyā.', speakerRole: 'girl', addresseeRole: 'girl', pose: 'reply', variant: 7 },
      d2: { sentence: 'भवत्याः नाम किम्?', iast: 'bhavatyāḥ nāma kim?', speakerRole: 'boy', addresseeRole: 'girl', pose: 'ask-female', variant: 0 },
      d3: { sentence: 'भवतः नाम किम्?', iast: 'bhavataḥ nāma kim?', speakerRole: 'girl', addresseeRole: 'boy', pose: 'ask-male', variant: 0 },
    },
    {
      questionSentence: 'मम नाम किरणः। भवत्याः नाम किम्?',
      questionIast: 'mama nāma Kiraṇaḥ. bhavatyāḥ nāma kim?',
      instructionEn: 'Kirana greets a girl and asks her name. Pick the girl giving her reply.',
      correctSentence: 'मम नाम प्रिया।',
      correctIast: 'mama nāma Priyā.',
      correctPose: 'reply',
      speakerRole: 'girl',
      addresseeRole: 'boy',
      variant: 7,
      grammarNote: 'Kirana used भवत्याः because he is speaking to a girl.',
      d1: { sentence: 'मम नाम मोहनः।', iast: 'mama nāma Mohanaḥ.', speakerRole: 'boy', addresseeRole: 'boy', pose: 'reply', variant: 3 },
      d2: { sentence: 'भवतः नाम किम्?', iast: 'bhavataḥ nāma kim?', speakerRole: 'boy', addresseeRole: 'boy', pose: 'ask-male', variant: 2 },
      d3: { sentence: 'भवत्याः नाम किम्?', iast: 'bhavatyāḥ nāma kim?', speakerRole: 'girl', addresseeRole: 'girl', pose: 'ask-female', variant: 1 },
    },
    {
      questionSentence: 'एषः बालकः। तं किं पृच्छामः?',
      questionIast: 'This is a boy. How do we ask his name?',
      instructionEn: 'Look at the boy standing in front of us. Choose the polite Sanskrit question for a boy.',
      correctSentence: 'भवतः नाम किम्?',
      correctIast: 'bhavataḥ nāma kim?',
      correctPose: 'ask-male',
      speakerRole: 'girl',
      addresseeRole: 'boy',
      variant: 3,
      grammarNote: 'For any boy or man (पुंल्लिङ्गम्), ask: भवतः नाम किम्?',
      d1: { sentence: 'भवत्याः नाम किम्?', iast: 'bhavatyāḥ nāma kim?', speakerRole: 'boy', addresseeRole: 'girl', pose: 'ask-female', variant: 5 },
      d2: { sentence: 'मम नाम लता।', iast: 'mama nāma Latā.', speakerRole: 'girl', pose: 'self-intro', variant: 2 },
      d3: { sentence: 'मम नाम रामः।', iast: 'mama nāma Rāmaḥ.', speakerRole: 'boy', pose: 'self-intro', variant: 0 },
    },
    {
      questionSentence: 'एषा बालिका। तां किं पृच्छामः?',
      questionIast: 'This is a girl. How do we ask her name?',
      instructionEn: 'Look at the girl standing in front of us. Choose the polite Sanskrit question for a girl.',
      correctSentence: 'भवत्याः नाम किम्?',
      correctIast: 'bhavatyāḥ nāma kim?',
      correctPose: 'ask-female',
      speakerRole: 'boy',
      addresseeRole: 'girl',
      variant: 6,
      grammarNote: 'For any girl or woman (स्त्रीलिङ्गम्), ask: भवत्याः नाम किम्?',
      d1: { sentence: 'भवतः नाम किम्?', iast: 'bhavataḥ nāma kim?', speakerRole: 'girl', addresseeRole: 'boy', pose: 'ask-male', variant: 1 },
      d2: { sentence: 'मम नाम कृष्णः।', iast: 'mama nāma Kṛṣṇaḥ.', speakerRole: 'boy', pose: 'self-intro', variant: 1 },
      d3: { sentence: 'मम नाम सीता।', iast: 'mama nāma Sītā.', speakerRole: 'girl', pose: 'self-intro', variant: 0 },
    },
  ];

  convoConfigs.forEach((cfg, k) => {
    const qNum = 16 + k;
    const setting = BACKDROPS[(qNum + 1) % BACKDROPS.length];
    const rawOptions: AbhyasaOption[] = [
      {
        id: `t1-q${qNum}-a`,
        sentence: cfg.correctSentence,
        iast: cfg.correctIast,
        media: {
          type: 'illustration',
          spatialMode: 'dialogue',
          speakerRole: cfg.speakerRole,
          addresseeRole: cfg.addresseeRole,
          dialoguePose: cfg.correctPose,
          characterVariant: cfg.variant,
          settingId: setting,
          alt: `Matching conversation scene for ${cfg.correctIast}`,
        },
      },
      {
        id: `t1-q${qNum}-b`,
        sentence: cfg.d1.sentence,
        iast: cfg.d1.iast,
        media: {
          type: 'illustration',
          spatialMode: 'dialogue',
          speakerRole: cfg.d1.speakerRole,
          addresseeRole: cfg.d1.addresseeRole,
          dialoguePose: cfg.d1.pose,
          characterVariant: cfg.d1.variant,
          settingId: 'garden',
          alt: `Distractor conversation scene for ${cfg.d1.iast}`,
        },
      },
      {
        id: `t1-q${qNum}-c`,
        sentence: cfg.d2.sentence,
        iast: cfg.d2.iast,
        media: {
          type: 'illustration',
          spatialMode: 'dialogue',
          speakerRole: cfg.d2.speakerRole,
          addresseeRole: cfg.d2.addresseeRole,
          dialoguePose: cfg.d2.pose,
          characterVariant: cfg.d2.variant,
          settingId: 'courtyard',
          alt: `Distractor conversation scene for ${cfg.d2.iast}`,
        },
      },
      {
        id: `t1-q${qNum}-d`,
        sentence: cfg.d3.sentence,
        iast: cfg.d3.iast,
        media: {
          type: 'illustration',
          spatialMode: 'dialogue',
          speakerRole: cfg.d3.speakerRole,
          addresseeRole: cfg.d3.addresseeRole,
          dialoguePose: cfg.d3.pose,
          characterVariant: cfg.d3.variant,
          settingId: 'schoolyard',
          alt: `Distractor conversation scene for ${cfg.d3.iast}`,
        },
      },
    ];
    const { options, correctIndex } = rotateOptions(rawOptions, qNum + 2);
    // Avoid dvivachana words in questionSentence! Replace Q18 & Q19 prompts with strictly Ekavacana/Bahuvacana phrasing!
    const safeQuestion =
      qNum === 18
        ? 'बालकः मित्रं पृच्छति — किं वदति?'
        : qNum === 19
          ? 'बालिका सखीं पृच्छति — किं वदति?'
          : cfg.questionSentence;

    questions.push({
      id: `intro-q-${qNum}`,
      order: qNum,
      questionSentence: safeQuestion,
      questionIast: cfg.questionIast,
      instructionEn: cfg.instructionEn,
      audioText: safeQuestion,
      questionMedia: {
        type: 'illustration',
        spatialMode: 'dialogue',
        speakerRole: cfg.speakerRole,
        addresseeRole: cfg.addresseeRole,
        dialoguePose: cfg.correctPose,
        characterVariant: cfg.variant,
        settingId: setting,
        alt: `Conversation scene: ${cfg.instructionEn}`,
      },
      options,
      correctIndex,
      grammarNote: cfg.grammarNote,
    });
  });

  return questions;
}

// =============================================================================
// TOPICS 2, 3, 4: Distant Demonstratives (सः कः? / सा का? / तत् किम्?)
// =============================================================================

function buildDistantTopicQuestions(
  prefix: 'sah' | 'saa' | 'tat',
  questionPrompt: string,
  questionIast: string,
  demonstrative: 'सः' | 'सा' | 'तत्',
  demonstrativeIast: 'saḥ' | 'sā' | 'tat',
  subjects: RoleSeed[],
  grammarTip: string,
): AbhyasaQuestion[] {
  return subjects.map((subject, idx) => {
    const qNum = idx + 1;
    const setting = BACKDROPS[idx % BACKDROPS.length];
    const indices = pickFourDistinctIndices(idx, subjects.length, idx * 3 + 1);
    const rawOptions: AbhyasaOption[] = indices.map((subjIdx, optIdx) => {
      const item = subjects[subjIdx];
      return {
        id: `${prefix}-q${qNum}-${String.fromCharCode(97 + optIdx)}`,
        sentence: `${demonstrative} ${item.devanagari}।`,
        iast: `${demonstrativeIast} ${item.iast}.`,
        englishHint: `That is a ${item.english}.`,
        media: {
          type: 'illustration',
          spatialMode: 'portrait',
          subjectId: item.id,
          alt: `Picture of a ${item.english}`,
        },
      };
    });
    const { options, correctIndex } = rotateOptions(rawOptions, idx + (prefix === 'saa' ? 1 : prefix === 'tat' ? 2 : 0));

    return {
      id: `${prefix}-q-${qNum}`,
      order: qNum,
      questionSentence: questionPrompt,
      questionIast,
      instructionEn: `Look far away where the child is pointing! Tap the matching picture and Sanskrit sentence.`,
      audioText: questionPrompt,
      questionMedia: {
        type: 'illustration',
        spatialMode: 'distant',
        subjectId: subject.id,
        settingId: setting,
        alt: `Foreground child pointing across the ${setting} toward a distant ${subject.english}`,
        animatedClip: idx % 6 === 0,
      },
      options,
      correctIndex,
      grammarNote: `${demonstrative} ${subject.devanagari}। — ${grammarTip}`,
    };
  });
}

// =============================================================================
// TOPIC 5: Nearby Demonstratives (एषः-कः?, एषा-का?, एतत्-किम्? — 25 Questions)
// 9 एषः (Male) + 8 एषा (Female) + 8 एतत् (Neuter) with NEARBY close-up visual framing
// =============================================================================

function buildTopic5NearbyQuestions(): AbhyasaQuestion[] {
  const plan: { kind: 'male' | 'female' | 'neuter'; subjectIdx: number }[] = [
    { kind: 'male', subjectIdx: 0 },   // एषः बालकः।
    { kind: 'female', subjectIdx: 0 }, // एषा बालिका।
    { kind: 'neuter', subjectIdx: 0 }, // एतत् पुस्तकम्।
    { kind: 'male', subjectIdx: 1 },   // एषः वैद्यः।
    { kind: 'female', subjectIdx: 1 }, // एषा शिक्षिका।
    { kind: 'neuter', subjectIdx: 1 }, // एतत् फलम्।
    { kind: 'male', subjectIdx: 2 },   // एषः आरक्षकः।
    { kind: 'female', subjectIdx: 2 }, // एषा वैद्या।
    { kind: 'neuter', subjectIdx: 2 }, // एतत् पुष्पम्।
    { kind: 'male', subjectIdx: 3 },   // एषः शिक्षकः।
    { kind: 'female', subjectIdx: 5 }, // एषा गायिका।
    { kind: 'neuter', subjectIdx: 5 }, // एतत् कन्दुकम्।
    { kind: 'male', subjectIdx: 4 },   // एषः कृषकः।
    { kind: 'female', subjectIdx: 6 }, // एषा नर्तकी।
    { kind: 'neuter', subjectIdx: 6 }, // एतत् कमलम्।
    { kind: 'male', subjectIdx: 8 },   // एषः राजा।
    { kind: 'female', subjectIdx: 7 }, // एषा माता।
    { kind: 'neuter', subjectIdx: 10 }, // एतत् विमानम्।
    { kind: 'male', subjectIdx: 11 },  // एषः चित्रकारः।
    { kind: 'female', subjectIdx: 15 }, // एषा राज्ञी।
    { kind: 'neuter', subjectIdx: 11 }, // एतत् छत्रम्।
    { kind: 'male', subjectIdx: 12 },  // एषः पाचकः।
    { kind: 'female', subjectIdx: 17 }, // एषा छात्रा।
    { kind: 'neuter', subjectIdx: 18 }, // एतत् उपनेत्रम्।
    { kind: 'male', subjectIdx: 18 },  // एषः वैज्ञानिकः।
  ];

  return plan.map((entry, idx) => {
    const qNum = idx + 1;
    const setting = BACKDROPS[(idx + 3) % BACKDROPS.length];

    const pool =
      entry.kind === 'male'
        ? MALE_SUBJECTS
        : entry.kind === 'female'
          ? FEMALE_SUBJECTS
          : NEUTER_SUBJECTS;
    const demonstrative = entry.kind === 'male' ? 'एषः' : entry.kind === 'female' ? 'एषा' : 'एतत्';
    const demonstrativeIast = entry.kind === 'male' ? 'eṣaḥ' : entry.kind === 'female' ? 'eṣā' : 'etat';
    const questionPrompt = entry.kind === 'male' ? 'एषः कः?' : entry.kind === 'female' ? 'एषा का?' : 'एतत् किम्?';
    const questionIast = entry.kind === 'male' ? 'eṣaḥ kaḥ?' : entry.kind === 'female' ? 'eṣā kā?' : 'etat kim?';
    const subject = pool[entry.subjectIdx];

    const indices = pickFourDistinctIndices(entry.subjectIdx, pool.length, idx * 2 + 3);
    const rawOptions: AbhyasaOption[] = indices.map((subjIdx, optIdx) => {
      const item = pool[subjIdx];
      return {
        id: `near-q${qNum}-${String.fromCharCode(97 + optIdx)}`,
        sentence: `${demonstrative} ${item.devanagari}।`,
        iast: `${demonstrativeIast} ${item.iast}.`,
        englishHint: `This (nearby) is a ${item.english}.`,
        media: {
          type: 'illustration',
          spatialMode: 'portrait',
          subjectId: item.id,
          alt: `Close-up picture of a ${item.english}`,
        },
      };
    });

    const { options, correctIndex } = rotateOptions(rawOptions, idx + 3);

    return {
      id: `near-q-${qNum}`,
      order: qNum,
      questionSentence: questionPrompt,
      questionIast,
      instructionEn: `Notice the subject is RIGHT BESIDE the speaker (nearby!). Tap the matching card.`,
      audioText: questionPrompt,
      questionMedia: {
        type: 'illustration',
        spatialMode: 'nearby',
        subjectId: subject.id,
        settingId: setting,
        alt: `Close-up scene of a foreground child presenting a nearby ${subject.english}`,
        animatedClip: idx % 5 === 0,
      },
      options,
      correctIndex,
      grammarNote: `Use ${demonstrative} for someone or something NEARBY (close to you): ${demonstrative} ${subject.devanagari}।`,
    };
  });
}

// =============================================================================
// TOPICS 6 & 7: Akṣarābhyāsa (Ayanam Lesson Frameworks — Honest Draft + Working Sample Previews)
// =============================================================================

function buildAksharaSampleQuestions(prefix: 'ak12' | 'ak45'): AbhyasaQuestion[] {
  const sampleSets =
    prefix === 'ak12'
      ? [
          {
            letter: 'अ',
            word: 'अश्वः',
            prompt: 'एतत् किं अक्षरम्?',
            correct: 'एतत् अ-अक्षरम्।',
            distractors: [
              { letter: 'आ', sentence: 'एतत् आ-अक्षरम्।' },
              { letter: 'इ', sentence: 'एतत् इ-अक्षरम्।' },
              { letter: 'उ', sentence: 'एतत् उ-अक्षरम्।' },
            ],
          },
          {
            letter: 'क',
            word: 'कमलम्',
            prompt: 'कमलम् — प्रथमम् अक्षरं किम्?',
            correct: 'कमलम् — क-अक्षरम्।',
            distractors: [
              { letter: 'ग', sentence: 'कमलम् — ग-अक्षरम्।' },
              { letter: 'म', sentence: 'कमलम् — म-अक्षरम्।' },
              { letter: 'ल', sentence: 'कमलम् — ल-अक्षरम्।' },
            ],
          },
          {
            letter: 'फ',
            word: 'फलम्',
            prompt: 'फलम् — प्रथमम् अक्षरं किम्?',
            correct: 'फलम् — फ-अक्षरम्।',
            distractors: [
              { letter: 'प', sentence: 'फलम् — प-अक्षरम्।' },
              { letter: 'ब', sentence: 'फलम् — ब-अक्षरम्।' },
              { letter: 'म', sentence: 'फलम् — म-अक्षरम्।' },
            ],
          },
          {
            letter: 'प',
            word: 'पुस्तकम्',
            prompt: 'पुस्तकम् — प्रथमम् अक्षरं किम्?',
            correct: 'पुस्तकम् — प-अक्षरम्।',
            distractors: [
              { letter: 'फ', sentence: 'पुस्तकम् — फ-अक्षरम्।' },
              { letter: 'त', sentence: 'पुस्तकम् — त-अक्षरम्।' },
              { letter: 'क', sentence: 'पुस्तकम् — क-अक्षरम्।' },
            ],
          },
          {
            letter: 'ग',
            word: 'गृहम्',
            prompt: 'गृहम् — प्रथमम् अक्षरं किम्?',
            correct: 'गृहम् — ग-अक्षरम्।',
            distractors: [
              { letter: 'क', sentence: 'गृहम् — क-अक्षरम्।' },
              { letter: 'घ', sentence: 'गृहम् — घ-अक्षरम्।' },
              { letter: 'च', sentence: 'गृहम् — च-अक्षरम्।' },
            ],
          },
        ]
      : [
          {
            letter: 'च',
            word: 'चक्रम्',
            prompt: 'चक्रम् — प्रथमम् अक्षरं किम्?',
            correct: 'चक्रम् — च-अक्षरम्।',
            distractors: [
              { letter: 'छ', sentence: 'चक्रम् — छ-अक्षरम्।' },
              { letter: 'ज', sentence: 'चक्रम् — ज-अक्षरम्।' },
              { letter: 'ट', sentence: 'चक्रम् — ट-अक्षरम्।' },
            ],
          },
          {
            letter: 'छ',
            word: 'छत्रम्',
            prompt: 'छत्रम् — प्रथमम् अक्षरं किम्?',
            correct: 'छत्रम् — छ-अक्षरम्।',
            distractors: [
              { letter: 'च', sentence: 'छत्रम् — च-अक्षरम्।' },
              { letter: 'ज', sentence: 'छत्रम् — ज-अक्षरम्।' },
              { letter: 'झ', sentence: 'छत्रम् — झ-अक्षरम्।' },
            ],
          },
          {
            letter: 'ज',
            word: 'जलम्',
            prompt: 'जलम् — प्रथमम् अक्षरं किम्?',
            correct: 'जलम् — ज-अक्षरम्।',
            distractors: [
              { letter: 'च', sentence: 'जलम् — च-अक्षरम्।' },
              { letter: 'ल', sentence: 'जलम् — ल-अक्षरम्।' },
              { letter: 'म', sentence: 'जलम् — म-अक्षरम्।' },
            ],
          },
          {
            letter: 'व',
            word: 'वस्त्रम्',
            prompt: 'वस्त्रम् — प्रथमम् अक्षरं किम्?',
            correct: 'वस्त्रम् — व-अक्षरम्।',
            distractors: [
              { letter: 'ब', sentence: 'वस्त्रम् — ब-अक्षरम्।' },
              { letter: 'स', sentence: 'वस्त्रम् — स-अक्षरम्।' },
              { letter: 'त', sentence: 'वस्त्रम् — त-अक्षरम्।' },
            ],
          },
          {
            letter: 'म',
            word: 'मन्दिरम्',
            prompt: 'मन्दिरम् — प्रथमम् अक्षरं किम्?',
            correct: 'मन्दिरम् — म-अक्षरम्।',
            distractors: [
              { letter: 'न', sentence: 'मन्दिरम् — न-अक्षरम्।' },
              { letter: 'द', sentence: 'मन्दिरम् — द-अक्षरम्।' },
              { letter: 'र', sentence: 'मन्दिरम् — र-अक्षरम्।' },
            ],
          },
        ];

  const objByWord: Record<string, string> = {
    कमलम्: 'obj-kamalam',
    फलम्: 'obj-phalam',
    पुस्तकम्: 'obj-pustakam',
    गृहम्: 'obj-griham',
    चक्रम्: 'obj-chakram',
    छत्रम्: 'obj-chhatram',
    जलम्: 'obj-jalam',
    वस्त्रम्: 'obj-vastram',
    मन्दिरम्: 'obj-mandiram',
  };

  return sampleSets.map((item, idx) => {
    const qNum = idx + 1;
    const rawOptions: AbhyasaOption[] = [
      {
        id: `${prefix}-s${qNum}-a`,
        sentence: item.correct,
        audioText: item.letter,
        media: {
          type: 'illustration',
          spatialMode: 'letter-card',
          letterGlyph: item.letter,
          characterVariant: idx,
          alt: `Wooden letter tile for ${item.letter}`,
        },
      },
      ...item.distractors.map((d, dIdx) => ({
        id: `${prefix}-s${qNum}-${String.fromCharCode(98 + dIdx)}`,
        sentence: d.sentence,
        audioText: d.letter,
        media: {
          type: 'illustration' as const,
          spatialMode: 'letter-card' as const,
          letterGlyph: d.letter,
          characterVariant: idx + dIdx + 1,
          alt: `Wooden letter tile for ${d.letter}`,
        },
      })),
    ];
    const { options, correctIndex } = rotateOptions(rawOptions, idx + 1);
    const subjectId = objByWord[item.word];

    return {
      id: `${prefix}-sample-${qNum}`,
      order: qNum,
      questionSentence: item.prompt,
      instructionEn:
        'SAMPLE PREVIEW: Replace with your authentic Ayanam lesson letters/words in Admin > Abhyāsa Manager.',
      audioText: item.word,
      questionMedia: subjectId
        ? {
            type: 'illustration',
            spatialMode: 'nearby',
            subjectId,
            settingId: 'classroom',
            alt: `Classroom illustration for sample word ${item.word}`,
          }
        : {
            type: 'illustration',
            spatialMode: 'letter-card',
            letterGlyph: item.letter,
            characterVariant: idx,
            alt: `Sample letter card for ${item.letter}`,
            animatedClip: true,
          },
      options,
      correctIndex,
      grammarNote: 'Sample visual template awaiting Ayanam textbook source import.',
      isSampleTemplate: true,
    };
  });
}

/**
 * Generates up to 25 validated visual Akṣarābhyāsa questions strictly from administrator-supplied
 * authentic Ayanam Lesson 1/2 or Lesson 4/5 letters and words.
 */
export function buildQuestionsFromAyanamImport(
  exerciseId: 'akshara-1-2' | 'akshara-4-5',
  entries: AyanamImportEntry[],
): AbhyasaQuestion[] {
  const cleanEntries = entries
    .map((e) => ({
      letter: e.letter.trim(),
      wordDevanagari: e.wordDevanagari.trim(),
      meaningEn: e.meaningEn?.trim() || '',
      sentenceDevanagari: e.sentenceDevanagari?.trim() || '',
      subjectId: e.subjectId?.trim() || '',
      mediaUrl: e.mediaUrl?.trim() || '',
    }))
    .filter((e) => e.letter && e.wordDevanagari);

  if (cleanEntries.length < 4) {
    return [];
  }

  const uniqueLetters = Array.from(new Set(cleanEntries.map((e) => e.letter)));
  const fallbackDistractorLetters = ['अ', 'क', 'च', 'त', 'प', 'म', 'र', 'ल', 'स', 'न'];
  const letterPool =
    uniqueLetters.length >= 4
      ? uniqueLetters
      : Array.from(new Set([...uniqueLetters, ...fallbackDistractorLetters]));

  const questions: AbhyasaQuestion[] = [];
  for (let i = 0; i < 25; i++) {
    const entry = cleanEntries[i % cleanEntries.length];
    const mode = i % 3; // Rotate across 3 visual modes: picture-to-letter, listen-letter, word-letter match
    const qNum = i + 1;

    const distractorLetters: string[] = [];
    for (let offset = 1; offset <= letterPool.length && distractorLetters.length < 3; offset++) {
      const cand = letterPool[(letterPool.indexOf(entry.letter) + offset + i) % letterPool.length];
      if (cand !== entry.letter && !distractorLetters.includes(cand)) {
        distractorLetters.push(cand);
      }
    }

    const correctSentence =
      entry.sentenceDevanagari && /[।॥?!]$/.test(entry.sentenceDevanagari)
        ? entry.sentenceDevanagari
        : `${entry.wordDevanagari} — ${entry.letter}-अक्षरम्।`;

    const rawOptions: AbhyasaOption[] = [
      {
        id: `${exerciseId}-q${qNum}-a`,
        sentence: correctSentence,
        englishHint: entry.meaningEn || undefined,
        audioText: entry.wordDevanagari,
        media: {
          type: 'illustration',
          spatialMode: 'letter-card',
          letterGlyph: entry.letter,
          characterVariant: i,
          alt: `Letter tile ${entry.letter}`,
        },
      },
      ...distractorLetters.map((dl, dIdx) => ({
        id: `${exerciseId}-q${qNum}-${String.fromCharCode(98 + dIdx)}`,
        sentence: `${entry.wordDevanagari} — ${dl}-अक्षरम्।`,
        audioText: dl,
        media: {
          type: 'illustration' as const,
          spatialMode: 'letter-card' as const,
          letterGlyph: dl,
          characterVariant: i + dIdx + 1,
          alt: `Letter tile ${dl}`,
        },
      })),
    ];

    const { options, correctIndex } = rotateOptions(rawOptions, i);

    const questionSentence =
      mode === 0
        ? `${entry.wordDevanagari} — प्रथमम् अक्षरं किम्?`
        : mode === 1
          ? `एतत् किं अक्षरम्?`
          : `चित्रेण सह योग्यम् अक्षरं चिनुत।`;

    const questionMedia = entry.mediaUrl
      ? {
          type: 'image' as const,
          url: entry.mediaUrl,
          alt: `Ayanam lesson visual for ${entry.wordDevanagari}`,
        }
      : entry.subjectId
        ? {
            type: 'illustration' as const,
            spatialMode: 'nearby' as const,
            subjectId: entry.subjectId,
            settingId: 'classroom' as const,
            alt: `Visual scene for ${entry.wordDevanagari}`,
          }
        : {
            type: 'illustration' as const,
            spatialMode: 'letter-card' as const,
            letterGlyph: entry.letter,
            characterVariant: i,
            alt: `Visual letter card for ${entry.letter}`,
            animatedClip: mode === 1,
          };

    questions.push({
      id: `${exerciseId}-q-${qNum}`,
      order: qNum,
      questionSentence,
      instructionEn:
        mode === 1
          ? 'Listen to the Sanskrit letter and tap the matching visual tile.'
          : `Identify the matching Sanskrit letter for ${entry.wordDevanagari}.`,
      audioText: mode === 1 ? entry.letter : entry.wordDevanagari,
      questionMedia,
      options,
      correctIndex,
      grammarNote: `Ayanam Akṣarābhyāsa: ${entry.letter} → ${entry.wordDevanagari}${entry.meaningEn ? ` (${entry.meaningEn})` : ''}`,
      isSampleTemplate: false,
    });
  }

  return questions;
}

export function createSeedAbhyasaExercises(): AbhyasaExercise[] {
  return [
    {
      id: 'intro-names',
      number: 1,
      titleDevanagari: 'मम नाम, भवतः नाम, भवत्याः नाम',
      titleEnglish: 'Self-Introductions & Asking Names',
      subtitle: 'Visual conversations teaching मम नाम, भवतः (male), and भवत्याः (female)',
      coverImageUrl: '/src/assets/images/abhyasa_intro_dialogue_1796215794324.jpg',
      accentTheme: 'sky',
      status: 'published',
      targetQuestionCount: 25,
      questions: buildTopic1Questions(),
      updatedAt: NOW_ISO,
    },
    {
      id: 'sah-kah',
      number: 2,
      titleDevanagari: 'सः, कः?',
      titleEnglish: 'Distant Masculine — Who is he?',
      subtitle: '25 distant pointing scenes for masculine nouns (सः बालकः। सः वैद्यः।)',
      coverImageUrl: '/src/assets/images/abhyasa_distant_scene_1796215792081.jpg',
      accentTheme: 'emerald',
      status: 'published',
      targetQuestionCount: 25,
      questions: buildDistantTopicQuestions(
        'sah',
        'सः कः?',
        'saḥ kaḥ?',
        'सः',
        'saḥ',
        MALE_SUBJECTS,
        'Use सः for a distant boy or man (पुंल्लिङ्गम्).',
      ),
      updatedAt: NOW_ISO,
    },
    {
      id: 'saa-kaa',
      number: 3,
      titleDevanagari: 'सा, का?',
      titleEnglish: 'Distant Feminine — Who is she?',
      subtitle: '25 distant pointing scenes for feminine nouns (सा बालिका। सा शिक्षिका।)',
      coverImageUrl: '/src/assets/images/abhyasa_distant_female_1796215792214.jpg',
      accentTheme: 'rose',
      status: 'published',
      targetQuestionCount: 25,
      questions: buildDistantTopicQuestions(
        'saa',
        'सा का?',
        'sā kā?',
        'सा',
        'sā',
        FEMALE_SUBJECTS,
        'Use सा for a distant girl or woman (स्त्रीलिङ्गम्).',
      ),
      updatedAt: NOW_ISO,
    },
    {
      id: 'tat-kim',
      number: 4,
      titleDevanagari: 'तत्, किम्?',
      titleEnglish: 'Distant Neuter — What is that?',
      subtitle: '25 distant scenes with verified neuter objects (तत् पुस्तकम्। तत् फलम्।)',
      coverImageUrl: '/src/assets/images/abhyasa_distant_object_1796215796746.jpg',
      accentTheme: 'amber',
      status: 'published',
      targetQuestionCount: 25,
      questions: buildDistantTopicQuestions(
        'tat',
        'तत् किम्?',
        'tat kim?',
        'तत्',
        'tat',
        NEUTER_SUBJECTS,
        'Use तत् for a distant neuter object (नपुंसकलिङ्गम्).',
      ),
      updatedAt: NOW_ISO,
    },
    {
      id: 'eshah-eshaa-etat',
      number: 5,
      titleDevanagari: 'एषः-कः?, एषा-का?, एतत्-किम्?',
      titleEnglish: 'Nearby Demonstratives — Close-Up Scenes',
      subtitle: '25 close-up nearby scenes contrasting एषः / एषा / एतत् with distant सः / सा / तत्',
      coverImageUrl: '/src/assets/images/abhyasa_nearby_scene_1796215791154.jpg',
      accentTheme: 'violet',
      status: 'published',
      targetQuestionCount: 25,
      questions: buildTopic5NearbyQuestions(),
      updatedAt: NOW_ISO,
    },
    {
      id: 'akshara-1-2',
      number: 6,
      titleDevanagari: 'अक्षराभ्यासः – पाठः 1, 2',
      titleEnglish: 'Akṣarābhyāsa — Ayanam Lessons 1 & 2',
      subtitle: '25-question visual framework with sample previews — import authentic Ayanam Lessons 1 & 2 in Admin',
      coverImageUrl: '/src/assets/images/abhyasa_akshara_studio_1796215793684.jpg',
      accentTheme: 'teal',
      status: 'draft',
      targetQuestionCount: 25,
      sourceNote:
        'Awaiting authentic Ayanam Lesson 1 & 2 textbook letters/words. Includes 5 clearly marked sample visual templates; import your Ayanam source list in Admin > Abhyāsa Manager to populate and publish all 25 questions.',
      questions: buildAksharaSampleQuestions('ak12'),
      updatedAt: NOW_ISO,
    },
    {
      id: 'akshara-4-5',
      number: 7,
      titleDevanagari: 'अक्षराभ्यासः – पाठः 4, 5',
      titleEnglish: 'Akṣarābhyāsa — Ayanam Lessons 4 & 5',
      subtitle: '25-question visual framework with sample previews — import authentic Ayanam Lessons 4 & 5 in Admin',
      coverImageUrl: '/src/assets/images/abhyasa_akshara_studio_1796215793684.jpg',
      accentTheme: 'orange',
      status: 'draft',
      targetQuestionCount: 25,
      sourceNote:
        'Awaiting authentic Ayanam Lesson 4 & 5 textbook letters/words. Includes 5 clearly marked sample visual templates; import your Ayanam source list in Admin > Abhyāsa Manager to populate and publish all 25 questions.',
      questions: buildAksharaSampleQuestions('ak45'),
      updatedAt: NOW_ISO,
    },
  ];
}
