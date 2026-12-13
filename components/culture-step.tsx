'use client';
import '@/app/back-control.css';
import { useState } from 'react';
import { ChevronLeft, ArrowRight } from 'lucide-react';
import { LanguagePicker } from './gift-ui';
import type { Locale } from '@/lib/i18n';
import type { Country } from '@/lib/gifts';
import type { GiftType } from '@/lib/gift-types';
import { getGift } from '@/lib/gift-catalog';
import { GiftPickerVisual } from './gift-picker-visual';
import { globalFlowCopy } from '@/lib/global-flow-copy';

export default function CultureStep({
  giftType,
  locale,
  onBack,
  onContinue,
}: {
  country: Country;
  giftType: GiftType;
  locale: Locale;
  onBack: () => void;
  onContinue: () => void;
}) {
  const [language, setLanguage] = useState(locale);
  const ui = globalFlowCopy[locale];
  const text = globalFlowCopy[language];
  const selected = getGift(giftType, language);
  return (
    <section
      className="gift-culture-step"
      aria-labelledby="gift-culture-heading"
    >
      <header className="gift-culture-step-heading back-title-row">
        <button
          className="gift-culture-step-back icon-only-back"
          aria-label={ui.back}
          onClick={onBack}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <h1 id="gift-culture-heading" tabIndex={-1} lang={language}>
          {selected.name}
        </h1>
      </header>
      <article className="gift-culture-step-card">
        <div className="gift-culture-step-language">
          <span>{ui.explanation}</span>
          <LanguagePicker
            value={language}
            onChange={setLanguage}
            label={ui.explanation}
          />
        </div>
        <GiftPickerVisual
          giftType={giftType}
          locale={language}
          className="gift-culture-step-visual"
        />
        <div className="gift-culture-step-copy" lang={language}>
          <section>
            <h2>{text.what}</h2>
            <p>{selected.history}</p>
          </section>
          <section>
            <h2>{text.make}</h2>
            <p>{selected.make}</p>
          </section>
        </div>
        <button className="primary gift-culture-step-next" onClick={onContinue}>
          {ui.next}
          <ArrowRight size={18} />
        </button>
      </article>
    </section>
  );
}
