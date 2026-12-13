'use client';
/* oxlint-disable next/no-img-element -- Existing local gift samples keep their natural proportions. */
import '@/app/culture-step-extras.css';
import { ChevronDown } from 'lucide-react';
import type { Country } from '@/lib/gifts';
import { messages, type Locale } from '@/lib/i18n';
import { defaultGiftTypesByCountry, type GiftType } from '@/lib/gift-types';
import { getGift } from '@/lib/gift-catalog';
import compact from '@/lib/culture-compact-copy.json';
import { flowMessages } from '@/lib/flow-i18n';
import { WeaveExplorer } from './culture-story';
import { weaveCopy } from './tartan-signature';
import { Kaavad } from './gift-ui';
import { GiftSampleArtwork } from './gift-samples';
import { NameMotif } from './name-motif';
import { GiftPickerVisual } from './gift-picker-visual';

export default function CultureStepExtras({
  country,
  giftType,
  locale,
}: {
  country: Country;
  giftType: GiftType;
  locale: Locale;
}) {
  const t = compact[locale];
  const ft = flowMessages[locale];
  const gift = getGift(giftType, locale);
  const legacy = defaultGiftTypesByCountry[country] === giftType;
  return (
    <div className="gift-culture-step-extras" lang={locale}>
      {legacy && (
        <details>
          <summary>
            {t.culture}
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <div className="culture-step-facts">
            {t.facts[country].map((fact) => (
              <section key={fact.title}>
                <h3>{fact.title}</h3>
                <p>{fact.body}</p>
              </section>
            ))}
          </div>
        </details>
      )}
      <details>
        <summary>
          {t.sample}
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <div
          className={
            'culture-step-sample compact-sample compact-sample-' + country
          }
        >
          {giftType === 'tartan' ? (
            <WeaveExplorer locale={locale} />
          ) : giftType === 'kaavad' ? (
            <Kaavad url="/kaavad-sample.png" t={messages[locale]} />
          ) : country === 'japan' ? (
            <img
              className="culture-step-sample-image"
              src={'/japan-samples/home/' + giftType + '.webp'}
              alt={gift.name + ' · ' + t.sample}
              loading="lazy"
              decoding="async"
            />
          ) : legacy ? (
            <GiftSampleArtwork country={country} locale={locale} />
          ) : (
            <GiftPickerVisual
              giftType={giftType}
              locale={locale}
              className="culture-step-sample-visual"
            />
          )}
          {giftType === 'calypso' && (
            <NameMotif name="Alex" locale={locale} onPreview={() => {}} />
          )}
          {legacy && country !== 'japan' && (
            <p className="compact-sample-caption">
              {giftType === 'tartan'
                ? weaveCopy[locale].detail
                : ft.examples[country]}
            </p>
          )}
        </div>
      </details>
    </div>
  );
}
