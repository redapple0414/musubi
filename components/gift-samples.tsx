'use client';
/* oxlint-disable jsx-a11y/prefer-tag-over-role -- Canvas and existing artwork-atlas backgrounds need image semantics and localized accessible names. */
import { useEffect, useRef } from 'react';
import { Music2 } from 'lucide-react';
import { renderTartan } from '@/lib/tartan';
import { type Locale } from '@/lib/i18n';
import { flowMessages } from '@/lib/flow-i18n';
import type { Country, Input } from '@/lib/gifts';

const sampleTartan: Input = {
  country: 'scotland',
  scottishConnection: { weave: 'personal-v2' },
  name: 'Alex',
  likes: 'ocean',
  giver: 'Maya',
  giverLikes: 'sunflowers',
  wish: '',
  pronunciation: '',
  colorA: '#165b78',
  colorB: '#c59a37',
};
export function GiftSampleArtwork({
  country,
  locale,
}: {
  country: Country;
  locale: Locale;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (country === 'scotland' && canvas.current)
      renderTartan(canvas.current, sampleTartan);
  }, [country]);
  const label = flowMessages[locale].examples[country];
  if (country === 'scotland')
    return (
      <canvas
        ref={canvas}
        className="sample-art sample-tartan"
        role="img"
        aria-label={label}
      />
    );
  if (country === 'trinidad')
    return (
      <div className="sample-art sample-record" role="img" aria-label={label}>
        <Music2 size={36} aria-hidden="true" />
        <span>Sunshine</span>
        <strong>Alex</strong>
        <small>Calypso · 0:30</small>
      </div>
    );
  return (
    <div
      className={'sample-art sample-' + country}
      role="img"
      aria-label={label}
    />
  );
}
