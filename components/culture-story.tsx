'use client';
import { initialDisplayLocale } from '@/lib/display-language';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Gift,
  ExternalLink,
} from 'lucide-react';
import { NativeLink } from './native-link';
import { HeaderActions } from './header-actions';
import { GiftSampleArtwork } from './gift-samples';
import { Kaavad } from './gift-ui';
import { NameMotif } from './name-motif';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './ui/tabs';
import { TartanSignature, weaveCopy } from './tartan-signature';
import { culture, messages, type Locale } from '@/lib/i18n';
import { type Country, type Input } from '@/lib/gifts';
import { clanConnections } from '@/lib/scotland';
import { clanUI } from '@/lib/clan-ui-i18n';
import { renderTartan } from '@/lib/tartan';
import { flowMessages } from '@/lib/flow-i18n';
import copy from '@/lib/culture-copy.json';
import compact from '@/lib/culture-compact-copy.json';
import { cultureSources } from '@/lib/culture-sources';

const demo: Input = {
  country: 'scotland',
  name: 'Alex',
  giver: 'Maya',
  likes: 'ocean',
  giverLikes: 'sunflowers',
  wish: '',
  pronunciation: '',
  colorA: '#197ca0',
  colorB: '#e5b63f',
  colorC: '#e8dfc9',
};
export function WeaveExplorer({ locale }: { locale: Locale }) {
  const [clan, setClan] = useState('Campbell');
  const [name, setName] = useState('Alex'),
    [giver, setGiver] = useState('Maya');
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current)
      renderTartan(canvas.current, {
        ...demo,
        name,
        giver,
        scottishConnection: { clan, weave: 'personal-v2' },
      });
  }, [clan, name, giver]);
  const t = weaveCopy[locale];
  return (
    <div className="story-weave">
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The canvas renders a live woven preview, so its image role describes the drawn content. */}
      <canvas ref={canvas} role="img" aria-label={clanUI[locale].preview} />
      <div className="weave-controls">
        <input
          aria-label={t.recipient}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          aria-label={t.giver}
          maxLength={80}
          value={giver}
          onChange={(e) => setGiver(e.target.value)}
        />
        <select
          aria-label={clanUI[locale].choose}
          value={clan}
          onChange={(e) => setClan(e.target.value)}
        >
          <option value="">{clanUI[locale].clear}</option>
          {clanConnections.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <TartanSignature
        name={name}
        giver={giver}
        colorA={demo.colorA}
        colorB={demo.colorB}
        locale={locale}
        compact
      />
    </div>
  );
}
export default function CultureStory({ country }: { country: Country }) {
  const [locale, setLocale] = useState<Locale>('en');
  const [sources, setSources] = useState(false);
  useEffect(() => {
    // oxlint-disable-next-line react/react-compiler -- Hydrate the explicit URL or stored preference after server rendering.
    setLocale(initialDisplayLocale());
  }, []);
  const t = compact[locale],
    ft = flowMessages[locale],
    c = culture(locale, country);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = c.name + ' · musubi';
  }, [locale, c.name]);
  function changeLanguage(value: Locale) {
    setLocale(value);
    try {
      localStorage.setItem('musubi-language', value);
    } catch {
      /* This visit still changes. */
    }
  }
  return (
    <main
      className={'culture-shell culture-' + country + ' culture-story-page'}
    >
      <header className="topbar">
        <NativeLink
          className="brand"
          href={'/?lang=' + locale}
          aria-label="musubi"
        >
          {/* oxlint-disable-next-line next/no-img-element -- The small local brand mark needs no image-service transform. */}
          <img
            className="musubi-mark"
            src="/musubi-knot.png"
            width={38}
            height={38}
            alt=""
          />
          <span>musubi</span>
        </NativeLink>
        <HeaderActions locale={locale} onChange={changeLanguage} />
      </header>
      <article className="culture-card">
        <header className="culture-card-heading">
          <div>
            <span>{c.country}</span>
            <h1>{c.name}</h1>
          </div>
          <NativeLink
            className="culture-back"
            href={'/?lang=' + locale}
            aria-label={copy[locale].back}
          >
            <ArrowLeft size={21} />
          </NativeLink>
        </header>
        <Tabs
          defaultValue="culture"
          className="culture-tabs"
          onValueChange={() => setSources(false)}
        >
          <TabsList className="culture-tab-list" aria-label={c.name}>
            <TabsTrigger value="culture">
              <BookOpen size={17} />
              {t.culture}
            </TabsTrigger>
            <TabsTrigger value="sample">
              <Gift size={17} />
              {t.sample}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="culture" className="culture-tab-panel">
            {sources ? (
              <section className="compact-sources">
                <button
                  className="culture-source-back"
                  onClick={() => setSources(false)}
                >
                  <ArrowLeft size={16} />
                  {t.sourceClose}
                </button>
                <h2>{t.sources}</h2>
                {cultureSources[country].map((source) => (
                  <a
                    key={source.url}
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {source.label}
                    <ExternalLink size={15} />
                  </a>
                ))}
              </section>
            ) : (
              <div className="compact-culture">
                {/* oxlint-disable jsx-a11y/prefer-tag-over-role -- This CSS atlas region carries a localized image label. */}
                <div
                  className={
                    'compact-culture-art culture-visual visual-' + country
                  }
                  role="img"
                  aria-label={copy[locale].chapters[country].alt}
                />
                {/* oxlint-enable jsx-a11y/prefer-tag-over-role */}
                <div className="compact-facts">
                  {t.facts[country].map((fact, index) => (
                    <section key={fact.title}>
                      <span className="fact-number">0{index + 1}</span>
                      <div>
                        <h2>{fact.title}</h2>
                        <p>{fact.body}</p>
                      </div>
                    </section>
                  ))}
                </div>
                <button
                  className="culture-source-button"
                  onClick={() => setSources(true)}
                >
                  {t.sources}
                  <ArrowRight size={14} />
                </button>
              </div>
            )}
          </TabsContent>
          <TabsContent value="sample" className="culture-tab-panel">
            <div className={'compact-sample compact-sample-' + country}>
              {country === 'scotland' ? (
                <WeaveExplorer locale={locale} />
              ) : country === 'india' ? (
                <Kaavad url="/kaavad-sample.png" t={messages[locale]} />
              ) : (
                <GiftSampleArtwork country={country} locale={locale} />
              )}
              {country === 'trinidad' && (
                <NameMotif name="Alex" locale={locale} onPreview={() => {}} />
              )}
              <p className="compact-sample-caption">
                {country === 'scotland'
                  ? weaveCopy[locale].detail
                  : ft.examples[country]}
              </p>
              <p className="compact-sample-note">
                {country === 'trinidad' ? ft.musicNote : ft.sampleNote}
              </p>
            </div>
          </TabsContent>
        </Tabs>
        <NativeLink
          className="primary culture-make"
          href={'/?culture=' + country + '&lang=' + locale}
        >
          {ft.choose}
          <ArrowRight size={18} />
        </NativeLink>
      </article>
    </main>
  );
}
