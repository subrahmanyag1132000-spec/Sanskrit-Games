import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export interface ParsedWavInfo {
  valid: boolean;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  byteRate: number;
  dataBytes: number;
  durationSec: number;
  reason?: string;
}

/**
 * Parses a RIFF/WAVE header, validates structural integrity, and computes exact duration in seconds.
 */
export function parseWavHeader(buf: Buffer): ParsedWavInfo {
  const empty: ParsedWavInfo = {
    valid: false,
    sampleRate: 0,
    channels: 0,
    bitsPerSample: 0,
    byteRate: 0,
    dataBytes: 0,
    durationSec: 0,
  };

  if (!buf || buf.length < 44) {
    return { ...empty, reason: 'Buffer smaller than minimum 44-byte WAV header.' };
  }
  if (
    buf.toString('ascii', 0, 4) !== 'RIFF' ||
    buf.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return { ...empty, reason: 'Missing RIFF/WAVE magic header.' };
  }

  let offset = 12;
  let foundFmt = false;
  let foundData = false;
  let channels = 0;
  let sampleRate = 0;
  let byteRate = 0;
  let bitsPerSample = 0;
  let dataBytes = 0;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && dataStart + 16 <= buf.length) {
      channels = buf.readUInt16LE(dataStart + 2);
      sampleRate = buf.readUInt32LE(dataStart + 4);
      byteRate = buf.readUInt32LE(dataStart + 8);
      bitsPerSample = buf.readUInt16LE(dataStart + 14);
      foundFmt = true;
    } else if (chunkId === 'data') {
      const remaining = Math.max(0, buf.length - dataStart);
      dataBytes = chunkSize > 0 && chunkSize <= remaining ? chunkSize : remaining;
      foundData = true;
      break;
    }

    // Chunks are word-aligned (padded to even byte boundary)
    const step = 8 + chunkSize + (chunkSize % 2);
    if (step <= 8) break;
    offset += step;
  }

  if (!foundFmt || !foundData) {
    return { ...empty, reason: 'Missing required fmt or data WAV chunks.' };
  }
  if (sampleRate < 8000 || sampleRate > 192000 || channels < 1 || channels > 8) {
    return { ...empty, reason: `Invalid WAV PCM parameters (${sampleRate}Hz, ${channels}ch).` };
  }

  const effectiveByteRate =
    byteRate > 0 ? byteRate : sampleRate * channels * Math.max(1, Math.floor(bitsPerSample / 8));
  if (dataBytes < 64 || effectiveByteRate <= 0) {
    return { ...empty, reason: 'Empty or truncated WAV PCM audio payload.' };
  }

  const durationSec = Number((dataBytes / effectiveByteRate).toFixed(3));
  return {
    valid: durationSec > 0,
    sampleRate,
    channels,
    bitsPerSample,
    byteRate: effectiveByteRate,
    dataBytes,
    durationSec,
  };
}

// IEEE 802.3 CRC-32 fallback table (Node 22.2+ also exposes zlib.crc32 natively)
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(buf: Buffer): number {
  const nativeCrc = (zlib as unknown as { crc32?: (data: Buffer) => number }).crc32;
  if (typeof nativeCrc === 'function') {
    return nativeCrc(buf) >>> 0;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

export interface ZipInputEntry {
  /** Forward-slash relative path inside the ZIP archive, e.g. `words/p2-vocab-gaja-v2.wav` */
  name: string;
  data: Buffer;
  mtime?: Date;
}

export interface ZipArchiveResult {
  zipPath: string;
  fileCount: number;
  totalBytes: number;
  uncompressedBytes: number;
  createdAt: string;
}

/**
 * Builds a standards-compliant PKZIP archive (STORE method for instant lossless WAV packaging,
 * UTF-8 filename flag set) with zero external npm dependencies, writing atomically to `outPath`.
 */
export function createZipArchive(entries: ZipInputEntry[], outPath: string): ZipArchiveResult {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  let uncompressedBytes = 0;

  for (const entry of entries) {
    const cleanName = entry.name
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .replace(/\.\.\//g, '');
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const data = entry.data;
    const crc = computeCrc32(data);
    const { dosTime, dosDate } = toDosTimeDate(entry.mtime ?? new Date());

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed to extract (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename encoding bit
    localHeader.writeUInt16LE(0, 8); // Compression method 0 = STORE
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(data.length, 18); // Compressed size
    localHeader.writeUInt32LE(data.length, 22); // Uncompressed size
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field length

    localParts.push(localHeader, nameBuf, data);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(0, 10); // Compression method 0 = STORE
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra length
    centralHeader.writeUInt16LE(0, 32); // Comment length
    centralHeader.writeUInt16LE(0, 34); // Disk number start
    centralHeader.writeUInt16LE(0, 36); // Internal file attributes
    centralHeader.writeUInt32LE(0, 38); // External file attributes
    centralHeader.writeUInt32LE(offset, 42); // Relative offset of local header

    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + data.length;
    uncompressedBytes += data.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of central dir signature
  eocd.writeUInt16LE(0, 4); // Disk number
  eocd.writeUInt16LE(0, 6); // Central dir start disk
  eocd.writeUInt16LE(entries.length, 8); // Entries on this disk
  eocd.writeUInt16LE(entries.length, 10); // Total entries
  eocd.writeUInt32LE(centralDirBuf.length, 12); // Size of central directory
  eocd.writeUInt32LE(offset, 16); // Offset of central directory
  eocd.writeUInt16LE(0, 20); // Comment length

  const archiveBuf = Buffer.concat([...localParts, centralDirBuf, eocd]);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpPath = `${outPath}.tmp`;
  fs.writeFileSync(tmpPath, archiveBuf);
  fs.renameSync(tmpPath, outPath);

  return {
    zipPath: outPath,
    fileCount: entries.length,
    totalBytes: archiveBuf.length,
    uncompressedBytes,
    createdAt: new Date().toISOString(),
  };
}

export interface ExtractedZipAudioEntry {
  filename: string;
  originalPath: string;
  data: Buffer;
}

export interface ZipExtractLimits {
  maxEntries?: number;
  maxSingleFileBytes?: number;
  maxTotalUncompressedBytes?: number;
}

export interface ZipExtractResult {
  ok: true;
  entries: ExtractedZipAudioEntry[];
  ignoredNonAudio: number;
  skippedErrors: Array<{ filename: string; reason: string }>;
}

const SUPPORTED_ZIP_AUDIO_EXTS = new Set(['.wav', '.mp3', '.ogg', '.m4a']);

/**
 * Safely extracts audio files (.wav, .mp3, .ogg, .m4a) from a PKZIP archive buffer
 * supporting STORE (0) and DEFLATE (8), with strict zip-bomb and path-traversal defenses.
 */
export function extractAudioEntriesFromZip(
  zipBuf: Buffer,
  limits: ZipExtractLimits = {},
): ZipExtractResult | { ok: false; error: string } {
  const maxEntries = limits.maxEntries ?? 1500;
  const maxSingleFileBytes = limits.maxSingleFileBytes ?? 5 * 1024 * 1024;
  const maxTotalUncompressedBytes = limits.maxTotalUncompressedBytes ?? 120 * 1024 * 1024;

  if (!zipBuf || zipBuf.length < 22) {
    return { ok: false, error: 'File is too small to be a valid ZIP archive.' };
  }

  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the tail (max comment 65535B)
  const searchStart = Math.max(0, zipBuf.length - 22 - 65535);
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= searchStart; i -= 1) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      const commentLen = zipBuf.readUInt16LE(i + 20);
      if (i + 22 + commentLen === zipBuf.length) {
        eocdOffset = i;
        break;
      }
    }
  }
  if (eocdOffset < 0) {
    return { ok: false, error: 'Invalid ZIP archive (missing End of Central Directory).' };
  }

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  const centralSize = zipBuf.readUInt32LE(eocdOffset + 12);
  const centralOffset = zipBuf.readUInt32LE(eocdOffset + 16);

  if (centralOffset + centralSize > eocdOffset) {
    return { ok: false, error: 'Corrupted ZIP archive (central directory out of bounds).' };
  }
  if (totalEntries > maxEntries * 2) {
    return {
      ok: false,
      error: `ZIP archive contains too many entries (${totalEntries}). Please split into smaller ZIP files.`,
    };
  }

  const entries: ExtractedZipAudioEntry[] = [];
  const skippedErrors: Array<{ filename: string; reason: string }> = [];
  let ignoredNonAudio = 0;
  let totalExtractedBytes = 0;
  let cursor = centralOffset;
  const centralEnd = centralOffset + centralSize;

  while (cursor + 46 <= centralEnd) {
    if (zipBuf.readUInt32LE(cursor) !== 0x02014b50) break;

    const flags = zipBuf.readUInt16LE(cursor + 8);
    const method = zipBuf.readUInt16LE(cursor + 10);
    const compressedSize = zipBuf.readUInt32LE(cursor + 20);
    const uncompressedSize = zipBuf.readUInt32LE(cursor + 24);
    const nameLen = zipBuf.readUInt16LE(cursor + 28);
    const extraLen = zipBuf.readUInt16LE(cursor + 30);
    const commentLen = zipBuf.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(cursor + 42);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd > centralEnd) break;

    const rawName = zipBuf.toString('utf8', nameStart, nameEnd).replace(/\\/g, '/');
    cursor = nameEnd + extraLen + commentLen;

    // Ignore directories, macOS resource forks, hidden dotfiles
    if (
      !rawName ||
      rawName.endsWith('/') ||
      rawName.includes('\0') ||
      rawName.startsWith('__MACOSX/') ||
      rawName.includes('/__MACOSX/')
    ) {
      continue;
    }

    const baseName = path.posix.basename(rawName).trim();
    if (!baseName || baseName.startsWith('.') || baseName.startsWith('._')) {
      continue;
    }

    const ext = path.posix.extname(baseName).toLowerCase();
    if (!SUPPORTED_ZIP_AUDIO_EXTS.has(ext)) {
      ignoredNonAudio += 1;
      continue;
    }

    if (entries.length >= maxEntries) {
      skippedErrors.push({
        filename: baseName,
        reason: `Exceeded max ${maxEntries} audio files per ZIP archive.`,
      });
      continue;
    }

    if ((flags & 0x0001) !== 0) {
      skippedErrors.push({ filename: baseName, reason: 'Encrypted ZIP entries are not supported.' });
      continue;
    }

    if (method !== 0 && method !== 8) {
      skippedErrors.push({
        filename: baseName,
        reason: `Unsupported ZIP compression method (${method}).`,
      });
      continue;
    }

    if (uncompressedSize > maxSingleFileBytes) {
      skippedErrors.push({
        filename: baseName,
        reason: `File exceeds the ${Math.round(maxSingleFileBytes / (1024 * 1024))} MB per-file limit.`,
      });
      continue;
    }

    if (totalExtractedBytes + uncompressedSize > maxTotalUncompressedBytes) {
      skippedErrors.push({
        filename: baseName,
        reason: 'ZIP archive exceeded maximum total extracted audio size limit.',
      });
      continue;
    }

    // Validate Local File Header to locate exact compressed payload
    if (
      localHeaderOffset + 30 > zipBuf.length ||
      zipBuf.readUInt32LE(localHeaderOffset) !== 0x04034b50
    ) {
      skippedErrors.push({ filename: baseName, reason: 'Corrupted local ZIP header.' });
      continue;
    }

    const localNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuf.length) {
      skippedErrors.push({ filename: baseName, reason: 'Truncated ZIP entry payload.' });
      continue;
    }

    const slice = zipBuf.subarray(dataStart, dataEnd);
    let outBuf: Buffer;
    try {
      if (method === 0) {
        outBuf = Buffer.from(slice);
      } else {
        // Bounded inflateRawSync prevents zip-bomb memory exhaustion
        outBuf = zlib.inflateRawSync(slice, { maxOutputLength: maxSingleFileBytes });
      }
    } catch {
      skippedErrors.push({
        filename: baseName,
        reason: 'Failed to decompress ZIP entry (corrupt or oversized).',
      });
      continue;
    }

    if (outBuf.length > maxSingleFileBytes) {
      skippedErrors.push({ filename: baseName, reason: 'Decompressed file exceeds 5 MB limit.' });
      continue;
    }

    totalExtractedBytes += outBuf.length;
    if (totalExtractedBytes > maxTotalUncompressedBytes) {
      skippedErrors.push({ filename: baseName, reason: 'Total extracted size limit reached.' });
      continue;
    }

    entries.push({
      filename: baseName,
      originalPath: rawName,
      data: outBuf,
    });
  }

  return {
    ok: true,
    entries,
    ignoredNonAudio,
    skippedErrors,
  };
}
