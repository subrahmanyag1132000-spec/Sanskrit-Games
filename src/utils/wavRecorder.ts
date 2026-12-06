/**
 * Browser-side 16 kHz Mono 16-bit PCM WAV Encoder
 *
 * Decodes a MediaRecorder audio Blob (webm/opus, mp4/aac, ogg/opus) via Web Audio API,
 * resamples cleanly to 16 kHz mono, and encodes a standard RIFF/WAVE PCM file so the
 * server's acoustic analyzer can measure exact vowel durations, voiced syllable nuclei,
 * trailing visarga breath, and SNR across all mobile and desktop browsers.
 */

const TARGET_SAMPLE_RATE = 16000;

function encodePcm16Wav(samples: Float32Array, sampleRate: number): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataByteLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function mixToMono(audioBuffer: AudioBuffer): Float32Array {
  const length = audioBuffer.length;
  const channels = audioBuffer.numberOfChannels;
  if (channels <= 1) {
    return new Float32Array(audioBuffer.getChannelData(0));
  }
  const mono = new Float32Array(length);
  for (let ch = 0; ch < channels; ch++) {
    const data = audioBuffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      mono[i] += data[i] / channels;
    }
  }
  return mono;
}

function linearResample(
  input: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  const ratio = fromRate / toRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const srcPos = i * ratio;
    const idx0 = Math.floor(srcPos);
    const idx1 = Math.min(input.length - 1, idx0 + 1);
    const frac = srcPos - idx0;
    output[i] = input[idx0] * (1 - frac) + input[idx1] * frac;
  }
  return output;
}

/**
 * Converts a recorded MediaRecorder Blob into a clean 16 kHz mono WAV Blob.
 * Falls back gracefully to the original Blob if Web Audio decoding is unavailable.
 */
export async function convertBlobTo16kWav(
  blob: Blob,
): Promise<{ blob: Blob; mimeType: string }> {
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (!AudioCtx) {
    return { blob, mimeType: blob.type || 'audio/webm' };
  }

  let ctx: AudioContext | null = null;
  try {
    const arrayBuffer = await blob.arrayBuffer();
    ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const mono = mixToMono(decoded);

    // Prefer OfflineAudioContext anti-aliased resampling when supported
    let resampled: Float32Array;
    const OfflineCtx =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
        .webkitOfflineAudioContext;

    if (OfflineCtx && decoded.sampleRate !== TARGET_SAMPLE_RATE) {
      const targetFrames = Math.max(
        1,
        Math.ceil(decoded.duration * TARGET_SAMPLE_RATE),
      );
      const offline = new OfflineCtx(1, targetFrames, TARGET_SAMPLE_RATE);
      const monoBuf = offline.createBuffer(1, mono.length, decoded.sampleRate);
      monoBuf.copyToChannel(new Float32Array(mono), 0);
      const src = offline.createBufferSource();
      src.buffer = monoBuf;
      src.connect(offline.destination);
      src.start(0);
      const rendered = await offline.startRendering();
      resampled = rendered.getChannelData(0);
    } else {
      resampled = linearResample(mono, decoded.sampleRate, TARGET_SAMPLE_RATE);
    }

    const wavBlob = encodePcm16Wav(resampled, TARGET_SAMPLE_RATE);
    return { blob: wavBlob, mimeType: 'audio/wav' };
  } catch {
    return { blob, mimeType: blob.type || 'audio/webm' };
  } finally {
    if (ctx) {
      void ctx.close().catch(() => {});
    }
  }
}
