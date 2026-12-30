/**
 * Central feature switches for ShabdaFun.
 * - `PRONUNCIATION_STUDIO_ENABLED`: controls access to Pronunciation Studio.
 * - `PRONUNCIATION_STUDIO_STRICT_SCORING`: when `false`, uses the simple, reliable
 *   browser mic Record -> Play Back -> Compare with Teacher flow (no harsh scores
 *   or failing server checks). Set to `true` to re-enable strict phonetic scoring.
 */
export const PRONUNCIATION_STUDIO_ENABLED = true;
export const PRONUNCIATION_STUDIO_STRICT_SCORING = false;

export const PRONUNCIATION_STUDIO_COMING_SOON_IMAGE =
  '/src/assets/images/pronunciation_studio_coming_soon_1798452831390.jpg';
