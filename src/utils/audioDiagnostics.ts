/**
 * Developer-only Audio Playback Performance Telemetry Store.
 *
 * Captures high-resolution stage-by-stage timings for every audio playback click:
 * - Manifest lookup time
 * - Audio URL retrieval time
 * - Server response time (TTFB / Server-Timing)
 * - Download time
 * - Browser audio decode time
 * - Actual playback start time (total click-to-audio-start)
 * - Cache tier hit/miss & whether VEXYL was called
 * - Audio file size
 *
 * Kept strictly in memory (bounded ring buffer, never exposed to learners).
 */

export type AudioCacheTier =
  | 'decoded-memory'
  | 'raw-memory'
  | 'cache-storage'
  | 'network-static'
  | 'network-stream'
  | 'network-resolve'
  | 'missing';

export type AudioPlaybackPath = 'decoded-webaudio' | 'webaudio' | 'html5-stream' | 'missing';

export interface AudioPlaybackMetric {
  id: string;
  timestamp: string;
  text: string;
  language: string;
  kind: string;
  url: string | null;
  cacheTier: AudioCacheTier;
  cacheHit: boolean;
  playbackPath: AudioPlaybackPath;
  vexylCalled: boolean;
  fileSizeBytes: number;
  manifestLookupMs: number;
  urlRetrievalMs: number;
  serverResponseMs: number;
  downloadMs: number;
  decodeMs: number;
  playbackStartMs: number;
  totalClickToAudioMs: number;
  status: 'played' | 'missing' | 'cancelled' | 'error';
  serverTimingHeader?: string | null;
}

export interface AudioDiagSummary {
  totalRecorded: number;
  playedCount: number;
  missingCount: number;
  cacheHits: number;
  cacheHitRatePct: number;
  vexylCallsCount: number;
  avgClickToStartMs: number;
  p50ClickToStartMs: number;
  p95ClickToStartMs: number;
  lastPlayedMs: number | null;
}

const MAX_METRICS = 80;
const metricsLog: AudioPlaybackMetric[] = [];
const listeners = new Set<() => void>();
let seq = 0;

function roundMs(val: number): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return Number(val.toFixed(2));
}

export function recordAudioPlaybackMetric(
  input: Omit<AudioPlaybackMetric, 'id' | 'timestamp'>,
): AudioPlaybackMetric {
  seq += 1;
  const entry: AudioPlaybackMetric = {
    ...input,
    id: `diag-${seq}-${Date.now()}`,
    timestamp: new Date().toISOString(),
    manifestLookupMs: roundMs(input.manifestLookupMs),
    urlRetrievalMs: roundMs(input.urlRetrievalMs),
    serverResponseMs: roundMs(input.serverResponseMs),
    downloadMs: roundMs(input.downloadMs),
    decodeMs: roundMs(input.decodeMs),
    playbackStartMs: roundMs(input.playbackStartMs),
    totalClickToAudioMs: roundMs(input.totalClickToAudioMs),
  };

  metricsLog.unshift(entry);
  if (metricsLog.length > MAX_METRICS) {
    metricsLog.length = MAX_METRICS;
  }

  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  });

  return entry;
}

export function getAudioPlaybackMetrics(): AudioPlaybackMetric[] {
  return [...metricsLog];
}

export function clearAudioPlaybackMetrics(): void {
  metricsLog.length = 0;
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore
    }
  });
}

export function subscribeAudioPlaybackMetrics(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAudioDiagSummary(): AudioDiagSummary {
  const played = metricsLog.filter((m) => m.status === 'played');
  const missing = metricsLog.filter((m) => m.status === 'missing');
  const cacheHits = played.filter((m) => m.cacheHit).length;
  const vexylCallsCount = metricsLog.filter((m) => m.vexylCalled).length;

  const sortedTotals = played
    .map((m) => m.totalClickToAudioMs)
    .sort((a, b) => a - b);

  const avg =
    sortedTotals.length > 0
      ? sortedTotals.reduce((s, v) => s + v, 0) / sortedTotals.length
      : 0;
  const p50 =
    sortedTotals.length > 0
      ? sortedTotals[Math.floor((sortedTotals.length - 1) * 0.5)]
      : 0;
  const p95 =
    sortedTotals.length > 0
      ? sortedTotals[Math.floor((sortedTotals.length - 1) * 0.95)]
      : 0;

  return {
    totalRecorded: metricsLog.length,
    playedCount: played.length,
    missingCount: missing.length,
    cacheHits,
    cacheHitRatePct:
      played.length > 0 ? Number(((cacheHits / played.length) * 100).toFixed(1)) : 0,
    vexylCallsCount,
    avgClickToStartMs: roundMs(avg),
    p50ClickToStartMs: roundMs(p50),
    p95ClickToStartMs: roundMs(p95),
    lastPlayedMs: played.length > 0 ? played[0].totalClickToAudioMs : null,
  };
}

// Expose read-only diagnostic hook on window for DevTools profiling (no secrets, no mutations)
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__SHABDAFUN_AUDIO_DIAG__ = {
    getMetrics: getAudioPlaybackMetrics,
    getSummary: getAudioDiagSummary,
    clear: clearAudioPlaybackMetrics,
  };
}
