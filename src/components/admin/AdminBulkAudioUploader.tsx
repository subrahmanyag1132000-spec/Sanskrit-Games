import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileAudio,
  FolderOpen,
  SkipForward,
  Square,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { clearClientTtsCache } from '../../utils/sound';

export interface BulkImportItemResult {
  filename: string;
  status: 'imported' | 'skipped' | 'unmatched' | 'failed';
  assetId?: string;
  sourceText?: string;
  section?: string;
  matchedBy?: string;
  audioVersion?: number;
  publicUrl?: string | null;
  reason?: string;
}

interface AdminBulkAudioUploaderProps {
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
  onClose: () => void;
  onComplete: () => Promise<void>;
  onToast: (kind: 'success' | 'error', text: string) => void;
}

const SUPPORTED_EXTENSIONS = ['.wav', '.mp3', '.ogg', '.m4a', '.zip'];
const MAX_SINGLE_AUDIO_BYTES = 5 * 1024 * 1024;
// Cloud Run HTTP/1.1 single-request cap is 32 MB; keep single ZIP uploads safely under 28 MB
const MAX_ZIP_BYTES = 28 * 1024 * 1024;
const CONCURRENT_UPLOADS = 4;

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function hasSupportedExt(name: string): boolean {
  const lower = name.toLowerCase();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function isZipFile(file: File): boolean {
  return file.name.toLowerCase().endsWith('.zip');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AdminBulkAudioUploader: React.FC<AdminBulkAudioUploaderProps> = ({
  authHeaders,
  onClose,
  onComplete,
  onToast,
}) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [sectionHint, setSectionHint] = useState<string>('');
  const [autoApprove, setAutoApprove] = useState(true);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [overwriteApproved, setOverwriteApproved] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState('');
  const [processedCount, setProcessedCount] = useState(0);
  const [totalToProcess, setTotalToProcess] = useState(0);
  const [results, setResults] = useState<BulkImportItemResult[]>([]);
  const [resultFilter, setResultFilter] = useState<'all' | 'imported' | 'skipped' | 'unmatched' | 'failed'>('all');

  const cancelRequestedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const addFiles = useCallback(
    (incoming: FileList | File[]) => {
      const list = Array.from(incoming).filter((f) => {
        if (!f.name || f.name.startsWith('.') || f.name.startsWith('._')) return false;
        return hasSupportedExt(f.name);
      });
      if (list.length === 0) {
        onToast('error', 'No supported .wav, .mp3, .ogg, .m4a, or .zip files found.');
        return;
      }
      setSelectedFiles((prev) => {
        const seen = new Set(prev.map((f) => `${f.name}:${f.size}`));
        const next = [...prev];
        for (const f of list) {
          const key = `${f.name}:${f.size}`;
          if (!seen.has(key)) {
            seen.add(key);
            next.push(f);
          }
        }
        return next;
      });
    },
    [onToast],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      if (uploading) return;
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        addFiles(e.dataTransfer.files);
      }
    },
    [addFiles, uploading],
  );

  const counts = useMemo(() => {
    let imported = 0;
    let skipped = 0;
    let unmatched = 0;
    let failed = 0;
    for (const r of results) {
      if (r.status === 'imported') imported += 1;
      else if (r.status === 'skipped') skipped += 1;
      else if (r.status === 'unmatched') unmatched += 1;
      else failed += 1;
    }
    return { imported, skipped, unmatched, failed };
  }, [results]);

  const filteredResults = useMemo(() => {
    if (resultFilter === 'all') return results;
    return results.filter((r) => r.status === resultFilter);
  }, [results, resultFilter]);

  const totalSelectedBytes = useMemo(
    () => selectedFiles.reduce((acc, f) => acc + f.size, 0),
    [selectedFiles],
  );

  const zipCount = useMemo(() => selectedFiles.filter(isZipFile).length, [selectedFiles]);
  const audioFileCount = selectedFiles.length - zipCount;

  const handleStartUpload = async () => {
    if (selectedFiles.length === 0 || uploading) return;

    cancelRequestedRef.current = false;
    setUploading(true);
    setResults([]);
    setResultFilter('all');
    setProcessedCount(0);

    const zipFiles = selectedFiles.filter(isZipFile);
    const audioFiles = selectedFiles.filter((f) => !isZipFile(f));
    setTotalToProcess(selectedFiles.length);

    let anyImported = false;
    let totalImported = 0;
    let totalSkipped = 0;
    let totalUnmatched = 0;
    let totalFailed = 0;
    let processed = 0;

    const recordResult = (item: BulkImportItemResult) => {
      if (item.status === 'imported') {
        anyImported = true;
        totalImported += 1;
      } else if (item.status === 'skipped') {
        totalSkipped += 1;
      } else if (item.status === 'unmatched') {
        totalUnmatched += 1;
      } else {
        totalFailed += 1;
      }
      setResults((prev) => [...prev, item]);
    };

    try {
      // 1. Process ZIP archives sequentially
      for (const zf of zipFiles) {
        if (cancelRequestedRef.current) break;
        setPhaseLabel(`Extracting & importing ${zf.name}…`);

        if (zf.size > MAX_ZIP_BYTES) {
          recordResult({
            filename: zf.name,
            status: 'failed',
            reason: `ZIP is ${formatBytes(zf.size)} (single-ZIP limit is 28 MB). Unzip it on your device and click "Select Folder" to upload all .wav files directly in parallel.`,
          });
          processed += 1;
          setProcessedCount(processed);
          continue;
        }

        try {
          const headers: Record<string, string> = {
            ...authHeaders(),
            'Content-Type': 'application/octet-stream',
            'X-Auto-Approve': String(autoApprove),
            'X-Overwrite-Existing': String(overwriteExisting),
            'X-Overwrite-Approved': String(overwriteApproved),
            ...(sectionHint ? { 'X-Section-Hint': sectionHint } : {}),
          };
          const zipBytes = await zf.arrayBuffer();
          const res = await fetch('/api/admin/audio/bulk-upload-zip', {
            method: 'POST',
            headers,
            body: zipBytes,
          });
          const data = await parseJsonSafe<{
            ok?: boolean;
            error?: string;
            results?: BulkImportItemResult[];
          }>(res);
          if (!res.ok || !data?.ok) {
            const fallbackReason =
              res.status === 413
                ? 'ZIP too large for a single request. Unzip and use "Select Folder" to upload the .wav files directly.'
                : res.status === 401 || res.status === 403
                  ? 'Admin session expired — please refresh or sign in again.'
                  : `ZIP upload failed (HTTP ${res.status}).`;
            recordResult({
              filename: zf.name,
              status: 'failed',
              reason: data?.error || fallbackReason,
            });
          } else if (Array.isArray(data.results)) {
            for (const item of data.results) {
              recordResult(item);
            }
          }
        } catch (err) {
          recordResult({
            filename: zf.name,
            status: 'failed',
            reason: err instanceof Error ? err.message : 'Network error uploading ZIP.',
          });
        }
        processed += 1;
        setProcessedCount(processed);
      }

      // 2. Process individual audio files with bounded concurrency + deferred single manifest flush
      if (audioFiles.length > 0 && !cancelRequestedRef.current) {
        let nextIndex = 0;
        let audioBatchImported = 0;

        const worker = async () => {
          while (nextIndex < audioFiles.length && !cancelRequestedRef.current) {
            const idx = nextIndex;
            nextIndex += 1;
            const file = audioFiles[idx];
            setPhaseLabel(`Uploading ${file.name}…`);

            if (file.size > MAX_SINGLE_AUDIO_BYTES) {
              recordResult({
                filename: file.name,
                status: 'failed',
                reason: `File exceeds 5 MB limit (${formatBytes(file.size)}).`,
              });
              processed += 1;
              setProcessedCount(processed);
              continue;
            }

            try {
              const headers: Record<string, string> = {
                ...authHeaders(),
                'Content-Type': 'application/octet-stream',
                'X-Audio-Filename': encodeURIComponent(file.name),
                'X-Auto-Approve': String(autoApprove),
                'X-Overwrite-Existing': String(overwriteExisting),
                'X-Overwrite-Approved': String(overwriteApproved),
                'X-Defer-Persist': 'true',
                ...(sectionHint ? { 'X-Section-Hint': sectionHint } : {}),
              };
              const audioBytes = await file.arrayBuffer();
              const res = await fetch('/api/admin/audio/bulk-upload-file', {
                method: 'POST',
                headers,
                body: audioBytes,
              });
              const data = await parseJsonSafe<{
                ok?: boolean;
                error?: string;
                result?: BulkImportItemResult;
              }>(res);
              if (!res.ok || !data?.ok || !data.result) {
                const fallbackReason =
                  res.status === 401 || res.status === 403
                    ? 'Admin session expired — please refresh or sign in again.'
                    : `Upload failed (HTTP ${res.status}).`;
                recordResult({
                  filename: file.name,
                  status: 'failed',
                  reason: data?.error || fallbackReason,
                });
              } else {
                if (data.result.status === 'imported') {
                  audioBatchImported += 1;
                }
                recordResult(data.result);
              }
            } catch (err) {
              recordResult({
                filename: file.name,
                status: 'failed',
                reason: err instanceof Error ? err.message : 'Network error during upload.',
              });
            }

            processed += 1;
            setProcessedCount(processed);
          }
        };

        const workers = Array.from(
          { length: Math.min(CONCURRENT_UPLOADS, audioFiles.length) },
          () => worker(),
        );
        await Promise.all(workers);

        // Flush catalog.json and public audio-manifest.json ONCE atomically
        if (audioBatchImported > 0) {
          setPhaseLabel('Updating audio catalog & manifest…');
          await fetch('/api/admin/audio/bulk-upload-finalize', {
            method: 'POST',
            headers: { ...authHeaders() },
          });
        }
      }

      if (anyImported) {
        clearClientTtsCache();
        await onComplete();
      }

      const summaryMsg = `Bulk upload complete: ${totalImported} imported, ${totalSkipped} skipped, ${totalUnmatched} unmatched, ${totalFailed} failed.`;
      onToast(totalImported > 0 || totalFailed === 0 ? 'success' : 'error', summaryMsg);
      if (totalImported > 0 && totalFailed === 0 && totalUnmatched === 0) {
        setSelectedFiles([]);
      }
    } finally {
      setUploading(false);
      setPhaseLabel('');
    }
  };

  const progressPct =
    totalToProcess > 0 ? Math.min(100, Math.round((processedCount / totalToProcess) * 100)) : 0;

  return (
    <section
      aria-label="Bulk WAV and ZIP Audio Uploader"
      className="bg-white dark:bg-[#1C1C1E] border border-teal-200 dark:border-teal-500/30 rounded-2xl p-5 space-y-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Archive className="w-5 h-5 text-[#0F766E] dark:text-teal-400 shrink-0" />
            Bulk Audio Upload (WAV / MP3 / OGG / M4A / ZIP)
          </h2>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">
            Select hundreds of Section 3 / Section 4 recordings or drop a ZIP archive. Files are
            automatically matched by ShabdaFun content ID (e.g.{' '}
            <code className="font-mono text-[11px] bg-slate-100 dark:bg-white/10 px-1 py-0.5 rounded">
              abhyasa-q-…-v1.wav
            </code>
            ,{' '}
            <code className="font-mono text-[11px] bg-slate-100 dark:bg-white/10 px-1 py-0.5 rounded">
              abhyasa-opt-…-v1.wav
            </code>
            ) or exact Sanskrit text — never guessed.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#2C2C2E] hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 text-xs font-bold text-slate-700 dark:text-zinc-200 disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
        >
          <X className="w-4 h-4" />
          Close
        </button>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
          dragActive
            ? 'border-[#0F766E] bg-teal-50/70 dark:bg-teal-950/30'
            : 'border-slate-300 dark:border-white/15 bg-slate-50/60 dark:bg-white/[0.02]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".wav,.mp3,.ogg,.m4a,.zip,audio/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-teal-600/10 dark:bg-teal-400/15 text-[#0F766E] dark:text-teal-300 flex items-center justify-center">
            <Upload className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
              Drop `.wav` files or `.zip` archives here
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Up to 5 MB per audio file · Up to 60 MB per ZIP archive · Existing approved files stay protected by default
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D655E] text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              <FileAudio className="w-4 h-4" />
              Select WAV / ZIP Files
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-[#3A3A3C] text-slate-700 dark:text-zinc-200 text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              <FolderOpen className="w-4 h-4" />
              Select Entire Folder
            </button>
            {selectedFiles.length > 0 && !uploading && (
              <button
                type="button"
                onClick={() => setSelectedFiles([])}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                Clear ({selectedFiles.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Options Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-xl p-3.5">
        <div className="space-y-2">
          <label className="block font-semibold text-slate-700 dark:text-zinc-300">
            Section Hint (optional, for text-named files)
          </label>
          <select
            value={sectionHint}
            onChange={(e) => setSectionHint(e.target.value)}
            disabled={uploading}
            className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-slate-800 dark:text-zinc-100 px-2.5 py-2 text-xs font-medium"
          >
            <option value="">Auto-match across all sections</option>
            <option value="Section 1">Abhyāsa Section 1</option>
            <option value="Section 2">Abhyāsa Section 2</option>
            <option value="Section 3">Abhyāsa Section 3</option>
            <option value="Section 4">Abhyāsa Section 4</option>
          </select>
        </div>

        <div className="space-y-2 flex flex-col justify-center">
          <label className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={autoApprove}
              onChange={(e) => setAutoApprove(e.target.checked)}
              disabled={uploading}
              className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
            />
            Mark uploaded recordings as Approved immediately
          </label>
          <label className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={overwriteExisting}
              onChange={(e) => setOverwriteExisting(e.target.checked)}
              disabled={uploading}
              className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
            />
            Overwrite existing unapproved files (archives previous version)
          </label>
          <label className="inline-flex items-center gap-2 font-medium text-amber-800 dark:text-amber-300 cursor-pointer">
            <input
              type="checkbox"
              checked={overwriteApproved}
              onChange={(e) => setOverwriteApproved(e.target.checked)}
              disabled={uploading}
              className="rounded border-amber-400 text-amber-600 focus:ring-amber-500"
            />
            Also overwrite already-Approved files (off by default)
          </label>
        </div>
      </div>

      {/* Selected queue + action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-600 dark:text-zinc-300 tabular-nums">
          {selectedFiles.length === 0 ? (
            <span>No files queued yet.</span>
          ) : (
            <span>
              <strong>{selectedFiles.length}</strong> queued (
              {audioFileCount > 0 ? `${audioFileCount} audio` : ''}
              {audioFileCount > 0 && zipCount > 0 ? ' · ' : ''}
              {zipCount > 0 ? `${zipCount} ZIP` : ''}) · {formatBytes(totalSelectedBytes)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {uploading ? (
            <button
              type="button"
              onClick={() => {
                cancelRequestedRef.current = true;
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              Stop After Current
            </button>
          ) : (
            <button
              type="button"
              disabled={selectedFiles.length === 0}
              onClick={() => void handleStartUpload()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D655E] disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Import & Update Manifest
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      {(uploading || processedCount > 0) && totalToProcess > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-300 tabular-nums">
            <span className="truncate">{phaseLabel || 'Batch complete'}</span>
            <span className="font-semibold shrink-0">
              {processedCount} / {totalToProcess} ({progressPct}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0F766E] dark:bg-teal-400 transition-[width] duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Results Summary & Filterable Table */}
      {results.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  ['all', `All (${results.length})`],
                  ['imported', `Imported (${counts.imported})`],
                  ['skipped', `Skipped (${counts.skipped})`],
                  ['unmatched', `Unmatched (${counts.unmatched})`],
                  ['failed', `Failed (${counts.failed})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setResultFilter(key)}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                    resultFilter === key
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-white/8 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-white/14'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/8 text-xs">
            {filteredResults.slice(0, 250).map((item, idx) => (
              <div
                key={`${item.filename}-${idx}`}
                className="px-3 py-2 flex items-center justify-between gap-3 bg-white dark:bg-transparent"
              >
                <div className="min-w-0 flex-1 flex items-center gap-2">
                  {item.status === 'imported' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  {item.status === 'skipped' && (
                    <SkipForward className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  {item.status === 'unmatched' && (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  {item.status === 'failed' && (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-slate-800 dark:text-zinc-100 truncate">
                      {item.filename}
                      {item.assetId && item.status === 'imported' && (
                        <span className="ml-1.5 font-sans font-normal text-emerald-700 dark:text-emerald-300">
                          → {item.assetId} (v{item.audioVersion})
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                      {item.sourceText ? (
                        <span lang="sa" className="font-devanagari">
                          {item.sourceText}
                        </span>
                      ) : null}
                      {item.section ? ` · ${item.section}` : ''}
                      {item.reason ? `${item.sourceText ? ' — ' : ''}${item.reason}` : ''}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400 shrink-0">
                  {item.status}
                </span>
              </div>
            ))}
            {filteredResults.length > 250 && (
              <div className="px-3 py-2 text-center text-[11px] text-slate-500">
                Showing first 250 of {filteredResults.length} entries.
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
