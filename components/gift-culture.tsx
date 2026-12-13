'use client';
/* oxlint-disable react/react-compiler -- Ignore stale shared translations after language changes or unmount. */
import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { AlebrijeMeaningSection } from './alebrije-meaning';
import { isLocale, languages, messages, type Locale } from '@/lib/i18n';
import { simpleUi } from '@/lib/simple-ui';
import { globalFlowCopy } from '@/lib/global-flow-copy';
import type { Country } from '@/lib/gifts';
import { resolveGiftType, type GiftType } from '@/lib/gift-types';
import {
  descriptionSegments,
  descriptionSegmentKinds,
  replaceDescriptionSegments,
  type GiftDescription,
} from '@/lib/gift-description-content';
import { translateDescriptionBundle } from '@/lib/description-translation';
import { isReadingForLocale } from '@/lib/reading-script';
import './gift-culture-compact.css';

const copy = {
  en: {
    heading: 'Your gift',
    meaning: 'Meaning',
    reading: 'Reading',
    loading: 'Translating…',
    failed: 'Could not translate. The previous language is still shown.',
    retry: 'Retry',
  },
  ja: {
    heading: '贈り物について',
    meaning: '込めた意味',
    reading: '読み方',
    loading: '翻訳中…',
    failed: '翻訳できませんでした。前の言語で表示しています。',
    retry: '再試行',
  },
  es: {
    heading: 'Tu regalo',
    meaning: 'Significado',
    reading: 'Lectura',
    loading: 'Traduciendo…',
    failed: 'No se pudo traducir. Se muestra el idioma anterior.',
    retry: 'Reintentar',
  },
  pt: {
    heading: 'Seu presente',
    meaning: 'Significado',
    reading: 'Leitura',
    loading: 'Traduzindo…',
    failed: 'Não foi possível traduzir. O idioma anterior continua visível.',
    retry: 'Tentar novamente',
  },
  hi: {
    heading: 'आपका उपहार',
    meaning: 'अर्थ',
    reading: 'उच्चारण',
    loading: 'अनुवाद हो रहा है…',
    failed: 'अनुवाद नहीं हो सका। पिछली भाषा में विवरण दिख रहा है।',
    retry: 'फिर कोशिश करें',
  },
} satisfies Record<Locale, Record<string, string>>;

type Props = {
  country: Country;
  giftType?: GiftType;
  locale: Locale;
  giftLanguage: string;
  design: GiftDescription;
  children?: ReactNode;
  compactSummary?: boolean;
  name?: string;
  place?: string;
};

export function GiftCulture(props: Props) {
  const giftType = resolveGiftType(props.country, props.giftType);
  const design = {
    ...props.design,
    reading: giftType === 'kanji' ? props.design.reading || '' : '',
    alebrijeMeaning:
      giftType === 'alebrije' ? props.design.alebrijeMeaning : undefined,
  };
  return (
    <GiftCultureContent
      key={JSON.stringify([giftType, props.giftLanguage, design])}
      {...props}
      giftType={giftType}
      design={design}
    >
      {giftType === 'tartan' ? props.children : undefined}
    </GiftCultureContent>
  );
}

function GiftCultureContent({
  giftType,
  locale,
  giftLanguage,
  design,
  children,
  compactSummary = false,
  name = '',
  place,
}: Props & { giftType: GiftType }) {
  const source = isLocale(giftLanguage) ? giftLanguage : undefined;
  const [target, setTarget] = useState<Locale>(source || locale);
  const [displayed, setDisplayed] = useState({ design, language: source });
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const revision = useRef(0);
  const id = useId(),
    languageId = useId(),
    statusId = useId();
  const contentLocale = displayed.language || locale;
  const t = copy[contentLocale],
    control = copy[locale];
  const languageLabel = globalFlowCopy[locale].explanation;
  const proseDesign = { ...design, reading: '' };
  const hasTranslatableDescription =
    descriptionSegments(proseDesign).length > 0 || Children.count(children) > 0;
  const hasTranslatableContent =
    hasTranslatableDescription || !!design.reading?.trim();
  const summary =
    [
      displayed.design.meaning,
      displayed.design.recipientStory,
      displayed.design.giverStory,
    ].find((text) => typeof text === 'string' && text.trim()) || '';
  const hasDescription =
    !!summary ||
    (giftType === 'kanji' && !!design.reading?.trim()) ||
    (giftType === 'alebrije' && !!displayed.design.alebrijeMeaning) ||
    Children.count(children) > 0;

  useEffect(
    () => () => {
      revision.current++;
    },
    [],
  );

  async function changeLanguage(next: Locale) {
    const current = ++revision.current;
    setTarget(next);
    setFailed(false);
    if (
      source === next &&
      (!design.reading?.trim() || isReadingForLocale(design.reading, next))
    ) {
      setDisplayed({ design, language: source });
      setLoading(false);
      return;
    }
    const texts = descriptionSegments(design);
    if (!texts.length) {
      setDisplayed({ design, language: next });
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const translated = await translateDescriptionBundle(
        texts,
        source,
        next,
        descriptionSegmentKinds(design),
      );
      if (revision.current !== current) return;
      const translatedDesign = replaceDescriptionSegments(design, translated);
      if (
        translatedDesign.reading &&
        !isReadingForLocale(translatedDesign.reading, next)
      )
        throw new Error('The name reading has the wrong script.');
      setDisplayed({
        design: translatedDesign,
        language: next,
      });
    } catch {
      if (revision.current === current) setFailed(true);
    } finally {
      if (revision.current === current) setLoading(false);
    }
  }

  // Old gifts may declare English, or omit a language, while keeping a kana
  // reading. Repair that presentation without changing the stored gift.
  const initialReadingCorrection = useRef({
    target:
      design.reading?.trim() &&
      !isReadingForLocale(design.reading, source || locale)
        ? source || locale
        : undefined,
    changeLanguage,
  });
  useEffect(() => {
    const correction = initialReadingCorrection.current;
    if (correction.target) void correction.changeLanguage(correction.target);
  }, []);

  const languageControl = (
    <label className="gift-description-language" htmlFor={languageId}>
      <span>{languageLabel}</span>
      <select
        id={languageId}
        value={target}
        aria-label={languageLabel}
        aria-describedby={loading || failed ? statusId : undefined}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (isLocale(next)) void changeLanguage(next);
        }}
      >
        {Object.entries(languages).map(([value, label]) => (
          <option key={value} value={value} lang={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
  const translationStatus = (
    <output
      id={statusId}
      className="gift-description-status"
      aria-live="polite"
    >
      {loading && control.loading}
      {failed && (
        <>
          <span>{control.failed}</span>
          <button type="button" onClick={() => void changeLanguage(target)}>
            {control.retry}
          </button>
        </>
      )}
    </output>
  );
  const connectionContent = (
    <>
      {Children.map(children, (child) =>
        isValidElement(child) &&
        child.props &&
        typeof child.props === 'object' &&
        'locale' in child.props
          ? cloneElement(child as ReactElement<{ locale: Locale }>, {
              locale: displayed.language || locale,
            })
          : child,
      )}
    </>
  );
  const languageToolbar = hasTranslatableContent && (
    <div className="gift-content-language-toolbar" lang={locale}>
      {languageControl}
      {translationStatus}
    </div>
  );
  if (compactSummary)
    return (
      <>
        {languageToolbar}
        <dl className="gift-result-summary compact-result-summary">
          <div>
            <dt lang={locale}>{messages[locale].theirName}</dt>
            <dd>{name}</dd>
          </div>
          {place?.trim() && ['kanji', 'ukiyoe'].includes(giftType) && (
            <div>
              <dt>{messages[contentLocale].place}</dt>
              <dd>{place}</dd>
            </div>
          )}
          {giftType === 'kanji' && displayed.design.reading && (
            <div>
              <dt lang={locale}>{messages[locale].pronunciation}</dt>
              <dd lang={displayed.language}>{displayed.design.reading}</dd>
            </div>
          )}
          {hasTranslatableDescription && (
            <div className="gift-description-row">
              <dt className="gift-description-heading">
                <span>{simpleUi[contentLocale].meaning}</span>
              </dt>
              <dd aria-busy={loading}>
                {giftType === 'alebrije' && displayed.design.alebrijeMeaning ? (
                  <AlebrijeMeaningSection
                    meaning={displayed.design.alebrijeMeaning}
                    locale={displayed.language || locale}
                    giftLanguage={displayed.language || giftLanguage}
                  />
                ) : summary ? (
                  <p
                    className="gift-description-text"
                    lang={displayed.language}
                  >
                    {summary}
                  </p>
                ) : null}
                {connectionContent}
              </dd>
            </div>
          )}
        </dl>
      </>
    );

  if (!hasDescription && !name.trim()) return null;

  return (
    <section
      className="gift-culture compact-gift-culture"
      lang={contentLocale}
      aria-labelledby={id}
    >
      {name.trim() && (
        <dl className="gift-culture-identity">
          <dt lang={locale}>{messages[locale].theirName}</dt>
          <dd>{name}</dd>
        </dl>
      )}
      {languageToolbar}
      <header className="gift-culture-heading">
        <h2 id={id}>{t.heading}</h2>
      </header>
      {hasDescription && (
        <div
          className="gift-culture-reflection"
          aria-busy={loading}
          lang={displayed.language}
        >
          {giftType === 'alebrije' && displayed.design.alebrijeMeaning ? (
            <AlebrijeMeaningSection
              meaning={displayed.design.alebrijeMeaning}
              locale={displayed.language || locale}
              giftLanguage={displayed.language || giftLanguage}
            />
          ) : summary ? (
            <div className="gift-meaning-text">
              <h3>{copy[displayed.language || locale].meaning}</h3>
              <p>{summary}</p>
            </div>
          ) : null}
          {giftType === 'kanji' && displayed.design.reading && (
            <div className="gift-kanji-meaning">
              <h3 lang={locale}>{control.reading}</h3>
              <p lang={displayed.language}>{displayed.design.reading}</p>
            </div>
          )}
          {connectionContent}
        </div>
      )}
    </section>
  );
}
