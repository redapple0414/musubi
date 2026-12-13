'use client';

import { useId } from 'react';
import { Feather, Heart, Palette, Shapes } from 'lucide-react';
import type { AlebrijeMeaning } from '@/lib/alebrije-meaning';
import type { Locale } from '@/lib/i18n';

const copy = {
  en: {
    heading: 'The meaning behind this artwork',
    intro: 'How your details inspired the creative choices in this gift.',
    colors: 'Why these colors were chosen',
    animals: 'Animal inspirations',
    motifs: 'The meaning in the design',
    connection: 'A connection to your recipient',
  },
  ja: {
    heading: 'この作品に込めた意味',
    intro: 'あなたの入力をもとに、この作品の色やモチーフを選んだ理由です。',
    colors: '色を選んだ理由',
    animals: '動物のモチーフ',
    motifs: 'デザインに込めた意味',
    connection: '相手とのつながり',
  },
  es: {
    heading: 'El significado de esta obra',
    intro:
      'Cómo tus detalles inspiraron las decisiones creativas de este regalo.',
    colors: 'Por qué se eligieron estos colores',
    animals: 'Inspiraciones animales',
    motifs: 'El significado del diseño',
    connection: 'La conexión con quien recibe tu regalo',
  },
  pt: {
    heading: 'O significado desta obra',
    intro:
      'Como os seus detalhes inspiraram as escolhas criativas deste presente.',
    colors: 'Por que estas cores foram escolhidas',
    animals: 'Inspirações animais',
    motifs: 'O significado do design',
    connection: 'A conexão com quem recebe o presente',
  },
  hi: {
    heading: 'इस कलाकृति का अर्थ',
    intro: 'आपकी दी हुई जानकारी ने इस उपहार के रचनात्मक विकल्पों को कैसे प्रेरित किया।',
    colors: 'ये रंग क्यों चुने गए',
    animals: 'पशुओं से प्रेरणा',
    motifs: 'डिज़ाइन में छिपा अर्थ',
    connection: 'उपहार पाने वाले से जुड़ाव',
  },
} satisfies Record<Locale, Record<string, string>>;

export function AlebrijeMeaningSection({
  meaning,
  locale,
  giftLanguage,
}: {
  meaning: AlebrijeMeaning;
  locale: Locale;
  giftLanguage: string;
}) {
  const id = useId();
  const t = copy[locale];

  return (
    <section className="alebrije-meaning" aria-labelledby={id}>
      <header className="alebrije-meaning-heading">
        <h3 id={id}>{t.heading}</h3>
        <p>{t.intro}</p>
      </header>

      {meaning.colors.length > 0 && (
        <div className="alebrije-meaning-group">
          <h4>
            <Palette size={16} aria-hidden="true" />
            {t.colors}
          </h4>
          <ul className="alebrije-meaning-colors" lang={giftLanguage}>
            {meaning.colors.map((color, index) => (
              <li className="alebrije-meaning-color" key={index}>
                <div className="alebrije-meaning-color-heading">
                  <span
                    className="alebrije-meaning-swatch"
                    style={{
                      backgroundColor: /^#[0-9a-f]{6}$/i.test(color.hex)
                        ? color.hex
                        : 'transparent',
                    }}
                    aria-hidden="true"
                  />
                  <div>
                    <h5>{color.name}</h5>
                  </div>
                </div>
                <p>{color.reason}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {meaning.animals.length > 0 && (
        <div className="alebrije-meaning-group">
          <h4>
            <Feather size={16} aria-hidden="true" />
            {t.animals}
          </h4>
          <ul className="alebrije-meaning-details" lang={giftLanguage}>
            {meaning.animals.map((animal, index) => (
              <li key={index}>
                <h5>{animal.animal}</h5>
                <p className="alebrije-meaning-feature">{animal.feature}</p>
                <p>{animal.reason}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {meaning.motifs.length > 0 && (
        <div className="alebrije-meaning-group">
          <h4>
            <Shapes size={16} aria-hidden="true" />
            {t.motifs}
          </h4>
          <ul className="alebrije-meaning-details" lang={giftLanguage}>
            {meaning.motifs.map((motif, index) => (
              <li key={index}>
                <h5>{motif.element}</h5>
                <p>{motif.meaning}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {meaning.personalConnection && (
        <div className="alebrije-meaning-group alebrije-meaning-connection">
          <h4>
            <Heart size={16} aria-hidden="true" />
            {t.connection}
          </h4>
          <p lang={giftLanguage}>{meaning.personalConnection}</p>
        </div>
      )}
    </section>
  );
}
