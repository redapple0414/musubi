/* oxlint-disable typescript/no-require-imports -- Pure production prompt contracts; no image generation or provider/network access. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const cache = new Map();
const context = vm.createContext({
  fetch: () => {
    throw new Error('Prompt tests must never access a provider');
  },
});
function load(relative) {
  let file = path.resolve(root, relative);
  if (!path.extname(file)) file += '.ts';
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (cache.has(file)) return cache.get(file).exports;
  const unit = { exports: {} };
  cache.set(file, unit);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  vm.runInContext(
    '(function(require,module,exports){' + code + '\n})',
    context,
    {
      filename: file,
    },
  )(
    (name) => {
      assert.ok(
        name.startsWith('.'),
        'Only local pure prompt modules are allowed',
      );
      return load(path.resolve(path.dirname(file), name));
    },
    unit,
    unit.exports,
  );
  return unit.exports;
}
const jp = fs.existsSync(path.join(root, 'lib/japan-prompts.ts'));
const prompts = load(jp ? 'lib/japan-prompts.ts' : 'lib/gift-generation.ts');
const traditions = jp ? load('lib/japan-traditions.ts') : null;
const planning = jp
  ? prompts.japanDesignDirection
  : prompts.giftPlanningDirection;
const artwork = jp ? prompts.japanArtDirection : prompts.variantArtPrompt;
const clean = jp ? traditions.cleanCulture : prompts.cleanJapaneseCulture;
const input = {
  country: 'japan',
  giftType: 'kamon',
  name: 'Alex',
  likes: 'plum blossoms',
  giver: 'Maya',
  giverLikes: '',
  wish: '',
  language: 'en',
};
function design(
  motif = 'umebachi',
  artPrompt = 'A balanced traditional crest',
) {
  return {
    artPrompt,
    colors: ['#000000', '#fffaf0'],
    culture: {
      motifs: ['maruni', motif],
      explanation:
        'Maru-ni umebachi uses a geometric plum motif within a circular frame.',
      adaptation:
        'The plum motif is a creative connection to the supplied flower preference.',
    },
  };
}
function selectedConstruction(prompt) {
  const label = jp
    ? 'MANDATORY NAMED TRADITION AND VISUAL CONSTRUCTION: '
    : 'SELECTED CANONICAL CONSTRUCTION: ';
  return JSON.parse(prompt.split(label)[1].split('\n')[0]);
}

void test('new Kamon generation overrides a stale heavy border brief with a balanced app composition without mutating the saved design', () => {
  const stale = design(
    'umebachi',
    'Use a heavy thick outer ring and shrink the petals into tiny dots.',
  );
  const snapshot = JSON.stringify(stale);
  Object.freeze(stale.culture.motifs);
  Object.freeze(stale.culture);
  Object.freeze(stale);
  const plan = planning(input);
  const art = artwork(input, stale);
  const final = art.slice(art.lastIndexOf('FINAL KAMON COMPOSITION'));
  assert.ok(
    art.indexOf(stale.artPrompt) < art.lastIndexOf('FINAL KAMON COMPOSITION'),
  );
  for (const output of [plan, final]) {
    assert.match(output, /outer diameter is about 74%/);
    assert.match(output, /band about 3%/);
    assert.match(output, /about 82% of the ring's inner opening/);
    assert.match(output, /equal clear margins on all four sides/);
    assert.match(output, /Ring and motif share the same center/);
    assert.match(output, /not universal historical rules/);
  }
  assert.doesNotMatch(art, /Emblem fills 70%/);
  assert.equal(JSON.stringify(stale), snapshot);
});

void test('selected traditional motif geometry reaches the final art prompt without mixing in unselected crest motifs', () => {
  for (const motif of ['umebachi', 'katabami', 'takanoha', 'kuruma']) {
    const selected = selectedConstruction(artwork(input, design(motif)));
    assert.deepEqual(
      selected.map((item) => item.id),
      ['maruni', motif],
    );
    assert.match(selected[0].visual, /single thin enclosing circular ring/i);
    assert.match(selected[0].visual, /clear ivory gap/);
    if (motif === 'umebachi') {
      assert.match(selected[1].visual, /five equal round petal units/);
      assert.match(selected[1].visual, /72-degree intervals/);
      assert.match(selected[1].visual, /not a realistic flower/);
    }
    assert.equal(selected[1].source.startsWith('https://'), true);
  }
});

void test('Kamon explanations identify the actual motif concisely without fabricated ancestry or public drafting measurements', () => {
  const plan = planning(input);
  assert.match(plan, /at most TWO SHORT SENTENCES EACH/);
  assert.match(plan, /complete selected combination/);
  assert.match(plan, /SAME selected motif/);
  assert.match(
    plan,
    /Do not list drawing steps, circle counts, measurements or layout ratios/,
  );
  assert.match(
    plan,
    /do not infer an inherited family crest, clan membership, ancestry/,
  );
  const valid = design().culture;
  assert.deepEqual(JSON.parse(JSON.stringify(clean(valid, 'kamon'))), valid);
  for (const motifs of [
    ['umebachi', 'katabami'],
    ['maruni', 'umebachi', 'katabami'],
    ['maruni', 'maruni'],
    ['maruni', 'invented-motif'],
  ]) {
    assert.throws(
      () => clean({ ...valid, motifs }, 'kamon'),
      /Invalid traditional motif/,
    );
  }
});

void test('Kamon composition constraints stay out of unrelated Japanese gifts', () => {
  const kimono = { ...input, giftType: 'kimono' };
  const pattern = {
    ...design(),
    culture: { ...design().culture, motifs: ['kanoko'] },
  };
  for (const prompt of [planning(kimono), artwork(kimono, pattern)]) {
    assert.doesNotMatch(
      prompt,
      /KAMON APP COMPOSITION|FINAL KAMON COMPOSITION/,
    );
    assert.match(prompt, /PATTERN|pattern/);
  }
});
