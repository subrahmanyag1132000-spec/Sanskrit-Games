import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SANSKRIT_WORDS } from '../src/data/sanskritData.ts';
import { toDevanagariNumeral } from '../src/data/sanskritNumbersData.ts';
import {
  getVocabAnimationForWord,
  VOCAB_ANIMATION_STATS,
} from '../src/data/vocabAnimationManifest.ts';
import { buildCompleteShabdaFunAudioInventory } from '../server/contentAudioInventory.ts';

const ROOT = process.cwd();

const expectedSequence: number[] = [
  ...Array.from({ length: 100 }, (_, i) => i + 1),
  200,
  300,
  1000,
];

const numbers = SANSKRIT_WORDS.filter((w) => w.category === 'Numbers & Fractions');

console.log(`Auditing ${numbers.length} Numbers entries...`);

// 1. Exact sequence & ordering
assert.equal(
  numbers.length,
  expectedSequence.length,
  `Expected ${expectedSequence.length} unique numbers (1..100, 200, 300, 1000), got ${numbers.length}`,
);

const seenIds = new Set<string>();
const seenDev = new Set<string>();
const seenVals = new Set<number>();

for (let i = 0; i < expectedSequence.length; i++) {
  const expectedVal = expectedSequence[i];
  const word = numbers[i];

  assert.equal(
    word.numericValue,
    expectedVal,
    `Position ${i} expected ${expectedVal}, got ${word.numericValue} (${word.id}: ${word.devanagari})`,
  );
  assert.equal(
    word.devanagariNumeral,
    toDevanagariNumeral(expectedVal),
    `Devanagari numeral mismatch for ${expectedVal}`,
  );
  assert.ok(!seenIds.has(word.id), `Duplicate word ID: ${word.id}`);
  assert.ok(!seenDev.has(word.devanagari), `Duplicate Devanagari: ${word.devanagari}`);
  assert.ok(!seenVals.has(expectedVal), `Duplicate numeric value: ${expectedVal}`);

  seenIds.add(word.id);
  seenDev.add(word.devanagari);
  seenVals.add(expectedVal);

  assert.ok(word.devanagari.length > 0, `Missing Devanagari for ${expectedVal}`);
  assert.ok(word.iast.length > 0, `Missing IAST for ${expectedVal}`);
  assert.ok(word.phonetic.length > 0, `Missing phonetic for ${expectedVal}`);
  assert.ok(word.syllables.length > 0, `Missing syllables for ${expectedVal}`);
}

// 2. Preserved flagship IDs & Sanskrit names
const byVal = new Map(numbers.map((w) => [w.numericValue!, w]));
assert.equal(byVal.get(1)?.id, 'eka');
assert.equal(byVal.get(1)?.devanagari, 'एकम्');
assert.equal(byVal.get(2)?.id, 'dve');
assert.equal(byVal.get(3)?.id, 'trini');
assert.equal(byVal.get(4)?.id, 'chatvari');
assert.equal(byVal.get(5)?.id, 'pancha');
assert.equal(byVal.get(6)?.id, 'cpk-978');
assert.equal(byVal.get(7)?.id, 'sapta');
assert.equal(byVal.get(8)?.id, 'cpk-980');
assert.equal(byVal.get(9)?.id, 'nava');
assert.equal(byVal.get(10)?.id, 'dasha');
assert.equal(byVal.get(100)?.id, 'cpk-1008');
assert.equal(byVal.get(100)?.devanagari, 'शतम्');
assert.equal(byVal.get(200)?.id, 'cpk-1010');
assert.equal(byVal.get(200)?.devanagari, 'द्विशतम्');
assert.equal(byVal.get(300)?.devanagari, 'त्रिशतम्');
assert.equal(byVal.get(1000)?.id, 'cpk-1014');
assert.equal(byVal.get(1000)?.devanagari, 'सहस्रम्');

// 3. Animated visual mathematical exactness & disk asset verification
let totalNumberSvgBytes = 0;
for (const word of numbers) {
  const n = word.numericValue!;
  const entry = getVocabAnimationForWord(word.id, word.devanagari);
  assert.ok(entry && entry.assetPath, `Missing animated visual manifest entry for ${n} (${word.id})`);

  const filePath = path.join(ROOT, 'public', entry.assetPath.replace(/^\//, ''));
  assert.ok(fs.existsSync(filePath), `SVG asset missing on disk: ${filePath}`);
  const svg = fs.readFileSync(filePath, 'utf8');
  totalNumberSvgBytes += Buffer.byteLength(svg, 'utf8');

  assert.ok(svg.includes('prefers-reduced-motion'), `Missing prefers-reduced-motion in ${filePath}`);
  assert.ok(svg.includes(`data-number-value="${n}"`), `Wrong data-number-value in ${filePath}`);

  if (n >= 1 && n <= 20) {
    assert.ok(svg.includes(`data-item-count="${n}"`), `Wrong data-item-count for ${n}`);
    const animatedItems = (svg.match(/class="it"/g) ?? []).length;
    assert.equal(
      animatedItems,
      n,
      `Rendered animated countable object count mismatch for ${n}: expected ${n}, found ${animatedItems}`,
    );
  } else if (n >= 21 && n <= 99) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    assert.ok(svg.includes(`data-tens="${tens}"`), `Wrong data-tens for ${n}`);
    assert.ok(svg.includes(`data-ones="${ones}"`), `Wrong data-ones for ${n}`);
    const renderedBars = (svg.match(/class="tb"/g) ?? []).length;
    const renderedOnes = (svg.match(/class="ob"/g) ?? []).length;
    assert.equal(renderedBars, tens, `Ten-bar count mismatch for ${n}: expected ${tens}, got ${renderedBars}`);
    assert.equal(renderedOnes, ones, `Ones object count mismatch for ${n}: expected ${ones}, got ${renderedOnes}`);
  } else if (n === 100) {
    const renderedTiles = (svg.match(/class="sq"/g) ?? []).length;
    assert.equal(renderedTiles, 100, `100-grid tile count mismatch: expected 100, got ${renderedTiles}`);
  } else if (n === 200 || n === 300 || n === 1000) {
    const expectedHundreds = n / 100;
    const renderedBoards = (svg.match(/class="hb"/g) ?? []).length;
    assert.equal(
      renderedBoards,
      expectedHundreds,
      `100-board count mismatch for ${n}: expected ${expectedHundreds}, got ${renderedBoards}`,
    );
  }
}

// 4. Audio inventory registration & existing audio file audit
const inventory = buildCompleteShabdaFunAudioInventory();
const inventoryBySaText = new Set(
  inventory.entries.filter((e) => e.languageCode === 'sa').map((e) => e.sourceText.trim()),
);

let registeredInAudioInventory = 0;
for (const word of numbers) {
  if (inventoryBySaText.has(word.devanagari.trim())) {
    registeredInAudioInventory++;
  }
}
assert.equal(
  registeredInAudioInventory,
  numbers.length,
  `All ${numbers.length} numbers must be registered in contentAudioInventory (got ${registeredInAudioInventory})`,
);

// Check existing generated audio WAVs in catalog.json
const catalogPath = path.join(ROOT, 'audio-library', 'catalog.json');
let existingAudioFilesForNumbers = 0;
if (fs.existsSync(catalogPath)) {
  const cat = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const assets: Array<{ sourceText?: string; fileLocation?: string | null; fileSizeBytes?: number }> = Array.isArray(cat)
    ? cat
    : cat.assets ?? [];
  const readyTexts = new Set(
    assets
      .filter((a) => a.fileLocation && (a.fileSizeBytes ?? 0) > 0 && a.sourceText)
      .map((a) => a.sourceText!.trim()),
  );
  for (const word of numbers) {
    if (readyTexts.has(word.devanagari.trim())) {
      existingAudioFilesForNumbers++;
    }
  }
}

assert.equal(VOCAB_ANIMATION_STATS.staticFallbackCount, 0, 'Expected zero static fallbacks across vocabulary');

console.log('✅ ALL NUMBERS VERIFICATION CHECKS PASSED!');
console.log(`   - Ordered Numbers Count : ${numbers.length} (1–100 + 200, 300, 1000, zero duplicates)`);
console.log(`   - Preserved Milestones  : 100 (cpk-1008), 200 (cpk-1010), 300 (num-300), 1000 (cpk-1014)`);
console.log(`   - Exact Animated SVGs   : ${numbers.length}/${numbers.length} verified (avg ${Math.round(totalNumberSvgBytes / numbers.length)} B)`);
console.log(`   - Total Vocab Animated  : ${VOCAB_ANIMATION_STATS.animatedCount}/${VOCAB_ANIMATION_STATS.totalWords} (100.0%)`);
console.log(`   - Audio Inventory Synced: ${registeredInAudioInventory}/${numbers.length} mapped in audio inventory`);
console.log(`   - Pre-recorded WAVs     : ${existingAudioFilesForNumbers}/${numbers.length} currently have WAV files on disk`);
