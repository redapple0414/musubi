'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { nameMotif } from '@/lib/carnival-song';
import { musicWav } from '@/lib/music-gift';
import { motifMessages } from '@/lib/motif-i18n';
import type { Locale } from '@/lib/i18n';
export function NameMotif({
  name,
  locale,
  onPreview,
}: {
  name: string;
  locale: Locale;
  onPreview: () => void;
}) {
  const t = motifMessages[locale],
    notes = useMemo(() => nameMotif(name), [name]);
  const audio = useRef<HTMLAudioElement | null>(null),
    url = useRef('');
  const [active, setActive] = useState<number | null>(null),
    [error, setError] = useState(false);
  useEffect(
    () => () => {
      if (audio.current) {
        audio.current.onended = null;
        audio.current.pause();
      }
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );
  async function preview(index: number) {
    onPreview();
    setError(false);
    setActive(index);
    if (audio.current) {
      audio.current.onended = null;
      audio.current.pause();
    }
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = URL.createObjectURL(
      musicWav(
        {
          version: 1,
          kind: 'steelpan',
          name: notes[index].char,
          giver: '',
          seed: 0,
          tempo: 108,
          dance: 'sway',
          time: 'morning',
        },
        0,
        true,
      ),
    );
    const player = new Audio(url.current);
    audio.current = player;
    player.onended = () => setActive(null);
    try {
      await player.play();
    } catch {
      if (audio.current === player) {
        setActive(null);
        setError(true);
      }
    }
  }
  if (!notes.length) return null;
  return (
    <section className="name-motif" aria-label={t.title}>
      <h3>{t.title}</h3>
      <div className="motif-notes">
        {notes.map((n, i) => (
          <button
            type="button"
            key={i}
            className={active === i ? 'active' : ''}
            onClick={() => void preview(i)}
            aria-label={`${n.char} → ${n.label} · ${t.note}`}
          >
            <strong>{n.char}</strong>
            <span aria-hidden="true">↓</span>
            <span className="motif-pitch">{n.label}</span>
          </button>
        ))}
      </div>
      <p>{t.detail}</p>
      {error && <p role="alert">{t.error}</p>}
    </section>
  );
}
