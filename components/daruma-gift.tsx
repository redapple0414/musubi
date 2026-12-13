'use client';
/* oxlint-disable next/no-img-element -- Editing uses a local Blob or authenticated artwork URL. */
import '@/app/daruma.css';
import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Check, Paintbrush } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import {
  DARUMA_DEFAULT_PUPIL_RADIUS,
  type DarumaProgress,
  type DarumaPupil,
} from '@/lib/daruma';
import { darumaCopy } from '@/lib/daruma-copy';
import { fillDarumaEye, fitDarumaPupil } from '@/lib/daruma-image';

export default function DarumaGift({
  src,
  locale,
  progress,
  onComplete,
  onBegin,
  disabled = false,
}: {
  src: string;
  locale: Locale;
  progress?: DarumaProgress;
  onComplete?: (image: Blob, pupil: DarumaPupil) => Promise<void>;
  onBegin?: () => void;
  disabled?: boolean;
}) {
  const t = darumaCopy[locale];
  const hintId = useId();
  const [editing, setEditing] = useState(false);
  const [pupil, setPupil] = useState<DarumaPupil | null>(null);
  const [radius, setRadius] = useState(DARUMA_DEFAULT_PUPIL_RADIUS);
  const [aspect, setAspect] = useState(1);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  function place(event: PointerEvent<HTMLButtonElement>) {
    if (busy) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPupil(
      fitDarumaPupil(
        {
          x: (event.clientX - rect.left) / rect.width,
          y: (event.clientY - rect.top) / rect.height,
          r: radius,
        },
        aspect,
      ),
    );
    setFailed(false);
  }

  function move(event: KeyboardEvent<HTMLButtonElement>) {
    const directions: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const direction = directions[event.key];
    if (!direction || busy) return;
    event.preventDefault();
    const current = pupil || { x: 0.35, y: 0.36, r: radius };
    const step = event.shiftKey ? 0.02 : 0.002;
    setPupil(
      fitDarumaPupil(
        {
          ...current,
          x: current.x + direction[0] * step,
          y: current.y + direction[1] * step,
        },
        aspect,
      ),
    );
  }

  async function complete() {
    if (!pupil || !onComplete || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await onComplete(await fillDarumaEye(src, pupil), pupil);
      setEditing(false);
      setPupil(null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="daruma-keepsake" aria-label={t.imageAlt}>
      {editing ? (
        <div className="daruma-eye-editor">
          <header>
            <h2>{t.title}</h2>
            <p id={hintId}>{t.tap}</p>
          </header>
          <button
            type="button"
            className="daruma-eye-stage"
            aria-label={t.tap}
            aria-describedby={hintId + ' ' + hintId + '-keyboard'}
            disabled={busy}
            onPointerDown={(event) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              place(event);
            }}
            onPointerMove={(event) => {
              if (event.buttons === 1) place(event);
            }}
            onPointerUp={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                event.currentTarget.releasePointerCapture(event.pointerId);
            }}
            onKeyDown={move}
          >
            <img
              src={src}
              alt={t.imageAlt}
              draggable={false}
              onLoad={(event) =>
                setAspect(
                  event.currentTarget.naturalWidth /
                    event.currentTarget.naturalHeight,
                )
              }
            />
            {pupil && (
              <span
                aria-hidden="true"
                className="daruma-eye-marker"
                style={{
                  left: pupil.x * 100 + '%',
                  top: pupil.y * 100 + '%',
                  width: pupil.r * 200 + '%',
                }}
              />
            )}
          </button>
          <p id={hintId + '-keyboard'} className="sr-only">
            {t.keyboard}
          </p>
          <label className="daruma-eye-size">
            <span>{t.size}</span>
            <input
              type="range"
              min="0.006"
              max="0.07"
              step="0.001"
              value={radius}
              disabled={busy}
              onChange={(event) => {
                const r = Number(event.target.value);
                setRadius(r);
                setPupil((value) =>
                  value ? fitDarumaPupil({ ...value, r }, aspect) : value,
                );
              }}
            />
          </label>
          <div className="daruma-eye-actions">
            <button
              className="ghost"
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setFailed(false);
              }}
            >
              {t.cancel}
            </button>
            <button
              className="primary"
              type="button"
              disabled={!pupil || busy || disabled}
              onClick={() => void complete()}
            >
              <Paintbrush size={17} />
              {busy ? t.saving : t.confirm}
            </button>
          </div>
          {failed && (
            <p className="daruma-eye-error" role="alert">
              {t.failed}
            </p>
          )}
        </div>
      ) : (
        <>
          <img className="daruma-artwork" src={src} alt={t.imageAlt} />
          {progress ? (
            <output className="daruma-fulfilled-badge">
              <Check size={19} />
              <div>
                <strong>{t.completed}</strong>
                <span>
                  {t.completedOn}{' '}
                  {new Intl.DateTimeFormat(locale, {
                    dateStyle: 'medium',
                  }).format(progress.fulfilledAt)}
                </span>
              </div>
            </output>
          ) : onComplete ? (
            <div className="daruma-progress-note">
              <button
                type="button"
                className="primary"
                disabled={disabled}
                onClick={() => {
                  onBegin?.();
                  setEditing(true);
                  setFailed(false);
                }}
              >
                <Paintbrush size={18} />
                {t.start}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
