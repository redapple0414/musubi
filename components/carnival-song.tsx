'use client';
/* oxlint-disable next/no-img-element -- The optional cover uses a private local blob or gift media endpoint. */
import { useMemo, useRef, useState } from 'react';
import { Play, Pause, Download, Music2 } from 'lucide-react';
import type { Design } from '@/lib/gifts';
import { messages, type Locale } from '@/lib/i18n';
import { songMessages } from '@/lib/song-i18n';
import { pcmWav, songLines } from '@/lib/carnival-song';
import { saveBlob, useObjectURL } from './keepsake-ui';
import { NameMotif } from './name-motif';
export default function CarnivalSong({
  design,
  name,
  locale,
  src,
  cover,
  onCompose,
  busy = false,
}: {
  design: Pick<Design, 'lyrics' | 'title' | 'nickname'>;
  name: string;
  locale: Locale;
  src?: string;
  cover?: string;
  onCompose?: () => void;
  busy?: boolean;
}) {
  const t = songMessages[locale],
    player = useRef<HTMLAudioElement>(null);
  const [time, setTime] = useState(0),
    [playing, setPlaying] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(false);
  const lines = useMemo(() => songLines(design.lyrics), [design.lyrics]);
  const part = time < 3 ? 0 : time < 10 ? 1 : time < 24 ? 2 : 3;
  const captions = useMemo(
    () =>
      new Blob(
        [
          'WEBVTT\n\n00:00.000 --> 00:03.000\n♪ Steelpan ♪\n\n00:03.000 --> 00:10.000\n' +
            lines.slice(0, 2).join('\n').replaceAll('-->', '→') +
            '\n\n00:10.000 --> 00:24.000\n' +
            lines.slice(2, 4).join('\n').replaceAll('-->', '→') +
            '\n\n00:24.000 --> 00:30.000\n' +
            lines.slice(4, 6).join('\n').replaceAll('-->', '→') +
            '\n',
        ],
        { type: 'text/vtt' },
      ),
    [lines],
  );
  const captionURL = useObjectURL(captions);
  async function play() {
    setError(false);
    try {
      if (player.current?.paused) await player.current.play();
      else player.current?.pause();
    } catch {
      setError(true);
    }
  }
  async function download(chorus: boolean) {
    if (!src) return;
    setSaving(true);
    setError(false);
    let context: AudioContext | undefined;
    try {
      const response = await fetch(src, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (!chorus)
        saveBlob(
          blob,
          blob.type === 'audio/wav'
            ? 'musubi-carnival-song.wav'
            : 'musubi-carnival-song.mp3',
        );
      else {
        context = new AudioContext();
        const decoded = await context.decodeAudioData(await blob.arrayBuffer());
        if (decoded.duration < 24) throw new Error('Incomplete song');
        const channels = Array.from(
          { length: Math.min(2, decoded.numberOfChannels) },
          (_, c) => decoded.getChannelData(c),
        );
        saveBlob(
          pcmWav(channels, decoded.sampleRate, 10, 24),
          'musubi-chorus-ringtone.wav',
        );
      }
    } catch {
      setError(true);
    } finally {
      await context?.close().catch(() => {});
      setSaving(false);
    }
  }
  return (
    <section className="carnival-song" aria-label={t.title}>
      <div className="carnival-cover">
        {cover ? (
          <img src={cover} alt="" />
        ) : (
          <Music2 size={42} aria-hidden="true" />
        )}
        <div>
          <span>{t.title} · 0:30</span>
          <h2>{design.nickname || design.title}</h2>
          <small>{t.nickname}</small>
        </div>
      </div>
      <div className="song-chapters">
        {[t.intro, t.verse, t.chorus, t.ending].map((label, i) => (
          <span className={part === i && src ? 'active' : ''} key={label}>
            {label}
          </span>
        ))}
      </div>
      {src ? (
        <>
          <button
            className="song-play primary full"
            onClick={() => void play()}
          >
            {playing ? <Pause size={22} /> : <Play size={22} />}
            {playing ? t.pause : t.play}
          </button>
          <audio
            ref={player}
            controls
            preload="metadata"
            src={src}
            aria-label={design.title}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => setError(true)}
          >
            <track
              kind="captions"
              src={captionURL}
              srcLang={locale}
              label={t.title}
            />
          </audio>
        </>
      ) : (
        <div className="song-draft">
          <p>{t.pending}</p>
          {onCompose && (
            <button
              className="primary full"
              disabled={busy}
              onClick={onCompose}
            >
              {busy ? t.saving : t.compose}
            </button>
          )}
        </div>
      )}
      <NameMotif
        key={name}
        name={name}
        locale={locale}
        onPreview={() => player.current?.pause()}
      />
      <div className="song-lyrics">
        {[0, 1, 2].map((i) => (
          <p key={i} className={part === i + 1 && src ? 'active' : ''}>
            {lines.slice(i * 2, i * 2 + 2).map((line, n) => (
              <span key={n}>{line}</span>
            ))}
          </p>
        ))}
      </div>
      {src && (
        <details className="flow-details song-save-options">
          <summary>{messages[locale].save}</summary>
          <div className="song-downloads">
            <button
              className="ghost"
              disabled={saving}
              onClick={() => void download(false)}
            >
              <Download size={17} />
              {t.song}
            </button>
            <button
              className="ghost"
              disabled={saving}
              onClick={() => void download(true)}
            >
              <Download size={17} />
              {t.ringtone}
            </button>
          </div>
          <p className="profile-note">{t.note}</p>
        </details>
      )}
      {saving && <output>{t.saving}</output>}
      {error && <p role="alert">{t.error}</p>}
    </section>
  );
}
