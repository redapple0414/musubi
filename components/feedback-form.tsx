'use client';
import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { initialDisplayLocale } from '@/lib/display-language';
import { Check, ChevronLeft, MessageSquare, Send, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from './ui/dialog';
import { NativeLink } from './native-link';
import { HeaderActions } from './header-actions';
import copy from '@/lib/feedback-copy.json';
import { messages, type Locale } from '@/lib/i18n';
import { isCountry, type Country } from '@/lib/gifts';
import { isGiftType, type GiftType } from '@/lib/gift-types';
import { cachedProfile, PROFILE_UPDATED } from '@/lib/profile-client';
import { creationCulture } from '@/lib/creation-culture';
import type { Feedback } from '@/lib/feedback';
import {
  feedbackQuestionKeys,
  type FeedbackRatings,
} from '@/lib/feedback-questions';

export function FeedbackForm({
  locale,
  giftType,
  source,
  onClose,
}: {
  locale: Locale;
  giftType?: Country | GiftType;
  source: Feedback['source'];
  onClose?: () => void;
}) {
  const t = copy[locale];
  const prefix = useId();
  const id = useRef<string | null>(null);
  const [category, setCategory] = useState<Feedback['category']>('experience');
  const [ratings, setRatings] = useState<FeedbackRatings>({
    makeFriends: null,
    icebreaker: null,
    commonGround: null,
    culturalExchange: null,
  });
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>(
    'idle',
  );
  const ready =
    category === 'experience'
      ? feedbackQuestionKeys.some((question) => ratings[question] !== null) ||
        !!message.trim()
      : !!message.trim();
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || status === 'sending' || status === 'sent') return;
    id.current ||= crypto.randomUUID();
    setStatus('sending');
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: id.current,
          category,
          rating: null,
          ratings,
          message: message.trim(),
          locale,
          giftType: giftType || null,
          source,
        }),
      });
      const result = (await response.json()) as { saved?: boolean };
      if (!response.ok || result.saved !== true) throw new Error();
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  }
  // A changed report is a new submission; unchanged retries keep their ID.
  function changed() {
    id.current = null;
    if (status === 'error') setStatus('idle');
  }
  if (status === 'sent')
    return (
      <div className="feedback-thanks">
        <Check size={34} />
        <p>
          <output>{t.thanks}</output>
        </p>
        {onClose && (
          <button className="primary full" onClick={onClose}>
            {t.close}
          </button>
        )}
      </div>
    );
  return (
    <form
      className="musubi-feedback-form"
      aria-label={t.button}
      onSubmit={(e) => void submit(e)}
      aria-describedby={prefix + '-privacy ' + prefix + '-validation'}
    >
      <fieldset disabled={status === 'sending'} className="feedback-fields">
        <div className="feedback-rating-group">
          <p className="sr-only">{t.ratingHelp}</p>
          <p className="feedback-scale-legend" aria-hidden="true">
            {t.scaleLegend}
          </p>
          {feedbackQuestionKeys.map((question) => {
            const score = ratings[question];
            return (
              <fieldset className="feedback-rating" key={question}>
                <legend>{t.questions[question]}</legend>
                <div className="feedback-rating-options">
                  {t.ratingLabels.map((label, index) => (
                    <label key={label} title={index + 1 + ' · ' + label}>
                      <input
                        type="radio"
                        name={prefix + '-' + question}
                        value={index + 1}
                        checked={score === index + 1}
                        onChange={() => {
                          changed();
                          setRatings((value) => ({
                            ...value,
                            [question]: index + 1,
                          }));
                        }}
                      />
                      <span>{index + 1}</span>
                      <span className="sr-only">{label}</span>
                    </label>
                  ))}
                  <button
                    type="button"
                    className="feedback-clear-rating"
                    aria-label={t.clearRating + ': ' + t.questions[question]}
                    title={t.clearRating}
                    disabled={score === null}
                    onClick={() => {
                      changed();
                      setRatings((value) => ({ ...value, [question]: null }));
                    }}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>
              </fieldset>
            );
          })}
        </div>
        <fieldset className="feedback-category">
          <legend>{t.category}</legend>
          <div>
            {(['experience', 'bug', 'idea'] as const).map((item) => (
              <label key={item}>
                <input
                  type="radio"
                  name={prefix + '-category'}
                  checked={category === item}
                  onChange={() => {
                    changed();
                    setCategory(item);
                  }}
                />
                <span>{t[item]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="sr-only" htmlFor={prefix + '-message'}>
          {t.message}
        </label>
        <textarea
          id={prefix + '-message'}
          value={message}
          maxLength={2000}
          rows={3}
          placeholder={t.message + (category === 'experience' ? '' : ' *')}
          required={category !== 'experience'}
          onChange={(e) => {
            changed();
            setMessage(e.target.value);
          }}
        />
        <p className="sr-only" id={prefix + '-privacy'}>
          {t.privacy}
        </p>
        {status === 'error' && (
          <p role="alert" className="feedback-error">
            {t.error}
          </p>
        )}
        <p className="sr-only" id={prefix + '-validation'}>
          {t.validation}
        </p>
        <button
          className="primary full"
          type="submit"
          disabled={!ready || status === 'sending'}
          title={!ready ? t.validation : undefined}
        >
          <Send size={17} />
          {status === 'sending' ? t.sending : t.submit}
        </button>
      </fieldset>
    </form>
  );
}

export function FeedbackButton({
  locale,
  giftType,
  source = 'general',
  className = 'text-action',
}: {
  locale: Locale;
  giftType?: Country | GiftType;
  source?: Feedback['source'];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const t = copy[locale];
  return (
    <>
      <button
        type="button"
        className={className + ' feedback-entry'}
        onClick={() => setOpen(true)}
      >
        <MessageSquare size={17} />
        {t.button}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="feedback-dialog" showCloseButton={false}>
          <div className="feedback-dialog-head">
            <DialogTitle className="sr-only">{t.button}</DialogTitle>
            <button className="text-action" onClick={() => setOpen(false)}>
              {t.close}
            </button>
          </div>
          <DialogDescription className="feedback-page-intro">
            {t.intro}
          </DialogDescription>
          {open && (
            <FeedbackForm
              locale={locale}
              giftType={giftType}
              source={source}
              onClose={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function FeedbackPage() {
  const [locale, setLocale] = useState<Locale>('en');
  const [giftType, setGiftType] = useState<Country | GiftType>();
  const [source, setSource] = useState<Feedback['source']>('general');
  const [culture, setCulture] = useState<Country>();
  /* oxlint-disable react/react-compiler -- Hydrate browser-only URL/storage preferences after the server's English render. */
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setLocale(initialDisplayLocale());
    const type = params.get('giftType');
    if (isCountry(type) || isGiftType(type)) setGiftType(type);
    const context = params.get('source');
    if (
      context === 'received' ||
      context === 'created' ||
      context === 'settings'
    )
      setSource(context);
  }, []);
  useEffect(() => {
    const refreshCulture = () => setCulture(creationCulture(cachedProfile()));
    refreshCulture();
    window.addEventListener(PROFILE_UPDATED, refreshCulture);
    return () => window.removeEventListener(PROFILE_UPDATED, refreshCulture);
  }, []);
  /* oxlint-enable react/react-compiler */
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const t = copy[locale];
  return (
    <main
      className={
        'culture-shell global-flow culture-' +
        (culture || 'neutral') +
        ' feedback-studio'
      }
    >
      <header className="topbar">
        <NativeLink
          className="brand"
          href={'/?lang=' + locale}
          aria-label="musubi"
        >
          {/* oxlint-disable-next-line next/no-img-element -- Tiny local brand mark uses fixed dimensions and the native image path. */}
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
      <section className="feedback-page-card">
        <div className="feedback-page-heading back-title-row">
          <NativeLink
            className="feedback-back"
            href={'/?lang=' + locale}
            aria-label={messages[locale].back}
            title={messages[locale].back}
          >
            <ChevronLeft size={24} aria-hidden="true" />
          </NativeLink>
          <h1 className="sr-only">{t.button}</h1>
        </div>
        <p className="feedback-page-intro">{t.intro}</p>
        <FeedbackForm locale={locale} giftType={giftType} source={source} />
      </section>
    </main>
  );
}
