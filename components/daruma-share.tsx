'use client';
/* oxlint-disable next/no-img-element -- The QR code is generated locally from the finished gift link. */
import { useState } from 'react';
import { Copy, Share2 } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { darumaCopy } from '@/lib/daruma-copy';
import { checked, collectionFetch } from '@/lib/keepsakes';
import { keepsakeMessages } from '@/lib/keepsake-i18n';

export default function DarumaShare({
  id,
  title,
  locale,
}: {
  id: string;
  title: string;
  locale: Locale;
}) {
  const t = darumaCopy[locale];
  const [url, setUrl] = useState('');
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  async function prepare() {
    setBusy(true);
    setError(false);
    try {
      const data = (await collectionFetch('/api/received/' + id + '/share', {
        method: 'POST',
      })
        .then(checked)
        .then((response) => response.json())) as { id: string; url: string };
      const link = new URL('/gift/' + data.id, location.origin).href;
      setUrl(link);
      const code = await import('qrcode');
      setQr(
        await code.toDataURL(link, {
          width: 320,
          margin: 4,
          errorCorrectionLevel: 'M',
          color: { dark: '#30251f', light: '#ffffff' },
        }),
      );
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError(true);
    }
  }
  return (
    <section className="daruma-completed-share" aria-label={t.share}>
      {!url ? (
        <button
          className="primary"
          disabled={busy}
          onClick={() => void prepare()}
        >
          <Share2 size={17} />
          {busy ? t.shareBusy : t.share}
        </button>
      ) : (
        <>
          {qr && (
            <img
              src={qr}
              width={230}
              height={230}
              alt={keepsakeMessages[locale].qr}
            />
          )}
          <a
            className="gift-link-text"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            {url}
          </a>
          <div className="keepsake-actions">
            <button className="ghost" onClick={() => void copy()}>
              <Copy size={17} />
              {copied ? t.copied : t.copy}
            </button>
            <button
              className="primary"
              onClick={async () => {
                try {
                  if (navigator.share) await navigator.share({ url, title });
                  else await copy();
                } catch (e) {
                  if (!(e instanceof Error && e.name === 'AbortError'))
                    setError(true);
                }
              }}
            >
              <Share2 size={17} />
              {t.share}
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{keepsakeMessages[locale].cloudError}</p>}
    </section>
  );
}
