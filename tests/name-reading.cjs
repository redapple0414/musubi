/* oxlint-disable typescript/no-require-imports -- Exercise actual language-switch handlers with isolated React state and mocked translations. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const root = path.resolve(__dirname, '..');
const international = fs.existsSync(
  path.join(root, 'components/gift-culture.tsx'),
);
function view({
  compactSummary = true,
  meaning = '希望',
  omitReading = false,
  locale = 'ja',
  reading = 'はな',
  giftLanguage = 'ja',
} = {}) {
  const state = [],
    refs = [],
    cleanups = [],
    calls = [];
  let cursor = 0;
  const fakeReact = {
    ...React,
    useState(initial) {
      const slot = cursor++;
      if (!(slot in state))
        state[slot] = typeof initial === 'function' ? initial() : initial;
      return [
        state[slot],
        (value) => {
          state[slot] =
            typeof value === 'function' ? value(state[slot]) : value;
        },
      ];
    },
    useRef(initial) {
      const slot = cursor++;
      return (refs[slot] ||= { current: initial });
    },
    useId() {
      return 'name-reading-' + cursor++;
    },
    useEffect(effect) {
      const slot = cursor++;
      if (!(slot in refs)) {
        refs[slot] = true;
        cleanups.push(effect());
      }
    },
  };
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    if (file.endsWith('.json'))
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    const unit = new Module(file);
    unit.require = (name) => {
      if (name === 'react') return fakeReact;
      if (name.endsWith('.css')) return {};
      if (name === '@/lib/description-translation')
        return {
          translateDescriptionBundle(texts, source, target, kinds) {
            return new Promise((resolve, reject) =>
              calls.push({ texts, source, target, kinds, resolve, reject }),
            );
          },
        };
      if (name.startsWith('@/') || name.startsWith('.')) {
        const base = name.startsWith('@/')
          ? path.join(root, name.slice(2))
          : path.resolve(path.dirname(file), name);
        const resolved = [
          base,
          base + '.ts',
          base + '.tsx',
          base + '.json',
        ].find(
          (candidate) =>
            fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
        );
        if (!resolved) throw new Error('Missing module: ' + name);
        return load(resolved);
      }
      return require(name);
    };
    unit._compile(
      ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      }).outputText,
      file,
    );
    cache.set(file, unit.exports);
    return unit.exports;
  }
  const sourceFile = international
    ? 'components/gift-culture.tsx'
    : 'components/gift-summary.tsx';
  const exports = load(path.join(root, sourceFile));
  const Component = international ? exports.GiftCulture : exports.default;
  const design = {
    ...(omitReading ? {} : { reading }),
    meaning,
    kanji: '花奈',
    recipientStory: '',
    giverStory: '',
  };
  const before = structuredClone(design);
  const props = {
    name: 'Hana Original',
    country: 'japan',
    giftType: 'kanji',
    locale,
    giftLanguage,
    language: giftLanguage,
    design,
    compactSummary,
  };
  const inner = Component(props);
  function elements(node, result = []) {
    if (Array.isArray(node)) node.forEach((child) => elements(child, result));
    else if (React.isValidElement(node)) {
      result.push(node);
      elements(node.props.children, result);
    }
    return result;
  }
  function render() {
    cursor = 0;
    return elements(inner.type(inner.props));
  }
  function choose(target) {
    const select = render().find((node) => node.type === 'select');
    assert.ok(select, 'gift explanations have a language selector');
    select.props.onChange({ currentTarget: { value: target } });
  }
  const text = (value) =>
    render().some((node) => node.props.children === value);
  return {
    render,
    choose,
    text,
    calls,
    design,
    before,
    props,
    Component,
    unmount: () => cleanups.forEach((cleanup) => cleanup?.()),
  };
}
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

void test('gift display language changes the phonetic reading and meaning together, preserves identity, and restores the original', async () => {
  for (const compactSummary of [true, false]) {
    const panel = view({ compactSummary });
    assert.equal(panel.calls.length, 0);
    let previousReading = 'はな',
      previousMeaning = '希望';
    for (const [target, reading, meaning] of [
      ['en', 'Hana', 'Hope'],
      ['es', 'Hana', 'Esperanza'],
      ['pt', 'Hana', 'Esperança'],
      ['hi', 'हाना', 'आशा'],
    ]) {
      panel.choose(target);
      const request = panel.calls.at(-1);
      assert.deepEqual(request.texts, ['はな', '希望']);
      assert.deepEqual(request.kinds, ['reading', 'description']);
      assert.equal(request.source, 'ja');
      assert.equal(request.target, target);
      assert.ok(panel.text(previousReading));
      assert.ok(panel.text(previousMeaning));
      request.resolve([reading, meaning]);
      await settle();
      assert.ok(panel.text(reading));
      assert.ok(panel.text(meaning));
      assert.ok(panel.text('Hana Original'));
      if (compactSummary) {
        assert.ok(panel.text('相手の名前'));
        assert.ok(panel.text('名前の読み方'));
      } else assert.ok(panel.text('読み方'));
      previousReading = reading;
      previousMeaning = meaning;
    }
    const count = panel.calls.length;
    panel.choose('ja');
    assert.equal(panel.calls.length, count);
    assert.ok(panel.text('はな'));
    assert.ok(panel.text('希望'));
    assert.deepEqual(panel.design, panel.before);
    const changed = panel.Component({
      ...panel.props,
      design: { ...panel.design, reading: 'みき' },
    });
    assert.notEqual(changed.key, panel.Component(panel.props).key);
  }
});

void test('identity labels and name stay in the base locale while the reading value follows gift display language', async () => {
  const panel = view({ locale: 'en' });
  const initial = panel.render();
  const toolbar = initial.findIndex(
    (node) => node.props.className === 'gift-content-language-toolbar',
  );
  const summary = initial.findIndex((node) => node.type === 'dl');
  assert.ok(toolbar >= 0 && toolbar < summary);
  assert.equal(initial.filter((node) => node.type === 'select').length, 1);
  assert.ok(panel.text('Gift display language'));
  panel.choose('hi');
  panel.calls[0].resolve(['हाना', 'आशा']);
  await settle();
  assert.ok(panel.text('Their name'));
  assert.ok(panel.text('Name pronunciation'));
  assert.ok(panel.text('Hana Original'));
  assert.ok(panel.text('हाना'));
  assert.ok(!panel.text('नाम का उच्चारण'));
});

void test('stale, failed and malformed translations never partially replace the last committed reading and meaning', async () => {
  const panel = view();
  panel.choose('hi');
  const old = panel.calls.at(-1);
  panel.choose('es');
  const latest = panel.calls.at(-1);
  latest.resolve(['Hana', 'Esperanza']);
  await settle();
  old.resolve(['हाना', 'आशा']);
  await settle();
  assert.ok(panel.text('Hana'));
  assert.ok(panel.text('Esperanza'));
  assert.ok(!panel.text('हाना'));
  panel.choose('pt');
  panel.calls.at(-1).reject(new Error('Translation unavailable'));
  await settle();
  assert.ok(panel.text('Hana'));
  assert.ok(panel.text('Esperanza'));
  const retry = panel.render().find((node) => node.type === 'button');
  assert.ok(retry);
  retry.props.onClick();
  panel.calls.at(-1).resolve(['Hana', 'Esperança']);
  await settle();
  for (const invalid of [[], ['', 'Hope'], ['はな', 'Hope']]) {
    panel.choose('en');
    panel.calls.at(-1).resolve(invalid);
    await settle();
    assert.ok(panel.text('Hana'));
    assert.ok(panel.text('Esperança'));
    assert.ok(!panel.text('Hope'));
  }
  panel.choose('hi');
  const pending = panel.calls.at(-1);
  panel.choose('ja');
  pending.resolve(['हाना', 'आशा']);
  await settle();
  assert.ok(panel.text('はな'));
  assert.ok(panel.text('希望'));
  assert.deepEqual(panel.design, panel.before);
});

void test('a legacy reading-only gift still offers language switching without an empty meaning row', async () => {
  for (const compactSummary of [true, false]) {
    const panel = view({ meaning: '', compactSummary });
    assert.ok(panel.text('はな'));
    panel.choose('en');
    assert.deepEqual(panel.calls[0].texts, ['はな']);
    assert.deepEqual(panel.calls[0].kinds, ['reading']);
    panel.calls[0].resolve(['Hana']);
    await settle();
    assert.ok(panel.text('Hana'));
    assert.equal(
      panel
        .render()
        .filter((node) => node.props.className === 'gift-description-row')
        .length,
      0,
    );
    panel.choose('ja');
    assert.ok(panel.text('はな'));
    assert.equal(panel.design.meaning, '');
  }
});

void test('a legacy English gift with kana reading corrects only its displayed value once and keeps its source intact', async () => {
  const panel = view({ giftLanguage: 'en', locale: 'en', meaning: 'Hope' });
  panel.render();
  assert.equal(panel.calls.length, 1);
  assert.equal(panel.calls[0].source, 'en');
  assert.equal(panel.calls[0].target, 'en');
  assert.deepEqual(panel.calls[0].kinds, ['reading', 'description']);
  panel.calls[0].resolve(['Hana', 'Hope']);
  await settle();
  assert.ok(panel.text('Hana'));
  assert.ok(panel.text('Hope'));
  panel.render();
  assert.equal(panel.calls.length, 1);
  assert.deepEqual(panel.design, panel.before);
});

void test('correct initial reading scripts never request an automatic translation', () => {
  for (const [giftLanguage, reading] of [
    ['ja', 'ハーナ'],
    ['en', 'Hana'],
    ['es', 'Hana'],
    ['pt', 'Hana'],
    ['hi', 'हाना'],
  ]) {
    const panel = view({ giftLanguage, reading });
    panel.render();
    assert.equal(panel.calls.length, 0);
    assert.ok(panel.text(reading));
  }
});

void test('a reading-only gift with no declared language uses the selected initial locale for its displayed reading', async () => {
  const panel = view({ giftLanguage: '', locale: 'en', meaning: '' });
  panel.render();
  assert.equal(panel.calls.length, 1);
  assert.equal(panel.calls[0].source, undefined);
  assert.equal(panel.calls[0].target, 'en');
  assert.deepEqual(panel.calls[0].texts, ['はな']);
  panel.calls[0].resolve(['Hana']);
  await settle();
  assert.ok(panel.text('Hana'));
  assert.deepEqual(panel.design, panel.before);
});

void test('legacy records missing the reading field still translate their existing meaning', async () => {
  const panel = view({ omitReading: true });
  panel.choose('en');
  assert.deepEqual(panel.calls[0].texts, ['希望']);
  assert.deepEqual(panel.calls[0].kinds, ['description']);
  panel.calls[0].resolve(['Hope']);
  await settle();
  assert.ok(panel.text('Hope'));
  assert.deepEqual(panel.design, panel.before);
});

void test('unmounting ignores late reading and description changes', async () => {
  const panel = view();
  panel.choose('en');
  panel.unmount();
  panel.calls[0].resolve(['Hana', 'Hope']);
  await settle();
  assert.ok(panel.text('希望'));
  assert.ok(panel.text('はな'));
  assert.ok(!panel.text('Hope'));
});
