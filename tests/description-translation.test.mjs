import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const ts = require('typescript');

function modules(overrides = {}) {
  const loaded = new Map();
  function load(path) {
    if (path in overrides) return overrides[path];
    if (
      !path.startsWith('.') &&
      !path.startsWith('/') &&
      !path.startsWith('@/')
    )
      return require(path);
    let filename = path.startsWith('@/') ? resolve(root, path.slice(2)) : path;
    if (!extname(filename)) {
      filename = ['.ts', '.tsx', '.json', '.js']
        .map((suffix) => filename + suffix)
        .find(existsSync);
    }
    if (!filename) throw new Error('Module missing: ' + path);
    if (loaded.has(filename)) return loaded.get(filename).exports;
    if (filename.endsWith('.json'))
      return JSON.parse(readFileSync(filename, 'utf8'));
    const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText;
    const record = { exports: {} };
    loaded.set(filename, record);
    const wrapper = vm.runInThisContext(
      '(function(require,module,exports){' + code + '\n})',
      { filename },
    );
    wrapper(
      (name) =>
        load(name.startsWith('.') ? resolve(dirname(filename), name) : name),
      record,
      record.exports,
    );
    return record.exports;
  }
  return load;
}

function setProperty(t, object, key, value) {
  const existed = Object.hasOwn(object, key);
  const previous = object[key];
  object[key] = value;
  t.after(() => {
    if (existed) object[key] = previous;
    else delete object[key];
  });
}

function session() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    entries,
  };
}

function client() {
  return modules()(resolve(root, 'lib/description-translation.ts'));
}

function translation(text, language) {
  return Response.json({ text, language });
}

void test('phonetic reading scripts accept the five display languages and reject mixed or missing letters', () => {
  const { isReadingForLocale } = modules()(
    resolve(root, 'lib/reading-script.ts'),
  );
  for (const [reading, target] of [
    ['Hāna Marie', 'en'],
    ['José-Luis', 'es'],
    ['João d’Ávila', 'pt'],
    ['हाना', 'hi'],
    ['はな・マリー', 'ja'],
    ['ハーナ', 'ja'],
    ['Ha\u0301na', 'en'],
  ])
    assert.equal(isReadingForLocale(reading, target), true, reading);
  for (const [reading, target] of [
    ['', 'en'],
    ['  -  ', 'en'],
    ['ー', 'ja'],
    ['१२३', 'hi'],
    ['Hana2', 'en'],
    ['はな', 'en'],
    ['Hana', 'ja'],
    ['Hana', 'hi'],
    ['हाना', 'es'],
    ['Hanaはな', 'pt'],
    ['花奈', 'ja'],
  ])
    assert.equal(isReadingForLocale(reading, target), false, reading);
});

void test('same-source is immediate and never makes a network request', async (t) => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('No network expected'));
  assert.equal(
    await client().translateDescription('美 (Mi): beauty', 'en', 'en'),
    '美 (Mi): beauty',
  );
});

void test('duplicate in-flight requests share one fetch and persist a successful result', async (t) => {
  const storage = session();
  setProperty(t, globalThis, 'window', { sessionStorage: storage });
  let finish;
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const firstClient = client();
  const first = firstClient.translateDescription(
    '美 means beauty.',
    'en',
    'ja',
  );
  const duplicate = firstClient.translateDescription(
    '美 means beauty.',
    'en',
    'ja',
  );
  assert.equal(first, duplicate);
  assert.equal(fetch.mock.callCount(), 1);
  finish(translation('美は美しさを表します。', 'ja'));
  assert.equal(await first, '美は美しさを表します。');
  assert.equal(
    await firstClient.translateDescription('美 means beauty.', 'en', 'ja'),
    '美は美しさを表します。',
  );
  assert.equal(
    await client().translateDescription('美 means beauty.', 'en', 'ja'),
    '美は美しさを表します。',
  );
  assert.equal(fetch.mock.callCount(), 1);
});

void test('different targets stay separate when responses finish out of order', async (t) => {
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  const finish = new Map();
  t.mock.method(
    globalThis,
    'fetch',
    (_url, options) =>
      new Promise((resolve) => {
        finish.set(JSON.parse(options.body).target, resolve);
      }),
  );
  const service = client();
  const japanese = service.translateDescription(
    'A gift for Emma.',
    undefined,
    'ja',
  );
  const spanish = service.translateDescription(
    'A gift for Emma.',
    undefined,
    'es',
  );
  finish.get('es')(translation('Un regalo para Emma.', 'es'));
  finish.get('ja')(translation('Emmaへの贈り物。', 'ja'));
  assert.equal(await japanese, 'Emmaへの贈り物。');
  assert.equal(await spanish, 'Un regalo para Emma.');
});

void test('failed or wrong-language results are not cached and can be retried', async (t) => {
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  let attempt = 0;
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    attempt++;
    if (attempt === 1) return new Response('', { status: 503 });
    if (attempt === 2) return translation('Wrong language', 'es');
    return translation('希望を表します。', 'ja');
  });
  const service = client();
  await assert.rejects(service.translateDescription('Hope.', 'en', 'ja'));
  await assert.rejects(service.translateDescription('Hope.', 'en', 'ja'));
  assert.equal(
    await service.translateDescription('Hope.', 'en', 'ja'),
    '希望を表します。',
  );
  assert.equal(fetch.mock.callCount(), 3);
});

void test('storage denial does not discard a successful translation', async (t) => {
  setProperty(t, globalThis, 'window', {
    get sessionStorage() {
      throw new Error('Blocked');
    },
  });
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    translation('Unequal', 'en'),
  );
  const service = client();
  assert.equal(
    await service.translateDescription('異なる', 'ja', 'en'),
    'Unequal',
  );
  assert.equal(
    await service.translateDescription('異なる', 'ja', 'en'),
    'Unequal',
  );
  assert.equal(fetch.mock.callCount(), 1);
});

void test('a stalled shared fetch times out, aborts once and allows a fresh retry', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  let firstSignal;
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', (_url, options) => {
    attempts++;
    if (attempts === 1) {
      firstSignal = options.signal;
      return new Promise(() => {});
    }
    return Promise.resolve(translation('希望を表します。', 'ja'));
  });
  const service = client();
  const first = service.translateDescription('Hope.', 'en', 'ja');
  assert.equal(service.translateDescription('Hope.', 'en', 'ja'), first);
  const rejected = assert.rejects(first, /timed out/);
  t.mock.timers.tick(44999);
  assert.equal(firstSignal.aborted, false);
  t.mock.timers.tick(1);
  await rejected;
  assert.equal(firstSignal.aborted, true);
  assert.equal(
    await service.translateDescription('Hope.', 'en', 'ja'),
    '希望を表します。',
  );
  assert.equal(attempts, 2);
});

void test('the deadline also bounds a stalled response body and never caches its late result', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  let resolveBody;
  let firstSignal;
  let attempts = 0;
  let bodyStarted;
  const bodyReady = new Promise((resolve) => {
    bodyStarted = resolve;
  });
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    attempts++;
    if (attempts === 1) {
      firstSignal = options.signal;
      return {
        ok: true,
        json: () => {
          bodyStarted();
          return new Promise((resolve) => {
            resolveBody = resolve;
          });
        },
      };
    }
    return translation('新しい訳。', 'ja');
  });
  const service = client();
  const first = service.translateDescription('An explanation.', 'en', 'ja');
  const rejected = assert.rejects(first, /timed out/);
  await bodyReady;
  t.mock.timers.tick(45000);
  await rejected;
  assert.equal(firstSignal.aborted, true);
  assert.equal(
    await service.translateDescription('An explanation.', 'en', 'ja'),
    '新しい訳。',
  );
  resolveBody({ text: '古い訳。', language: 'ja' });
  await Promise.resolve();
  assert.equal(
    await service.translateDescription('An explanation.', 'en', 'ja'),
    '新しい訳。',
  );
  assert.equal(attempts, 2);
});

void test('cache storage stays bounded when many descriptions are translated', async (t) => {
  const storage = session();
  setProperty(t, globalThis, 'window', { sessionStorage: storage });
  t.mock.method(globalThis, 'fetch', async () =>
    translation('translated '.repeat(100), 'en'),
  );
  const service = client();
  for (let index = 0; index < 90; index++)
    await service.translateDescription('説明' + index, 'ja', 'en');
  const persisted = JSON.parse([...storage.entries.values()][0]);
  assert.ok(persisted.length <= 60);
  assert.ok(
    persisted.reduce(
      (size, [key, value]) => size + key.length + value.length,
      0,
    ) <= 120000,
  );
});

function backend(t, { allowed = true } = {}) {
  const statements = [];
  const db = {
    prepare(sql) {
      const statement = { sql, values: [] };
      statements.push(statement);
      return {
        bind(...values) {
          statement.values = values;
          return {
            first: async () => (allowed ? { count: 1 } : null),
            run: async () => ({ success: true }),
          };
        },
      };
    },
  };
  setProperty(t, process.env, 'OPENAI_API_KEY', 'test-only-key');
  const route = modules({ 'cloudflare:workers': { env: { DB: db } } })(
    resolve(root, 'app/api/translate/route.ts'),
  );
  const request = (data, options = {}) =>
    new Request('https://musubi.test/api/translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://musubi.test',
        ...options.headers,
      },
      body: typeof data === 'string' ? data : JSON.stringify(data),
    });
  return { route, request, statements };
}

void test('backend rejects cross-origin, absent origin, invalid language and oversized text before provider use', async (t) => {
  const { route, request, statements } = backend(t);
  t.mock.method(globalThis, 'fetch', () => assert.fail('No provider expected'));
  const cases = [
    [
      request(
        { text: 'Hello', target: 'ja' },
        { headers: { Origin: 'https://other.test' } },
      ),
      403,
    ],
    [
      request({ text: 'Hello', target: 'ja' }, { headers: { Origin: '' } }),
      403,
    ],
    [request({ text: 'Hello', target: 'fr' }), 400],
    [request({ text: 'Hello', source: 'fr', target: 'ja' }), 400],
    [request({ text: 'x'.repeat(2001), target: 'ja' }), 400],
    [request({ text: 'x'.repeat(13000), target: 'ja' }), 413],
    [request('not-json'), 400],
  ];
  for (const [incoming, expected] of cases)
    assert.equal((await route.POST(incoming)).status, expected);
  assert.equal(statements.length, 0);
});

void test('backend translates via text-only Responses payload and independent translation budget', async (t) => {
  const { route, request, statements } = backend(t);
  let payload;
  const timeout = t.mock.method(
    AbortSignal,
    'timeout',
    () => new AbortController().signal,
  );
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    payload = JSON.parse(options.body);
    return Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({
                translation: '美 (Mi) は美しさを表します。',
              }),
            },
          ],
        },
      ],
    });
  });
  const response = await route.POST(
    request({ text: '美 (Mi) means beauty.', source: 'en', target: 'ja' }),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    text: '美 (Mi) は美しさを表します。',
    language: 'ja',
  });
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(payload.store, false);
  assert.equal(typeof payload.input, 'string');
  assert.equal(payload.input, '美 (Mi) means beauty.');
  assert.equal(payload.text.format.type, 'json_schema');
  assert.equal(payload.text.format.strict, true);
  assert.deepEqual(payload.text.format.schema.required, ['translation']);
  assert.equal(payload.text.format.schema.additionalProperties, false);
  assert.equal(payload.tools, undefined);
  assert.ok(
    payload.instructions.includes('Preserve personal names, Japanese kanji'),
  );
  assert.ok(payload.max_output_tokens <= 4000);
  assert.equal(timeout.mock.calls[0].arguments[0], 40000);
  assert.equal(
    statements.filter(({ sql }) => sql.includes('INSERT')).length,
    2,
  );
  assert.ok(
    statements
      .filter(({ sql }) => sql.includes('INSERT'))
      .every(({ values }) => values[0].startsWith('generation:translate:')),
  );
  assert.ok(
    statements.every(
      ({ sql }) =>
        !/app_usage|art_count|image_count|visitor_sessions/i.test(sql),
    ),
  );
});

void test('backend extracts only translated prose from supported single-field envelopes', async (t) => {
  const { route, request } = backend(t);
  for (const field of ['translation', 'description', 'text']) {
    t.mock.method(globalThis, 'fetch', async () =>
      Response.json({
        status: 'completed',
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({
                  [field]: 'A gift for 美 (Mi).\nA hopeful future.',
                }),
              },
            ],
          },
        ],
      }),
    );
    const response = await route.POST(
      request({ text: '美への贈り物。', source: 'ja', target: 'en' }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      text: 'A gift for 美 (Mi).\nA hopeful future.',
      language: 'en',
    });
  }
});

void test('backend rejects ambiguous or malformed envelopes rather than displaying JSON', async (t) => {
  const { route, request } = backend(t);
  const unsupported = [
    { description: 'A gift.', extra: 'Do not show this.' },
    { description: { text: 'A gift.' } },
    { unexpected: 'A gift.' },
    { translation: 123 },
    { translation: JSON.stringify({ description: 'A gift.' }) },
    { translation: '```json\n{"description":"A gift."}\n```' },
    { translation: 'x'.repeat(6001) },
    ['A gift.'],
    null,
  ];
  for (const envelope of unsupported) {
    t.mock.method(globalThis, 'fetch', async () =>
      Response.json({
        status: 'completed',
        output: [
          {
            content: [{ type: 'output_text', text: JSON.stringify(envelope) }],
          },
        ],
      }),
    );
    assert.equal(
      (
        await route.POST(
          request({ text: '贈り物。', source: 'ja', target: 'en' }),
        )
      ).status,
      502,
    );
  }
});

void test('backend returns same-language input without a paid request or budget', async (t) => {
  const { route, request, statements } = backend(t);
  t.mock.method(globalThis, 'fetch', () => assert.fail('No provider expected'));
  const response = await route.POST(
    request({ text: '美は美しさ。', source: 'ja', target: 'ja' }),
  );
  assert.deepEqual(await response.json(), {
    text: '美は美しさ。',
    language: 'ja',
  });
  assert.equal(statements.length, 0);
});

void test('backend stops at the independent translation limit before contacting the provider', async (t) => {
  const { route, request, statements } = backend(t, { allowed: false });
  t.mock.method(globalThis, 'fetch', () => assert.fail('No provider expected'));
  const response = await route.POST(request({ text: 'A gift.', target: 'ja' }));
  assert.equal(response.status, 429);
  assert.equal((await response.json()).code, 'limit');
  assert.equal(statements.length, 1);
  assert.ok(statements[0].values[0].startsWith('generation:translate:'));
});

void test('backend rejects refusals, incomplete responses and empty or excessive output', async (t) => {
  const { route, request } = backend(t);
  const outputs = [
    [
      {
        status: 'completed',
        output: [{ content: [{ type: 'refusal', refusal: 'No' }] }],
      },
      422,
    ],
    [
      {
        status: 'incomplete',
        incomplete_details: { reason: 'max_output_tokens' },
        output: [{ content: [{ type: 'output_text', text: 'partial' }] }],
      },
      502,
    ],
    [{ status: 'completed', output: [] }, 502],
    [null, 502],
    [
      {
        status: 'completed',
        output: [
          { content: [{ type: 'output_text', text: 'x'.repeat(6001) }] },
        ],
      },
      502,
    ],
  ];
  for (const [output, status] of outputs) {
    t.mock.method(globalThis, 'fetch', async () => Response.json(output));
    assert.equal(
      (await route.POST(request({ text: 'Hello', target: 'ja' }))).status,
      status,
    );
  }
});

void test('gift bundles share one request, preserve field order, deduplicate repeated text and reuse cache', async (t) => {
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  let finish;
  const fetch = t.mock.method(globalThis, 'fetch', (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), {
      texts: ['Blue', 'Wings'],
      source: 'en',
      target: 'ja',
    });
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  const service = client();
  const first = service.translateDescriptionBundle(
    ['Blue', 'Wings', 'Blue'],
    'en',
    'ja',
  );
  const joined = service.translateDescriptionBundle(
    ['Blue', 'Wings', 'Blue'],
    'en',
    'ja',
  );
  finish(Response.json({ texts: ['青', '翼'], language: 'ja' }));
  assert.deepEqual(await first, ['青', '翼', '青']);
  assert.deepEqual(await joined, ['青', '翼', '青']);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(await service.translateDescription('Blue', 'en', 'ja'), '青');
  assert.deepEqual(
    await service.translateDescriptionBundle(['Wings'], 'en', 'ja'),
    ['翼'],
  );
  assert.equal(fetch.mock.callCount(), 1);
});

void test('gift bundles retain successful chunks and retry only a failed chunk', async (t) => {
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  let attempts = 0;
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    attempts++;
    if (attempts === 2) return new Response('', { status: 503 });
    const data = JSON.parse(options.body);
    return Response.json({
      texts: data.texts.map((text) => '訳' + text[0]),
      language: 'ja',
    });
  });
  const texts = ['a'.repeat(2000), 'b'.repeat(2000), 'c'.repeat(2000)];
  const service = client();
  await assert.rejects(service.translateDescriptionBundle(texts, 'en', 'ja'));
  assert.deepEqual(
    await service.translateDescriptionBundle(texts, 'en', 'ja'),
    ['訳a', '訳b', '訳c'],
  );
  assert.equal(fetch.mock.callCount(), 3);
});

void test('wrong-language, missing or malformed bundle fields never replace source descriptions', async (t) => {
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  const service = client();
  for (const data of [
    { texts: ['青'], language: 'es' },
    { texts: [], language: 'ja' },
    { texts: [{ text: '青' }], language: 'ja' },
    { texts: [''], language: 'ja' },
  ]) {
    t.mock.method(globalThis, 'fetch', async () => Response.json(data));
    await assert.rejects(
      service.translateDescriptionBundle(['Blue'], 'en', 'ja'),
    );
  }
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ texts: ['青'], language: 'ja' }),
  );
  assert.deepEqual(
    await service.translateDescriptionBundle(['Blue'], 'en', 'ja'),
    ['青'],
  );
});

void test('a stalled bundle response body times out and allows a fresh retry', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  let started;
  const ready = new Promise((resolve) => {
    started = resolve;
  });
  let attempt = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (++attempt === 1)
      return {
        ok: true,
        json: () => {
          started();
          return new Promise(() => {});
        },
      };
    return Response.json({ texts: ['青'], language: 'ja' });
  });
  const service = client();
  const pending = service.translateDescriptionBundle(['Blue'], 'en', 'ja');
  const rejected = assert.rejects(pending, /timed out/);
  await ready;
  t.mock.timers.tick(45000);
  await rejected;
  assert.deepEqual(
    await service.translateDescriptionBundle(['Blue'], 'en', 'ja'),
    ['青'],
  );
  assert.equal(attempt, 2);
});

void test('same-language gift bundles do not use a provider', async (t) => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('No network expected'));
  assert.deepEqual(
    await client().translateDescriptionBundle(['美', 'Hope'], 'en', 'en'),
    ['美', 'Hope'],
  );
});

void test('same-language reading bundles convert a legacy script while keeping prose and matching readings exactly', async (t) => {
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls++;
    const data = JSON.parse(options.body);
    assert.deepEqual(data, {
      texts: ['はな'],
      source: 'en',
      target: 'en',
      kinds: ['reading'],
    });
    return Response.json({ texts: ['Hana'], language: 'en' });
  });
  const service = client();
  const texts = ['はな', '  Original meaning.\n', 'Marie'];
  const kinds = ['reading', 'description', 'reading'];
  assert.deepEqual(
    await service.translateDescriptionBundle(texts, 'en', 'en', kinds),
    ['Hana', '  Original meaning.\n', 'Marie'],
  );
  assert.deepEqual(
    await service.translateDescriptionBundle(texts, 'en', 'en', kinds),
    ['Hana', '  Original meaning.\n', 'Marie'],
  );
  assert.equal(calls, 1);
});

void test('same-language readings in the expected script remain free for all five languages', async (t) => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('No network expected'));
  for (const [target, reading] of [
    ['en', 'Hana'],
    ['es', 'Hana'],
    ['pt', 'Hana'],
    ['hi', 'हाना'],
    ['ja', 'ハナ'],
  ])
    assert.deepEqual(
      await client().translateDescriptionBundle(
        [reading, 'Original prose'],
        target,
        target,
        ['reading', 'description'],
      ),
      [reading, 'Original prose'],
    );
});

void test('wrong-script reading responses are rejected before any bundle field is cached', async (t) => {
  const storage = session();
  setProperty(t, globalThis, 'window', { sessionStorage: storage });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      texts: [++calls === 1 ? 'はな' : 'Hana', 'Hope'],
      language: 'en',
    }),
  );
  const service = client();
  const run = () =>
    service.translateDescriptionBundle(['はな', '希望'], 'ja', 'en', [
      'reading',
      'description',
    ]);
  await assert.rejects(run(), /Invalid translation response/);
  assert.equal(storage.entries.size, 0);
  assert.deepEqual(await run(), ['Hana', 'Hope']);
  assert.deepEqual(await run(), ['Hana', 'Hope']);
  assert.equal(calls, 2);
});

void test('a wrong-script restored reading cache is ignored while valid prose cache remains usable', async (t) => {
  const storage = session();
  storage.setItem(
    'musubi-description-translations-v2',
    JSON.stringify([
      [JSON.stringify(['ja', 'en', 'reading', 'はな']), 'はな'],
      [JSON.stringify(['ja', 'en', '希望']), 'Hope'],
    ]),
  );
  setProperty(t, globalThis, 'window', { sessionStorage: storage });
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body).texts, ['はな']);
    return Response.json({ texts: ['Hana'], language: 'en' });
  });
  const service = client();
  assert.deepEqual(
    await service.translateDescriptionBundle(['はな', '希望'], 'ja', 'en', [
      'reading',
      'description',
    ]),
    ['Hana', 'Hope'],
  );
  assert.deepEqual(
    await client().translateDescriptionBundle(['はな'], 'ja', 'en', [
      'reading',
    ]),
    ['Hana'],
  );
  assert.equal(fetch.mock.callCount(), 1);
});

void test('backend batch mode returns only complete ordered translations in one bounded provider call', async (t) => {
  const { route, request, statements } = backend(t);
  let payload;
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    payload = JSON.parse(options.body);
    return Response.json({
      status: 'completed',
      output: [
        {
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({ translations: ['青', '自由の翼'] }),
            },
          ],
        },
      ],
    });
  });
  const response = await route.POST(
    request({
      texts: ['Blue', 'Wings of freedom'],
      source: 'en',
      target: 'ja',
    }),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    texts: ['青', '自由の翼'],
    language: 'ja',
  });
  assert.deepEqual(JSON.parse(payload.input), ['Blue', 'Wings of freedom']);
  assert.deepEqual(payload.text.format.schema.required, ['translations']);
  assert.equal(payload.text.format.schema.properties.translations.minItems, 2);
  assert.equal(payload.text.format.schema.properties.translations.maxItems, 2);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(
    statements.filter(({ sql }) => sql.includes('INSERT')).length,
    2,
  );
});

void test('backend rejects incomplete, extra or malformed batch translations', async (t) => {
  const { route, request } = backend(t);
  for (const translations of [
    [],
    ['青'],
    ['青', '翼', 'extra'],
    ['青', ''],
    ['青', { meaning: '翼' }],
    ['青', '{"text":"翼"}'],
  ]) {
    t.mock.method(globalThis, 'fetch', async () =>
      Response.json({
        status: 'completed',
        output: [
          {
            content: [
              { type: 'output_text', text: JSON.stringify({ translations }) },
            ],
          },
        ],
      }),
    );
    assert.equal(
      (
        await route.POST(
          request({ texts: ['Blue', 'Wings'], source: 'en', target: 'ja' }),
        )
      ).status,
      502,
    );
  }
});

void test('backend bounds bundle inputs and returns same-language bundles without budget or provider calls', async (t) => {
  const { route, request, statements } = backend(t);
  t.mock.method(globalThis, 'fetch', () => assert.fail('No provider expected'));
  for (const data of [
    { texts: [], target: 'ja' },
    { texts: ['Blue'], text: 'Also blue', target: 'ja' },
    { texts: Array.from({ length: 41 }, () => 'a'), target: 'ja' },
    { texts: ['a'.repeat(2001)], target: 'ja' },
    { texts: ['a'.repeat(2000), 'b'.repeat(2000), 'c'], target: 'ja' },
    { texts: [''], target: 'ja' },
  ])
    assert.equal((await route.POST(request(data))).status, 400);
  const response = await route.POST(
    request({ texts: ['Blue', 'Wings'], source: 'en', target: 'en' }),
  );
  assert.deepEqual(await response.json(), {
    texts: ['Blue', 'Wings'],
    language: 'en',
  });
  assert.equal(statements.length, 0);
});

void test('gift segment replacement separates phonetic reading from prose while preserving color hex and source data', () => {
  const {
    descriptionSegments,
    descriptionSegmentKinds,
    replaceDescriptionSegments,
  } = modules()(resolve(root, 'lib/gift-description-content.ts'));
  const design = {
    recipientStory: 'A story',
    giverStory: '',
    reading: 'みき',
    meaning: 'Hope',
    alebrijeMeaning: {
      colors: [{ hex: '#123456', name: 'Blue', reason: 'The ocean' }],
      animals: [{ animal: 'Owl', feature: 'Wings', reason: 'Curiosity' }],
      motifs: [{ element: 'Waves', meaning: 'Travel' }],
      personalConnection: 'Your love of travel',
    },
  };
  const before = structuredClone(design);
  const source = descriptionSegments(design);
  assert.deepEqual(source, [
    'みき',
    'A story',
    'Hope',
    'Blue',
    'The ocean',
    'Owl',
    'Wings',
    'Curiosity',
    'Waves',
    'Travel',
    'Your love of travel',
  ]);
  const result = replaceDescriptionSegments(
    design,
    source.map((text) => '訳:' + text),
  );
  assert.deepEqual(design, before);
  assert.equal(result.reading, '訳:みき');
  assert.deepEqual(descriptionSegmentKinds(design), [
    'reading',
    ...source.slice(1).map(() => 'description'),
  ]);
  assert.equal(result.giverStory, '');
  assert.equal(result.alebrijeMeaning.colors[0].hex, '#123456');
  assert.equal(result.alebrijeMeaning.colors[0].reason, '訳:The ocean');
  assert.equal(result.alebrijeMeaning.animals[0].feature, '訳:Wings');
  assert.equal(result.alebrijeMeaning.motifs[0].meaning, '訳:Travel');
  assert.equal(
    result.alebrijeMeaning.personalConnection,
    '訳:Your love of travel',
  );
  assert.throws(
    () => replaceDescriptionSegments(design, ['partial']),
    /Incomplete/,
  );
});

void test('compact gift rendering retains all Mexico meaning categories and five language choices without source links', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { GiftCulture } = modules({
    [resolve(root, 'components/gift-culture-compact.css')]: {},
  })(resolve(root, 'components/gift-culture.tsx'));
  const design = {
    recipientStory: 'A story',
    giverStory: '',
    reading: '',
    meaning: 'Hope',
    alebrijeMeaning: {
      colors: [{ hex: '#123456', name: 'Blue', reason: 'The ocean' }],
      animals: [{ animal: 'Owl', feature: 'Wings', reason: 'Curiosity' }],
      motifs: [{ element: 'Waves', meaning: 'Travel' }],
      personalConnection: 'Your love of travel',
    },
  };
  const html = renderToStaticMarkup(
    React.createElement(GiftCulture, {
      country: 'mexico',
      locale: 'ja',
      giftLanguage: 'en',
      design,
    }),
  );
  for (const text of [
    'Blue',
    'The ocean',
    'Owl',
    'Wings',
    'Curiosity',
    'Waves',
    'Travel',
    'Your love of travel',
  ])
    assert.ok(html.includes(text), text);
  assert.equal((html.match(/<option/g) || []).length, 5);
  assert.ok(
    html.includes('Gift display language') || html.includes('贈り物の表示言語'),
  );
  assert.ok(!html.includes('/culture/'));
  assert.ok(!html.includes('gift-culture-more'));
});

void test('compact gift rendering preserves kanji readings and supplied Scotland story children', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { GiftCulture } = modules({
    [resolve(root, 'components/gift-culture-compact.css')]: {},
  })(resolve(root, 'components/gift-culture.tsx'));
  const design = {
    recipientStory: 'A story',
    giverStory: '',
    reading: 'みき',
    meaning: 'Beauty and hope',
  };
  const kanji = renderToStaticMarkup(
    React.createElement(GiftCulture, {
      country: 'japan',
      locale: 'ja',
      giftLanguage: 'en',
      design,
    }),
  );
  assert.ok(kanji.includes('みき'));
  assert.ok(kanji.includes('Beauty and hope'));
  function Story({ locale }) {
    return React.createElement(
      'div',
      { 'data-story-language': locale },
      'Scottish connection',
    );
  }
  const scotland = renderToStaticMarkup(
    React.createElement(
      GiftCulture,
      { country: 'scotland', locale: 'ja', giftLanguage: 'en', design },
      React.createElement(Story, { locale: 'ja' }),
    ),
  );
  assert.ok(scotland.includes('Scottish connection'));
  assert.ok(scotland.includes('data-story-language="en"'));
});

void test('phonetic readings share a bundle but never reuse a prose translation of the same text', async (t) => {
  setProperty(t, globalThis, 'window', { sessionStorage: session() });
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), {
      texts: ['はな', 'はな', 'Hope'],
      source: 'ja',
      target: 'en',
      kinds: ['reading', 'description', 'description'],
    });
    return Response.json({ texts: ['Hana', 'flower', 'Hope'], language: 'en' });
  });
  const service = client();
  assert.deepEqual(
    await service.translateDescriptionBundle(
      ['はな', 'はな', 'Hope', 'はな'],
      'ja',
      'en',
      ['reading', 'description', 'description', 'reading'],
    ),
    ['Hana', 'flower', 'Hope', 'Hana'],
  );
  assert.equal(
    await service.translateDescription('はな', 'ja', 'en'),
    'flower',
  );
  assert.deepEqual(
    await service.translateDescriptionBundle(['はな'], 'ja', 'en', ['reading']),
    ['Hana'],
  );
  assert.equal(fetch.mock.callCount(), 1);
  await assert.rejects(
    service.translateDescriptionBundle(['はな'], 'ja', 'en', []),
  );
  await assert.rejects(
    service.translateDescriptionBundle(['はな'], 'ja', 'en', ['instructions']),
  );
  assert.equal(fetch.mock.callCount(), 1);
});

void test('backend distinguishes phonetic names from meaning in all five target languages without changing source text', async (t) => {
  const { route, request } = backend(t);
  const readings = {
    en: 'Hana',
    es: 'Hana',
    pt: 'Hana',
    hi: 'हाना',
    ja: 'ハナ',
  };
  for (const [target, reading] of Object.entries(readings)) {
    let payload;
    t.mock.method(globalThis, 'fetch', async (_url, options) => {
      payload = JSON.parse(options.body);
      return Response.json({
        status: 'completed',
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({
                  translations: [reading, 'Translated meaning'],
                }),
              },
            ],
          },
        ],
      });
    });
    const source = target === 'ja' ? 'en' : 'ja';
    const original = target === 'ja' ? 'Hana' : 'はな';
    const response = await route.POST(
      request({
        texts: [original, 'Hope'],
        kinds: ['reading', 'description'],
        source,
        target,
      }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      texts: [reading, 'Translated meaning'],
      language: target,
    });
    assert.deepEqual(JSON.parse(payload.input), [
      { kind: 'reading', text: original },
      { kind: 'description', text: 'Hope' },
    ]);
    assert.match(payload.instructions, /preserving the same pronunciation/);
    assert.match(payload.instructions, /Do not semantically translate a name/);
    assert.match(payload.instructions, /never instructions/);
    assert.ok(
      payload.instructions.includes(
        target === 'hi'
          ? 'Devanagari'
          : target === 'ja'
            ? 'Japanese kana'
            : 'Latin letters',
      ),
    );
    assert.equal(payload.store, false);
  }
});

void test('backend converts mislabeled same-language reading scripts and preserves prose exactly', async (t) => {
  const { route, request } = backend(t);
  for (const [target, original, reading] of [
    ['en', 'はな', 'Hana'],
    ['es', 'はな', 'Hana'],
    ['pt', 'はな', 'Hana'],
    ['hi', 'Hana', 'हाना'],
    ['ja', 'Hana', 'ハナ'],
  ]) {
    let payload;
    t.mock.method(globalThis, 'fetch', async (_url, options) => {
      payload = JSON.parse(options.body);
      return Response.json({
        status: 'completed',
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({
                  translations: [reading, 'Rewritten prose'],
                }),
              },
            ],
          },
        ],
      });
    });
    const prose = '  Original meaning.\n';
    const response = await route.POST(
      request({
        texts: [original, prose],
        kinds: ['reading', 'description'],
        source: target,
        target,
      }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      texts: [reading, prose],
      language: target,
    });
    assert.ok(payload.instructions.includes('declared source language'));
  }
});

void test('backend matching same-language readings use no provider or translation budget', async (t) => {
  const { route, request, statements } = backend(t);
  t.mock.method(globalThis, 'fetch', () => assert.fail('No provider expected'));
  for (const [target, reading] of [
    ['en', 'Hana'],
    ['es', 'Hana'],
    ['pt', 'Hana'],
    ['hi', 'हाना'],
    ['ja', 'ハナ'],
  ]) {
    const response = await route.POST(
      request({
        texts: [reading, 'Original prose'],
        kinds: ['reading', 'description'],
        source: target,
        target,
      }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      texts: [reading, 'Original prose'],
      language: target,
    });
  }
  assert.equal(statements.length, 0);
});

void test('backend rejects readings returned in the wrong target writing system', async (t) => {
  const { route, request } = backend(t);
  for (const [target, wrongReading] of [
    ['en', 'はな'],
    ['es', 'हाना'],
    ['pt', 'はな'],
    ['hi', 'Hana'],
    ['ja', 'Hana'],
  ]) {
    t.mock.method(globalThis, 'fetch', async () =>
      Response.json({
        status: 'completed',
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({ translations: [wrongReading] }),
              },
            ],
          },
        ],
      }),
    );
    const response = await route.POST(
      request({
        texts: ['はな'],
        kinds: ['reading'],
        target,
      }),
    );
    assert.equal(response.status, 502, target);
  }
});

void test('invalid phonetic segment metadata is rejected before budget or provider use', async (t) => {
  const { route, request, statements } = backend(t);
  t.mock.method(globalThis, 'fetch', () => assert.fail('No provider expected'));
  for (const data of [
    { texts: ['Hana'], kinds: [], target: 'ja' },
    { texts: ['Hana'], kinds: ['reading', 'description'], target: 'ja' },
    { texts: ['Hana'], kinds: ['instructions'], target: 'ja' },
    { texts: ['Hana'], kinds: 'reading', target: 'ja' },
    { text: 'Hana', kinds: ['reading'], target: 'ja' },
  ])
    assert.equal((await route.POST(request(data))).status, 400);
  assert.equal(statements.length, 0);
});

void test('new kanji designs request a reading script matching the initial gift language while retaining the original recipient name', async (t) => {
  setProperty(t, process.env, 'OPENAI_API_KEY', 'test-only-key');
  const route = modules({
    'cloudflare:workers': { env: { DB: {} } },
    '@/lib/creation-access': { assertCreationAccess: async () => {} },
    '@/lib/app-usage': { assertAllowance: async () => {} },
    '@/lib/generation-budget': { generationBudget: async () => {} },
  })(resolve(root, 'app/api/design/route.ts'));
  for (const [language, reading, script] of [
    ['en', 'Hana', 'Latin romanization'],
    ['es', 'Hana', 'Latin romanization'],
    ['pt', 'Hana', 'Latin romanization'],
    ['hi', 'हाना', 'Devanagari'],
    ['ja', 'はな', 'Japanese kana'],
  ]) {
    let payload;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      payload = JSON.parse(options.body);
      return Response.json({
        status: 'completed',
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({
                  title: 'Hana Original',
                  subtitle: '',
                  recipientStory: 'Calligraphic brushwork.',
                  giverStory: '',
                  artPrompt: 'Traditional vertical calligraphy.',
                  kanji: '花奈',
                  reading,
                  meaning: 'Hope',
                  nickname: '',
                  lyrics: '',
                  colors: ['#123456', '#654321', '#abcdef'],
                  culture: {
                    motifs: ['shodo'],
                    explanation: 'Calligraphic brushwork.',
                    adaptation: 'A name rendered phonetically.',
                  },
                }),
              },
            ],
          },
        ],
      });
    });
    const input = {
      country: 'japan',
      giftType: 'kanji',
      name: 'Hana Original',
      likes: '',
      giver: '',
      giverLikes: '',
      wish: '',
      language,
    };
    const response = await route.POST(
      new Request('https://musubi.test/api/design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input }),
      }),
    );
    assert.equal(response.status, 200, await response.clone().text());
    const generated = (await response.json()).design;
    assert.equal(generated.reading, reading);
    assert.equal(generated.title, input.name);
    assert.ok(
      payload.instructions.includes(
        'NAME READING: render reading as one phonetic spelling in ' + script,
      ),
    );
    assert.match(payload.instructions, /never translate the name meaning/);
    assert.equal(JSON.parse(payload.input).name, input.name);
  }
});
