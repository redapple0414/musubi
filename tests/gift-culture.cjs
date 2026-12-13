/* oxlint-disable typescript/no-require-imports -- SSR regression harness loads the actual transpiled React components. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'work/gift-culture-tests');
fs.mkdirSync(path.join(out, 'components'), { recursive: true });
fs.mkdirSync(path.join(out, 'lib'), { recursive: true });
fs.writeFileSync(path.join(out, 'package.json'), '{"type":"commonjs"}');
for (const file of ['admin-copy.json', 'gift-catalog-copy.json'])
  fs.copyFileSync(path.join(root, 'lib', file), path.join(out, 'lib', file));
fs.writeFileSync(
  path.join(out, 'components/gift-culture-compact.css.js'),
  'module.exports = {};',
);
fs.writeFileSync(
  path.join(out, 'components/gift-picker-visual.css.js'),
  'module.exports = {};',
);
for (const source of [
  'components/gift-culture.tsx',
  'components/alebrije-meaning.tsx',
  'lib/description-translation.ts',
  'lib/gift-description-content.ts',
  'lib/reading-script.ts',
  'lib/gift-types.ts',
  'lib/gift-catalog.ts',
  'components/gift-picker-visual.tsx',
  'lib/i18n.ts',
  'lib/simple-ui.ts',
  'lib/global-flow-copy.ts',
  'lib/service-i18n.ts',
]) {
  const code = fs
    .readFileSync(path.join(root, source), 'utf8')
    .replaceAll("'@/lib/", "'../lib/")
    .replace("'./gift-culture-compact.css'", "'./gift-culture-compact.css.js'")
    .replace("'./gift-picker-visual.css'", "'./gift-picker-visual.css.js'");
  fs.writeFileSync(
    path.join(out, source.replace(/\.tsx?$/, '.js')),
    ts.transpileModule(code, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
      fileName: source,
    }).outputText,
  );
}
const { GiftCulture } = require(path.join(out, 'components/gift-culture.js'));
const { languages } = require(path.join(out, 'lib/i18n.js'));
const { giftTypesByCountry, creationGiftTypesByCountry } = require(
  path.join(out, 'lib/gift-types.js'),
);
const { getGift, shortCultureText } = require(
  path.join(out, 'lib/gift-catalog.js'),
);
const { GiftPickerVisual } = require(
  path.join(out, 'components/gift-picker-visual.js'),
);
const countries = Object.keys(giftTypesByCountry);
const design = {
  recipientStory: 'PERSONAL_RECIPIENT_<family> & friends',
  giverStory: 'PERSONAL_GIVER_<friendship> & wishes',
  reading: '',
  meaning: '',
};
function escaped(value) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#x27;',
      })[char],
  );
}
function render(
  country,
  locale = 'en',
  value = design,
  children,
  giftLanguage = locale,
  giftType,
) {
  return renderToStaticMarkup(
    React.createElement(
      GiftCulture,
      { country, locale, giftLanguage, design: value, giftType },
      children,
    ),
  );
}
void test('current creation choices replace Loteria with Calavera while supported historical types remain valid', () => {
  assert.deepEqual(giftTypesByCountry.japan, [
    'kanji',
    'kamon',
    'kimono',
    'ukiyoe',
    'daruma',
    'creature',
  ]);
  for (const country of countries.filter((value) => value !== 'japan'))
    assert.equal(
      creationGiftTypesByCountry[country].length,
      country === 'mexico' ? 5 : 4,
      country,
    );
  assert.equal(Object.values(giftTypesByCountry).flat().length, 24);
  assert.equal(Object.values(creationGiftTypesByCountry).flat().length, 23);
  assert.deepEqual(creationGiftTypesByCountry.mexico, [
    'alebrije',
    'talavera',
    'lucha',
    'calavera',
    'papelpicado',
  ]);
  assert.ok(giftTypesByCountry.mexico.includes('loteria'));
});
void test('Calavera has five sourced introductions and a warm standalone preview while historical Loteria keeps its own catalogue', () => {
  for (const locale of Object.keys(languages)) {
    const gift = getGift('calavera', locale);
    assert.deepEqual(gift.art, { src: '/mexico/calavera-preview.webp' });
    assert.match(gift.source.url, /^https:\/\/www\.gob\.mx\/agn\//);
    assert.equal(
      gift.make.split(/[.!?。！？।]+/u).filter((text) => text.trim()).length,
      2,
    );
    const html = render(
      'mexico',
      locale,
      { ...design, meaning: 'PERSONAL_FLOWER_ACCENTS' },
      undefined,
      locale,
      'calavera',
    );
    assert.ok(html.includes('PERSONAL_FLOWER_ACCENTS'));
    assert.doesNotMatch(html, /gift-culture-brief|gift-kanji-meaning|loteria/);
    const preview = renderToStaticMarkup(
      React.createElement(GiftPickerVisual, { giftType: 'calavera', locale }),
    );
    assert.match(preview, /gift-picker-single/);
    assert.ok(preview.includes(gift.art.src));
    assert.notEqual(getGift('loteria', locale).name, gift.name);
  }
});

void test('Papel picado has five sourced craft introductions and a complete standalone preview, with its personal meaning preserved', () => {
  for (const locale of Object.keys(languages)) {
    const gift = getGift('papelpicado', locale);
    assert.deepEqual(gift.art, {
      src: '/mexico/papel-picado-preview.svg',
    });
    assert.ok(gift.history.includes('San Salvador Huixcolotla'));
    assert.match(gift.source.url, /^https:\/\/sic\.cultura\.gob\.mx\//);
    assert.equal(
      gift.make.split(/[.!?。！？।]+/u).filter((text) => text.trim()).length,
      2,
      locale + ' keeps the introduction to two short sentences',
    );
    const html = render(
      'mexico',
      locale,
      { ...design, meaning: 'PERSONAL_PAPER_MOTIF' },
      undefined,
      locale,
      'papelpicado',
    );
    assert.ok(html.includes('PERSONAL_PAPER_MOTIF'));
    assert.doesNotMatch(html, /gift-culture-brief/);
    const preview = renderToStaticMarkup(
      React.createElement(GiftPickerVisual, {
        giftType: 'papelpicado',
        locale,
      }),
    );
    assert.match(preview, /gift-picker-single/);
    assert.ok(preview.includes(gift.art.src));
  }
});
void test('Daruma and Creature Card use their JP names, concise introductions and full individual picker images in all five languages', () => {
  const expectedNames = {
    ja: ['達磨', '生き物カード'],
    en: ['Daruma', 'Creature card'],
    es: ['Daruma', 'Carta de criatura'],
    pt: ['Daruma', 'Carta de criatura'],
    hi: ['दारुमा', 'जीव का कार्ड'],
  };
  for (const [locale, names] of Object.entries(expectedNames)) {
    for (const [index, kind] of ['daruma', 'creature'].entries()) {
      const gift = getGift(kind, locale);
      assert.equal(gift.name, names[index]);
      assert.ok(gift.history.trim() && gift.make.trim());
      assert.equal(
        gift.art.src,
        kind === 'daruma'
          ? '/japan-culture-illustrations/daruma-v3.webp'
          : '/japan-culture-illustrations/creature-v4.webp',
      );
      assert.equal(
        gift.art.quadrant,
        undefined,
        'These individual JP artworks are not atlas crops.',
      );
      assert.equal(gift.art.viewport, undefined);
      const html = render('japan', locale, design, undefined, locale, kind);
      assert.ok(html.includes(escaped(design.recipientStory)));
      assert.ok(!html.includes(escaped(shortCultureText(gift.history))));
      assert.doesNotMatch(html, /gift-culture-brief/);
      assert.equal((html.match(/<option/g) || []).length, 5);
    }
  }
  assert.match(getGift('daruma', 'en').history, /one pupil.*other.*comes true/);
  assert.match(getGift('daruma', 'en').history, /vary by region and temple/);
  assert.match(getGift('daruma', 'en').make, /optional photo/);
  assert.match(
    getGift('creature', 'en').history,
    /modern character and card culture/,
  );
  assert.match(getGift('creature', 'en').history, /contemporary creations/);
  assert.match(getGift('creature', 'en').make, /original creature card/);
});
for (const country of countries)
  for (const kind of giftTypesByCountry[country])
    for (const locale of Object.keys(languages)) {
      void test(`${country}/${kind}/${locale}: personal meaning and five language choices without repeated cultural background`, () => {
        const html = render(country, locale, design, undefined, locale, kind);
        assert.ok(html.includes(escaped(design.recipientStory)));
        assert.ok(
          !html.includes(escaped(design.giverStory)),
          'repeated personal stories do not crowd the result',
        );
        const gift = getGift(kind, locale);
        assert.ok(
          !html.includes(escaped(shortCultureText(gift.history))),
          'culture history stays in the dedicated culture step',
        );
        assert.doesNotMatch(html, /gift-culture-brief/);
        assert.match(
          html,
          new RegExp(
            `<section class="gift-culture compact-gift-culture" lang="${locale}"`,
          ),
        );
        assert.equal((html.match(/<option/g) || []).length, 5);
        assert.doesNotMatch(
          html,
          /gift-culture-more|<details\b|<summary\b|href="\/culture\/|href="https?:/,
        );
      });
    }
void test('kanji reading and meaning remain visible for a legacy gift without stories', () => {
  const html = render('japan', 'ja', {
    recipientStory: '',
    giverStory: '',
    reading: 'あれっくす',
    meaning: '明るさと、人を結ぶ思い。',
  });
  assert.ok(html.includes('あれっくす'));
  assert.ok(html.includes('明るさと、人を結ぶ思い。'));
  assert.match(html, /class="gift-kanji-meaning"/);
});
void test('each active culture has five complete introductions and a valid uncropped asset', () => {
  for (const kinds of Object.values(giftTypesByCountry))
    for (const kind of kinds) {
      for (const locale of Object.keys(languages)) {
        const gift = getGift(kind, locale);
        for (const field of ['name', 'history', 'make'])
          assert.ok(gift[field]?.trim(), `${kind}/${locale}/${field}`);
        assert.ok(
          fs.existsSync(path.join(root, 'public', gift.art.src)),
          `${kind} artwork exists`,
        );
      }
      const art = getGift(kind, 'en').art;
      const html = renderToStaticMarkup(
        React.createElement(GiftPickerVisual, { giftType: kind }),
      );
      assert.match(html, /aria-hidden="true"/);
      if (art.quadrant === undefined) {
        assert.ok(html.includes(art.src));
        assert.match(html, /gift-picker-single/);
      } else {
        assert.ok(art.quadrant >= 0 && art.quadrant <= 3);
        assert.match(html, /gift-picker-atlas/);
        assert.ok(art.viewport && art.imageSize);
        const [x, y, width, height] = art.viewport;
        assert.ok(
          x >= 0 &&
            y >= 0 &&
            width > 0 &&
            height > 0 &&
            x + width <= art.imageSize[0] &&
            y + height <= art.imageSize[1],
        );
        assert.ok(html.includes(`viewBox="${art.viewport.join(' ')}"`));
        assert.match(html, /preserveAspectRatio="xMidYMid meet"/);
        assert.match(html, /clip-path="url\(#/);
        assert.match(html, /<clipPath/);
        assert.ok(html.includes(art.src));
      }
    }
  const css = fs.readFileSync(
    path.join(root, 'components/gift-picker-visual.css'),
    'utf8',
  );
  assert.match(css, /background-size: contain/);
  assert.match(css, /gift-picker-atlas-viewport/);
  assert.doesNotMatch(css, /background-size: 200% 200%/);
});
void test('kanji reading, Alebrije symbolism and tartan children only appear on their own kinds', () => {
  const extra = {
    ...design,
    reading: 'READING_ONLY_KANJI',
    alebrijeMeaning: {
      colors: [{ name: 'COLOR_NAME', hex: '#aabbcc', reason: 'COLOR_REASON' }],
      animals: [
        {
          animal: 'ANIMAL_NAME',
          feature: 'ANIMAL_FEATURE',
          reason: 'ANIMAL_REASON',
        },
      ],
      motifs: [{ element: 'MOTIF_ELEMENT', meaning: 'MOTIF_MEANING' }],
      personalConnection: 'PERSONAL_CONNECTION',
    },
  };
  const child = React.createElement(
    'div',
    { className: 'scotland-story' },
    'TARTAN_CHILD',
  );
  for (const [country, kinds] of Object.entries(giftTypesByCountry))
    for (const kind of kinds) {
      const html = render(country, 'en', extra, child, 'en', kind);
      assert.equal(html.includes('READING_ONLY_KANJI'), kind === 'kanji', kind);
      assert.equal(html.includes('TARTAN_CHILD'), kind === 'tartan', kind);
      for (const detail of [
        'COLOR_NAME',
        'COLOR_REASON',
        'ANIMAL_NAME',
        'ANIMAL_FEATURE',
        'ANIMAL_REASON',
        'MOTIF_ELEMENT',
        'MOTIF_MEANING',
        'PERSONAL_CONNECTION',
      ])
        assert.equal(
          html.includes(detail),
          kind === 'alebrije',
          `${kind}/${detail}`,
        );
    }
});
void test('Scotland weave and clan children survive empty legacy stories', () => {
  const child = React.createElement(
    'section',
    { className: 'scotland-story', lang: 'es', 'data-clan': 'Campbell' },
    React.createElement('h3', null, 'Alex × Maya · Campbell'),
  );
  const html = render(
    'scotland',
    'es',
    { recipientStory: '', giverStory: '', reading: '', meaning: '' },
    child,
  );
  assert.match(html, /class="scotland-story" lang="es" data-clan="Campbell"/);
  assert.ok(html.includes('Alex × Maya · Campbell'));
});
void test('empty legacy descriptions do not create an empty explanation or culture background card', () => {
  for (const country of countries) {
    const html = render(country, 'pt', {
      recipientStory: '',
      giverStory: '   ',
      reading: '',
      meaning: '',
    });
    assert.equal(html, '');
  }
});
void test('generated explanations are escaped instead of becoming executable markup', () => {
  const text = '<script>alert("gift")</script>';
  const html = render('india', 'en', { ...design, recipientStory: text });
  assert.ok(html.includes(escaped(text)));
  assert.doesNotMatch(html, /<script\b/);
  const giver = '<img src=x onerror="alert(1)">';
  const fallback = render('india', 'en', {
    ...design,
    recipientStory: '',
    giverStory: giver,
  });
  assert.ok(fallback.includes(escaped(giver)));
  assert.doesNotMatch(fallback, /<img\b/);
});
void test('gift explanation language remains separate from the app language', () => {
  const html = render('india', 'ja', design, undefined, 'en');
  assert.match(html, /compact-gift-culture" lang="en"/);
  assert.match(html, /<option value="en" lang="en" selected=""/);
  assert.ok(
    html.includes('贈り物の表示言語'),
    'the control label still follows the app language',
  );
});
void test('multiple gift panels have distinct accessible heading IDs', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      'main',
      null,
      React.createElement(GiftCulture, {
        country: 'india',
        locale: 'ja',
        giftLanguage: 'en',
        design,
      }),
      React.createElement(GiftCulture, {
        country: 'mexico',
        locale: 'ja',
        giftLanguage: 'es',
        design,
      }),
    ),
  );
  const ids = Array.from(
    html.matchAll(/aria-labelledby="([^"]+)"/g),
    (match) => match[1],
  );
  assert.equal(ids.length, 2);
  assert.notEqual(ids[0], ids[1]);
  for (const id of ids) assert.ok(html.includes(`<h2 id="${id}">`));
});

void test('Trinidad previews preserve the uneven row boundary and contain the full portrait figures', () => {
  const moko = getGift('moko', 'en').art,
    pan = getGift('steelpan', 'en').art,
    robber = getGift('robber', 'en').art;
  assert.equal(moko.viewport[1], 580);
  assert.ok(pan.viewport[1] + pan.viewport[3] <= robber.viewport[1]);
  assert.equal(moko.viewport[1] + moko.viewport[3], 1254);
  assert.ok(moko.viewport[3] > moko.viewport[2]);
  assert.ok(robber.viewport[3] > robber.viewport[2]);
  const rendered = renderToStaticMarkup(
    React.createElement(GiftPickerVisual, { giftType: 'moko' }),
  );
  assert.match(rendered, /viewBox="0 580 640 674"/);
  assert.match(rendered, /preserveAspectRatio="xMidYMid meet"/);
});

void test('the compact Home summary uses JP name/meaning rows in all twenty-four gifts and excludes repeated cultural background', () => {
  for (const [country, types] of Object.entries(giftTypesByCountry))
    for (const giftType of types) {
      const html = renderToStaticMarkup(
        React.createElement(GiftCulture, {
          country,
          giftType,
          locale: 'ja',
          giftLanguage: 'ja',
          compactSummary: true,
          name: 'Recipient',
          place: 'Exchange event',
          design: {
            ...design,
            meaning: 'PERSONAL_MEANING',
            reading: 'Name reading',
          },
        }),
      );
      assert.match(
        html,
        /<dl class="gift-result-summary compact-result-summary"/,
      );
      assert.match(html, /<dd>Recipient<\/dd>/);
      assert.match(html, /作品の意味/);
      assert.match(html, /aria-label="贈り物の表示言語"/);
      assert.match(html, /PERSONAL_MEANING/);
      assert.doesNotMatch(
        html,
        /gift-culture-brief|Cultural background|文化の背景/,
      );
      if (giftType === 'kanji') assert.match(html, /Name reading/);
      else assert.doesNotMatch(html, /Name reading/);
      if (['kanji', 'ukiyoe'].includes(giftType))
        assert.match(html, /Exchange event/);
      else assert.doesNotMatch(html, /Exchange event/);
    }
});
void test('compact Alebrije meaning preserves its exact colors, animal features, design meaning and personal connection', () => {
  const meaning = {
    colors: [
      { hex: '#123456', name: 'Exact color', reason: 'Exact color reason' },
    ],
    animals: [
      {
        animal: 'Exact animal',
        feature: 'Exact animal feature',
        reason: 'Exact animal reason',
      },
    ],
    motifs: [
      { element: 'Exact design element', meaning: 'Exact design meaning' },
    ],
    personalConnection: 'Exact personal connection',
  };
  const html = renderToStaticMarkup(
    React.createElement(GiftCulture, {
      country: 'mexico',
      giftType: 'alebrije',
      locale: 'en',
      giftLanguage: 'en',
      compactSummary: true,
      name: 'Recipient',
      design: { ...design, meaning: 'Generic', alebrijeMeaning: meaning },
    }),
  );
  for (const value of [
    'Exact color',
    'Exact color reason',
    'Exact animal',
    'Exact animal feature',
    'Exact animal reason',
    'Exact design element',
    'Exact design meaning',
    'Exact personal connection',
  ])
    assert.ok(html.includes(value), value);
  assert.doesNotMatch(html, /gift-culture-brief/);
});

void test('full gift descriptions keep the recipient name inside the card, including a name-only legacy gift', () => {
  for (const meaning of ['', 'A personal design meaning']) {
    const html = renderToStaticMarkup(
      React.createElement(GiftCulture, {
        country: 'japan',
        giftType: 'kanji',
        locale: 'en',
        giftLanguage: 'en',
        name: 'Hana Original',
        design: { recipientStory: '', giverStory: '', reading: '', meaning },
      }),
    );
    assert.match(html, /class="gift-culture-identity"/);
    assert.match(html, /Their name/);
    assert.match(html, /Hana Original/);
    assert.ok(
      html.indexOf('gift-culture-identity') <
        html.indexOf('gift-culture-heading'),
    );
    if (meaning) assert.ok(html.includes(meaning));
    else assert.doesNotMatch(html, /gift-meaning-text/);
  }
});
