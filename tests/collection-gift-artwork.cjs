/* oxlint-disable typescript/no-require-imports -- SSR regression coverage of the actual common cultural artwork adapter. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript'),
  Module = require('node:module'),
  React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const seen = {},
  cache = new Map();
const marker = (kind) =>
  function Renderer(props) {
    seen[kind] = props;
    return React.createElement(
      'section',
      { 'data-renderer': kind },
      props.children,
    );
  };
function compile(file) {
  if (cache.has(file)) return cache.get(file);
  const source = new Module(file);
  source.require = (name) => {
    if (name.endsWith('.css')) return {};
    if (name === './keepsake-ui') return { useObjectURL: () => '' };
    if (name === './carnival-song')
      return { __esModule: true, default: marker('vocal-song') };
    if (name === './music-gift')
      return { __esModule: true, default: marker('music') };
    if (name === './gift-culture') return { GiftCulture: marker('culture') };
    if (name === './scotland-connection')
      return { ScotlandStory: marker('scotland-story') };
    if (name === '@/lib/i18n')
      return {
        messages: { en: { artAlt: 'Artwork', giftLanguage: 'Language' } },
      };
    if (name.startsWith('@/')) return compile(name.slice(2) + '.ts');
    if (name.startsWith('.')) {
      const base = path.join(path.dirname(file), name);
      return compile(
        fs.existsSync(base + '.tsx') ? base + '.tsx' : base + '.ts',
      );
    }
    return require(name);
  };
  source._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  cache.set(file, source.exports);
  return source.exports;
}
const { CollectionGiftArtwork, CollectionGiftDescription } = compile(
  'components/collection-gift-artwork.tsx',
);
const { giftTypesByCountry, resolveGiftType } = compile('lib/gift-types.ts');
const base = {
  country: 'india',
  name: 'Alex',
  giver: 'Maya',
  language: 'es',
  design: {
    title: 'A personal gift',
    lyrics: '',
    meaning: 'A short meaning',
    colors: ['#112233'],
  },
};
const renderArt = (gift, extra = {}) =>
  renderToStaticMarkup(
    React.createElement(CollectionGiftArtwork, {
      gift,
      locale: 'en',
      image: 'blob:private-image',
      audio: 'blob:private-audio',
      ...extra,
    }),
  );
const cards = (count) =>
  Array.from({ length: count }, (_, i) => ({
    title: 'Scene ' + (i + 1),
    clue: 'Story clue ' + (i + 1),
  }));
void test('all twenty-four explicit cultural variants route to their own artwork presentation', () => {
  let count = 0;
  for (const [country, types] of Object.entries(giftTypesByCountry))
    for (const giftType of types) {
      count++;
      const design = {
        ...base.design,
        ...(['kaavad', 'bollywood', 'loteria'].includes(giftType)
          ? { cards: cards(giftType === 'loteria' ? 4 : 3) }
          : {}),
        ...(giftType === 'robber'
          ? {
              performance: {
                version: 1,
                text: 'Alex has a theatrical story. A second playful line.',
                nickname: 'Ocean Alex',
              },
            }
          : {}),
        ...(giftType === 'calypso'
          ? { song: { version: 1 }, lyrics: 'A new song' }
          : {}),
      };
      const html = renderArt({ ...base, country, giftType, design });
      assert.match(html, new RegExp('cultural-kind-' + giftType));
      if (giftType === 'calypso')
        assert.match(html, /data-renderer="vocal-song"/);
      else assert.match(html, /<img[^>]*src="blob:private-image"/);
      if (giftType !== 'kanji') assert.doesNotMatch(html, /kanji-gallery/);
    }
  assert.equal(count, 24);
});
void test('India omitted type remains Kaavad and only interactive historical records gain doors', () => {
  assert.equal(resolveGiftType('india', undefined), 'kaavad');
  assert.match(
    renderArt({ ...base, format: 'kaavad-v1' }),
    /cultural-kaavad-doors/,
  );
  assert.doesNotMatch(renderArt(base), /cultural-kaavad-doors/);
  assert.match(
    renderArt({
      ...base,
      giftType: 'kaavad',
      design: { ...base.design, cards: cards(3) },
    }),
    /cultural-kaavad-doors/,
  );
});
void test('legacy Trinidad vocal and instrumental gifts preserve existing player, cover and lyrics', () => {
  const song = {
    ...base,
    country: 'trinidad',
    design: { ...base.design, lyrics: 'Our song', song: { version: 'test' } },
  };
  assert.match(renderArt(song), /data-renderer="vocal-song"/);
  assert.equal(seen['vocal-song'].src, 'blob:private-audio');
  assert.equal(seen['vocal-song'].cover, 'blob:private-image');
  assert.equal(seen['vocal-song'].design.lyrics, 'Our song');
  const recipe = { tempo: 100 };
  assert.match(
    renderArt({ ...song, design: { ...base.design, music: recipe } }),
    /data-renderer="music"/,
  );
  assert.equal(seen.music.recipe, recipe);
  assert.doesNotMatch(
    renderArt({
      ...song,
      giftType: 'moko',
      design: { ...base.design, music: recipe },
    }),
    /data-renderer="music"/,
  );
});
void test('interactive details expose distinct accessible controls and do not replace all gifts with plain images', () => {
  assert.match(
    renderArt({ ...base, country: 'scotland', giftType: 'bagpipe' }),
    /Play the name melody/,
  );
  assert.match(
    renderArt({
      ...base,
      country: 'trinidad',
      giftType: 'steelpan',
      design: {
        ...base.design,
        pan: { version: 1, duration: 10, giver: 'Maya' },
      },
    }),
    /aria-label="C4"/,
  );
  assert.match(renderArt({ ...base, giftType: 'mehndi' }), /cultural-reveal/);
  assert.match(renderArt({ ...base, giftType: 'sari' }), /Save wallpaper/);
  const loteria = renderArt({
    ...base,
    country: 'mexico',
    giftType: 'loteria',
    design: { ...base.design, cards: cards(4) },
  });
  assert.equal((loteria.match(/aria-pressed="false"/g) || []).length, 4);
  assert.match(
    renderArt({ ...base, country: 'trinidad', giftType: 'moko' }),
    /Make it sway/,
  );
  const robber = renderArt({
    ...base,
    country: 'trinidad',
    giftType: 'robber',
    design: {
      ...base.design,
      performance: {
        version: 1,
        text: 'Alex begins a new adventure. Maya joins the story.',
      },
    },
  });
  assert.match(robber, /Original Robber Talk/);
  assert.match(robber, /<audio[^>]*src="blob:private-audio"/);
  assert.match(robber, /approximate playback progress/);
});
void test('description receives exact gift variant and only tartans add the Scottish connection', () => {
  const connection = { surname: 'Example' };
  for (const giftType of ['tartan', 'bagpipe', 'illumination', 'luckenbooth']) {
    delete seen['scotland-story'];
    renderToStaticMarkup(
      React.createElement(CollectionGiftDescription, {
        gift: {
          ...base,
          country: 'scotland',
          giftType,
          design: { ...base.design, scottishConnection: connection },
        },
        locale: 'en',
      }),
    );
    assert.equal(seen.culture.giftType, giftType);
    assert.equal(seen.culture.giftLanguage, 'es');
    assert.equal(seen.culture.compactSummary, false);
    assert.equal(!!seen['scotland-story'], giftType === 'tartan');
  }
});
void test('created collections preserve local variant metadata while merging an existing shared record once', () => {
  const { mergeCreatedGifts } = compile('lib/created-gifts.ts');
  const local = {
    id: 'local',
    sharedId: 'shared',
    created: 100,
    input: { country: 'india', giftType: 'sari', meetingPlace: 'School' },
    design: {},
  };
  const remote = {
    id: 'shared',
    created: 150,
    country: 'india',
    giftType: 'sari',
    design: {},
  };
  const entries = mergeCreatedGifts(
    [local],
    [remote, { ...remote, id: 'remote-only', created: 200 }],
  );
  assert.deepEqual(
    entries.map((entry) => entry.id),
    ['remote-only', 'local'],
  );
  assert.equal(entries[1].local.input.giftType, 'sari');
  assert.equal(entries[1].cloud.giftType, 'sari');
});

void test('Talavera retains single and repeating tile views with a pattern download control', () => {
  const html = renderArt({ ...base, country: 'mexico', giftType: 'talavera' });
  assert.match(html, /cultural-talavera/);
  assert.match(html, /One pattern/);
  assert.match(html, /Unfold/);
  assert.match(html, /Save wallpaper/);
  assert.doesNotMatch(html, /cultural-sari/);
});

void test('Daruma eye filling is available only on an editable copy and fulfilled progress is restored', () => {
  const daruma = { ...base, country: 'japan', giftType: 'daruma' };
  assert.doesNotMatch(renderArt(daruma), /daruma-progress-note/);
  assert.match(
    renderArt(daruma, { onDarumaComplete: async () => {} }),
    /daruma-progress-note/,
  );
  const completed = renderArt(
    {
      ...daruma,
      daruma: {
        status: 'fulfilled',
        pupil: { x: 0.35, y: 0.38, r: 0.02 },
        fulfilledAt: 1700000000000,
      },
    },
    { onDarumaComplete: async () => {} },
  );
  assert.match(completed, /daruma-fulfilled-badge/);
  assert.doesNotMatch(completed, /daruma-progress-note/);
  const creature = renderArt({
    ...base,
    country: 'japan',
    giftType: 'creature',
  });
  assert.match(creature, /cultural-kind-creature/);
  assert.match(creature, /<img[^>]*src="blob:private-image"/);
  assert.doesNotMatch(creature, /daruma-progress-note|daruma-fulfilled-badge/);
});

void test('created detail can reuse the compact name and meaning summary without changing received descriptions', () => {
  renderToStaticMarkup(
    React.createElement(CollectionGiftDescription, {
      gift: { ...base, country: 'japan', giftType: 'kanji' },
      locale: 'en',
      compactSummary: true,
      place: 'School exchange',
    }),
  );
  assert.equal(seen.culture.compactSummary, true);
  assert.equal(seen.culture.name, base.name);
  assert.equal(seen.culture.place, 'School exchange');
  assert.equal(seen.culture.design, base.design);
  assert.equal(seen.culture.giftLanguage, base.language);
});
