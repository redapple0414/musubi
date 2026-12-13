/* oxlint-disable typescript/no-require-imports -- Local map geometry and real component gestures, without a browser or network. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const world = JSON.parse(
  fs.readFileSync(path.join(root, 'public/world-map.json'), 'utf8'),
);
function harness() {
  const states = [],
    refs = [],
    edited = [],
    captured = [];
  let stateIndex = 0,
    refIndex = 0,
    now = 1000;
  const size = { width: 1000, height: 510 };
  const react = {
    useState(initial) {
      const index = stateIndex++;
      if (!(index in states))
        states[index] = index === 0 ? world : index === 3 ? size : initial;
      return [
        states[index],
        (next) => {
          states[index] =
            typeof next === 'function' ? next(states[index]) : next;
        },
      ];
    },
    useRef(initial) {
      const index = refIndex++;
      return (refs[index] ||= { current: initial });
    },
    useEffect() {},
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useId: () => 'map-test',
  };
  const jsx = (type, props, key) => ({ type, props: props || {}, key });
  const context = vm.createContext({
    performance: { now: () => now },
    fetch: () => {
      throw new Error('Map gesture tests must not access the network');
    },
  });
  const cache = new Map();
  function load(relative) {
    let file = path.resolve(root, relative);
    if (!path.extname(file)) {
      file += fs.existsSync(file + '.ts') ? '.ts' : '.tsx';
    }
    if (cache.has(file)) return cache.get(file).exports;
    const unit = { exports: {} };
    cache.set(file, unit);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText;
    vm.runInContext(
      '(function(require,module,exports){' + code + '\n})',
      context,
      { filename: file },
    )(
      (name) => {
        if (name === 'react') return react;
        if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
        if (name === 'lucide-react')
          return {
            Plus: 'Plus',
            Minus: 'Minus',
            RotateCcw: 'Reset',
            Globe: 'Globe',
          };
        if (name === './keepsake-ui')
          return { PrivatePortrait: 'PrivatePortrait' };
        return load(
          name.startsWith('@/')
            ? name.slice(2)
            : path.resolve(path.dirname(file), name),
        );
      },
      unit,
      unit.exports,
    );
    return unit.exports;
  }
  const camera = load('lib/map-camera.ts');
  const { EncounterMap } = load('components/encounter-map.tsx');
  const labels = load('lib/collection-i18n.ts').collectionMessages.en;
  const people = [
    { id: 'japan', name: 'Akari', country: 'JP' },
    { id: 'fiji', name: 'Jamie', country: 'FJ' },
  ];
  const target = {
    getBoundingClientRect: () => ({ ...size, left: 0, top: 0 }),
    setPointerCapture: (id) => captured.push(id),
  };
  function event(x, y, id = 1, pointerType = 'touch') {
    return {
      clientX: x,
      clientY: y,
      pointerId: id,
      pointerType,
      button: 0,
      target: { closest: () => null },
      currentTarget: target,
    };
  }
  function render() {
    stateIndex = refIndex = 0;
    return EncounterMap({
      records: people,
      locale: 'en',
      revision: 0,
      onEdit: (record) => edited.push(record.id),
      compact: true,
    });
  }
  function all(tree, match) {
    const found = [];
    function visit(node) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(visit);
      if (match(node)) found.push(node);
      visit(node.props?.children);
    }
    visit(tree);
    return found;
  }
  const viewport = (tree) =>
    all(tree, (node) =>
      node.props.className?.split(' ').includes('atlas-scroll'),
    )[0];
  return {
    camera,
    render,
    all,
    viewport,
    event,
    states,
    labels,
    edited,
    captured,
    advance: () => {
      now += 500;
    },
  };
}

void test('longitude wraps for unlimited turns while zoom and latitude remain bounded', () => {
  const { camera } = harness();
  const geometry = {
    width: 1000,
    height: 510,
    worldWidth: 1000,
    worldHeight: 510,
  };
  for (const zoom of [1, 2, 5]) {
    const span = 1000 * zoom;
    for (const turns of [-10000, -2, -1, 0, 1, 2, 10000]) {
      const result = camera.constrainMapCamera(
        { x: turns * span + 123, y: 1e9, zoom },
        geometry,
      );
      assert.equal(result.x, 123);
      assert.equal(result.y, (510 * zoom - 510) / 2);
      assert.equal(result.zoom, zoom);
    }
  }
  assert.equal(
    camera.constrainMapCamera({ x: Infinity, y: NaN, zoom: 99 }, geometry).x,
    0,
  );
  assert.equal(
    camera.constrainMapCamera({ x: 0, y: 0, zoom: 99 }, geometry).zoom,
    5,
  );
  assert.equal(
    camera.constrainMapCamera({ x: 0, y: 0, zoom: 0 }, geometry).zoom,
    1,
  );
});

void test('every country selects one nearest repeated world at every zoom, including islands near the seam', () => {
  const { camera } = harness();
  for (const zoom of [1, 2.5, 5]) {
    const span = 1000 * zoom;
    for (const offset of [-0.499, -0.1, 0, 0.1, 0.499]) {
      for (const point of world.points) {
        const x = offset * span;
        const copy = camera.mapCopyForPoint(point.xy[0] / 1000, x, span);
        assert.ok([-1, 0, 1].includes(copy), point.code);
        const screenOffset = (point.xy[0] / 1000 - 0.5 + copy) * span + x;
        assert.ok(Math.abs(screenOffset) <= span / 2 + 1e-7, point.code);
      }
    }
  }
});

void test('mouse and touch dragging cross the world seam and return after a full turn without duplicate people or map gaps', () => {
  for (const pointerType of ['mouse', 'touch']) {
    const h = harness();
    let tree = h.render();
    let view = h.viewport(tree);
    view.props.onPointerDown(h.event(100, 200, 1, pointerType));
    view.props.onPointerMove(h.event(900, 200, 1, pointerType));
    assert.equal(h.states[2].x, -200);
    tree = h.render();
    view = h.viewport(tree);
    view.props.onPointerMove(h.event(1100, 200, 1, pointerType));
    assert.equal(h.states[2].x, 0, 'A full turn returns to the same longitude');
    view.props.onPointerUp(h.event(1100, 200, 1, pointerType));
    h.advance();
    tree = h.render();
    const tiles = h.all(
      tree,
      (node) => node.props.className === 'atlas-canvas',
    );
    assert.deepEqual(
      tiles.map((node) => node.props['data-map-copy']),
      [-1, 0, 1],
    );
    for (let index = 1; index < tiles.length; index++)
      assert.equal(
        tiles[index].props.style.left,
        tiles[index - 1].props.style.left + tiles[index - 1].props.style.width,
      );
    assert.ok(tiles[0].props.style.left <= 0);
    assert.ok(
      tiles.at(-1).props.style.left + tiles.at(-1).props.style.width >= 1000,
    );
    const markers = h.all(
      tree,
      (node) => node.props.className === 'atlas-person',
    );
    assert.equal(markers.length, 2, 'Only one accessible marker per person');
    markers.find((node) => node.props.title === 'Akari').props.onClick();
    assert.deepEqual(h.edited, ['japan']);
    assert.ok(h.captured.length > 0);
  }
});

void test('pinch, zoom buttons, drag click suppression and reset keep working after wrap', () => {
  const h = harness();
  let view = h.viewport(h.render());
  view.props.onPointerDown(h.event(100, 100));
  view.props.onPointerDown(h.event(200, 100, 2));
  view.props.onPointerMove(h.event(300, 100, 2));
  assert.equal(h.states[2].zoom, 2);
  assert.equal(h.states[2].x, 400);
  let suppressed = 0;
  view.props.onClickCapture({
    preventDefault: () => suppressed++,
    stopPropagation: () => suppressed++,
  });
  assert.equal(suppressed, 2);
  view.props.onPointerCancel(h.event(100, 100));
  view.props.onPointerUp(h.event(300, 100, 2));
  h.advance();
  let tree = h.render();
  view = h.viewport(tree);
  view.props.onClickCapture({
    preventDefault: () => suppressed++,
    stopPropagation: () => suppressed++,
  });
  assert.equal(suppressed, 2, 'Normal taps are restored after dragging');
  h.all(
    tree,
    (node) =>
      node.type === 'button' && node.props['aria-label'] === h.labels.zoomIn,
  )[0].props.onClick();
  assert.equal(h.states[2].zoom, 2.8);
  tree = h.render();
  h.all(
    tree,
    (node) =>
      node.type === 'button' && node.props['aria-label'] === h.labels.reset,
  )[0].props.onClick();
  assert.equal(h.states[2].zoom, 1);
  assert.ok(Math.abs(h.states[2].x) <= 500);
});
