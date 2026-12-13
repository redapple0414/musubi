'use client';
import { useState } from 'react';
import { ArrowLeft, RefreshCw, ShieldCheck } from 'lucide-react';
import { NativeLink } from './native-link';
import { HeaderActions } from './header-actions';
import copy from '@/lib/admin-copy.json';
import feedbackCopy from '@/lib/feedback-copy.json';
import { gifts } from '@/lib/gifts';
import { culture, type Locale } from '@/lib/i18n';
import type { AdminSnapshot } from '@/lib/app-usage';
export default function AdminDashboard({
  initial,
  language,
}: {
  initial: AdminSnapshot;
  language: Locale;
}) {
  const [data, setData] = useState(initial),
    [locale, setLocale] = useState(language),
    [limit, setLimit] = useState(initial.settings.limit),
    [period, setPeriod] = useState(initial.settings.period),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<'saved' | 'error' | null>(null);
  const t = copy[locale];
  async function load(save = false) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(
        '/api/admin',
        save
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ limit, period }),
            }
          : {},
      );
      if (!response.ok) throw new Error();
      const next = (await response.json()) as AdminSnapshot;
      setData(next);
      setLimit(next.settings.limit);
      setPeriod(next.settings.period);
      if (save) setMessage('saved');
    } catch {
      setMessage('error');
    } finally {
      setBusy(false);
    }
  }
  const date = (value: number) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeZone: 'Asia/Tokyo',
    }).format(value);
  return (
    <main className="culture-shell culture-neutral admin-studio">
      <header className="topbar">
        <NativeLink className="brand" href="/" aria-label="musubi">
          <img
            className="musubi-mark"
            src="/musubi-knot.png"
            alt=""
            width={40}
            height={40}
          />
          <span className="musubi-wordmark">musubi</span>
        </NativeLink>
        <HeaderActions locale={locale} onChange={setLocale} />
      </header>
      <NativeLink className="back" href="/">
        <ArrowLeft size={17} />
        musubi
      </NativeLink>
      <div className="admin-heading">
        <div>
          <span className="eyebrow">
            <ShieldCheck size={15} />
            musubi
          </span>
          <h1>{t.title}</h1>
        </div>
        <button className="ghost" disabled={busy} onClick={() => void load()}>
          <RefreshCw size={16} />
          {t.refresh}
        </button>
      </div>
      <div className="admin-metrics">
        {(
          [
            ['visitors', data.visitors],
            ['creators', data.creators],
            ['generated', data.generated],
            ['today', data.today],
          ] as const
        ).map(([label, value]) => (
          <article key={label}>
            <p>{t[label]}</p>
            <strong>{value.toLocaleString(locale)}</strong>
          </article>
        ))}
      </div>
      <p className="admin-note">
        {t.measurementFrom.replace('{date}', date(data.settings.measuredFrom))}{' '}
        {t.measurementNote}
      </p>
      <section className="admin-panel">
        <h2>{t.quotaTitle}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load(true);
          }}
          className="admin-limit-form"
        >
          <label>
            {t.limit}
            <input
              type="number"
              min={0}
              max={500}
              step={1}
              required
              value={limit}
              disabled={busy}
              onChange={(e) => setLimit(e.currentTarget.valueAsNumber)}
            />
          </label>
          <label>
            {t.period}
            <select
              value={period}
              disabled={busy}
              onChange={(e) =>
                setPeriod(e.currentTarget.value as 'day' | 'all')
              }
            >
              <option value="day">{t.day}</option>
              <option value="all">{t.all}</option>
            </select>
          </label>
          <button
            className="primary"
            disabled={
              busy || !Number.isInteger(limit) || limit < 0 || limit > 500
            }
          >
            {busy ? t.saving : t.save}
          </button>
        </form>
        <p className="admin-note">{t.quotaNote}</p>
        <p className="admin-note">
          {t.siteGuard
            .replace('{n}', String(data.siteDailyCap))
            .replace('{music}', String(data.siteMusicCap))}
        </p>
        {message && (
          <p
            role="status"
            className={message === 'error' ? 'feedback-error' : 'admin-saved'}
          >
            {t[message]}
          </p>
        )}
      </section>
      <section className="admin-panel">
        <h2>{t.byGift}</h2>
        <div className="admin-gifts">
          {gifts.map(({ id: kind }) => (
            <div key={kind}>
              <span>{culture(locale, kind).name}</span>
              <strong>
                {data.byGift.find((g) => g.giftType === kind)?.count || 0}
              </strong>
            </div>
          ))}
        </div>
      </section>
      <section className="admin-panel">
        <h2>{t.feedbackReports}</h2>
        {data.feedback.length ? (
          data.feedback.map((item, index) => (
            <article className="admin-report" key={index}>
              <header>
                <strong>
                  {feedbackCopy[locale][
                    item.category as 'experience' | 'bug' | 'idea'
                  ] || item.category}
                </strong>
                <span>
                  {date(item.created)}{' '}
                  {item.rating != null ? '· ' + item.rating + '/5' : ''}
                </span>
              </header>
              <p>
                {item.message ||
                  feedbackCopy[locale].ratingLabels[(item.rating || 3) - 1]}
              </p>
            </article>
          ))
        ) : (
          <p className="admin-note">{t.noFeedback}</p>
        )}
      </section>
    </main>
  );
}
