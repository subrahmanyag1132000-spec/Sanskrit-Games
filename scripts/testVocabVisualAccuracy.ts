import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SANSKRIT_WORDS } from '../src/data/sanskritData.ts';
import {
  VOCAB_ANIMATION_MANIFEST,
  getVocabAnimationForWord,
} from '../src/data/vocabAnimationManifest.ts';
import { getEligibleHomeSpotlightWords } from '../src/utils/homeWordRotation.ts';

const ROOT = process.cwd();
const SVG_DIR = path.join(ROOT, 'public', 'assets', 'vocab-animations');

// Detects any Unicode pictographic/emoji glyph inside an SVG <text> element
const EMOJI_TEXT_RE = /<text[^>]*>[^<]*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function run() {
  assert.equal(SANSKRIT_WORDS.length, 924, 'Expected 924 vocabulary words in SANSKRIT_WORDS');
  assert.equal(
    VOCAB_ANIMATION_MANIFEST.length,
    SANSKRIT_WORDS.length,
    'Manifest must contain an entry for every vocabulary word',
  );

  let verifiedCount = 0;
  for (const word of SANSKRIT_WORDS) {
    const entry = getVocabAnimationForWord(word.id, word.devanagari);
    assert.ok(entry, `Missing manifest animation entry for ${word.id} (${word.devanagari})`);
    assert.equal(entry.status, 'animated', `Word ${word.id} must be animated, not fallback`);
    assert.ok(entry.assetPath, `Word ${word.id} must have a valid assetPath`);

    const filePath = path.join(ROOT, 'public', entry.assetPath.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(filePath), `SVG file missing on disk for ${word.id}: ${filePath}`);

    const svg = fs.readFileSync(filePath, 'utf8');
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), `Malformed SVG root for ${word.id}`);
    assert.ok(svg.includes('viewBox='), `Missing viewBox in SVG for ${word.id}`);
    assert.ok(
      svg.includes('prefers-reduced-motion'),
      `Missing prefers-reduced-motion rule in SVG for ${word.id}`,
    );
    assert.ok(svg.includes('@keyframes'), `Missing CSS @keyframes animation in SVG for ${word.id}`);
    assert.ok(
      !EMOJI_TEXT_RE.test(svg),
      `Legacy emoji <text> visual detected in ${word.id} (${word.devanagari} — ${word.english})`,
    );
    assert.ok(
      !svg.includes('${') && !/\bundefined\b/.test(svg) && !/\bNaN\b/.test(svg),
      `Unresolved template placeholder found in ${word.id}`,
    );
    verifiedCount += 1;
  }

  // Subject-accuracy spot checks for key vocabulary words
  const readSvg = (id: string) => fs.readFileSync(path.join(SVG_DIR, `${id}.svg`), 'utf8');

  // 1. सरोवरम् (Lake) — wide scenic lake with surrounding banks and ripples (NOT a water drop)
  const lakeSvg = readSvg('cpk-788');
  assert.ok(lakeSvg.includes('data-vector-scene="true"'), 'cpk-788 Lake must use full vector scene');
  assert.ok(lakeSvg.includes('ellipse') || lakeSvg.includes('path'), 'cpk-788 Lake must render banks & basin');
  const lakeManifest = getVocabAnimationForWord('cpk-788');
  assert.match(lakeManifest?.motionSummary ?? '', /lake|ripple|bank/i);

  // 2. नदी (River) — winding river between green riverbanks (NOT a water drop)
  const riverSvg = readSvg('nadi');
  assert.ok(!riverSvg.includes('class="dp"'), 'nadi River must NOT display a water drop');
  assert.match(getVocabAnimationForWord('nadi')?.motionSummary ?? '', /river/i);

  // 3. सागरः (Ocean) — distinct seascape from Water (jala) and River (nadi)
  const oceanSvg = readSvg('sagara');
  const waterSvg = readSvg('jala');
  assert.notEqual(
    riverSvg.replace(/aria-label="[^"]*"/, ''),
    waterSvg.replace(/aria-label="[^"]*"/, ''),
    'River must have distinct artwork from Water',
  );
  assert.notEqual(
    oceanSvg.replace(/aria-label="[^"]*"/, ''),
    waterSvg.replace(/aria-label="[^"]*"/, ''),
    'Ocean must have distinct artwork from Water',
  );

  // 4. वनम् (Forest) vs वृक्षः (Tree) — distinct artwork
  assert.notEqual(
    readSvg('vana').replace(/aria-label="[^"]*"/, ''),
    readSvg('vriksha').replace(/aria-label="[^"]*"/, ''),
    'Forest must have distinct multi-tree artwork from single Tree',
  );

  // 5. Ship vs Boat and Sister vs Brother — distinct artwork
  assert.notEqual(
    readSvg('cpk-560').replace(/aria-label="[^"]*"/, ''),
    readSvg('cpk-559').replace(/aria-label="[^"]*"/, ''),
    'Ship must have distinct artwork from Boat',
  );
  assert.notEqual(
    readSvg('bhagini').replace(/aria-label="[^"]*"/, ''),
    readSvg('bhrata').replace(/aria-label="[^"]*"/, ''),
    'Sister must have distinct artwork from Brother',
  );

  // 6. Previously mismatched / emoji words now have full 240x240 vector scenes
  const criticalReplacedIds = [
    'cpk-788', // Lake
    'cpk-789', // Pond
    'cpk-793', // Dam
    'cpk-321', // Cardamom
    'cpk-96',  // Jewellery
    'cpk-904', // Driver
    'cpk-532', // Stamp
    'cpk-838', // Books (plural)
    'cpk-1045', // Fat/Thick
    'cpk-1047', // Long
  ];
  for (const id of criticalReplacedIds) {
    const svg = readSvg(id);
    assert.ok(svg.includes('data-vector-scene="true"'), `${id} must use 240x240 vector scene`);
    assert.ok(svg.includes('viewBox="0 0 240 240"'), `${id} must use 240x240 viewBox`);
  }

  // 7. Flagship examples requested in brief
  const flagshipIds = ['gaja', 'simha', 'mayura', 'vriksha', 'pushpa', 'ashva', 'pustaka', 'griha', 'nadi', 'pathati'];
  for (const id of flagshipIds) {
    const entry = getVocabAnimationForWord(id);
    assert.ok(entry && entry.status === 'animated', `Flagship word ${id} must be animated`);
    assert.ok(readSvg(id).length > 350, `Flagship word ${id} must contain rich multi-part vector geometry`);
  }

  // 8. Home rotation eligibility check
  const eligibleHome = getEligibleHomeSpotlightWords();
  assert.ok(eligibleHome.length >= 900, `Expected broad Home word pool, found ${eligibleHome.length}`);
  for (const w of eligibleHome) {
    const entry = getVocabAnimationForWord(w.id, w.devanagari);
    assert.ok(entry?.assetPath, `Home eligible word ${w.id} missing verified animation asset`);
  }

  // 9. HomeWordSpotlightCard reuses Words-section AnimatedHeartButton & AnimatedSpeakerButton
  const homeCardSrc = fs.readFileSync(
    path.join(ROOT, 'src', 'components', 'HomeWordSpotlightCard.tsx'),
    'utf8',
  );
  assert.ok(
    homeCardSrc.includes("import { AnimatedHeartButton, AnimatedSpeakerButton } from './WordCardActionButtons'"),
    'HomeWordSpotlightCard must directly reuse AnimatedHeartButton and AnimatedSpeakerButton from WordCardActionButtons',
  );
  assert.ok(
    !homeCardSrc.includes('AudioSpeakerButton'),
    'HomeWordSpotlightCard should not fall back to legacy AudioSpeakerButton',
  );

  console.log(`ALL ${verifiedCount}/924 VOCABULARY VISUAL ACCURACY & HOME SPOTLIGHT TESTS PASSED!`);
}

run();
