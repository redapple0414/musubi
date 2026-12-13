import { hash, type Input, type Design } from './gifts';
import { musicMessages } from './music-i18n';
import { rhythmMessages } from './rhythm-i18n';
export type MusicRecipe = {
  version: 1;
  kind: 'steelpan' | 'soca' | 'rhythm';
  nickname?: string;
  name: string;
  giver: string;
  seed: number;
  tempo: number;
  dance: 'sway' | 'jump';
  time: 'morning' | 'night';
};
export function validateMusic(raw: unknown): MusicRecipe {
  const r = raw as MusicRecipe;
  if (
    !r ||
    r.version !== 1 ||
    !['steelpan', 'soca', 'rhythm'].includes(r.kind) ||
    (r.nickname !== undefined &&
      (typeof r.nickname !== 'string' || r.nickname.length > 100)) ||
    typeof r.name !== 'string' ||
    !/[\p{L}\p{N}]/u.test(r.name) ||
    r.name.length > 60 ||
    typeof r.giver !== 'string' ||
    r.giver.length > 60 ||
    !Number.isInteger(r.seed) ||
    r.seed < 0 ||
    r.seed > 4294967295 ||
    !Number.isInteger(r.tempo) ||
    r.tempo < 90 ||
    r.tempo > 160 ||
    !['sway', 'jump'].includes(r.dance) ||
    !['morning', 'night'].includes(r.time)
  )
    throw new Error('Invalid music recipe');
  return {
    version: 1,
    kind: r.kind,
    ...(r.kind === 'rhythm' && r.nickname ? { nickname: r.nickname } : {}),
    name: r.name,
    giver: r.giver,
    seed: r.seed,
    tempo: r.tempo,
    dance: r.dance,
    time: r.time,
  };
}
export function nameNotes(name: string) {
  const scale = [60, 62, 64, 67, 69, 72, 74, 76];
  return [
    ...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
      name.normalize('NFKC'),
    ),
  ]
    .map((s) => s.segment)
    .filter((c) => /[\p{L}\p{N}]/u.test(c))
    .map((char) => ({
      char,
      midi: scale[hash(char.toLocaleUpperCase('en')) % scale.length],
    }));
}
export function musicDesign(input: Input): Design {
  const t = musicMessages[input.language || 'en'];
  const rt = rhythmMessages[input.language || 'en'];
  const nickname = rhythmNickname(input.name, input.likes);
  const seed = hash(
    [
      input.name,
      input.giver,
      input.birthday || '',
      input.likes,
      input.giverLikes,
      input.timeOfDay || '',
      input.dance || '',
    ].join('|'),
  );
  const music: MusicRecipe = {
    version: 1,
    kind:
      input.musicKind === 'rhythm'
        ? 'rhythm'
        : input.musicKind === 'soca'
          ? 'soca'
          : 'steelpan',
    ...(input.musicKind === 'rhythm' ? { nickname } : {}),
    name: input.name,
    giver: input.giver,
    seed,
    tempo:
      (input.dance === 'jump' ? 138 : 108) +
      (seed % 9) +
      (input.timeOfDay === 'night' ? 4 : 0),
    dance: input.dance === 'jump' ? 'jump' : 'sway',
    time: input.timeOfDay === 'night' ? 'night' : 'morning',
  };
  if (!nameNotes(input.name).length)
    throw new Error('Please include a letter or number in the name.');
  return {
    title: music.kind === 'rhythm' ? nickname : input.name,
    subtitle:
      music.kind === 'rhythm'
        ? rt.title
        : music.kind === 'soca'
          ? t.soca
          : t.steelpan,
    recipientStory:
      music.kind === 'rhythm'
        ? rt.story
        : music.kind === 'soca'
          ? t.socaStory
          : t.panStory,
    giverStory:
      (music.kind === 'rhythm' ? rt.giver : t.giverStory) + ' ' + input.giver,
    artPrompt: '',
    kanji: '',
    reading: '',
    meaning: '',
    nickname: music.kind === 'rhythm' ? nickname : input.name,
    lyrics: '',
    colors: ['#ed9755', '#50a79f', '#f7d98d'],
    music,
  };
}
export function rhythmNickname(name: string, likes: string) {
  const themes: [RegExp, string][] = [
    [/ocean|sea\b|beach|海|playa|praia|समुद्र/iu, 'Ocean Spark'],
    [/sun|summer|太陽|夏|verano|verão|सूरज/iu, 'Sunshine'],
    [/star|space|moon|星|月|estrella|lua|चाँद/iu, 'Starlight'],
    [/coffee|café|コーヒー|कॉफी/iu, 'Coffee Groove'],
    [/flower|garden|花|flor|फूल/iu, 'Bloom Beat'],
    [/mountain|hiking|山|montaña|trilha|पहाड़/iu, 'Summit Spark'],
    [/dance|music|踊|音楽|baile|dança|नृत्य|संगीत/iu, 'Rhythm Glow'],
  ];
  const theme =
    themes.find(([re]) => re.test(likes))?.[1] ||
    (likes.trim()
      ? likes
          .trim()
          .split(/[,、;\n]/u)[0]
          .slice(0, 22) + ' Groove'
      : 'Bright Beat');
  return `${theme} ${name}`.slice(0, 100);
}
// A single score drives synthesis and the letter highlights in the player.
export function rhythmTimeline(recipe: MusicRecipe) {
  const r = validateMusic(recipe),
    beat = 60 / r.tempo;
  const notes = nameNotes(r.name),
    giver = nameNotes(r.giver);
  const events: {
    at: number;
    midi: number;
    index: number;
    part: 'name' | 'rhythm' | 'giver';
  }[] = [];
  notes.forEach((n, index) =>
    events.push({
      at: (index * 4 * beat) / notes.length,
      midi: n.midi,
      index,
      part: 'name',
    }),
  );
  for (let b = 4; b < 32; b++) {
    const index = (b - 4) % notes.length;
    events.push({
      at: (b + 0.5) * beat,
      midi: notes[index].midi,
      index,
      part: 'rhythm',
    });
    if (r.dance === 'jump' && b % 2 === 1)
      events.push({
        at: (b + 0.875) * beat,
        midi: notes[index].midi,
        index,
        part: 'rhythm',
      });
  }
  [0, Math.max(0, giver.length - 1)].forEach((i, n) =>
    events.push({
      at: (32 + n * 2) * beat,
      midi: giver[i]?.midi ?? 60,
      index: -1,
      part: 'giver',
    }),
  );
  return events;
}
export const noteLabel = (midi: number) =>
  ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][midi % 12] +
  (Math.floor(midi / 12) - 1);
// Original additive synthesis: a struck, tuned metallic voice, never a recording of a performer.
export function musicPCM(
  recipe: MusicRecipe,
  track = 0,
  notification = false,
  sampleRate = 22050,
) {
  const r = validateMusic(recipe),
    notes = nameNotes(r.name),
    bpm = r.tempo + (track === 1 ? 8 : track === 2 ? -5 : 0),
    beat = 60 / bpm;
  const soca = r.kind === 'soca' && !notification;
  const count = notification ? Math.min(4, notes.length) : notes.length;
  const noteStep = notification
    ? 0.24
    : Math.min(beat * 0.75, 20 / Math.max(1, count));
  const duration =
    r.kind === 'rhythm'
      ? 36 * (60 / r.tempo) + 1.1
      : soca
        ? 16 * beat + 1.1
        : count * noteStep + 1.15;
  const pcm = new Float32Array(Math.ceil(duration * sampleRate));
  const tone = (at: number, midi: number, gain: number, decay = 0.42) => {
    const start = Math.floor(at * sampleRate),
      end = Math.min(pcm.length, start + Math.ceil(decay * 4 * sampleRate)),
      f = 440 * Math.pow(2, (midi - 69) / 12);
    for (let i = start; i < end; i++) {
      const t = (i - start) / sampleRate;
      const attack = 1 - Math.exp(-t * 1000);
      pcm[i] +=
        gain *
        attack *
        (Math.sin(2 * Math.PI * f * t) * Math.exp(-t / decay) +
          0.45 *
            Math.sin(2 * Math.PI * f * 2 * t) *
            Math.exp(-t / (decay * 0.55)) +
          0.18 *
            Math.sin(2 * Math.PI * f * 3.98 * t) *
            Math.exp(-t / (decay * 0.2)));
    }
  };
  if (r.kind === 'rhythm') {
    const pulse = 60 / r.tempo;
    for (const e of rhythmTimeline(r))
      tone(
        e.at,
        e.midi,
        e.part === 'giver' ? 0.25 : 0.21,
        e.part === 'name' ? 0.32 : 0.24,
      );
    let state = r.seed >>> 0;
    const percussion = (at: number, kick: boolean, gain: number) => {
      const start = Math.floor(at * sampleRate),
        length = Math.floor(sampleRate * (kick ? 0.18 : 0.06));
      for (let i = 0; i < length && start + i < pcm.length; i++) {
        const t = i / sampleRate;
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        pcm[start + i] +=
          gain *
          (kick
            ? Math.sin(2 * Math.PI * (48 * t + 2 * (1 - Math.exp(-t * 35)))) *
              Math.exp(-t * 25)
            : (state / 2147483648 - 1) * Math.exp(-t * 90));
      }
    };
    for (let b = 4; b < 32; b++) {
      percussion(b * pulse, true, 0.24);
      for (const offset of [0.25, 0.5, 0.75])
        percussion((b + offset) * pulse, false, offset === 0.5 ? 0.065 : 0.025);
      if (b % 2) percussion(b * pulse, false, 0.14);
      if (b % 4 === 3) percussion((b + 0.75) * pulse, true, 0.12);
      if (b % 2 === 0)
        tone(
          (b + 0.25) * pulse,
          [36, 43, 45, 43][Math.floor((b - 4) / 8)],
          0.16,
          pulse * 0.4,
        );
    }
  } else if (soca) {
    let state = (r.seed + track * 7919) >>> 0;
    const noise = (at: number, gain: number) => {
      const start = Math.floor(at * sampleRate);
      for (let i = 0; i < sampleRate * 0.045 && start + i < pcm.length; i++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        pcm[start + i] +=
          ((state / 4294967296) * 2 - 1) *
          gain *
          Math.exp(-i / (sampleRate * 0.009));
      }
    };
    for (let b = 0; b < 16; b++) {
      tone(b * beat, 36 + (track === 2 ? 5 : 0), 0.18, 0.08);
      if (b % 2 === 1) {
        noise(b * beat, 0.15);
        noise((b + 0.75) * beat, 0.07);
      }
      for (const x of [0, 0.5, 0.75]) noise((b + x) * beat, 0.035);
      const n = notes[(b + track) % notes.length].midi;
      tone((b + 0.5) * beat, n, 0.16, 0.25);
      if (r.dance === 'jump' || b % 2 === 0)
        tone((b + 0.875) * beat, n + (track === 1 ? 12 : 0), 0.09, 0.17);
      if (b % 4 === 0) tone(b * beat, 48 + (r.seed % 3) * 2, 0.13, beat * 1.1);
    }
  } else {
    for (let i = 0; i < count; i++)
      tone(i * noteStep, notes[i].midi, 0.25, 0.36);
    if (!notification)
      tone(count * noteStep, 48 + (hash(r.giver) % 3) * 2, 0.13, 0.32);
  }
  // Normalize the completed signal and fade the final edge to prevent clipping/clicks.
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.8 / Math.max(1, peak) : 1;
  for (let i = 0; i < pcm.length; i++)
    pcm[i] *= gain * Math.min(1, (pcm.length - 1 - i) / (sampleRate * 0.04));
  if (r.kind === 'rhythm' && notification) {
    const excerpt = pcm.slice(
      0,
      Math.floor(Math.min(duration, 4 * (60 / r.tempo)) * sampleRate),
    );
    for (
      let i = Math.max(0, excerpt.length - Math.ceil(sampleRate * 0.04));
      i < excerpt.length;
      i++
    )
      excerpt[i] *= Math.min(1, (excerpt.length - 1 - i) / (sampleRate * 0.04));
    return { pcm: excerpt, sampleRate, duration: excerpt.length / sampleRate };
  }
  return { pcm, sampleRate, duration };
}
export function musicWav(recipe: MusicRecipe, track = 0, notification = false) {
  const { pcm, sampleRate } = musicPCM(recipe, track, notification),
    bytes = new ArrayBuffer(44 + pcm.length * 2),
    view = new DataView(bytes);
  const word = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++)
      view.setUint8(offset + i, s.charCodeAt(i));
  };
  word(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  word(8, 'WAVE');
  word(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++)
    view.setInt16(
      44 + i * 2,
      Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767),
      true,
    );
  return new Blob([bytes], { type: 'audio/wav' });
}
