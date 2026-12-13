/* oxlint-disable typescript/no-require-imports -- Exercise the actual detail action with isolated React hooks and no browser or network. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  Module = require('node:module'),
  ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
function compile(file, imports = {}) {
  const unit = new Module(file);
  unit.require = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    if (name.endsWith('.css')) return {};
    return require(name);
  };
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
  return unit.exports;
}
const { createdGiftCopy } = compile('lib/created-gift-copy.ts');
const Dialog = ({ open, children }) =>
  open ? React.createElement('section', { role: 'dialog' }, children) : null;
const dialogParts = {
  Dialog,
  DialogContent: ({ children }) => React.createElement('div', null, children),
  DialogTitle: ({ children }) => React.createElement('h2', null, children),
  DialogDescription: ({ children }) => React.createElement('p', null, children),
};
function setup(deletion = async () => {}) {
  let owner = 'original-owner',
    cursor = 0,
    navigations = 0,
    menuOpen = false;
  const hooks = [],
    calls = [],
    effects = [];
  const fakeReact = {
    useState(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = initial;
      return [
        hooks[index],
        (next) => {
          hooks[index] = next;
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = { current: initial };
      return hooks[index];
    },
    useEffect(effect) {
      effects.push(effect);
    },
  };
  const Action = compile('components/created-gift-delete-action.tsx', {
    react: fakeReact,
    './ui/dialog': dialogParts,
    './ui/dropdown-menu': {
      DropdownMenu: ({ children }) =>
        React.createElement('div', null, children),
      DropdownMenuTrigger: ({ children, ...props }) =>
        React.createElement(
          'button',
          {
            ...props,
            onClick: () => {
              menuOpen = !menuOpen;
            },
          },
          children,
        ),
      DropdownMenuContent: ({ children }) =>
        menuOpen ? React.createElement('div', null, children) : null,
      DropdownMenuItem: ({ children, onClick, ...props }) =>
        React.createElement(
          'button',
          {
            ...props,
            onClick: () => {
              menuOpen = false;
              onClick();
            },
          },
          children,
        ),
    },
    '@/lib/created-gift-copy': { createdGiftCopy },
    '@/lib/keepsakes': { collectionKey: () => owner },
    '@/lib/created-gift-delete': {
      deleteCreatedGift: async (entry) => {
        calls.push(entry);
        await deletion();
      },
    },
  }).default;
  const entry = { id: 'local-gift', created: 123, local: { id: 'local-gift' } };
  const render = () => {
    cursor = 0;
    const result = Action({
      entry,
      locale: 'en',
      onDeleted: () => {
        navigations++;
      },
    });
    effects.splice(0).forEach((effect) => effect());
    return result;
  };
  function buttons(element) {
    const found = [];
    function visit(node) {
      if (!React.isValidElement(node)) return;
      if (typeof node.type === 'function') {
        visit(node.type(node.props));
        return;
      }
      if (node.type === 'button') found.push(node);
      React.Children.forEach(node.props.children, visit);
    }
    visit(element);
    return found;
  }
  function dialog(element) {
    let found;
    function visit(node) {
      if (!React.isValidElement(node)) return;
      if (node.type === Dialog) found = node;
      React.Children.forEach(node.props.children, visit);
    }
    visit(element);
    return found;
  }
  return {
    render,
    dialog,
    buttons,
    calls,
    entry,
    navigations: () => navigations,
    changeOwner: () => {
      owner = 'new-owner';
    },
    openConfirmation: () => {
      buttons(render())[0].props.onClick();
      buttons(render()).at(-1).props.onClick();
    },
  };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));
void test('created cards only open gifts; deletion and feedback are absent from the gallery and feedback is absent from created detail', () => {
  const gallery = fs.readFileSync(
      'components/created-gift-collection.tsx',
      'utf8',
    ),
    detail = fs.readFileSync('components/created-gift-view.tsx', 'utf8');
  assert.doesNotMatch(
    gallery,
    /created-gift-delete"|Trash2|deleteCreatedGift|onDelete=/,
  );
  assert.match(gallery, /className="created-gift-open"/);
  assert.doesNotMatch(detail, /FeedbackButton|result-feedback/);
  assert.match(detail, /<CreatedGiftDeleteAction/);
  assert.doesNotMatch(detail, /<h1 className="sr-only">/);
  assert.equal((detail.match(/<h1>/g) || []).length, 1);
  const navigation = detail.slice(
    detail.indexOf('className="created-gift-navigation back-title-row"'),
    detail.indexOf('{busy ? ('),
  );
  assert.ok(navigation.indexOf('<NativeLink') < navigation.indexOf('<h1>'));
  assert.ok(
    navigation.indexOf('<h1>') < navigation.indexOf('<CreatedGiftDeleteAction'),
  );
  assert.doesNotMatch(
    detail,
    /className="collection-gift-heading"|className="result-head"/,
  );
  assert.match(detail, /location\.replace\('\/created\?lang='/);
});
void test('detail deletion needs confirmation, keeps the exact gift target, and navigates only after success', async () => {
  let finish;
  const action = setup(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const initial = action.render();
  assert.equal(action.buttons(initial).length, 1);
  assert.equal(action.buttons(initial)[0].props['aria-label'], 'Gift options');
  assert.doesNotMatch(renderToStaticMarkup(initial), /Copies already saved/);
  action.buttons(initial)[0].props.onClick();
  assert.equal(action.calls.length, 0);
  assert.match(renderToStaticMarkup(action.render()), /Remove from collection/);
  action.buttons(action.render()).at(-1).props.onClick();
  const confirmed = action.render();
  assert.match(
    renderToStaticMarkup(confirmed),
    /Copies already saved by recipients will remain/,
  );
  action.buttons(confirmed).at(-1).props.onClick();
  action.buttons(confirmed).at(-1).props.onClick();
  assert.deepEqual(action.calls, [action.entry]);
  action.dialog(action.render()).props.onOpenChange(false);
  assert.equal(action.dialog(action.render()).props.open, true);
  assert.equal(action.navigations(), 0);
  assert.ok(
    action.buttons(action.render()).every((button) => button.props.disabled),
  );
  finish();
  await flush();
  assert.equal(action.navigations(), 1);
});
void test('cancel and failed deletion keep the detail available and allow retry; changing collection blocks deletion', async () => {
  let fail = true;
  const action = setup(async () => {
    if (fail) throw new Error('server');
  });
  action.openConfirmation();
  action.buttons(action.render()).at(-2).props.onClick();
  assert.equal(action.calls.length, 0);
  assert.equal(action.buttons(action.render()).length, 1);
  action.openConfirmation();
  action.buttons(action.render()).at(-1).props.onClick();
  await flush();
  assert.equal(action.navigations(), 0);
  assert.match(renderToStaticMarkup(action.render()), /role="alert"/);
  fail = false;
  action.buttons(action.render()).at(-1).props.onClick();
  await flush();
  assert.equal(action.navigations(), 1);
  const changed = setup();
  changed.openConfirmation();
  changed.changeOwner();
  changed.buttons(changed.render()).at(-1).props.onClick();
  await flush();
  assert.equal(changed.calls.length, 0);
  assert.equal(changed.navigations(), 0);
  assert.match(renderToStaticMarkup(changed.render()), /role="alert"/);
});

void test('Escape or backdrop dismissal closes the confirmation without deleting any data', () => {
  const action = setup();
  action.openConfirmation();
  assert.equal(action.dialog(action.render()).props.open, true);
  assert.match(renderToStaticMarkup(action.render()), /role="dialog"/);
  action.dialog(action.render()).props.onOpenChange(false);
  assert.equal(action.dialog(action.render()).props.open, false);
  assert.doesNotMatch(renderToStaticMarkup(action.render()), /role="dialog"/);
  assert.equal(action.calls.length, 0);
});
