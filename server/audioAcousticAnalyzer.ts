/**
 * Deterministic Acoustic Signal Analyzer for Sanskrit Pronunciation Assessment
 *
 * Operates directly on 16-bit PCM WAV buffers (both learner recordings and stored
 * approved reference WAVs) to measure:
 *  - Signal quality: RMS energy, noise floor, SNR (dB), clipping ratio, silence detection
 *  - Active speech onset/offset and duration (ms)
 *  - Voiced syllable nuclei segmentation & per-syllable duration (detects hrasva vs dīrgha
 *    stretching such as "gajaaaḥ" / "gajāḥ" and extra voiced syllables such as "gajaha")
 *  - Trailing unvoiced aspiration / fricative breath (visarga signature) vs post-breath
 *    voicing resumption (extra epenthetic vowel after visarga)
 */

import type {
  AcousticAnalysisSummary,
  PronunciationIssueCode,
  SanskritPhoneticBlueprint,
} from '../shared/sanskritPhonetics.ts';

export interface DecodedPcmAudio {
  sampleRate: number;
  samples: Float32Array;
  durationMs: number;
}

export interface VoicedNucleus {
  startMs: number;
  endMs: number;
  durationMs: number;
  peakEnergy: number;
  meanZcr: number;
}

export interface RawAcousticMetrics {
  sampleRate: number;
  totalDurationMs: number;
  speechStartMs: number;
  speechEndMs: number;
  speechDurationMs: number;
  peakAmplitude: number;
  speechRms: number;
  noiseFloorRms: number;
  snrDb: number;
  clippingRatio: number;
  voicedNuclei: VoicedNucleus[];
  trailingBreathMs: number;
  trailingBreathMeanZcr: number;
  trailingBreathPeakEnergy: number;
  hasPostBreathVoicing: boolean;
}

/**
 * Decodes a standard RIFF/WAVE PCM (8-bit, 16-bit, 24-bit, or 32-bit IEEE float)
 * buffer into normalized mono Float32 samples in [-1, 1].
 * Returns null if the buffer is not a valid WAV file.
 */
export function decodeWavBuffer(buf: Buffer): DecodedPcmAudio | null {
  if (!buf || buf.length < 44) return null;
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }

  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 16000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const chunkBody = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && chunkBody + 16 <= buf.length) {
      audioFormat = buf.readUInt16LE(chunkBody);
      numChannels = Math.max(1, buf.readUInt16LE(chunkBody + 2));
      sampleRate = buf.readUInt32LE(chunkBody + 4);
      bitsPerSample = buf.readUInt16LE(chunkBody + 14);
    } else if (chunkId === 'data') {
      dataOffset = chunkBody;
      dataSize = Math.min(chunkSize, buf.length - chunkBody);
      break;
    }

    // Chunks are word-aligned (padded to even byte size)
    offset = chunkBody + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || dataSize <= 0 || sampleRate < 4000 || sampleRate > 192000) {
    return null;
  }

  const bytesPerSample = Math.max(1, Math.floor(bitsPerSample / 8));
  const frameStride = bytesPerSample * numChannels;
  const numFrames = Math.floor(dataSize / frameStride);
  if (numFrames < 64) return null;

  const samples = new Float32Array(numFrames);

  for (let i = 0; i < numFrames; i++) {
    let mono = 0;
    const base = dataOffset + i * frameStride;
    for (let ch = 0; ch < numChannels; ch++) {
      const pos = base + ch * bytesPerSample;
      let val = 0;
      if (audioFormat === 3 && bitsPerSample === 32 && pos + 4 <= buf.length) {
        val = buf.readFloatLE(pos);
      } else if (bitsPerSample === 16 && pos + 2 <= buf.length) {
        val = buf.readInt16LE(pos) / 32768;
      } else if (bitsPerSample === 8 && pos + 1 <= buf.length) {
        val = (buf.readUInt8(pos) - 128) / 128;
      } else if (bitsPerSample === 24 && pos + 3 <= buf.length) {
        const b0 = buf[pos];
        const b1 = buf[pos + 1];
        const b2 = buf[pos + 2];
        let v = b0 | (b1 << 8) | (b2 << 16);
        if (v & 0x800000) v |= ~0xffffff;
        val = v / 8388608;
      }
      mono += val;
    }
    samples[i] = Math.max(-1, Math.min(1, mono / numChannels));
  }

  return {
    sampleRate,
    samples,
    durationMs: Math.round((numFrames / sampleRate) * 1000),
  };
}

/**
 * Estimates whether a frame is periodic (voiced vowel/sonorant) vs aperiodic (unvoiced
 * breath/fricative/noise) using normalized lag autocorrelation over human pitch range (80-420 Hz).
 */
function computeFramePeriodicity(
  samples: Float32Array,
  start: number,
  frameLen: number,
  sampleRate: number,
): number {
  const minLag = Math.max(4, Math.floor(sampleRate / 420));
  const maxLag = Math.min(frameLen - 4, Math.floor(sampleRate / 80));
  if (maxLag <= minLag) return 0;

  let energy0 = 0;
  for (let i = 0; i < frameLen; i++) {
    const x = samples[start + i];
    energy0 += x * x;
  }
  if (energy0 < 1e-8) return 0;

  let bestCorr = 0;
  // Step by 2 samples for fast, accurate pitch periodicity detection
  for (let lag = minLag; lag <= maxLag; lag += 2) {
    let dot = 0;
    let eA = 0;
    let eB = 0;
    const count = frameLen - lag;
    for (let i = 0; i < count; i++) {
      const a = samples[start + i];
      const b = samples[start + i + lag];
      dot += a * b;
      eA += a * a;
      eB += b * b;
    }
    const denom = Math.sqrt(eA * eB);
    if (denom > 1e-8) {
      const corr = dot / denom;
      if (corr > bestCorr) bestCorr = corr;
    }
  }
  return bestCorr;
}

/**
 * Computes low-frequency energy ratio via simple 1-pole lowpass (fc ~ 1.4 kHz)
 * to separate voiced vowels (low-freq dominant) from unvoiced aspiration/visarga (broadband/high-freq).
 */
function computeLowFreqRatio(
  samples: Float32Array,
  start: number,
  frameLen: number,
  sampleRate: number,
): number {
  const rc = 1 / (2 * Math.PI * 1400);
  const dt = 1 / sampleRate;
  const alpha = dt / (rc + dt);

  let lp = samples[start];
  let totalE = 0;
  let lowE = 0;
  for (let i = 0; i < frameLen; i++) {
    const x = samples[start + i];
    lp = lp + alpha * (x - lp);
    totalE += x * x;
    lowE += lp * lp;
  }
  if (totalE < 1e-10) return 0;
  return Math.min(1, lowE / totalE);
}

/**
 * Extracts raw frame-level and syllable-level acoustic measurements from PCM audio.
 */
export function analyzePcmAcoustics(audio: DecodedPcmAudio): RawAcousticMetrics {
  const { sampleRate, samples, durationMs } = audio;

  // Global amplitude & clipping stats
  let peakAmplitude = 0;
  let clippedCount = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peakAmplitude) peakAmplitude = a;
    if (a >= 0.985) clippedCount++;
  }
  const clippingRatio = samples.length > 0 ? clippedCount / samples.length : 0;

  // Frame parameters: 20 ms window, 10 ms hop
  const hopMs = 10;
  const winLen = Math.max(64, Math.round((sampleRate * 20) / 1000));
  const hopLen = Math.max(32, Math.round((sampleRate * hopMs) / 1000));
  const frameCount = Math.max(0, Math.floor((samples.length - winLen) / hopLen) + 1);

  const rmsArr = new Float32Array(frameCount);
  const zcrArr = new Float32Array(frameCount);
  const voicingArr = new Float32Array(frameCount);
  const lowRatioArr = new Float32Array(frameCount);

  for (let f = 0; f < frameCount; f++) {
    const start = f * hopLen;
    let sumSq = 0;
    let zc = 0;
    let prev = samples[start];
    for (let i = 0; i < winLen; i++) {
      const x = samples[start + i];
      sumSq += x * x;
      if ((x >= 0 && prev < 0) || (x < 0 && prev >= 0)) zc++;
      prev = x;
    }
    const rms = Math.sqrt(sumSq / winLen);
    rmsArr[f] = rms;
    zcrArr[f] = zc / winLen;

    if (rms > 0.004) {
      voicingArr[f] = computeFramePeriodicity(samples, start, winLen, sampleRate);
      lowRatioArr[f] = computeLowFreqRatio(samples, start, winLen, sampleRate);
    } else {
      voicingArr[f] = 0;
      lowRatioArr[f] = 0;
    }
  }

  // Noise floor (15th percentile) & speech level (92nd percentile)
  const sortedRms = Array.from(rmsArr).sort((a, b) => a - b);
  const p15 = sortedRms[Math.floor(sortedRms.length * 0.15)] ?? 0;
  const p92 = sortedRms[Math.floor(sortedRms.length * 0.92)] ?? 0;
  const noiseFloorRms = Math.max(p15, 1e-5);
  const speechRms = p92;
  const snrDb =
    speechRms > 1e-5 ? Math.max(-10, Math.min(60, 20 * Math.log10(speechRms / noiseFloorRms))) : 0;

  // Active speech boundary threshold
  const activeThresh = Math.max(0.012, noiseFloorRms * 2.4, speechRms * 0.14);
  let firstActive = -1;
  let lastActive = -1;
  for (let f = 0; f < frameCount; f++) {
    if (rmsArr[f] >= activeThresh) {
      if (firstActive < 0) firstActive = f;
      lastActive = f;
    }
  }

  const speechStartMs = firstActive >= 0 ? firstActive * hopMs : 0;
  const speechEndMs = lastActive >= 0 ? (lastActive + 1) * hopMs + 10 : 0;
  const speechDurationMs = firstActive >= 0 ? Math.max(0, speechEndMs - speechStartMs) : 0;

  // Identify voiced vowel frames: high enough energy + strong periodicity + low-freq dominant + low ZCR
  const voicedThresh = Math.max(0.018, noiseFloorRms * 2.8, speechRms * 0.2);
  const isVoiced = new Uint8Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    if (
      rmsArr[f] >= voicedThresh &&
      voicingArr[f] >= 0.44 &&
      lowRatioArr[f] >= 0.36 &&
      zcrArr[f] <= 0.24
    ) {
      isVoiced[f] = 1;
    }
  }

  // Smooth tiny 1-frame (10 ms) dips inside a voiced vowel
  for (let f = 1; f < frameCount - 1; f++) {
    if (isVoiced[f] === 0 && isVoiced[f - 1] === 1 && isVoiced[f + 1] === 1) {
      isVoiced[f] = 1;
    }
  }

  // Segment voiced intervals (each >= 30 ms = 3 frames)
  const rawIntervals: Array<{ startF: number; endF: number }> = [];
  let segStart = -1;
  for (let f = 0; f <= frameCount; f++) {
    const v = f < frameCount ? isVoiced[f] : 0;
    if (v === 1 && segStart < 0) {
      segStart = f;
    } else if (v === 0 && segStart >= 0) {
      if (f - segStart >= 3) {
        rawIntervals.push({ startF: segStart, endF: f - 1 });
      }
      segStart = -1;
    }
  }

  // Also split long continuous voiced spans (e.g., voiced consonant g-a-j-a without full silence gap)
  // when there is a pronounced internal energy valley (dip <= 45% of surrounding peaks)
  const splitIntervals: Array<{ startF: number; endF: number }> = [];
  for (const iv of rawIntervals) {
    const span = iv.endF - iv.startF + 1;
    if (span < 12) {
      splitIntervals.push(iv);
      continue;
    }
    // Smooth RMS inside interval
    const smooth: number[] = [];
    for (let f = iv.startF; f <= iv.endF; f++) {
      const a = rmsArr[Math.max(iv.startF, f - 1)];
      const b = rmsArr[f];
      const c = rmsArr[Math.min(iv.endF, f + 1)];
      smooth.push((a + b + c) / 3);
    }
    // Find local maxima separated by at least 6 frames (60 ms)
    const cutPoints: number[] = [0];
    let lastPeakIdx = 0;
    for (let k = 2; k < smooth.length - 2; k++) {
      if (smooth[k] < smooth[k - 1] && smooth[k] <= smooth[k + 1]) {
        // Candidate valley at k: check peak on left and right
        let leftMax = 0;
        for (let l = lastPeakIdx; l < k; l++) leftMax = Math.max(leftMax, smooth[l]);
        let rightMax = 0;
        for (let r = k + 1; r < smooth.length; r++) rightMax = Math.max(rightMax, smooth[r]);
        const minSide = Math.min(leftMax, rightMax);
        if (
          minSide > voicedThresh &&
          smooth[k] <= minSide * 0.52 &&
          k - cutPoints[cutPoints.length - 1] >= 5 &&
          smooth.length - k >= 5
        ) {
          cutPoints.push(k);
          lastPeakIdx = k + 1;
        }
      }
    }
    cutPoints.push(smooth.length);

    for (let c = 0; c < cutPoints.length - 1; c++) {
      const sF = iv.startF + cutPoints[c];
      const eF = iv.startF + cutPoints[c + 1] - 1;
      if (eF - sF + 1 >= 3) {
        splitIntervals.push({ startF: sF, endF: eF });
      }
    }
  }

  const voicedNuclei: VoicedNucleus[] = splitIntervals.map(({ startF, endF }) => {
    let peakEnergy = 0;
    let sumZcr = 0;
    const count = endF - startF + 1;
    for (let f = startF; f <= endF; f++) {
      if (rmsArr[f] > peakEnergy) peakEnergy = rmsArr[f];
      sumZcr += zcrArr[f];
    }
    return {
      startMs: startF * hopMs,
      endMs: (endF + 1) * hopMs,
      durationMs: count * hopMs,
      peakEnergy,
      meanZcr: count > 0 ? sumZcr / count : 0,
    };
  });

  // Analyze trailing unvoiced breath / aspiration right after the last voiced nucleus
  // (This is the primary acoustic cue for Sanskrit final visarga `ः`)
  let trailingBreathMs = 0;
  let trailingBreathMeanZcr = 0;
  let trailingBreathPeakEnergy = 0;
  let hasPostBreathVoicing = false;

  if (voicedNuclei.length > 0 && lastActive >= 0) {
    const lastNuc = voicedNuclei[voicedNuclei.length - 1];
    const startAfterLastF = Math.min(frameCount, Math.ceil(lastNuc.endMs / hopMs));
    const breathThresh = Math.max(0.008, noiseFloorRms * 1.9, speechRms * 0.06);

    let breathFrames = 0;
    let sumBreathZcr = 0;
    for (let f = startAfterLastF; f <= Math.min(frameCount - 1, startAfterLastF + 30); f++) {
      if (rmsArr[f] >= breathThresh && isVoiced[f] === 0 && (zcrArr[f] >= 0.14 || lowRatioArr[f] <= 0.55)) {
        breathFrames++;
        sumBreathZcr += zcrArr[f];
        if (rmsArr[f] > trailingBreathPeakEnergy) trailingBreathPeakEnergy = rmsArr[f];
      } else if (breathFrames > 0 && rmsArr[f] < breathThresh) {
        break;
      }
    }
    trailingBreathMs = breathFrames * hopMs;
    trailingBreathMeanZcr = breathFrames > 0 ? sumBreathZcr / breathFrames : 0;

    // Detect if a short unvoiced breath (h) occurred BETWEEN the penultimate and final voiced nucleus
    // (classic signature of artificial "gajaha" -> voiced 'ja', breathy 'h', voiced 'a')
    if (voicedNuclei.length >= 2) {
      const prevNuc = voicedNuclei[voicedNuclei.length - 2];
      const gapStartF = Math.floor(prevNuc.endMs / hopMs);
      const gapEndF = Math.min(frameCount - 1, Math.ceil(lastNuc.startMs / hopMs));
      let gapBreathFrames = 0;
      for (let f = gapStartF; f <= gapEndF; f++) {
        if (rmsArr[f] >= breathThresh && isVoiced[f] === 0 && zcrArr[f] >= 0.12) {
          gapBreathFrames++;
        }
      }
      if (gapBreathFrames >= 2 && lastNuc.durationMs >= 45) {
        hasPostBreathVoicing = true;
      }
    }
  }

  return {
    sampleRate,
    totalDurationMs: durationMs,
    speechStartMs,
    speechEndMs,
    speechDurationMs,
    peakAmplitude: Number(peakAmplitude.toFixed(4)),
    speechRms: Number(speechRms.toFixed(4)),
    noiseFloorRms: Number(noiseFloorRms.toFixed(4)),
    snrDb: Number(snrDb.toFixed(1)),
    clippingRatio: Number(clippingRatio.toFixed(4)),
    voicedNuclei,
    trailingBreathMs,
    trailingBreathMeanZcr: Number(trailingBreathMeanZcr.toFixed(3)),
    trailingBreathPeakEnergy: Number(trailingBreathPeakEnergy.toFixed(4)),
    hasPostBreathVoicing,
  };
}

/**
 * Evaluates a learner WAV buffer against the Sanskrit phonetic blueprint and optional
 * stored approved reference WAV buffer, returning objective acoustic flags.
 */
export function evaluateLearnerWavAcoustics(
  learnerWavBuffer: Buffer,
  blueprint: SanskritPhoneticBlueprint,
  referenceWavBuffer?: Buffer | null,
): AcousticAnalysisSummary {
  const decodedLearner = decodeWavBuffer(learnerWavBuffer);
  if (!decodedLearner) {
    return {
      analyzed: false,
      speechDurationMs: 0,
      referenceDurationMs: null,
      voicedSyllableCount: 0,
      expectedSyllableCount: blueprint.expectedSyllableCount,
      syllableDurationsMs: [],
      maxToMinSyllableRatio: 1,
      trailingBreathMs: 0,
      hasPostBreathVoicing: false,
      snrDb: 0,
      peakAmplitude: 0,
      clippingRatio: 0,
      flags: [],
    };
  }

  const learner = analyzePcmAcoustics(decodedLearner);
  const decodedRef = referenceWavBuffer ? decodeWavBuffer(referenceWavBuffer) : null;
  const reference = decodedRef ? analyzePcmAcoustics(decodedRef) : null;

  const flags: PronunciationIssueCode[] = [];

  // 1. Signal quality / VAD checks
  if (learner.peakAmplitude < 0.014 || learner.speechDurationMs < 110) {
    flags.push('silence');
  } else if (learner.speechRms < 0.018 || learner.peakAmplitude < 0.03) {
    flags.push('too_quiet');
  }

  if (learner.clippingRatio > 0.06) {
    flags.push('clipped_audio');
  }

  // Low SNR or continuous broadband noise with zero clear voiced nuclei
  if (learner.voicedNuclei.length === 0 && !flags.includes('silence')) {
    if (learner.snrDb < 7.5) {
      flags.push('background_noise');
    } else {
      flags.push('unclear_audio');
    }
  } else if (learner.snrDb < 5.5 && learner.noiseFloorRms > 0.035) {
    flags.push('background_noise');
  }

  const syllableDurationsMs = learner.voicedNuclei.map((n) => n.durationMs);
  const minDur = syllableDurationsMs.length > 0 ? Math.min(...syllableDurationsMs) : 0;
  const maxDur = syllableDurationsMs.length > 0 ? Math.max(...syllableDurationsMs) : 0;
  const maxToMinSyllableRatio =
    minDur > 0 ? Number((maxDur / minDur).toFixed(2)) : 1;

  // 2. Vowel prolongation & hrasva vs dīrgha duration analysis (only when audio is clear)
  const audioClearEnough =
    !flags.includes('silence') &&
    !flags.includes('too_quiet') &&
    !flags.includes('background_noise') &&
    learner.voicedNuclei.length > 0;

  if (audioClearEnough) {
    // Check for excessively prolonged short vowels when ALL vowels in the word are short (like गजः = ga + jaḥ)
    if (blueprint.allVowelsShort) {
      // A short (hrasva) Sanskrit vowel in normal speech is ~70–220 ms.
      // If one syllable is >= 340 ms AND >= 1.95x longer than another short syllable,
      // or a single voiced syllable exceeds 480 ms, it is acoustically prolonged ("gajaaaḥ" / "gajāḥ").
      const refMaxShortMs =
        reference && reference.voicedNuclei.length > 0
          ? Math.max(...reference.voicedNuclei.map((n) => n.durationMs))
          : 230;
      const absoluteProlongThreshold = Math.max(420, Math.round(refMaxShortMs * 1.95));

      if (
        (maxDur >= 340 && maxToMinSyllableRatio >= 2.0) ||
        maxDur >= absoluteProlongThreshold
      ) {
        flags.push('prolonged_vowel');
      }
    } else {
      // Even for words containing a dīrgha vowel, a single syllable > 680 ms is abnormally dragged out
      if (maxDur >= 680) {
        flags.push('prolonged_vowel');
      }
    }

    // 3. Extra voiced syllable after visarga (e.g., "gajaha" -> 3 voiced nuclei for 2-syllable गजः)
    if (
      blueprint.endsWithVisarga &&
      learner.voicedNuclei.length > blueprint.expectedSyllableCount &&
      learner.hasPostBreathVoicing
    ) {
      flags.push('extra_vowel_after_visarga');
    }

    // 4. Total duration sanity check against reference WAV if available
    if (reference && reference.speechDurationMs >= 250) {
      const durationRatio = learner.speechDurationMs / reference.speechDurationMs;
      if (blueprint.allVowelsShort && durationRatio >= 2.15 && maxDur >= 340 && !flags.includes('prolonged_vowel')) {
        flags.push('prolonged_vowel');
      }
    }
  }

  return {
    analyzed: true,
    speechDurationMs: learner.speechDurationMs,
    referenceDurationMs: reference ? reference.speechDurationMs : null,
    voicedSyllableCount: learner.voicedNuclei.length,
    expectedSyllableCount: blueprint.expectedSyllableCount,
    syllableDurationsMs,
    maxToMinSyllableRatio,
    trailingBreathMs: learner.trailingBreathMs,
    hasPostBreathVoicing: learner.hasPostBreathVoicing,
    snrDb: learner.snrDb,
    peakAmplitude: learner.peakAmplitude,
    clippingRatio: learner.clippingRatio,
    flags,
  };
}
