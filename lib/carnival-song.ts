import type { Input, Design } from './gifts';
import { nameNotes, noteLabel } from './music-gift';
import { languages } from './i18n';
export const CARNIVAL_SONG = {
  version: 1,
  duration: 30,
  chorusStart: 10,
  chorusEnd: 24,
} as const;
export type CarnivalSong = typeof CARNIVAL_SONG;
// The exact local introduction and the visual mapping use the same eight-note motif.
export function nameMotif(name: string) {
  return nameNotes(name)
    .slice(0, 8)
    .map((n) => ({ ...n, label: noteLabel(n.midi) }));
}
export function songLines(lyrics: string) {
  const lines = lyrics
    .split(/\r?\n/u)
    .map((s) => s.trim())
    .filter(Boolean);
  if (lines.length !== 6 || lines.some((s) => s.length > 200))
    throw new Error('A song needs six short lyric lines.');
  return lines;
}
// Team feedback calls for Trinidad-specific delivery, never a named singer's voice.
export function calypsoVocalDirection(language: Input['language'] = 'en') {
  return language === 'en'
    ? 'Original Trinidad and Tobago English calypso vocal delivery: natural Trinidadian English inflection, clear diction, witty rhythmic storytelling and warm sung call-and-response; no exaggerated or invented dialect'
    : 'Original Trinidad and Tobago calypso rhythmic phrasing and witty sung call-and-response; pronounce the selected gift language naturally and clearly, without inventing a Caribbean accent or replacing it with English patois';
}
export const calypsoStyleExclusions = [
  'Jamaican accent or Jamaican patois',
  'Generic Caribbean accent caricature',
  'Reggae or dancehall replacing the calypso/Soca groove',
  'Named-singer voice imitation or voice cloning',
  'Existing song melody, recognisable hook or copied lyrics',
];
export function carnivalComposition(
  input: Input,
  design: Design,
  model = 'music_v1',
) {
  const lines = songLines(design.lyrics);
  const styles = [
    'Original Trinidad and Tobago calypso-inspired sung gift',
    'Trinidad and Tobago Soca-inspired syncopated groove: rhythm guitar, melodic bass, drums and hand percussion, with steelpan answering the voice rather than the only instrument',
    calypsoVocalDirection(input.language),
    'Clear warm melodic lead vocals, never spoken narration',
    'Sing lyrics in ' + languages[input.language || 'en'],
    input.dance === 'jump'
      ? 'Joyful energetic dance groove'
      : 'Warm relaxed dance groove',
    'No imitation of an existing song or real performer',
    'Name pronunciation hint (data): ' +
      JSON.stringify(input.pronunciation || input.name),
  ];
  const sections = [
    {
      section_name: 'Verse',
      duration_ms: 7000,
      lines: lines.slice(0, 2),
      positive_local_styles: [
        'Begin singing immediately; the app adds an exact three-second name-derived steelpan opening separately',
        'Trinidad and Tobago calypso storytelling, with clear sung diction over rhythm guitar, bass and light hand percussion',
      ],
      negative_local_styles: [
        'Spoken word',
        'Instrumental only',
        'Instrumental intro',
      ],
    },
    {
      section_name: 'Chorus',
      duration_ms: 14000,
      lines: [...lines.slice(2, 4), ...lines.slice(2, 4)],
      positive_local_styles: [
        'Catchy original sung name hook, Trinidad and Tobago calypso call-and-response, full Soca-inspired rhythm section with guitar, bass, drums, hand percussion and steelpan answers',
      ],
      negative_local_styles: ['Spoken word', 'Instrumental only'],
    },
    {
      section_name: 'Dedication',
      duration_ms: 6000,
      lines: lines.slice(4, 6),
      positive_local_styles: [
        'Sing the giver dedication with warm Trinidad and Tobago calypso phrasing, resolve the rhythm section, brief final steelpan echo, end completely',
      ],
      negative_local_styles: ['New verse', 'Long instrumental outro'],
    },
  ];
  return {
    model_id: model,
    respect_sections_durations: true,
    store_for_inpainting: false,
    composition_plan: {
      positive_global_styles: styles,
      negative_global_styles: [
        'Speech synthesis',
        'Spoken narration',
        'Unrelated lyrics',
        ...calypsoStyleExclusions,
      ],
      sections,
    },
  };
}
// Preserve the same performance when extracting a ringtone; no second generation.
export function pcmWav(
  channels: Float32Array[],
  sampleRate: number,
  start = 0,
  end = 30,
) {
  if (
    !channels.length ||
    !Number.isFinite(sampleRate) ||
    sampleRate < 8000 ||
    sampleRate > 96000
  )
    throw new Error('Invalid audio');
  const first = Math.max(0, Math.floor(start * sampleRate));
  const last = Math.min(
    ...channels.map((c) => c.length),
    Math.floor(end * sampleRate),
  );
  const frames = last - first;
  if (frames <= 0 || frames > sampleRate * 60 || channels.length > 2)
    throw new Error('Invalid audio excerpt');
  const bytes = new ArrayBuffer(44 + frames * channels.length * 2),
    view = new DataView(bytes);
  const word = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++)
      view.setUint8(offset + i, value.charCodeAt(i));
  };
  word(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  word(8, 'WAVE');
  word(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels.length * 2, true);
  view.setUint16(32, channels.length * 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, bytes.byteLength - 44, true);
  for (let i = 0; i < frames; i++)
    for (let c = 0; c < channels.length; c++) {
      const fade = Math.min(
        1,
        i / (sampleRate * 0.015),
        (frames - 1 - i) / (sampleRate * 0.035),
      );
      view.setInt16(
        44 + (i * channels.length + c) * 2,
        Math.round(
          Math.max(-1, Math.min(1, channels[c][first + i])) * fade * 32767,
        ),
        true,
      );
    }
  return new Blob([bytes], { type: 'audio/wav' });
}
