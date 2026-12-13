'use client';
/* oxlint-disable next/no-img-element -- Tiny private data URLs must stay on the device, outside image optimization. */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { UserRound } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import {
  isProfileAvatar,
  prepareProfileAvatar,
  PROFILE_AVATAR_SIDE,
} from '@/lib/sender-profile';

const copy = {
  ja: {
    title: '自分の写真（任意）',
    choose: '画像を選ぶ',
    remove: '削除',
    busy: '画像を準備中…',
    invalid: '15MB以下のJPEG・PNG・WebP画像を選んでください。',
    failed: 'この画像を読み込めませんでした。別の画像を選んでください。',
  },
  en: {
    title: 'Your photo (optional)',
    choose: 'Choose image',
    remove: 'Remove',
    busy: 'Preparing image…',
    invalid: 'Choose a JPEG, PNG or WebP image of 15 MB or less.',
    failed: 'This image could not be read. Choose another image.',
  },
  es: {
    title: 'Tu foto (opcional)',
    choose: 'Elegir imagen',
    remove: 'Eliminar',
    busy: 'Preparando imagen…',
    invalid: 'Elige una imagen JPEG, PNG o WebP de hasta 15 MB.',
    failed: 'No se pudo leer esta imagen. Elige otra.',
  },
  pt: {
    title: 'Sua foto (opcional)',
    choose: 'Escolher imagem',
    remove: 'Remover',
    busy: 'Preparando imagem…',
    invalid: 'Escolha uma imagem JPEG, PNG ou WebP de até 15 MB.',
    failed: 'Não foi possível ler esta imagem. Escolha outra.',
  },
  hi: {
    title: 'आपकी फ़ोटो (वैकल्पिक)',
    choose: 'चित्र चुनें',
    remove: 'हटाएँ',
    busy: 'चित्र तैयार हो रहा है…',
    invalid: '15 MB या कम का JPEG, PNG या WebP चित्र चुनें।',
    failed: 'यह चित्र पढ़ा नहीं जा सका। दूसरा चित्र चुनें।',
  },
} satisfies Record<
  Locale,
  {
    title: string;
    choose: string;
    remove: string;
    busy: string;
    invalid: string;
    failed: string;
  }
>;

async function validImageFile(file: File): Promise<boolean> {
  if (!file.size || file.size > 15 * 1024 * 1024) return false;
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (file.type === 'image/jpeg')
    return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  if (file.type === 'image/png')
    return [137, 80, 78, 71, 13, 10, 26, 10].every(
      (byte, index) => header[index] === byte,
    );
  if (file.type === 'image/webp')
    return (
      String.fromCharCode(...header.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...header.slice(8, 12)) === 'WEBP'
    );
  return false;
}

/** Local crop/re-encode only. No original image or metadata is uploaded here. */
async function makeAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Image decode failed.'));
      image.src = url;
    });
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height || width * height > 40_000_000)
      throw new Error('Image dimensions are too large.');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PROFILE_AVATAR_SIDE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const side = Math.min(width, height);
    context.drawImage(
      image,
      (width - side) / 2,
      (height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    for (const quality of [0.84, 0.72, 0.6, 0.45]) {
      const avatar = prepareProfileAvatar(
        canvas.toDataURL('image/jpeg', quality),
      );
      if (avatar) return avatar;
    }
    throw new Error('Image could not be reduced.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function ProfileAvatarPicker({
  value,
  onChange,
  locale,
  onBusy,
  trailing,
}: {
  value: string | undefined;
  onChange: (value?: string) => void;
  locale: Locale;
  onBusy?: (busy: boolean) => void;
  trailing?: ReactNode;
}) {
  const t = copy[locale];
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const lifecycle = useRef({ mounted: true, job: 0, busy: false, onBusy });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    lifecycle.current.onBusy = onBusy;
  }, [onBusy]);
  useEffect(() => {
    const task = lifecycle.current;
    task.mounted = true;
    return () => {
      task.mounted = false;
      task.job++;
      if (task.busy) {
        task.busy = false;
        task.onBusy?.(false);
      }
    };
  }, []);

  async function choose(file: File) {
    const task = lifecycle.current;
    const currentJob = ++task.job;
    setBusy(true);
    task.busy = true;
    task.onBusy?.(true);
    setError('');
    try {
      if (!(await validImageFile(file))) {
        if (task.mounted && currentJob === task.job) setError(t.invalid);
        return;
      }
      const avatar = await makeAvatar(file);
      if (task.mounted && currentJob === task.job) onChange(avatar);
    } catch {
      if (task.mounted && currentJob === task.job) setError(t.failed);
    } finally {
      if (task.mounted && currentJob === task.job) {
        setBusy(false);
        task.busy = false;
        task.onBusy?.(false);
      }
    }
  }

  const avatar = isProfileAvatar(value) ? value : undefined;
  return (
    <section
      className="profile-avatar-picker"
      aria-label={t.title}
      aria-busy={busy}
    >
      <span className="profile-avatar-label">{t.title}</span>
      <div className="profile-avatar-picker-row">
        <div className="profile-avatar-preview" aria-hidden="true">
          {avatar ? (
            <img src={avatar} alt="" width={80} height={80} />
          ) : (
            <UserRound size={34} />
          )}
        </div>
        <div className="profile-avatar-actions">
          <input
            ref={input}
            id={inputId}
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={t.choose}
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void choose(file);
            }}
          />
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {busy ? t.busy : t.choose}
          </button>
          {avatar && (
            <button
              type="button"
              className="text-action"
              disabled={busy}
              onClick={() => {
                setError('');
                onChange(undefined);
              }}
            >
              {t.remove}
            </button>
          )}
        </div>
        {trailing}
      </div>
      {error && (
        <p className="profile-avatar-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
