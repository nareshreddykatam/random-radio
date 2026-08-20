// Browser-only Lo-Fi converter. FFmpeg is lazy-loaded into a Web Worker on
// first conversion — it is never part of the initial bundle, and there is no
// server-side / Vercel API route involved (long-running WASM stays in-browser).
import type { FFmpeg } from '@ffmpeg/ffmpeg';
import {
  LOFI_AUDIO_CONFIG,
  MAX_LOFI_SOURCE_SIZE,
  buildLofiFfmpegArgs,
  type LofiProgress,
  type LoFiAudioConfig,
} from './audioConfig.ts';

export const FFMPEG_CORE_VERSION = '0.12.6';
export const FFMPEG_VERSION = '0.12.15';

const CORE_BASE = `https://unpkg.com/@ffmpeg/core@${FFMPEG_CORE_VERSION}/dist/umd`;

export const CONVERT_ERRORS = {
  TOO_LARGE: 'This file is too large to convert in the browser (maximum 50 MB).',
  NOT_AUDIO: 'This does not appear to be a supported audio file.',
  FETCH_FAILED:
    'Could not download the original audio for conversion (the host may block cross-origin access). Use "Add Music to Lo-Fi" with a local file instead.',
  WASM_FAILED: 'Could not start the audio converter. Please try again.',
} as const;

let ffmpegPromise: Promise<FFmpeg> | null = null;
let loadingFFmpeg = false;

async function getFFmpeg(onProgress?: (p: LofiProgress) => void): Promise<FFmpeg> {
  if (ffmpegPromise) return ffmpegPromise;
  if (loadingFFmpeg) return ffmpegPromise!;
  loadingFFmpeg = true;
  onProgress?.({ phase: 'analyzing', progress: 2 });
  ffmpegPromise = (async () => {
    try {
      // Lazy: FFmpeg + its worker are only fetched/instantiated here.
      const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
        import('@ffmpeg/ffmpeg'),
        import('@ffmpeg/util'),
      ]);
      const ffmpeg = new FFmpeg();
      await ffmpeg.load({
        coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      return ffmpeg;
    } catch (err) {
      ffmpegPromise = null;
      throw err;
    } finally {
      loadingFFmpeg = false;
    }
  })();
  return ffmpegPromise;
}

function inputExtensionOf(file: File): string {
  const name = file.name.split('.').pop() || '';
  return name.toLowerCase() || 'audio';
}

/** Parses "Duration: HH:MM:SS.xx" out of an ffmpeg log line. */
export function parseDurationFromLog(message: string): number | null {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(message);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

async function probeDuration(ffmpeg: FFmpeg, inputName: string, logBuffer: string[]): Promise<number | null> {
  await ffmpeg.exec(['-i', inputName, '-f', 'null', '-']);
  const joined = logBuffer.join('\n');
  logBuffer.length = 0;
  return parseDurationFromLog(joined);
}

export interface ConvertResult {
  blob: Blob;
  durationSeconds: number | null;
}

/**
 * Converts an audio File into a Lo-Fi mp3 Blob using the configured DSP chain.
 * Progress is reported 0–100 across the whole conversion job.
 */
export async function convertAudioToLoFi(
  source: File,
  opts: {
    config?: LoFiAudioConfig;
    onProgress?: (p: LofiProgress) => void;
    signal?: AbortSignal;
  } = {}
): Promise<ConvertResult> {
  const { config = LOFI_AUDIO_CONFIG, onProgress, signal } = opts;

  if (source.size > MAX_LOFI_SOURCE_SIZE) {
    throw new Error(CONVERT_ERRORS.TOO_LARGE);
  }

  onProgress?.({ phase: 'analyzing', progress: 5 });

  let ffmpeg: FFmpeg;
  try {
    ffmpeg = await getFFmpeg(onProgress);
  } catch (err) {
    throw new Error(CONVERT_ERRORS.WASM_FAILED);
  }
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  onProgress?.({ phase: 'analyzing', progress: 12 });

  const logBuffer: string[] = [];
  ffmpeg.on('log', ({ message }) => {
    if (message) logBuffer.push(message);
  });

  const inputName = `input.${inputExtensionOf(source)}`;
  const outputName = `output.${config.outputExt}`;

  try {
    const data = new Uint8Array(await source.arrayBuffer());
    if (data.byteLength === 0) throw new Error(CONVERT_ERRORS.NOT_AUDIO);
    await ffmpeg.writeFile(inputName, data);

    const duration = await probeDuration(ffmpeg, inputName, logBuffer);
    onProgress?.({ phase: 'analyzing', progress: 20 });

    const onFfmpegProgress = ({ progress }: { progress: number }) => {
      const p = Math.min(0.9, Math.max(0, progress));
      onProgress?.({ phase: 'converting', progress: Math.round(20 + p * 70) });
    };
    ffmpeg.on('progress', onFfmpegProgress);

    onProgress?.({ phase: 'converting', progress: 22 });
    const exitCode = await ffmpeg.exec(buildLofiFfmpegArgs(inputName, outputName, config), -1, { signal });
    ffmpeg.off('progress', onFfmpegProgress);

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (exitCode !== 0) {
      const tail = logBuffer.slice(-4).join(' ');
      throw new Error(`Audio conversion failed${tail ? `: ${tail}` : '.'}`);
    }

    onProgress?.({ phase: 'encoding', progress: 93 });
    const out = await ffmpeg.readFile(outputName);
    onProgress?.({ phase: 'encoding', progress: 96 });

    const blob = new Blob([out as BlobPart], { type: 'audio/mpeg' });
    onProgress?.({ phase: 'encoding', progress: 100 });
    return { blob, durationSeconds: duration };
  } finally {
    try {
      await ffmpeg.deleteFile(inputName);
      await ffmpeg.deleteFile(outputName);
    } catch (e) {
      // files may not exist — ignore
    }
  }
}

/** Downloads a source audio URL as a File (used for catalog songs). */
export async function fetchSourceAudioAsFile(url: string, fallbackName = 'source.mp3'): Promise<File> {
  let res: Response;
  try {
    res = await fetch(url, { mode: 'cors' });
  } catch (err) {
    throw new Error(CONVERT_ERRORS.FETCH_FAILED);
  }
  if (!res.ok) throw new Error(CONVERT_ERRORS.FETCH_FAILED);
  const blob = await res.blob();
  if (blob.size === 0) throw new Error(CONVERT_ERRORS.FETCH_FAILED);
  const ext = (url.split('?')[0].split('.').pop() || 'mp3').toLowerCase();
  const name = fallbackName.replace(/\.(mp3|m4a|wav|ogg)$/i, '') + '.' + ext;
  return new File([blob], name, { type: blob.type || 'audio/mpeg' });
}

/** Unloads the FFmpeg worker, releasing the loaded WASM memory. */
export async function disposeFFmpeg(): Promise<void> {
  const p = ffmpegPromise;
  ffmpegPromise = null;
  if (!p) return;
  try {
    const instance = await p;
    await instance.terminate();
  } catch (e) {
    // worker already gone
  }
}