// Lo-Fi audio processing configuration.
// Pure module (no browser/Firebase/Supabase imports) so it stays testable in
// Node. Tuned to be a *subtle* Lo-Fi remix: recognizably the same song, warm
// and slightly mellow, NOT a heavily slowed version.
//
// Pitch/tempo math (asetrate ↔ aresample ↔ atempo):
//   pitch = 2^(pitchSemitones/12)
//   asetrate = sampleRate * pitch      → plays back slower + lower by `pitch`
//   aresample = sampleRate             → returns the stream to the output rate
//   atempo = tempoMultiplier / pitch   → restores the asetrate lengthening and
//                                        then applies exactly `tempoMultiplier`
//   final duration factor = (sampleRate / asetrate) / atempo = 1 / tempoMultiplier
// So a 240 s song → ~247.4 s (0.97× tempo), never 260+ s.

export const MAX_LOFI_SOURCE_SIZE = 50 * 1024 * 1024; // 50 MB (browser WASM memory safety)
export const MAX_LOFI_SOURCE_SIZE_LABEL = '50 MB';

export const LOFI_AUDIO_CONFIG = {
  /** Pitch shift in semitones (≈ -1 to -3). -1 is a warm, natural drop. */
  pitchSemitones: -1,
  /** Final tempo as a multiplier of the original (0.97 = 3% slower). */
  tempoMultiplier: 0.97,
  /** Low-pass cutoff — removes harsh highs for a warm, tape-like sound. */
  lowpassFrequency: 7000,
  /** High-pass rumble filter. */
  highpassFrequency: 40,
  /** Working sample rate (kept identical to the output rate). */
  sampleRate: 44100,
  /** Very subtle bit-crushing (lower = more lo-fi; 12 is gentle). */
  crushBits: 12,
  /** Downsample step that adds the classic cheap-conversion character. */
  crushStepHz: 22050,
  enableCrush: true,
  /** Gentle compression for glue + warmth. */
  compressionThreshold: '-18dB',
  compressionRatio: 2,
  makeupGain: 1.05,
  /** Loudness normalization to prevent clipping. */
  targetLUFS: -16,
  truePeak: -1.5,
  /** Optional very-subtle vinyl hiss (off by default). */
  enableNoise: false,
  noiseLevel: 0.003,
  /** Output encoding. */
  outputBitrate: '192k',
  outputExt: 'mp3',
} as const;

export interface LoFiAudioConfig {
  /** Pitch shift in semitones (≈ -1 to -3). -1 is a warm, natural drop. */
  pitchSemitones: number;
  /** Final tempo as a multiplier of the original (0.97 = 3% slower). */
  tempoMultiplier: number;
  /** Low-pass cutoff — removes harsh highs for a warm, tape-like sound. */
  lowpassFrequency: number;
  /** High-pass rumble filter. */
  highpassFrequency: number;
  /** Working sample rate (kept identical to the output rate). */
  sampleRate: number;
  /** Very subtle bit-crushing (lower = more lo-fi; 12 is gentle). */
  crushBits: number;
  /** Downsample step that adds the classic cheap-conversion character. */
  crushStepHz: number;
  enableCrush: boolean;
  /** Gentle compression for glue + warmth. */
  compressionThreshold: string;
  compressionRatio: number;
  makeupGain: number;
  /** Loudness normalization to prevent clipping. */
  targetLUFS: number;
  truePeak: number;
  /** Optional very-subtle vinyl hiss (off by default). */
  enableNoise: boolean;
  noiseLevel: number;
  /** Output encoding. */
  outputBitrate: string;
  outputExt: string;
}

/**
 * The previous (over-aggressive) settings, kept only for development A/B
 * comparison ("Original vs Current vs New"). Never used in production.
 */
export const LEGACY_LOFI_AUDIO_CONFIG: LoFiAudioConfig = {
  ...LOFI_AUDIO_CONFIG,
  pitchSemitones: -2,
  tempoMultiplier: 0.9,
  lowpassFrequency: 6000,
  crushBits: 10,
};

export type LofiPhase = 'analyzing' | 'converting' | 'encoding';

export interface LofiProgress {
  phase: LofiPhase;
  /** 0–100 within the conversion job (before upload). */
  progress: number;
}

/** -1 semitone → 0.9439; -2 → 0.8909; -3 → 0.8409. */
export function pitchFactorForSemitones(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

/**
 * The exact duration multiplier produced by the asetrate/aresample/atempo
 * stage. Uses the *rounded* asetrate value so it matches the real pipeline.
 * With the default config this equals 1 / tempoMultiplier ≈ 1.03093.
 */
export function computeLofiDurationFactor(cfg: LoFiAudioConfig = LOFI_AUDIO_CONFIG): number {
  const pitch = pitchFactorForSemitones(cfg.pitchSemitones);
  const setrateHz = Math.round(cfg.sampleRate * pitch);
  const atempo = cfg.tempoMultiplier / pitch;
  return cfg.sampleRate / setrateHz / atempo;
}

/** Expected Lo-Fi output duration for an original of `originalSeconds`. */
export function expectedLofiDuration(
  originalSeconds: number,
  cfg: LoFiAudioConfig = LOFI_AUDIO_CONFIG
): number {
  return originalSeconds * computeLofiDurationFactor(cfg);
}

/**
 * Builds the ffmpeg `-af` filter graph implementing the Lo-Fi DSP chain:
 * normalize SR → high-pass → pitch-down (asetrate+aresample) → tempo restore →
 * low-pass → lo-fi downsample/upsample → subtle bitcrush → gentle compression
 * → loudness normalization. Returns a single comma-joined filter string.
 * Every numeric stage reads from the config — nothing is hardcoded.
 */
export function buildLofiFilterGraph(cfg: LoFiAudioConfig = LOFI_AUDIO_CONFIG): string {
  const pitch = pitchFactorForSemitones(cfg.pitchSemitones);
  const setrateHz = Math.round(cfg.sampleRate * pitch);
  const atempo = cfg.tempoMultiplier / pitch; // undo asetrate lengthening, then slow by tempoMultiplier

  const parts: string[] = [
    `aresample=${cfg.sampleRate}`,
    `highpass=f=${cfg.highpassFrequency}`,
    `asetrate=${setrateHz}`,
    `aresample=${cfg.sampleRate}`,
    `atempo=${atempo.toFixed(4)}`,
    `lowpass=f=${cfg.lowpassFrequency}`,
  ];

  if (cfg.enableCrush) {
    parts.push(`aresample=${cfg.crushStepHz}`);
    parts.push(`aresample=${cfg.sampleRate}`);
    parts.push(`acrusher=bits=${cfg.crushBits}:mode=log:aa=1`);
  }

  parts.push(
    `acompressor=threshold=${cfg.compressionThreshold}:ratio=${cfg.compressionRatio}:attack=20:release=250:makeup=${cfg.makeupGain}`
  );

  if (cfg.enableNoise) {
    // Very subtle, steady hiss mixed under the music.
    parts.push(
      `anoisesrc=color=pink:amplitude=${cfg.noiseLevel}:duration=0:seed=42,silenceremove=start_periods=0,volume=0.6`
    );
    parts.push(`amix=inputs=2:duration=first:dropout_transition=0`);
  }

  parts.push(`loudnorm=I=${cfg.targetLUFS}:TP=${cfg.truePeak}:LRA=11`);

  return parts.join(',');
}

/** FFmpeg command-line arguments (after `-i input`) for the conversion. */
export function buildLofiFfmpegArgs(
  inputName: string,
  outputName: string,
  cfg: LoFiAudioConfig = LOFI_AUDIO_CONFIG
): string[] {
  return [
    '-i',
    inputName,
    '-map',
    '0:a:0',
    '-af',
    buildLofiFilterGraph(cfg),
    '-c:a',
    'libmp3lame',
    '-b:a',
    cfg.outputBitrate,
    '-ar',
    String(cfg.sampleRate),
    '-y',
    outputName,
  ];
}