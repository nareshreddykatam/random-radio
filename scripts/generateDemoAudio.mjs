import fs from 'fs';
import path from 'path';

// Output directory
const outputDir = path.resolve('public', 'audio');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// Generate a valid 44.1kHz 16-bit stereo or mono WAV file with synthesized musical progression
function generateTrack(filename, durationSec, bpm, chordNotesList, style = 'lofi') {
  const sampleRate = 44100;
  const numChannels = 2;
  const bytesPerSample = 2;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const dataSize = totalSamples * numChannels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);

  // fmt subchunk
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // subchunk1 size
  buffer.writeUInt16LE(1, 20); // audio format (1 = PCM)
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28); // byte rate
  buffer.writeUInt16LE(numChannels * bytesPerSample, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample

  // data subchunk
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const secondsPerBeat = 60 / bpm;
  const beatsPerChord = 4;
  const chordDuration = secondsPerBeat * beatsPerChord;

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const currentChordIndex = Math.floor(t / chordDuration) % chordNotesList.length;
    const chordNotes = chordNotesList[currentChordIndex];
    const timeInChord = t % chordDuration;

    let sampleL = 0;
    let sampleR = 0;

    // Harmonic synthesis
    for (let c = 0; c < chordNotes.length; c++) {
      const freq = chordNotes[c];
      
      // Envelope: gentle attack, warm sustain, soft decay
      const attack = 0.15;
      const decay = 0.85;
      let env = 1.0;
      if (timeInChord < attack) {
        env = timeInChord / attack;
      } else if (timeInChord > chordDuration - decay) {
        env = Math.max(0, (chordDuration - timeInChord) / decay);
      }

      // Add gentle stereo spread and harmonic warmth
      if (style === 'synthwave') {
        // Sawtooth / square blended harmonics + subtle pulse
        const fundamental = Math.sin(2 * Math.PI * freq * t);
        const sub = 0.5 * Math.sin(2 * Math.PI * (freq / 2) * t);
        const h2 = 0.3 * Math.sin(2 * Math.PI * (freq * 2) * t + 0.5);
        const h3 = 0.15 * Math.sin(2 * Math.PI * (freq * 3) * t);
        const voice = (fundamental + sub + h2 + h3) * env;
        sampleL += voice * (c % 2 === 0 ? 0.6 : 0.4);
        sampleR += voice * (c % 2 === 0 ? 0.4 : 0.6);
      } else if (style === 'ambient') {
        // Soft sine with slow tremolo/chorus
        const tremolo = 1 + 0.2 * Math.sin(2 * Math.PI * 0.5 * t);
        const voice = Math.sin(2 * Math.PI * freq * t) * env * tremolo;
        sampleL += voice * (0.5 + 0.3 * Math.sin(0.4 * t));
        sampleR += voice * (0.5 - 0.3 * Math.sin(0.4 * t));
      } else if (style === 'lofi') {
        // Warm electric piano chords with soft detune
        const voice1 = Math.sin(2 * Math.PI * freq * t);
        const voice2 = Math.sin(2 * Math.PI * (freq * 1.002) * t) * 0.4;
        const voice3 = Math.sin(2 * Math.PI * (freq * 0.5) * t) * 0.3;
        const voice = (voice1 + voice2 + voice3) * env * 0.8;
        sampleL += voice * 0.55;
        sampleR += voice * 0.45;
      } else {
        // Melodic acoustic-style tone
        const voice = (Math.sin(2 * Math.PI * freq * t) + 0.2 * Math.sin(4 * Math.PI * freq * t)) * env;
        sampleL += voice * 0.5;
        sampleR += voice * 0.5;
      }
    }

    // Add vinyl noise / ambient texture for lofi
    if (style === 'lofi') {
      const vinylNoise = (Math.random() * 2 - 1) * 0.008;
      sampleL += vinylNoise;
      sampleR += vinylNoise;
    }

    // Master fade out at track end
    const masterFadeTime = 2.0;
    if (t > durationSec - masterFadeTime) {
      const fade = Math.max(0, (durationSec - t) / masterFadeTime);
      sampleL *= fade;
      sampleR *= fade;
    }
    // Master fade in at track start
    if (t < 0.8) {
      const fade = t / 0.8;
      sampleL *= fade;
      sampleR *= fade;
    }

    // Normalize and prevent clipping
    const maxVal = 32767 * 0.4; // leave headroom
    const intL = Math.max(-32768, Math.min(32767, Math.floor(sampleL * maxVal)));
    const intR = Math.max(-32768, Math.min(32767, Math.floor(sampleR * maxVal)));

    buffer.writeInt16LE(intL, offset);
    buffer.writeInt16LE(intR, offset + 2);
    offset += 4;
  }

  const filePath = path.join(outputDir, filename);
  fs.writeFileSync(filePath, buffer);
  console.log(`Generated ${filename} (${durationSec}s, ${(dataSize / 1024 / 1024).toFixed(2)} MB)`);
}

// Chords in Hz
// C maj7: C4(261.63), E4(329.63), G4(392.00), B4(493.88)
// A min7: A3(220.00), C4(261.63), E4(329.63), G4(392.00)
// D min7: D4(293.66), F4(349.23), A4(440.00), C5(523.25)
// G 7: G3(196.00), B3(246.94), D4(293.66), F4(349.23)
// F maj7: F3(174.61), A3(220.00), C4(261.63), E4(329.63)
// E min7: E3(164.81), G3(196.00), B3(246.94), D4(293.66)

const track1Chords = [
  [261.63, 329.63, 392.00, 493.88], // Cmaj7
  [220.00, 261.63, 329.63, 392.00], // Amin7
  [293.66, 349.23, 440.00, 523.25], // Dmin7
  [196.00, 246.94, 293.66, 349.23], // G7
];

const track2Chords = [
  [174.61, 220.00, 261.63, 329.63], // Fmaj7
  [196.00, 246.94, 293.66, 392.00], // G
  [164.81, 196.00, 246.94, 329.63], // Emin7
  [220.00, 261.63, 329.63, 440.00], // Amin7
];

const track3Chords = [
  [130.81, 196.00, 246.94, 329.63], // C3 bass chord
  [146.83, 220.00, 293.66, 369.99], // D3
  [110.00, 164.81, 220.00, 261.63], // A2
  [123.47, 185.00, 246.94, 311.13], // B2
];

const track4Chords = [
  [329.63, 392.00, 493.88, 587.33], // Em9
  [261.63, 329.63, 392.00, 523.25], // Cmaj7
  [293.66, 369.99, 440.00, 587.33], // Dadd9
  [196.00, 246.94, 293.66, 392.00], // G
];

console.log('Generating high-quality local demo audio files...');
generateTrack('midnight-lofi.wav', 24, 75, track1Chords, 'lofi');
generateTrack('neon-synthwave.wav', 24, 110, track2Chords, 'synthwave');
generateTrack('ambient-cosmos.wav', 28, 60, track3Chords, 'ambient');
generateTrack('sunset-chill.wav', 24, 80, track1Chords, 'lofi');
generateTrack('tokyo-rain.wav', 24, 70, track2Chords, 'lofi');
generateTrack('retro-pulse.wav', 22, 115, track4Chords, 'synthwave');
generateTrack('acoustic-breeze.wav', 24, 85, track4Chords, 'acoustic');
generateTrack('astral-drift.wav', 28, 55, track3Chords, 'ambient');
console.log('All local demo tracks generated successfully!');
