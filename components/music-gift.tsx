'use client';
import { useMemo, useRef, useState, useEffect } from 'react';
import { Play, Download, Music2 } from 'lucide-react';
import {
  musicWav,
  nameNotes,
  noteLabel,
  rhythmTimeline,
  type MusicRecipe,
} from '@/lib/music-gift';
import { musicMessages } from '@/lib/music-i18n';
import { rhythmMessages } from '@/lib/rhythm-i18n';
import type { Locale } from '@/lib/i18n';
import { useObjectURL, saveBlob } from './keepsake-ui';
function Track({
  blob,
  title,
  locale,
  register,
  onEnd,
  onPlay,
  onTime,
}: {
  blob: Blob;
  title: string;
  locale: Locale;
  register: (el: HTMLAudioElement | null) => void;
  onEnd: () => void;
  onPlay: () => void;
  onTime: (time: number) => void;
}) {
  const url = useObjectURL(blob);
  const caption = useMemo(
    () =>
      new Blob(
        [
          'WEBVTT\n\n00:00.000 --> 00:40.000\n♪ ' +
            title.replaceAll('-->', '→') +
            ' ♪\n',
        ],
        { type: 'text/vtt' },
      ),
    [title],
  );
  const captionURL = useObjectURL(caption);
  return (
    <audio
      ref={register}
      controls
      preload="metadata"
      src={url}
      aria-label={title}
      onEnded={onEnd}
      onPlay={onPlay}
      onTimeUpdate={(e) => onTime(e.currentTarget.currentTime)}
      onSeeked={(e) => onTime(e.currentTarget.currentTime)}
    >
      <track kind="captions" src={captionURL} srcLang={locale} label={title} />
    </audio>
  );
}
export default function MusicGift({
  recipe,
  locale,
}: {
  recipe: MusicRecipe;
  locale: Locale;
}) {
  const t = musicMessages[locale],
    rt = rhythmMessages[locale],
    [position, setPosition] = useState(0),
    [error, setError] = useState(false),
    players = useRef<(HTMLAudioElement | null)[]>([]),
    tap = useRef<HTMLAudioElement | null>(null),
    tapURL = useRef(''),
    queue = useRef(false);
  const tracks = useMemo(
    () =>
      Array.from({ length: recipe.kind === 'soca' ? 3 : 1 }, (_, i) =>
        musicWav(recipe, i),
      ),
    [recipe],
  );
  const notes = nameNotes(recipe.name),
    titles = [t.first, t.second, t.third];
  const timeline = useMemo(
    () => (recipe.kind === 'rhythm' ? rhythmTimeline(recipe) : []),
    [recipe],
  );
  const active = timeline.findLast((event) => event.at <= position);
  useEffect(
    () => () => {
      tap.current?.pause();
      if (tapURL.current) URL.revokeObjectURL(tapURL.current);
    },
    [],
  );
  function play(i: number) {
    setError(false);
    players.current.forEach((a, n) => {
      if (n !== i) a?.pause();
    });
    void players.current[i]?.play().catch(() => setError(true));
  }
  function playNote(char: string) {
    queue.current = false;
    players.current.forEach((a) => a?.pause());
    tap.current?.pause();
    if (tapURL.current) URL.revokeObjectURL(tapURL.current);
    tapURL.current = URL.createObjectURL(
      musicWav({ ...recipe, kind: 'steelpan', name: char }, 0, true),
    );
    tap.current = new Audio(tapURL.current);
    void tap.current.play().catch(() => setError(true));
  }
  return (
    <section className="music-gift">
      <div className="music-gift-head">
        <Music2 size={24} />
        <span>
          {recipe.kind === 'rhythm'
            ? rt.title
            : recipe.kind === 'soca'
              ? t.soca
              : t.steelpan}
        </span>
      </div>
      {recipe.kind === 'rhythm' && (
        <div className="rhythm-identity">
          <span className="eyebrow">{rt.nickname}</span>
          <h2>{recipe.nickname || recipe.name}</h2>
          <p>{rt.nicknameNote}</p>
          <div className="rhythm-journey">
            {(['name', 'rhythm', 'giver'] as const).map((part) => (
              <span
                key={part}
                className={active?.part === part ? 'is-active' : ''}
              >
                {part === 'name'
                  ? rt.name
                  : part === 'rhythm'
                    ? rt.rhythm
                    : rt.closing}
              </span>
            ))}
          </div>
        </div>
      )}
      {recipe.kind !== 'soca' && (
        <div className="name-score" aria-label={t.panStory}>
          {notes.map((n, i) => (
            <button
              key={i}
              className={
                recipe.kind === 'rhythm' && active?.index === i
                  ? 'is-active'
                  : ''
              }
              onClick={() => playNote(n.char)}
              aria-label={`${n.char} · ${noteLabel(n.midi)}`}
            >
              <strong>{n.char}</strong>
              <small>{noteLabel(n.midi)}</small>
            </button>
          ))}
        </div>
      )}
      {recipe.kind === 'soca' && (
        <button
          className="primary full"
          onClick={() => {
            queue.current = true;
            if (players.current[0]) players.current[0].currentTime = 0;
            play(0);
          }}
        >
          <Play size={18} />
          {t.playAll}
        </button>
      )}
      {tracks.map((blob, i) => (
        <article className="music-track" key={i}>
          <div>
            <span className="track-number">0{i + 1}</span>
            <h3>
              {recipe.kind === 'rhythm'
                ? recipe.nickname || recipe.name
                : recipe.kind === 'soca'
                  ? titles[i]
                  : recipe.name}
            </h3>
            <small>{recipe.tempo + (i === 1 ? 8 : i === 2 ? -5 : 0)} BPM</small>
          </div>
          <Track
            blob={blob}
            locale={locale}
            title={
              recipe.kind === 'rhythm'
                ? recipe.nickname || recipe.name
                : recipe.kind === 'soca'
                  ? titles[i]
                  : recipe.name
            }
            onTime={setPosition}
            register={(el) => {
              players.current[i] = el;
            }}
            onPlay={() => {
              tap.current?.pause();
              players.current.forEach((a, n) => {
                if (n !== i) a?.pause();
              });
            }}
            onEnd={() => {
              if (queue.current && i < tracks.length - 1) play(i + 1);
              else queue.current = false;
            }}
          />
          <button
            className="ghost"
            onClick={() => saveBlob(blob, `musubi-${recipe.kind}-${i + 1}.wav`)}
          >
            <Download size={16} />
            {recipe.kind === 'rhythm' ? rt.save : t.download}
          </button>
        </article>
      ))}
      {recipe.kind !== 'soca' && (
        <button
          className="ghost full"
          onClick={() =>
            saveBlob(musicWav(recipe, 0, true), 'musubi-notification.wav')
          }
        >
          {t.notification}
        </button>
      )}
      {error && <p role="alert">{t.playError}</p>}
      <p className="profile-note">{t.ringtone}</p>
      <p className="profile-note">{t.note}</p>
      <details className="culture-details">
        <summary>{t.about}</summary>
        <p>{t.source}</p>
        <a
          href="https://www.nalis.gov.tt/resources/tt-content-guide/steelband/"
          target="_blank"
          rel="noreferrer"
        >
          NALIS · Steelband
        </a>{' '}
        ·{' '}
        <a
          href="https://www.nalis.gov.tt/resources/tt-content-guide/calypso/"
          target="_blank"
          rel="noreferrer"
        >
          NALIS · Soca
        </a>
      </details>
    </section>
  );
}
