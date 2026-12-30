import type {
  AbhyasaBackdropId,
  AbhyasaExercise,
  AbhyasaOption,
  AbhyasaQuestion,
} from './abhyasaTypes.ts';
import { createSection2Exercises, createSection3Exercises } from './abhyasaSection2And3Data.ts';
import { createSection4Exercises } from './abhyasaSection4Data.ts';
import {
  ABHYASA_ANIM_OPTION_URLS,
  ABHYASA_ANIM_QUESTION_URLS,
} from './abhyasaAnimManifest.ts';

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
// TOPIC 1.1: मम नाम, भवतः नाम, भवत्याः नाम (6 Curated Visual Dialogue Questions)
// =============================================================================

function buildTopic1Questions(): AbhyasaQuestion[] {
  interface IntroQuestionCfg {
    questionSentence: string;
    questionIast: string;
    instructionEn: string;
    speakerRole: 'boy' | 'girl';
    addresseeRole: 'boy' | 'girl';
    correctPose: 'ask-male' | 'ask-female' | 'self-intro';
    variant: number;
    setting: AbhyasaBackdropId;
    correct: { sentence: string; iast: string; englishHint: string };
    distractors: [
      {
        sentence: string;
        iast: string;
        englishHint: string;
        speakerRole: 'boy' | 'girl';
        addresseeRole: 'boy' | 'girl';
        pose: 'ask-male' | 'ask-female' | 'self-intro';
        variant: number;
      },
      {
        sentence: string;
        iast: string;
        englishHint: string;
        speakerRole: 'boy' | 'girl';
        addresseeRole: 'boy' | 'girl';
        pose: 'ask-male' | 'ask-female' | 'self-intro';
        variant: number;
      },
      {
        sentence: string;
        iast: string;
        englishHint: string;
        speakerRole: 'boy' | 'girl';
        addresseeRole: 'boy' | 'girl';
        pose: 'ask-male' | 'ask-female' | 'self-intro';
        variant: number;
      },
    ];
    grammarNote: string;
  }

  const curatedConfigs: IntroQuestionCfg[] = [
    {
      questionSentence: 'बालिका बालकं नाम पृच्छति। किं वदति?',
      questionIast: 'bālikā bālakaṁ nāma pṛcchati. kiṁ vadati?',
      instructionEn: 'Look at the girl asking a boy his name. Choose the matching Sanskrit question.',
      speakerRole: 'girl',
      addresseeRole: 'boy',
      correctPose: 'ask-male',
      variant: 0,
      setting: 'schoolyard',
      correct: {
        sentence: 'भवतः नाम किम्?',
        iast: 'bhavataḥ nāma kim?',
        englishHint: 'What is your name? (to a boy)',
      },
      distractors: [
        {
          sentence: 'भवत्याः नाम किम्?',
          iast: 'bhavatyāḥ nāma kim?',
          englishHint: 'What is your name? (to a girl)',
          speakerRole: 'boy',
          addresseeRole: 'girl',
          pose: 'ask-female',
          variant: 1,
        },
        {
          sentence: 'मम नाम रामः।',
          iast: 'mama nāma rāmaḥ.',
          englishHint: 'My name is Rāma.',
          speakerRole: 'boy',
          addresseeRole: 'girl',
          pose: 'self-intro',
          variant: 0,
        },
        {
          sentence: 'मम नाम सीता।',
          iast: 'mama nāma sītā.',
          englishHint: 'My name is Sītā.',
          speakerRole: 'girl',
          addresseeRole: 'boy',
          pose: 'self-intro',
          variant: 0,
        },
      ],
      grammarNote: 'Use भवतः नाम किम्? when politely asking a boy or man his name.',
    },
    {
      questionSentence: 'भवतः नाम किम्? (रामः वदति)',
      questionIast: 'bhavataḥ nāma kim? (rāmaḥ vadati)',
      instructionEn: 'Rāma introduces himself with his hand on his heart. Pick his reply.',
      speakerRole: 'boy',
      addresseeRole: 'girl',
      correctPose: 'self-intro',
      variant: 0,
      setting: 'classroom',
      correct: {
        sentence: 'मम नाम रामः।',
        iast: 'mama nāma rāmaḥ.',
        englishHint: 'My name is Rāma.',
      },
      distractors: [
        {
          sentence: 'मम नाम कृष्णः।',
          iast: 'mama nāma kṛṣṇaḥ.',
          englishHint: 'My name is Kṛṣṇa.',
          speakerRole: 'boy',
          addresseeRole: 'boy',
          pose: 'self-intro',
          variant: 1,
        },
        {
          sentence: 'भवतः नाम किम्?',
          iast: 'bhavataḥ nāma kim?',
          englishHint: 'What is your name? (to a boy)',
          speakerRole: 'girl',
          addresseeRole: 'boy',
          pose: 'ask-male',
          variant: 2,
        },
        {
          sentence: 'मम नाम सीता।',
          iast: 'mama nāma sītā.',
          englishHint: 'My name is Sītā.',
          speakerRole: 'girl',
          addresseeRole: 'boy',
          pose: 'self-intro',
          variant: 0,
        },
      ],
      grammarNote: 'Use मम नाम ___। whenever you introduce yourself.',
    },
    {
      questionSentence: 'बालकः बालिकां नाम पृच्छति। किं वदति?',
      questionIast: 'bālakaḥ bālikāṁ nāma pṛcchati. kiṁ vadati?',
      instructionEn: 'Look at the boy asking a girl her name. Choose the matching Sanskrit question.',
      speakerRole: 'boy',
      addresseeRole: 'girl',
      correctPose: 'ask-female',
      variant: 1,
      setting: 'garden',
      correct: {
        sentence: 'भवत्याः नाम किम्?',
        iast: 'bhavatyāḥ nāma kim?',
        englishHint: 'What is your name? (to a girl)',
      },
      distractors: [
        {
          sentence: 'भवतः नाम किम्?',
          iast: 'bhavataḥ nāma kim?',
          englishHint: 'What is your name? (to a boy)',
          speakerRole: 'girl',
          addresseeRole: 'boy',
          pose: 'ask-male',
          variant: 0,
        },
        {
          sentence: 'मम नाम सीता।',
          iast: 'mama nāma sītā.',
          englishHint: 'My name is Sītā.',
          speakerRole: 'girl',
          addresseeRole: 'boy',
          pose: 'self-intro',
          variant: 0,
        },
        {
          sentence: 'मम नाम अर्जुनः।',
          iast: 'mama nāma arjunaḥ.',
          englishHint: 'My name is Arjuna.',
          speakerRole: 'boy',
          addresseeRole: 'girl',
          pose: 'self-intro',
          variant: 2,
        },
      ],
      grammarNote: 'Use भवत्याः नाम किम्? when politely asking a girl or woman her name.',
    },
    {
      questionSentence: 'भवत्याः नाम किम्? (सीता वदति)',
      questionIast: 'bhavatyāḥ nāma kim? (sītā vadati)',
      instructionEn: 'Sītā smiles and shares her name. Choose her complete Sanskrit answer.',
      speakerRole: 'girl',
      addresseeRole: 'boy',
      correctPose: 'self-intro',
      variant: 0,
      setting: 'courtyard',
      correct: {
        sentence: 'मम नाम सीता।',
        iast: 'mama nāma sītā.',
        englishHint: 'My name is Sītā.',
      },
      distractors: [
        {
          sentence: 'मम नाम गीता।',
          iast: 'mama nāma gītā.',
          englishHint: 'My name is Gītā.',
          speakerRole: 'girl',
          addresseeRole: 'girl',
          pose: 'self-intro',
          variant: 3,
        },
        {
          sentence: 'भवत्याः नाम किम्?',
          iast: 'bhavatyāḥ nāma kim?',
          englishHint: 'What is your name? (to a girl)',
          speakerRole: 'boy',
          addresseeRole: 'girl',
          pose: 'ask-female',
          variant: 2,
        },
        {
          sentence: 'मम नाम रामः।',
          iast: 'mama nāma rāmaḥ.',
          englishHint: 'My name is Rāma.',
          speakerRole: 'boy',
          addresseeRole: 'girl',
          pose: 'self-intro',
          variant: 0,
        },
      ],
      grammarNote: 'Both boys and girls reply with मम नाम ___। (My name is ___).',
    },
    {
      questionSentence: 'बालकः मित्रं पृच्छति — किं वदति?',
      questionIast: 'bālakaḥ mitraṁ pṛcchati — kiṁ vadati?',
      instructionEn: 'A boy meets a new male friend at school. How does he ask his name?',
      speakerRole: 'boy',
      addresseeRole: 'boy',
      correctPose: 'ask-male',
      variant: 3,
      setting: 'park',
      correct: {
        sentence: 'भवतः नाम किम्?',
        iast: 'bhavataḥ nāma kim?',
        englishHint: 'What is your name? (to a boy)',
      },
      distractors: [
        {
          sentence: 'भवत्याः नाम किम्?',
          iast: 'bhavatyāḥ nāma kim?',
          englishHint: 'What is your name? (to a girl)',
          speakerRole: 'girl',
          addresseeRole: 'girl',
          pose: 'ask-female',
          variant: 2,
        },
        {
          sentence: 'मम नाम मोहनः।',
          iast: 'mama nāma mohanaḥ.',
          englishHint: 'My name is Mohana.',
          speakerRole: 'boy',
          addresseeRole: 'boy',
          pose: 'self-intro',
          variant: 3,
        },
        {
          sentence: 'मम नाम राधा।',
          iast: 'mama nāma rādhā.',
          englishHint: 'My name is Rādhā.',
          speakerRole: 'girl',
          addresseeRole: 'girl',
          pose: 'self-intro',
          variant: 1,
        },
      ],
      grammarNote: 'Remember: भवतः (male listener) vs भवत्याः (female listener).',
    },
    {
      questionSentence: 'बालिका सखीं पृच्छति — किं वदति?',
      questionIast: 'bālikā sakhīṁ pṛcchati — kiṁ vadati?',
      instructionEn: 'A girl greets a new female friend in the garden. How does she ask her name?',
      speakerRole: 'girl',
      addresseeRole: 'girl',
      correctPose: 'ask-female',
      variant: 4,
      setting: 'village',
      correct: {
        sentence: 'भवत्याः नाम किम्?',
        iast: 'bhavatyāḥ nāma kim?',
        englishHint: 'What is your name? (to a girl)',
      },
      distractors: [
        {
          sentence: 'भवतः नाम किम्?',
          iast: 'bhavataḥ nāma kim?',
          englishHint: 'What is your name? (to a boy)',
          speakerRole: 'boy',
          addresseeRole: 'boy',
          pose: 'ask-male',
          variant: 4,
        },
        {
          sentence: 'मम नाम मीरा।',
          iast: 'mama nāma mīrā.',
          englishHint: 'My name is Mīrā.',
          speakerRole: 'girl',
          addresseeRole: 'girl',
          pose: 'self-intro',
          variant: 4,
        },
        {
          sentence: 'मम नाम गणेशः।',
          iast: 'mama nāma gaṇeśaḥ.',
          englishHint: 'My name is Gaṇeśa.',
          speakerRole: 'boy',
          addresseeRole: 'girl',
          pose: 'self-intro',
          variant: 4,
        },
      ],
      grammarNote: 'भवत्याः नाम किम्? is used whenever asking a girl or woman her name.',
    },
  ];

  const lesson1WebpByOrder: Record<number, string> = {
    1: '/assets/abhyasa-l1/q1-girl-asks-boy.webp',
    2: '/assets/abhyasa-l1/q2-rama-intro-self.webp',
    3: '/assets/abhyasa-l1/q3-boy-asks-girl.webp',
    4: '/assets/abhyasa-l1/q4-sita-intro-self.webp',
    5: '/assets/abhyasa-l1/q5-boy-asks-friend.webp',
    6: '/assets/abhyasa-l1/q6-girl-asks-friend.webp',
  };

  const resolveOptionMediaUrl = (
    sentence: string,
    speakerRole: 'boy' | 'girl',
    addresseeRole: 'boy' | 'girl',
    pose: 'ask-male' | 'ask-female' | 'self-intro',
  ): string | undefined => {
    if (pose === 'ask-male') {
      return speakerRole === 'boy' && addresseeRole === 'boy'
        ? '/assets/abhyasa-l1/q5-boy-asks-friend.webp'
        : '/assets/abhyasa-l1/q1-girl-asks-boy.webp';
    }
    if (pose === 'ask-female') {
      return speakerRole === 'girl' && addresseeRole === 'girl'
        ? '/assets/abhyasa-l1/q6-girl-asks-friend.webp'
        : '/assets/abhyasa-l1/q3-boy-asks-girl.webp';
    }
    if (sentence.includes('रामः')) return '/assets/abhyasa-l1/q2-rama-intro-self.webp';
    if (sentence.includes('सीता')) return '/assets/abhyasa-l1/q4-sita-intro-self.webp';
    if (sentence.includes('कृष्णः')) return '/assets/abhyasa-l1/opt-krishna.webp';
    if (sentence.includes('अर्जुनः')) return '/assets/abhyasa-l1/opt-arjuna.webp';
    if (sentence.includes('गीता')) return '/assets/abhyasa-l1/opt-gita.webp';
    if (sentence.includes('मोहनः')) return '/assets/abhyasa-l1/opt-mohana.webp';
    if (sentence.includes('राधा')) return '/assets/abhyasa-l1/opt-radha.webp';
    if (sentence.includes('मीरा')) return '/assets/abhyasa-l1/opt-mira.webp';
    if (sentence.includes('गणेशः')) return '/assets/abhyasa-l1/opt-ganesha.webp';
    return undefined;
  };

  return curatedConfigs.map((cfg, idx) => {
    const qNum = idx + 1;
    const webpUrl = lesson1WebpByOrder[qNum];
    const correctOptUrl = resolveOptionMediaUrl(
      cfg.correct.sentence,
      cfg.speakerRole,
      cfg.addresseeRole,
      cfg.correctPose,
    );
    const rawOptions: AbhyasaOption[] = [
      {
        id: `t1-q${qNum}-a`,
        sentence: cfg.correct.sentence,
        iast: cfg.correct.iast,
        englishHint: cfg.correct.englishHint,
        media: {
          type: correctOptUrl ? 'image' : 'illustration',
          url: correctOptUrl,
          animatedClip: Boolean(correctOptUrl),
          spatialMode: 'dialogue',
          speakerRole: cfg.speakerRole,
          addresseeRole: cfg.addresseeRole,
          dialoguePose: cfg.correctPose,
          characterVariant: cfg.variant,
          settingId: cfg.setting,
          alt: `Matching conversation scene for ${cfg.correct.iast}`,
        },
      },
      ...cfg.distractors.map((d, dIdx) => {
        const optUrl = resolveOptionMediaUrl(d.sentence, d.speakerRole, d.addresseeRole, d.pose);
        return {
          id: `t1-q${qNum}-${String.fromCharCode(98 + dIdx)}`,
          sentence: d.sentence,
          iast: d.iast,
          englishHint: d.englishHint,
          media: {
            type: (optUrl ? 'image' : 'illustration') as 'image' | 'illustration',
            url: optUrl,
            animatedClip: Boolean(optUrl),
            spatialMode: 'dialogue' as const,
            speakerRole: d.speakerRole,
            addresseeRole: d.addresseeRole,
            dialoguePose: d.pose,
            characterVariant: d.variant,
            settingId: BACKDROPS[(idx + dIdx + 1) % BACKDROPS.length],
            alt: `Conversation scene for ${d.iast}`,
          },
        };
      }),
    ];

    const { options, correctIndex } = rotateOptions(rawOptions, qNum * 3 + 1);

    return {
      id: `intro-q-${qNum}`,
      order: qNum,
      questionSentence: cfg.questionSentence,
      questionIast: cfg.questionIast,
      instructionEn: cfg.instructionEn,
      audioText: cfg.questionSentence,
      questionMedia: {
        type: webpUrl ? 'image' : 'illustration',
        url: webpUrl,
        animatedClip: Boolean(webpUrl),
        spatialMode: 'dialogue',
        speakerRole: cfg.speakerRole,
        addresseeRole: cfg.addresseeRole,
        dialoguePose: cfg.correctPose,
        characterVariant: cfg.variant,
        settingId: cfg.setting,
        alt: `Conversation scene: ${cfg.instructionEn}`,
      },
      options,
      correctIndex,
      grammarNote: cfg.grammarNote,
    };
  });
}

// =============================================================================
// TOPICS 2, 3, 4: Distant Demonstratives (सः कः? / सा का? / तत् किम्?)
// =============================================================================

const SAH_QUESTION_MEDIA_URLS: Record<string, string> = {
  'male-balakah': '/assets/abhyasa-l2/q1-balakah.webp',
  'male-vaidyah': '/assets/abhyasa-l2/q2-vaidyah.webp',
  'male-arakshakah': '/assets/abhyasa-l2/q3-arakshakah.webp',
  'male-shikshakah': '/assets/abhyasa-l2/q4-shikshakah.webp',
  'male-krishakah': '/assets/abhyasa-l2/q5-krishakah.webp',
  'male-gayakah': '/assets/abhyasa-l2/q6-gayakah.webp',
};

function buildDistantTopicQuestions(
  prefix: 'sah' | 'saa' | 'tat',
  questionPrompt: string,
  questionIast: string,
  demonstrative: 'सः' | 'सा' | 'तत्',
  demonstrativeIast: 'saḥ' | 'sā' | 'tat',
  subjects: RoleSeed[],
  grammarTip: string,
): AbhyasaQuestion[] {
  const isSahLesson = prefix === 'sah';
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
          ...(isSahLesson ? { animatedClip: true } : {}),
        },
      };
    });
    const { options, correctIndex } = rotateOptions(rawOptions, idx + (prefix === 'saa' ? 1 : prefix === 'tat' ? 2 : 0));
    const sahWebpUrl = isSahLesson ? SAH_QUESTION_MEDIA_URLS[subject.id] : undefined;

    return {
      id: `${prefix}-q-${qNum}`,
      order: qNum,
      questionSentence: questionPrompt,
      questionIast,
      instructionEn: `Look far away where the child is pointing! Tap the matching picture and Sanskrit sentence.`,
      audioText: questionPrompt,
      questionMedia: {
        type: sahWebpUrl ? 'image' : 'illustration',
        ...(sahWebpUrl ? { url: sahWebpUrl } : {}),
        spatialMode: 'distant',
        subjectId: subject.id,
        settingId: setting,
        alt: `Foreground child pointing across the ${setting} toward a distant ${subject.english}`,
        animatedClip: isSahLesson ? true : idx % 6 === 0,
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

export function createSeedAbhyasaExercises(): AbhyasaExercise[] {
  const section1: AbhyasaExercise[] = [
    {
      id: 'intro-names',
      number: 1,
      section: 1,
      code: '1.1',
      titleDevanagari: 'मम नाम, भवतः नाम, भवत्याः नाम',
      titleEnglish: 'Self-Introductions & Asking Names',
      subtitle: '6 essential visual dialogues teaching मम नाम, भवतः (male), and भवत्याः (female)',
      coverImageUrl: '/src/assets/images/abhyasa_intro_dialogue_1796215794324.jpg',
      accentTheme: 'sky',
      status: 'published',
      targetQuestionCount: 6,
      questions: buildTopic1Questions(),
      updatedAt: NOW_ISO,
    },
    {
      id: 'sah-kah',
      number: 2,
      section: 1,
      code: '1.2',
      titleDevanagari: 'सः, कः?',
      titleEnglish: 'Distant Masculine — Who is he?',
      subtitle: '25 distant pointing scenes for masculine nouns (सः बालकः। सः वैद्यः।)',
      coverImageUrl: '/src/assets/images/abhyasa_sah_eshah_compare_1798080225644.jpg',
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
      section: 1,
      code: '1.3',
      titleDevanagari: 'सा, का?',
      titleEnglish: 'Distant Feminine — Who is she?',
      subtitle: '25 distant pointing scenes for feminine nouns (सा बालिका। सा शिक्षिका।)',
      coverImageUrl: '/src/assets/images/abhyasa_eshaa_saa_compare_1798080228401.jpg',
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
      section: 1,
      code: '1.4',
      titleDevanagari: 'तत्, किम्?',
      titleEnglish: 'Distant Neuter — What is that?',
      subtitle: '25 distant scenes with verified neuter objects (तत् पुस्तकम्। तत् फलम्।)',
      coverImageUrl: '/src/assets/images/abhyasa_etat_tat_compare_1798080228480.jpg',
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
      section: 1,
      code: '1.5',
      titleDevanagari: 'एषः-कः?, एषा-का?, एतत्-किम्?',
      titleEnglish: 'Nearby Demonstratives — Close-Up Scenes',
      subtitle: '25 close-up nearby scenes contrasting एषः / एषा / एतत् with distant सः / सा / तत्',
      coverImageUrl: '/src/assets/images/abhyasa_sah_eshah_compare_1798080225644.jpg',
      accentTheme: 'violet',
      status: 'published',
      targetQuestionCount: 25,
      questions: buildTopic5NearbyQuestions(),
      updatedAt: NOW_ISO,
    },
  ];

  const allExercises = [
    ...section1,
    ...createSection2Exercises(),
    ...createSection3Exercises(),
    ...createSection4Exercises(),
  ];

  return allExercises.map((ex) => ({
    ...ex,
    questions: ex.questions.map((q) => {
      const qAnimUrl = ABHYASA_ANIM_QUESTION_URLS[`${ex.id}::${q.id}`];
      const nextQuestionMedia = qAnimUrl
        ? {
            ...q.questionMedia,
            type: 'image' as const,
            url: qAnimUrl,
            animatedClip: true,
          }
        : q.questionMedia;

      const nextOptions = q.options.map((opt) => {
        const oAnimUrl = ABHYASA_ANIM_OPTION_URLS[`${ex.id}::${q.id}::${opt.id}`];
        if (!oAnimUrl) return opt;
        return {
          ...opt,
          media: {
            ...opt.media,
            type: 'image' as const,
            url: oAnimUrl,
            animatedClip: true,
          },
        };
      }) as typeof q.options;

      return {
        ...q,
        questionMedia: nextQuestionMedia,
        options: nextOptions,
      };
    }),
  }));
}
