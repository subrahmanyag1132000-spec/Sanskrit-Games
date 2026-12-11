import type { SyllableTile } from '../data/sanskritData.ts';

const VOWELS: Record<string, string> = {
  'अ': 'a',
  'आ': 'ā',
  'इ': 'i',
  'ई': 'ī',
  'उ': 'u',
  'ऊ': 'ū',
  'ऋ': 'ṛ',
  'ॠ': 'ṝ',
  'ऌ': 'ḷ',
  'ॡ': 'ḹ',
  'ए': 'e',
  'ऐ': 'ai',
  'ओ': 'o',
  'औ': 'au',
  'ऑ': 'o',
  'ॲ': 'a',
};

const MATRAS: Record<string, string> = {
  'ा': 'ā',
  'ि': 'i',
  'ी': 'ī',
  'ु': 'u',
  'ू': 'ū',
  'ृ': 'ṛ',
  'ॄ': 'ṝ',
  'ॢ': 'ḷ',
  'ॣ': 'ḹ',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
  'ॉ': 'o',
  'ॅ': 'a',
};

const CONSONANTS: Record<string, string> = {
  'क': 'k',
  'ख': 'kh',
  'ग': 'g',
  'घ': 'gh',
  'ङ': 'ṅ',
  'च': 'c',
  'छ': 'ch',
  'ज': 'j',
  'झ': 'jh',
  'ञ': 'ñ',
  'ट': 'ṭ',
  'ठ': 'ṭh',
  'ड': 'ḍ',
  'ढ': 'ḍh',
  'ण': 'ṇ',
  'त': 't',
  'थ': 'th',
  'द': 'd',
  'ध': 'dh',
  'न': 'n',
  'प': 'p',
  'फ': 'ph',
  'ब': 'b',
  'भ': 'bh',
  'म': 'm',
  'य': 'y',
  'र': 'r',
  'ल': 'l',
  'ळ': 'ḷ',
  'व': 'v',
  'श': 'ś',
  'ष': 'ṣ',
  'स': 's',
  'ह': 'h',
  'क़': 'k',
  'ख़': 'kh',
  'ग़': 'g',
  'ज़': 'z',
  'ड़': 'ḍ',
  'ढ़': 'ḍh',
  'फ़': 'f',
};

const HALANTA = '्';
const NUKTA = '़';
const MODIFIERS: Record<string, string> = {
  'ं': 'ṁ',
  'ः': 'ḥ',
  'ँ': 'm̐',
  'ऽ': '’',
};

const DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

function isConsonant(ch: string): boolean {
  return ch in CONSONANTS;
}

function isVowel(ch: string): boolean {
  return ch in VOWELS;
}

function isMatra(ch: string): boolean {
  return ch in MATRAS;
}

function isModifier(ch: string): boolean {
  return ch in MODIFIERS;
}

/**
 * Converts a Devanagari string into scholarly IAST transliteration.
 */
export function transliterateDevanagariToIAST(input: string): string {
  const chars = Array.from(input);
  let out = '';
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];

    if (ch in DIGITS) {
      out += DIGITS[ch];
      i++;
      continue;
    }

    if (isVowel(ch)) {
      out += VOWELS[ch];
      i++;
      while (i < chars.length && isModifier(chars[i])) {
        out += MODIFIERS[chars[i]];
        i++;
      }
      continue;
    }

    if (isConsonant(ch)) {
      let base = CONSONANTS[ch];
      i++;
      // Optional nukta
      if (i < chars.length && chars[i] === NUKTA) {
        if (ch === 'ज') base = 'z';
        else if (ch === 'फ') base = 'f';
        i++;
      }

      if (i < chars.length && chars[i] === HALANTA) {
        out += base;
        i++;
      } else if (i < chars.length && isMatra(chars[i])) {
        out += base + MATRAS[chars[i]];
        i++;
      } else {
        out += base + 'a';
      }

      while (i < chars.length && isModifier(chars[i])) {
        out += MODIFIERS[chars[i]];
        i++;
      }
      continue;
    }

    if (isModifier(ch)) {
      out += MODIFIERS[ch];
      i++;
      continue;
    }

    // Pass through spaces, hyphens, slashes, ASCII
    out += ch;
    i++;
  }

  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Segments a Devanagari word (or short phrase) into authentic Akshara syllables.
 * Trailing word-final halanta consonants (like म् in जलम्) attach to the preceding syllable.
 */
export function splitDevanagariSyllables(dev: string): SyllableTile[] {
  const words = dev.trim().split(/\s+/).filter(Boolean);
  const allTiles: SyllableTile[] = [];

  for (const word of words) {
    const chars = Array.from(word);
    const chunks: string[] = [];
    let i = 0;

    while (i < chars.length) {
      const ch = chars[i];

      if (isVowel(ch)) {
        let cluster = ch;
        i++;
        while (i < chars.length && isModifier(chars[i])) {
          cluster += chars[i];
          i++;
        }
        chunks.push(cluster);
        continue;
      }

      if (isConsonant(ch)) {
        let cluster = '';
        let endedWithHalanta = false;

        // Consume conjunct consonant chain: C (+ nukta) + halanta + C ...
        while (i < chars.length && isConsonant(chars[i])) {
          cluster += chars[i];
          i++;
          if (i < chars.length && chars[i] === NUKTA) {
            cluster += chars[i];
            i++;
          }
          if (i < chars.length && chars[i] === HALANTA) {
            cluster += chars[i];
            i++;
            endedWithHalanta = true;
            // If next char is another consonant, keep extending the onset conjunct
            if (i < chars.length && isConsonant(chars[i])) {
              endedWithHalanta = false;
              continue;
            }
            // Otherwise halanta is at word end or before punctuation/space
            break;
          } else {
            endedWithHalanta = false;
            break;
          }
        }

        // Consume matra if present
        if (!endedWithHalanta && i < chars.length && isMatra(chars[i])) {
          cluster += chars[i];
          i++;
        }

        // Consume anusvara / visarga / candrabindu / avagraha
        while (i < chars.length && isModifier(chars[i])) {
          cluster += chars[i];
          i++;
        }

        // Attach bare word-final halanta coda (e.g. म् in जलम्, त् in जगत्) onto previous syllable
        if (endedWithHalanta && chunks.length > 0) {
          chunks[chunks.length - 1] += cluster;
        } else {
          chunks.push(cluster);
        }
        continue;
      }

      // Any stray punctuation or symbol attaches to previous chunk if exists
      if (chunks.length > 0 && ch !== '-') {
        chunks[chunks.length - 1] += ch;
      }
      i++;
    }

    for (const chunk of chunks) {
      if (!chunk.trim()) continue;
      allTiles.push({
        dev: chunk,
        rom: transliterateDevanagariToIAST(chunk),
      });
    }
  }

  return allTiles;
}

function iastSyllableToKidPhonetic(rom: string): string {
  let s = rom.toLowerCase();

  // Handle visarga echo gently for kids without hyphens (aḥ -> aha, iḥ -> ihi, uḥ -> uhu, etc.)
  s = s.replace(/āḥ$/, 'aaha');
  s = s.replace(/aḥ$/, 'aha');
  s = s.replace(/īḥ$/, 'eehi');
  s = s.replace(/iḥ$/, 'ihi');
  s = s.replace(/ūḥ$/, 'oohu');
  s = s.replace(/uḥ$/, 'uhu');
  s = s.replace(/eḥ$/, 'ayhi');
  s = s.replace(/aiḥ$/, 'aihi');
  s = s.replace(/oḥ$/, 'oho');
  s = s.replace(/auḥ$/, 'auhu');
  s = s.replace(/ḥ/g, 'h');

  // Replace palatal/retroflex/long markers with intuitive English sounds
  s = s
    .replace(/ch/g, 'chh')
    .replace(/c/g, 'ch')
    .replace(/ś/g, 'sh')
    .replace(/ṣ/g, 'sh')
    .replace(/ṭ/g, 't')
    .replace(/ḍ/g, 'd')
    .replace(/ṇ/g, 'n')
    .replace(/ñ/g, 'n')
    .replace(/ṅ/g, 'ng')
    .replace(/ṁ/g, 'm')
    .replace(/m̐/g, 'n')
    .replace(/ai/g, 'AI_TEMP')
    .replace(/au/g, 'AU_TEMP')
    .replace(/e/g, 'ay')
    .replace(/ṝ/g, 'ree')
    .replace(/ṛ/g, 'ri')
    .replace(/ḹ/g, 'lee')
    .replace(/ḷ/g, 'l')
    .replace(/ā/g, 'aa')
    .replace(/ī/g, 'ee')
    .replace(/ū/g, 'oo')
    .replace(/AI_TEMP/g, 'ai')
    .replace(/AU_TEMP/g, 'au')
    .replace(/’/g, '');

  return s;
}

/**
 * Generates an easy-to-read continuous phonetic guide (no hyphens between letters) for kids aged 8–14.
 */
export function devanagariToPhonetic(dev: string): string {
  const words = dev.trim().split(/\s+/).filter(Boolean);
  return words
    .map((word) => {
      const syls = splitDevanagariSyllables(word);
      return syls.map((t) => iastSyllableToKidPhonetic(t.rom)).join('');
    })
    .join(' ');
}

/**
 * Generates an uppercase ASCII word-search string (e.g. गजः -> GAJA, शिरः -> SHIRA).
 */
export function devanagariToRomanSearch(dev: string): string {
  const iast = transliterateDevanagariToIAST(dev)
    .toLowerCase()
    .replace(/ḥ$/g, '')
    .replace(/ḥ/g, 'h')
    .replace(/ch/g, 'chh')
    .replace(/c/g, 'ch')
    .replace(/ś/g, 'sh')
    .replace(/ṣ/g, 'sh')
    .replace(/ā/g, 'a')
    .replace(/ī/g, 'i')
    .replace(/ū/g, 'u')
    .replace(/ṝ/g, 'ri')
    .replace(/ṛ/g, 'ri')
    .replace(/ḹ/g, 'l')
    .replace(/ḷ/g, 'l')
    .replace(/ṭ/g, 't')
    .replace(/ḍ/g, 'd')
    .replace(/ṇ/g, 'n')
    .replace(/ñ/g, 'n')
    .replace(/ṅ/g, 'n')
    .replace(/ṁ/g, 'm')
    .replace(/m̐/g, 'n')
    .replace(/[^a-z]/g, '');

  return iast.toUpperCase();
}

const DEV_TO_KANNADA_MAP: Record<string, string> = {
  // Independent Vowels
  'अ': 'ಅ',
  'आ': 'ಆ',
  'इ': 'ಇ',
  'ई': 'ಈ',
  'उ': 'ಉ',
  'ऊ': 'ಊ',
  'ऋ': 'ಋ',
  'ॠ': 'ೠ',
  'ऌ': 'ಌ',
  'ॡ': 'ೡ',
  'ए': 'ಏ',
  'ऐ': 'ಐ',
  'ओ': 'ಓ',
  'औ': 'ಔ',
  'ऑ': 'ಆ',
  'ॲ': 'ಅ',
  // Vowel Signs (Matras)
  'ा': 'ಾ',
  'ि': 'ಿ',
  'ी': 'ೀ',
  'ु': 'ು',
  'ू': 'ೂ',
  'ृ': 'ೃ',
  'ॄ': 'ೄ',
  'ॢ': 'ೢ',
  'ॣ': 'ೣ',
  'े': 'ೇ',
  'ै': 'ೈ',
  'ो': 'ೋ',
  'ौ': 'ೌ',
  'ॉ': 'ಾ',
  'ॅ': 'ೆ',
  // Consonants
  'क': 'ಕ',
  'ख': 'ಖ',
  'ग': 'ಗ',
  'घ': 'ಘ',
  'ङ': 'ಙ',
  'च': 'ಚ',
  'छ': 'ಛ',
  'ज': 'ಜ',
  'झ': 'ಝ',
  'ञ': 'ಞ',
  'ट': 'ಟ',
  'ठ': 'ಠ',
  'ड': 'ಡ',
  'ढ': 'ಢ',
  'ण': 'ಣ',
  'त': 'ತ',
  'थ': 'ಥ',
  'द': 'ದ',
  'ध': 'ಧ',
  'न': 'ನ',
  'प': 'ಪ',
  'फ': 'ಫ',
  'ब': 'ಬ',
  'भ': 'ಭ',
  'म': 'ಮ',
  'य': 'ಯ',
  'र': 'ರ',
  'ल': 'ಲ',
  'ळ': 'ಳ',
  'व': 'ವ',
  'श': 'ಶ',
  'ष': 'ಷ',
  'स': 'ಸ',
  'ह': 'ಹ',
  // Nukta precomposed forms
  'क़': 'ಕ',
  'ख़': 'ಖ',
  'ग़': 'ಗ',
  'ज़': 'ಜ',
  'ड़': 'ಡ',
  'ढ़': 'ಢ',
  'फ़': 'ಫ',
  // Virama / Modifiers / Punctuation
  '्': '್',
  'ं': 'ಂ',
  'ः': 'ಃ',
  'ँ': 'ಂ',
  'ऽ': 'ಽ',
  '।': '.',
  '॥': '.',
  '़': '',
  // Digits
  '०': '೦',
  '१': '೧',
  '२': '೨',
  '३': '೩',
  '४': '೪',
  '५': '೫',
  '६': '೬',
  '७': '೭',
  '८': '೮',
  '९': '೯',
};

/**
 * Converts Devanagari Sanskrit text into Kannada script so Kannada TTS voices
 * pronounce every Sanskrit syllable, vowel length, anusvara, and visarga cleanly.
 */
export function devanagariToKannada(input: string): string {
  return Array.from(input)
    .map((ch) => (ch in DEV_TO_KANNADA_MAP ? DEV_TO_KANNADA_MAP[ch] : ch))
    .join('');
}

