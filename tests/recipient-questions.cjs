/* oxlint-disable typescript/no-require-imports -- Verify the actual guide events and curated copy without a browser or network. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript'),
  Module = require('node:module'),
  React = require('react');
const { renderToStaticMarkup } = require('react-dom/server'),
  root = path.resolve(__dirname, '..');
function loader(react = React) {
  const cache = new Map();
  return function compile(relative) {
    if (cache.has(relative)) return cache.get(relative);
    const file = path.join(root, relative),
      unit = new Module(file);
    unit.require = (name) => {
      if (name === 'react') return react;
      if (name.endsWith('.css')) return {};
      if (name.startsWith('@/'))
        return compile(name.slice(2) + (name.endsWith('.json') ? '' : '.ts'));
      if (name.startsWith('.')) {
        const base = path.relative(
          root,
          path.resolve(path.dirname(file), name),
        );
        return compile(base + (name.endsWith('.json') ? '' : '.ts'));
      }
      return require(name);
    };
    if (relative.endsWith('.json')) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      cache.set(relative, data);
      return data;
    }
    unit._compile(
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
    cache.set(relative, unit.exports);
    return unit.exports;
  };
}
const compile = loader(),
  { recipientQuestions, recipientQuestionFields, focusedRecipientQuestion } =
    compile('lib/recipient-questions.ts');
void test('all five languages cover the same short recipient questions, including pronunciation and optional cultural roots', () => {
  assert.deepEqual(
    Object.keys(recipientQuestions).sort((a, b) => a.localeCompare(b)),
    ['en', 'es', 'hi', 'ja', 'pt'],
  );
  for (const copy of Object.values(recipientQuestions)) {
    assert.ok(copy.help && copy.askIn && copy.language);
    assert.deepEqual(
      Object.keys(copy.questions).sort((a, b) => a.localeCompare(b)),
      [...recipientQuestionFields].sort((a, b) => a.localeCompare(b)),
    );
    for (const question of Object.values(copy.questions))
      assert.ok(
        typeof question === 'string' &&
          question.length > 3 &&
          question.length < 160,
      );
  }
  assert.match(
    recipientQuestions.en.questions.pronunciation,
    /pronounce.*name/,
  );
  assert.match(recipientQuestions.en.questions.photo, /May I use.*photo/);
  assert.notEqual(
    recipientQuestions.en.questions.goal,
    recipientQuestions.en.questions.wish,
  );
});
void test('focus follows the nearest explicit field without interpreting self-profile or unrelated controls as recipient data', () => {
  for (const field of recipientQuestionFields) {
    let selector;
    assert.equal(
      focusedRecipientQuestion({
        closest: (value) => {
          selector = value;
          return { dataset: { recipientQuestion: field } };
        },
      }),
      field,
    );
    assert.equal(selector, '[data-recipient-question]');
  }
  for (const target of [
    null,
    {},
    { closest: () => null },
    { closest: () => ({ dataset: { recipientQuestion: 'profile' } }) },
  ])
    assert.equal(focusedRecipientQuestion(target), undefined);
});
void test('the real guide starts with a localized accessible help button and hides the selector and utterance', () => {
  const Guide = compile('components/recipient-question-guide.tsx').default;
  for (const locale of Object.keys(recipientQuestions)) {
    const html = renderToStaticMarkup(
      React.createElement(Guide, {
        locale,
        language: 'en',
        onLanguageChange: () => {},
        disabled: locale === 'pt',
      }),
    );
    assert.ok(html.includes(recipientQuestions[locale].help));
    assert.match(html, /type="button"/);
    assert.match(html, /aria-expanded="false"/);
    assert.match(html, /aria-controls="[^"]+-panel"/);
    assert.match(html, /id="[^"]+-panel" hidden=""/);
    assert.doesNotMatch(html, /<select|<option|aria-live=/);
    assert.ok(!html.includes(recipientQuestions.en.questions.name));
    if (locale === 'pt') assert.match(html, /disabled=""/);
  }
});
void test('changing question language and focused field updates only the guide; cleanup detaches its form listener', () => {
  let focus,
    removed = false,
    cleanup,
    runEffect = true;
  let stateCursor = 0;
  const state = { field: 'name', open: false, language: 'en' },
    form = {
      addEventListener: (type, listener) => {
        assert.equal(type, 'focusin');
        focus = listener;
      },
      removeEventListener: (type, listener) => {
        removed = type === 'focusin' && listener === focus;
      },
    };
  const panel = {
    closest: (selector) => {
      assert.equal(selector, 'fieldset');
      return form;
    },
  };
  const fakeReact = {
    ...React,
    useId: () => 'guide',
    useRef: () => ({ current: panel }),
    useState: () => {
      const key = stateCursor++ === 0 ? 'field' : 'open';
      return [
        state[key],
        (next) => {
          state[key] = typeof next === 'function' ? next(state[key]) : next;
        },
      ];
    },
    useEffect: (effect) => {
      if (runEffect) cleanup = effect();
    },
  };
  const Guide = loader(fakeReact)(
    'components/recipient-question-guide.tsx',
  ).default;
  const unchanged = {
    name: 'Alice',
    country: 'JP',
    displayLanguage: 'ja',
    spokenLanguage: 'ar-SA',
    giftLanguage: 'pt',
    bio: 'A private profile',
  };
  const before = JSON.stringify(unchanged),
    props = () => ({
      locale: 'ja',
      language: state.language,
      onLanguageChange: (language) => {
        state.language = language;
      },
    });
  function find(node, type) {
    if (!node || typeof node !== 'object') return undefined;
    if (node.type === type) return node;
    for (const child of React.Children.toArray(node.props?.children)) {
      const match = find(child, type);
      if (match) return match;
    }
    return undefined;
  }
  const render = () => {
    stateCursor = 0;
    return Guide(props());
  };
  let tree = render();
  assert.equal(find(tree, 'select'), undefined);
  assert.equal(find(tree, 'p'), undefined);
  const toggle = find(tree, 'button');
  assert.equal(toggle.props['aria-expanded'], false);
  assert.equal(toggle.props['aria-controls'], 'guide-panel');
  toggle.props.onClick();
  tree = render();
  assert.equal(find(tree, 'button').props['aria-expanded'], true);
  assert.equal(find(tree, 'select').props['aria-label'], '質問の言語');
  assert.equal(
    find(tree, 'p').props.children,
    recipientQuestions.en.questions.name,
  );
  runEffect = false;
  find(tree, 'select').props.onChange({ target: { value: 'es' } });
  focus({
    target: { closest: () => ({ dataset: { recipientQuestion: 'likes' } }) },
  });
  tree = render();
  assert.equal(
    find(tree, 'p').props.children,
    recipientQuestions.es.questions.likes,
  );
  find(tree, 'select').props.onChange({ target: { value: 'xx' } });
  assert.equal(state.language, 'es');
  focus({ target: { closest: () => null } });
  assert.equal(state.field, 'likes');
  find(tree, 'button').props.onClick();
  tree = render();
  assert.equal(find(tree, 'select'), undefined);
  assert.equal(find(tree, 'p'), undefined);
  focus({
    target: { closest: () => ({ dataset: { recipientQuestion: 'wish' } }) },
  });
  find(tree, 'button').props.onClick();
  tree = render();
  assert.equal(
    find(tree, 'p').props.children,
    recipientQuestions.es.questions.wish,
  );
  assert.equal(find(tree, 'p').props.lang, 'es');
  assert.equal(find(tree, 'p').props['aria-live'], 'polite');
  assert.equal(find(tree, 'select').props.value, 'es');
  assert.equal(JSON.stringify(unchanged), before);
  cleanup();
  assert.equal(removed, true);
});
void test('Home binds question language to its own UI state and leaves global, spoken and gift language handlers intact', () => {
  const source = fs.readFileSync(path.join(root, 'app/page.tsx'), 'utf8'),
    tree = ts.createSourceFile(
      'page.tsx',
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
  let guide;
  function visit(node) {
    if (
      ts.isJsxSelfClosingElement(node) &&
      node.tagName.getText(tree) === 'RecipientQuestionGuide'
    )
      guide = node;
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(guide);
  const attrs = Object.fromEntries(
    guide.attributes.properties
      .filter(ts.isJsxAttribute)
      .map((attr) => [
        attr.name.getText(tree),
        attr.initializer?.getText(tree),
      ]),
  );
  assert.equal(attrs.language, '{questionLanguage || locale}');
  assert.equal(attrs.onLanguageChange, '{setQuestionLanguage}');
  assert.equal(attrs.locale, '{locale}');
  assert.match(
    source,
    /\[questionLanguage, setQuestionLanguage\] = useState<Locale>\(\)/,
  );
  assert.match(
    source,
    /onSpokenLanguageChange=\{\((\w+)\) =>\s*patch\('spokenLanguage', \1\)/,
  );
  assert.doesNotMatch(
    source,
    /data-recipient-question="country"|<CountrySelect/,
  );
  assert.match(source, /inputFields\.wish &&/);
  assert.match(source, /question="goal"/);
});
