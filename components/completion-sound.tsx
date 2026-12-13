'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Country } from '../lib/gifts';

type Tone = 'pluck' | 'sitar' | 'reed' | 'pan' | 'kick' | 'tick';
type Note = {
  at: number;
  frequency: number;
  duration: number;
  gain: number;
  tone: Tone;
};
const CUE_LENGTH = 3.2;
const SAMPLE_RATE = 22050;
const validCountry = (country: Country) =>
  ['japan', 'scotland', 'india', 'mexico', 'trinidad'].includes(country)
    ? country
    : 'japan';

// These are original musical UI cues inspired by instrument timbres. They are
// not recordings, traditional tunes, or a claim that Kaavad has a sitar soundtrack.
function notesFor(country: Country): Note[] {
  const notes: Note[] = [];
  const note = (
    at: number,
    frequency: number,
    duration: number,
    gain: number,
    tone: Tone,
  ) => notes.push({ at, frequency, duration, gain, tone });
  switch (country) {
    case 'scotland':
      // A quiet A drone, chanter-like sustained reed tone and short ornaments.
      note(0, 110, 2.6, 0.028, 'reed');
      note(0, 220, 2.6, 0.02, 'reed');
      [
        [0.08, 440, 0.34],
        [0.43, 659.25, 0.035],
        [0.47, 493.88, 0.29],
        [0.77, 587.33, 0.36],
        [1.14, 880, 0.035],
        [1.18, 659.25, 0.32],
        [1.51, 587.33, 0.29],
        [1.81, 440, 0.71],
      ].forEach(([at, frequency, duration]) =>
        note(at, frequency, duration, 0.075, 'reed'),
      );
      break;
    case 'india':
      // A resonant plucked-string phrase, without a sacred or borrowed melody.
      note(0, 130.81, 2.8, 0.035, 'sitar');
      [261.63, 293.66, 392, 523.25, 493.88, 523.25].forEach(
        (frequency, index) =>
          note(index * 0.25, frequency, 1.55, 0.105, 'sitar'),
      );
      break;
    case 'mexico': {
      // Bright strummed strings, with a lower bass voice beneath the chord.
      const chord = (at: number, frequencies: number[], gain: number) =>
        frequencies.forEach((frequency, index) =>
          note(at + index * 0.026, frequency, 1.1, gain, 'pluck'),
        );
      note(0, 130.81, 0.75, 0.1, 'pluck');
      chord(0.08, [261.63, 329.63, 392, 523.25], 0.045);
      chord(0.42, [261.63, 329.63, 392], 0.032);
      note(0.78, 196, 0.7, 0.075, 'pluck');
      chord(0.86, [293.66, 392, 493.88, 587.33], 0.04);
      chord(1.2, [293.66, 392, 493.88], 0.03);
      note(1.58, 130.81, 1.1, 0.09, 'pluck');
      chord(1.66, [261.63, 329.63, 392, 523.25], 0.05);
      break;
    }
    case 'trinidad':
      // Metallic pan-inspired overtones over a light, syncopated party pulse.
      [
        [0, 523.25],
        [0.33, 659.25],
        [0.55, 783.99],
        [0.88, 880],
        [1.1, 783.99],
        [1.43, 659.25],
        [1.76, 1046.5],
      ].forEach(([at, frequency]) => note(at, frequency, 0.95, 0.13, 'pan'));
      [0, 0.44, 0.88, 1.32, 1.76].forEach((at) =>
        note(at, 65, 0.17, 0.04, 'kick'),
      );
      [0.22, 0.66, 1.1, 1.54].forEach((at) =>
        note(at, 1800, 0.055, 0.025, 'tick'),
      );
      break;
    default:
      // A koto-inspired plucked-string motif using tones from the yo scale.
      [587.33, 659.25, 880, 1174.66].forEach((frequency, index) =>
        note(index * 0.23, frequency, index === 3 ? 1.8 : 1.25, 0.13, 'pluck'),
      );
  }
  return notes;
}

// Pure rendering can be checked without a browser or paid API. At 22.05 kHz,
// each cached mono cue needs about 280 kB; only five cues are possible.
export function renderCompletionCue(
  country: Country,
  sampleRate = SAMPLE_RATE,
): Float32Array {
  const samples = new Float32Array(Math.ceil(CUE_LENGTH * sampleRate));
  for (const note of notesFor(validCountry(country))) {
    const first = Math.round(note.at * sampleRate);
    const length = Math.min(
      Math.ceil(note.duration * sampleRate),
      samples.length - first,
    );
    const partials: { ratio: number; weight: number; decay: number }[] = [];
    if (note.tone === 'reed') {
      for (let h = 1; h <= 7; h++)
        partials.push({ ratio: h, weight: 1 / Math.pow(h, 1.4), decay: 0 });
    } else if (note.tone === 'pan') {
      [1, 2, 3.02, 4.24, 5.4].forEach((ratio, index) =>
        partials.push({
          ratio,
          weight: 1 / (1 + index * 1.6),
          decay: 2.5 + index * 1.6,
        }),
      );
    } else if (note.tone === 'tick') {
      partials.push(
        { ratio: 1, weight: 1, decay: 65 },
        { ratio: 2.3, weight: 0.3, decay: 65 },
      );
    } else if (note.tone !== 'kick') {
      for (let h = 1; h <= 6; h++)
        partials.push({
          ratio: h * (1 + 0.0006 * h * h),
          weight: 1 / Math.pow(h, note.tone === 'sitar' ? 1.3 : 1.65),
          decay: note.tone === 'sitar' ? 2.2 + h * 0.35 : 4 + h * 0.28,
        });
    }
    // Rotation recurrence avoids millions of trigonometric/exponential calls
    // during playback preparation on a phone; each cue is then cached.
    const voices = partials.map(({ ratio, weight, decay }) => {
      const step = (2 * Math.PI * note.frequency * ratio) / sampleRate;
      return {
        sine: 0,
        cosine: 1,
        sinStep: Math.sin(step),
        cosStep: Math.cos(step),
        weight,
        damping: Math.exp(-decay / sampleRate),
      };
    });
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      // Small fades prevent a click at both ends of every voice.
      const fade =
        Math.min(1, t / 0.006) * Math.min(1, (note.duration - t) / 0.025);
      let wave = 0;
      let envelope = fade;
      if (note.tone === 'kick') {
        wave = Math.sin(
          2 *
            Math.PI *
            (note.frequency * t + (12 * (1 - Math.exp(-t * 30))) / 30),
        );
        envelope *= Math.exp(-t * 24);
      } else {
        for (const voice of voices) {
          wave += voice.sine * voice.weight;
          const sine =
            voice.sine * voice.cosStep + voice.cosine * voice.sinStep;
          voice.cosine =
            voice.cosine * voice.cosStep - voice.sine * voice.sinStep;
          voice.sine = sine;
          voice.weight *= voice.damping;
        }
      }
      samples[first + i] += wave * envelope * note.gain;
    }
  }
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  // Keep every country's loudness controlled; avoid clipping when voices overlap.
  const gain = peak > 0.3 ? 0.3 / peak : 1;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}

export function useCompletionSound() {
  const [enabled, setEnabled] = useState(true);
  const enabledRef = useRef(true);
  const audio = useRef<AudioContext | null>(null);
  const sources = useRef<AudioBufferSourceNode[]>([]);
  const buffers = useRef(new Map<Country, AudioBuffer>());
  const selection = useRef<Country>('japan');
  const generation = useRef(0);
  const stop = useCallback(() => {
    generation.current++;
    for (const source of sources.current) {
      try {
        source.stop();
      } catch {}
      source.disconnect();
    }
    sources.current = [];
  }, []);
  useEffect(() => {
    try {
      enabledRef.current =
        localStorage.getItem('musubi-completion-sound') !== 'off';
      setEnabled(enabledRef.current);
    } catch {}
    return () => {
      stop();
      void audio.current?.close().catch(() => {});
      audio.current = null;
      buffers.current.clear();
    };
  }, [stop]);

  const prepare = useCallback((country?: Country) => {
    if (country) selection.current = validCountry(country);
    if (!enabledRef.current) return;
    try {
      const Context =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Context) return;
      if (!audio.current || audio.current.state === 'closed') {
        audio.current = new Context();
        buffers.current.clear();
      }
      const context = audio.current;
      // Call before the first await in the create/retry button gesture.
      void context.resume().catch(() => {});
      const silent = context.createOscillator();
      const gain = context.createGain();
      gain.gain.value = 0;
      silent.connect(gain).connect(context.destination);
      silent.onended = () => {
        silent.disconnect();
        gain.disconnect();
      };
      silent.start();
      silent.stop(context.currentTime + 0.01);
    } catch {}
  }, []);

  const play = useCallback(
    async (country?: Country) => {
      if (!enabledRef.current) return;
      const cue = country ? validCountry(country) : selection.current;
      prepare(cue);
      const context = audio.current;
      if (!context) return;
      stop();
      const token = generation.current;
      try {
        await context.resume();
        if (
          !enabledRef.current ||
          token !== generation.current ||
          context.state !== 'running'
        )
          return;
        let buffer = buffers.current.get(cue);
        if (!buffer) {
          const samples = renderCompletionCue(cue);
          buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
          buffer.getChannelData(0).set(samples);
          buffers.current.set(cue, buffer);
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        sources.current.push(source);
        source.onended = () => {
          sources.current = sources.current.filter((item) => item !== source);
          source.disconnect();
        };
        source.start(context.currentTime + 0.025);
      } catch {}
    },
    [prepare, stop],
  );

  const toggle = useCallback(() => {
    const next = !enabledRef.current;
    enabledRef.current = next;
    setEnabled(next);
    try {
      localStorage.setItem('musubi-completion-sound', next ? 'on' : 'off');
    } catch {}
    if (!next) stop();
    else prepare();
  }, [prepare, stop]);
  return { enabled, prepare, play, toggle, stop };
}
