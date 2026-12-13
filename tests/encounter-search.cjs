/* oxlint-disable typescript/no-require-imports -- Exercise local-only matching and the actual collection search handlers without network or storage. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  vm = require('node:vm'),
  ts = require('typescript'),
  React = require('react');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const unit = new Module(file);
  unit.require = (name) => {
    if (name === './keepsakes') return { idPattern: /^[a-f0-9]{32}$/ };
    if (name === './i18n')
      return {
        isLocale: (value) => ['en', 'ja', 'es', 'pt', 'hi'].includes(value),
      };
    const filename = path.resolve(path.dirname(file), name);
    return load(filename.endsWith('.json') ? filename : filename + '.ts');
  };
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  cache.set(file, unit.exports);
  return unit.exports;
}
const { filterEncounterPeople } = load(path.resolve('lib/encounter-search.ts'));
const { peopleUI } = load(path.resolve('lib/people-ui.ts'));
const { collectionMessages } = load(path.resolve('lib/collection-i18n.ts'));
const { encounterCountryLabel } = load(path.resolve('lib/encounter-view.ts'));
const records = [
  {
    id: 'mexico',
    name: 'José',
    country: 'MX',
    likes: 'Cats & music',
    bio: 'Astronomy club',
    wish: 'Learn languages',
    place: 'AFS exchange',
    notes: 'Send a postcard',
    created: 1,
  },
  {
    id: 'japan',
    name: 'はな',
    country: '日本',
    likes: '猫',
    bio: '美術部',
    place: '学校',
    notes: '',
    created: 2,
  },
  {
    id: 'scotland',
    name: 'Alex',
    country: 'GB-SCT',
    likes: 'The sea',
    place: 'Library',
    created: 3,
  },
  {
    id: 'trinidad',
    name: 'Morgan',
    country: 'Trinidad & Tobago',
    likes: 'Drums',
    created: 4,
  },
];
const ids = (query, values = records) =>
  filterEncounterPeople(values, query).map((person) => person.id);
void test('friends can be found by every saved text field, with combined keywords across fields', () => {
  for (const query of [
    'jose',
    'cats',
    'Astronomy',
    'languages',
    'AFS',
    'postcard',
    'Mexico cats',
    'jose astronomy postcard',
  ])
    assert.deepEqual(ids(query), ['mexico'], query);
  assert.deepEqual(ids('Mexico drums'), []);
  assert.deepEqual(ids('学校 猫'), ['japan']);
  assert.deepEqual(ids('unknown friend'), []);
});
void test('country search understands codes, all five display languages and common kana aliases independently of page language', () => {
  for (const query of [
    'MX',
    'México',
    'Mexico',
    'メキシコ',
    'めきしこ',
    'मैक्सिको',
  ])
    assert.deepEqual(ids(query), ['mexico'], query);
  for (const query of [
    'JP',
    'Japan',
    'Japão',
    'Japón',
    'にっぽん',
    'ニホン',
    'भारत',
  ]) {
    if (query === 'भारत')
      assert.deepEqual(
        ids(query, [{ id: 'india', name: 'Jamie', country: 'IN' }]),
        ['india'],
      );
    else assert.deepEqual(ids(query), ['japan'], query);
  }
  for (const query of [
    'GB-SCT',
    'Escocia',
    'Escócia',
    'すこっとらんど',
    'स्कॉटलैंड',
  ])
    assert.deepEqual(ids(query), ['scotland'], query);
  for (const query of ['T&T', 'Trinidad Tobago', 'トリニダードトバゴ'])
    assert.deepEqual(ids(query), ['trinidad'], query);
});
void test('matching ignores Latin accents, width, case and kana script but preserves non-Latin vowel distinctions', () => {
  assert.deepEqual(ids('  ＪＯＳＥ　ＭＥＸＩＣＯ  '), ['mexico']);
  assert.deepEqual(ids('ハナ'), ['japan']);
  const people = [
    { name: 'किरण', id: 'i' },
    { name: 'करण', id: 'a' },
  ];
  assert.deepEqual(ids('किरण', people), ['i']);
});
void test('blank or cleared searches restore the same ordered collection without mutation or matching across field boundaries', () => {
  const before = structuredClone(records);
  for (const query of ['', '   ', '\t\n'])
    assert.equal(filterEncounterPeople(records, query), records);
  assert.deepEqual(ids('a'), ['mexico', 'japan', 'scotland', 'trinidad']);
  assert.deepEqual(
    ids('annabelle', [{ id: 'separate', name: 'Anna', likes: 'belle' }]),
    [],
  );
  assert.deepEqual(ids('Alex postcard'), []);
  assert.deepEqual(records, before);
});
function collectionView(locale = 'en') {
  const file = 'components/keepsake-ui.tsx',
    text = fs.readFileSync(file, 'utf8');
  const tree = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const panel = tree.statements.find(
    (node) =>
      ts.isFunctionDeclaration(node) && node.name?.text === 'CollectionPanel',
  );
  assert.ok(panel);
  const source = panel.getText(tree).replace(/^export /, '');
  const states = [],
    refs = [];
  let cursor = 0,
    refCursor = 0;
  const noop = () => {};
  const symbol = (name) =>
    function SearchMarker() {
      return React.createElement('span', { 'data-test': name });
    };
  const context = {
    require,
    exports: {},
    useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = index === 2 ? records : initial;
      return [
        states[index],
        (value) => {
          states[index] =
            typeof value === 'function' ? value(states[index]) : value;
        },
      ];
    },
    useRef(initial) {
      return (refs[refCursor++] ||= { current: initial });
    },
    useCallback: (callback) => callback,
    useEffect: noop,
    keepsakeMessages: Object.fromEntries(
      ['en', 'ja', 'es', 'pt', 'hi'].map((l) => [l, {}]),
    ),
    collectionMessages,
    peopleUI,
    filterEncounterPeople,
    encounterCountryLabel,
    EncounterMap: symbol('map'),
    PrivatePortrait: symbol('portrait'),
    EncounterPersonProfile: symbol('profile'),
    Globe: symbol('globe'),
    MapPin: symbol('place'),
    ArrowRight: symbol('arrow'),
    Trash2: symbol('delete'),
    Search: symbol('search'),
    X: symbol('clear'),
    Dialog: symbol('dialog'),
    DialogContent: symbol('dialog-content'),
    DialogTitle: symbol('title'),
    DialogDescription: symbol('description'),
  };
  vm.runInNewContext(
    ts.transpileModule(source + '\nexports.Panel = CollectionPanel;', {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
    context,
  );
  function elements(node, result = []) {
    if (Array.isArray(node)) node.forEach((child) => elements(child, result));
    else if (React.isValidElement(node)) {
      result.push(node);
      elements(node.props.children, result);
    }
    return result;
  }
  const render = () => {
    cursor = 0;
    refCursor = 0;
    return elements(context.exports.Panel({ locale, onUse: noop }));
  };
  const input = () =>
    render().find(
      (node) => node.type === 'input' && node.props.type === 'search',
    );
  const type = (query) =>
    input().props.onChange({ currentTarget: { value: query } });
  const mapRecords = () =>
    render().find((node) => node.type === context.EncounterMap).props.records;
  return { render, input, type, mapRecords };
}
void test('one live search bar filters map and list identically; clearing restores contacts and never changes them', () => {
  const before = structuredClone(records),
    panel = collectionView();
  assert.equal(
    panel
      .render()
      .filter((node) => node.type === 'input' && node.props.type === 'search')
      .length,
    1,
  );
  panel.type('Mexico cats');
  assert.deepEqual(
    panel.mapRecords().map((record) => record.id),
    ['mexico'],
  );
  const list = panel
    .render()
    .find((node) => node.type === 'button' && node.props.children === 'List');
  list.props.onClick();
  assert.deepEqual(
    panel
      .render()
      .filter((node) => node.type === 'article')
      .map((node) => node.key),
    ['mexico'],
  );
  panel
    .render()
    .find(
      (node) =>
        node.type === 'button' &&
        node.props['aria-label'] === peopleUI.en.clearSearch,
    )
    .props.onClick();
  assert.equal(panel.input().props.value, '');
  assert.deepEqual(
    panel
      .render()
      .filter((node) => node.type === 'article')
      .map((node) => node.key),
    records.map((record) => record.id),
  );
  assert.deepEqual(records, before);
});
void test('all five languages have accessible search and clear labels plus an announced empty result in both views', () => {
  for (const locale of ['en', 'ja', 'es', 'pt', 'hi']) {
    const panel = collectionView(locale);
    assert.equal(panel.input().props['aria-label'], peopleUI[locale].search);
    panel.type('not-a-real-friend');
    assert.equal(panel.mapRecords().length, 0);
    assert.ok(
      panel
        .render()
        .some(
          (node) =>
            node.type === 'output' &&
            node.props.children === collectionMessages[locale].noMatches,
        ),
    );
    assert.ok(
      panel
        .render()
        .some(
          (node) => node.props['aria-label'] === peopleUI[locale].clearSearch,
        ),
    );
    panel
      .render()
      .find(
        (node) =>
          node.type === 'button' &&
          node.props.children === peopleUI[locale].list,
      )
      .props.onClick();
    assert.ok(
      panel
        .render()
        .some(
          (node) =>
            node.type === 'output' &&
            node.props.children === collectionMessages[locale].noMatches,
        ),
    );
  }
});
