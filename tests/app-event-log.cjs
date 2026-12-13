/* oxlint-disable typescript/no-require-imports -- Verify actual diagnostic SQL and administrator route against isolated SQLite, never live data. */
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const { DatabaseSync } = require('node:sqlite');
const { createHash } = require('node:crypto');
const ts = require('typescript');
const environment = {};
function compile(file, imports = {}) {
  const unit = new Module(file);
  unit.require = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    throw new Error('Unexpected import: ' + name);
  };
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
  return unit.exports;
}
const api = compile('lib/app-event-log.ts', {
  'cloudflare:workers': { env: environment },
});
class APIError extends Error {
  constructor(message, status = 400, code = 'request') {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const administrator = compile('lib/admin-access.ts', {
  './server-ai': { APIError },
});
const logs = compile('app/api/admin/logs/route.ts', {
  '@/lib/admin-access': administrator,
  '@/lib/app-event-log': api,
  '@/lib/server-ai': {
    APIError,
    json: (data) =>
      Response.json(data, { headers: { 'Cache-Control': 'no-store' } }),
    failure: (error) =>
      Response.json(
        { code: error instanceof APIError ? error.code : 'generation' },
        { status: error instanceof APIError ? error.status : 500 },
      ),
  },
});
const now = 1792800000000;
const DAY = 86400000;
const originalNow = Date.now;
let db, statements, bindings, originalAdmins;
function statement(sql, values = []) {
  return {
    bind(...next) {
      bindings.push(next);
      return statement(sql, next);
    },
    async run() {
      return db.prepare(sql).run(...values);
    },
    async first() {
      return db.prepare(sql).get(...values) || null;
    },
    async all() {
      return { results: db.prepare(sql).all(...values) };
    },
  };
}
beforeEach(() => {
  Date.now = () => now;
  originalAdmins = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = 'admin@example.invalid';
  db = new DatabaseSync(':memory:');
  for (const file of fs
    .readdirSync('drizzle')
    .filter((name) => name.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b)))
    db.exec(fs.readFileSync('drizzle/' + file, 'utf8'));
  statements = [];
  bindings = [];
  environment.DB = {
    prepare(sql) {
      statements.push(sql);
      return statement(sql);
    },
  };
});
afterEach(() => {
  db.close();
  Date.now = originalNow;
  if (originalAdmins === undefined) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = originalAdmins;
});
function request(token = 'a'.repeat(64), ip = '192.0.2.10') {
  return new Request(
    'https://musubi.example/api/design?name=NEVER_LOG_THIS_NAME',
    {
      headers: {
        Authorization: 'Bearer ' + token,
        'cf-connecting-ip': ip,
        'x-secret': 'NEVER_LOG_THIS_HEADER',
      },
      method: 'POST',
      body: JSON.stringify({
        prompt: 'NEVER_LOG_THIS_PROMPT',
        audio: 'NEVER_LOG_THIS_AUDIO',
        photo: 'NEVER_LOG_THIS_PHOTO',
      }),
    },
  );
}
const rows = () =>
  db
    .prepare('SELECT * FROM app_event_logs ORDER BY created DESC, id DESC')
    .all();
const digest = (value) => createHash('sha256').update(value).digest('hex');
function adminRequest(query = '', headers = {}) {
  return new Request('https://musubi.example/api/admin/logs' + query, {
    headers: {
      'oai-authenticated-user-id': 'admin-user-fixture',
      'oai-authenticated-user-email': 'admin@example.invalid',
      ...headers,
    },
  });
}

test('only fixed event metadata is stored; body, request headers, tokens, URL and raw owner are never persisted or consumed', async () => {
  const token = 'a'.repeat(64),
    owner = 'b'.repeat(64),
    req = request(token);
  await api.recordAppEvent(req, 'generation_design_failed', {
    status: 502,
    code: 'provider',
    durationMs: 123.7,
    owner,
    name: 'NEVER_LOG_THIS_NAME',
    message: 'NEVER_LOG_THIS_MESSAGE',
  });
  assert.equal(req.bodyUsed, false);
  const row = rows()[0];
  assert.equal(row.event, 'generation_design_failed');
  assert.equal(row.status, 502);
  assert.equal(row.code, 'provider');
  assert.equal(row.duration_ms, 124);
  assert.equal(row.created, now);
  assert.equal(row.owner_hash, digest('musubi:event-owner:' + owner));
  const stored = JSON.stringify({
    events: rows(),
    limits: db.prepare('SELECT * FROM app_event_limits').all(),
    bindings,
  });
  for (const sensitive of [
    token,
    owner,
    '192.0.2.10',
    'Bearer',
    'NEVER_LOG_THIS_',
    'https://musubi.example',
  ])
    assert.ok(
      !stored.includes(sensitive),
      'diagnostic storage omits ' + sensitive,
    );
  assert.equal(db.prepare('SELECT count(*) AS n FROM profiles').get().n, 0);
});

test('invalid event names never touch storage and arbitrary codes/status/owner values cannot become log content', async () => {
  await api.recordAppEvent(request(), 'NEVER_LOG_THIS_EVENT', {
    code: 'provider',
  });
  assert.deepEqual(statements, []);
  await api.recordAppEvent(request(), 'account_failed', {
    status: 999,
    code: 'NEVER_LOG_THIS_CODE',
    durationMs: NaN,
    owner: 'NEVER_LOG_THIS_OWNER',
  });
  assert.equal(rows()[0].code, 'unknown');
  assert.equal(rows()[0].status, null);
  assert.equal(rows()[0].duration_ms, null);
  assert.equal(rows()[0].owner_hash, null);
  await api.recordAppEvent(request(), 'created_backup_failed', {
    status: 410,
    code: 'removedGift',
    durationMs: Infinity,
  });
  assert.ok(
    rows().some(
      (row) =>
        row.code === 'removedGift' &&
        row.status === 410 &&
        row.duration_ms === null,
    ),
  );
});

test('simultaneous anonymous-browser events are capped atomically without exposing their rate-limit identities', async () => {
  await Promise.all(
    Array.from({ length: 75 }, () =>
      api.recordAppEvent(request(), 'account_failed', {
        status: 401,
        code: 'signIn',
      }),
    ),
  );
  assert.equal(rows().length, 50);
  assert.ok(
    db
      .prepare('SELECT id FROM app_event_limits')
      .all()
      .every((row) => /^[a-f0-9]{64}$/.test(row.id)),
  );
});

test('IP and global limits remain effective when callers rotate browser tokens', async () => {
  const hour = Math.floor(now / 3600000),
    day = Math.floor(now / DAY);
  db.prepare(
    'INSERT INTO app_event_limits (id,count,expires) VALUES (?,?,?)',
  ).run(
    digest('musubi:event-limit:ip:' + hour + ':192.0.2.10'),
    200,
    now + DAY,
  );
  await api.recordAppEvent(request('c'.repeat(64)), 'account_failed');
  assert.equal(rows().length, 0);
  db.prepare('DELETE FROM app_event_limits').run();
  db.prepare(
    'INSERT INTO app_event_limits (id,count,expires) VALUES (?,?,?)',
  ).run(digest('musubi:event-limit:site:' + day), 1000, now + DAY);
  await api.recordAppEvent(
    request('d'.repeat(64), '192.0.2.11'),
    'account_failed',
  );
  assert.equal(rows().length, 0);
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM app_event_limits').get().n,
    1,
    'a full diagnostics budget never allocates new per-browser or IP counters',
  );
});

test('recording and administrator reads enforce the 30-day window, expired counters, and the total row cap', async () => {
  const insert = db.prepare(
    'INSERT INTO app_event_logs (id,event,created) VALUES (?,?,?)',
  );
  insert.run('expired', 'account_checked', now - 30 * DAY - 1);
  insert.run('boundary', 'account_checked', now - 30 * DAY);
  db.prepare(
    'INSERT INTO app_event_limits (id,count,expires) VALUES (?,?,?)',
  ).run('expired-counter', 1, now - 1);
  await api.recordAppEvent(request(), 'account_checked');
  assert.equal(
    db.prepare("SELECT id FROM app_event_logs WHERE id='expired'").get(),
    undefined,
  );
  assert.ok(
    db.prepare("SELECT id FROM app_event_logs WHERE id='boundary'").get(),
  );
  assert.equal(
    db
      .prepare("SELECT id FROM app_event_limits WHERE id='expired-counter'")
      .get(),
    undefined,
  );
  db.exec('BEGIN');
  for (let n = 0; n < 10050; n++)
    insert.run('fixture-' + n, 'account_checked', now - 10000 + n);
  db.exec('COMMIT');
  const selected = await api.readAppEvents(200);
  assert.equal(
    db.prepare('SELECT count(*) AS n FROM app_event_logs').get().n,
    10000,
  );
  assert.equal(selected.length, 200);
  assert.ok(selected.every((row) => row.created >= now - 30 * DAY));
});

test('diagnostic failures and unavailable storage never fail the original operation', async () => {
  delete environment.DB;
  await assert.doesNotReject(api.recordAppEvent(request(), 'account_failed'));
  environment.DB = {
    prepare() {
      throw new Error('NEVER_LOG_THIS_DB_BINDING');
    },
  };
  await assert.doesNotReject(api.recordAppEvent(request(), 'account_failed'));
  environment.DB = {
    prepare: () => ({
      bind() {
        return this;
      },
      first: async () => {
        throw new Error('storage offline');
      },
    }),
  };
  await assert.doesNotReject(api.recordAppEvent(request(), 'account_failed'));
  await assert.doesNotReject(
    api.recordAppEvent(
      {
        headers: {
          get() {
            throw new Error('bad request fixture');
          },
        },
      },
      'account_failed',
    ),
  );
});

test('log reads require the existing Sites administrator identity before any database access', async () => {
  for (const req of [
    new Request('https://musubi.example/api/admin/logs'),
    adminRequest('', {
      'oai-authenticated-user-id': '',
      'oai-authenticated-user-email': 'admin@example.invalid',
    }),
    adminRequest('', {
      'oai-authenticated-user-email': 'other@example.invalid',
    }),
  ]) {
    const response = await logs.GET(req);
    assert.equal(response.status, 403);
  }
  assert.deepEqual(statements, []);
  await api.recordAppEvent(request(), 'account_linked', { status: 200 });
  const response = await logs.GET(adminRequest('?limit=1'));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).events.length, 1);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('administrator pagination is bounded and invalid ranges cannot issue database queries', async () => {
  for (const query of [
    '?limit=0',
    '?limit=201',
    '?limit=NaN',
    '?limit=1.5',
    '?before=0',
    '?before=1.2',
    '?before=Infinity',
  ])
    assert.equal((await logs.GET(adminRequest(query))).status, 400);
  assert.deepEqual(statements, []);
  db.prepare(
    'INSERT INTO app_event_logs (id,event,created) VALUES (?,?,?)',
  ).run('older', 'account_checked', now - 10);
  db.prepare(
    'INSERT INTO app_event_logs (id,event,created) VALUES (?,?,?)',
  ).run('newer', 'account_checked', now);
  const response = await logs.GET(adminRequest('?before=' + now));
  assert.deepEqual(
    (await response.json()).events.map((row) => row.id),
    ['older'],
  );
});
