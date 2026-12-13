/* oxlint-disable typescript/no-require-imports -- Client request concurrency contract tests. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const compiled = ts.transpileModule(
  fs.readFileSync('lib/gift-link-request.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
const requestModule = new Module('gift-link-request-tests');
requestModule._compile(compiled, 'gift-link-request.js');
const { giftLinkRequest, acknowledgeGiftLinkRequest, observeGiftLinkRequest } =
  requestModule.exports;

const retained = { retainUntilDelivered: true };
function identityFor(name) {
  return {
    owner: 'owner-' + name,
    metadata: name,
    image: null,
    audio: null,
    giftIdentity: 'saved-' + name,
  };
}

void test('StrictMode or a remount joins the same upload and receives its exact result', async () => {
  const identity = {
    owner: 'owner-1',
    metadata: '{"name":"Alex"}',
    image: new Blob(['image']),
    audio: null,
  };
  let calls = 0,
    finish;
  const create = () => {
    calls++;
    return new Promise((resolve) => {
      finish = resolve;
    });
  };
  const first = giftLinkRequest(identity, create);
  const remounted = giftLinkRequest({ ...identity }, create);
  assert.equal(first, remounted);
  await Promise.resolve();
  assert.equal(calls, 1);
  finish({ id: 'gift-1', profile: { bio: 'Hello' } });
  assert.deepEqual(await remounted, {
    id: 'gift-1',
    profile: { bio: 'Hello' },
  });
});

void test('another owner, profile snapshot, image or audio never shares the pending request', async () => {
  const identity = {
    owner: 'owner-2',
    metadata: '{"profile":"A"}',
    image: new Blob(['image']),
    audio: null,
  };
  let calls = 0;
  const requests = [
    identity,
    { ...identity, owner: 'other' },
    { ...identity, metadata: '{"profile":"B"}' },
    { ...identity, image: new Blob(['other image']) },
    { ...identity, audio: new Blob(['audio']) },
  ].map((key) => giftLinkRequest(key, async () => ++calls));
  assert.deepEqual(await Promise.all(requests), [1, 2, 3, 4, 5]);
});

void test('failed requests do not retry automatically and an explicit retry can create a link', async () => {
  const identity = {
    owner: 'owner-3',
    metadata: 'retry',
    image: null,
    audio: null,
  };
  let calls = 0;
  const failed = giftLinkRequest(identity, async () => {
    calls++;
    throw new Error('offline');
  });
  const joined = giftLinkRequest(identity, async () => {
    calls++;
    return 'unexpected';
  });
  assert.equal(failed, joined);
  await assert.rejects(failed, /offline/);
  await assert.rejects(joined, /offline/);
  assert.equal(calls, 1);
  const retried = await giftLinkRequest(identity, async () => {
    calls++;
    return 'link';
  });
  assert.equal(retried, 'link');
  assert.equal(calls, 2);
});

void test('completed requests are not cached when a later revoked gift is intentionally shared again', async () => {
  const identity = {
    owner: 'owner-4',
    metadata: 'reshare',
    image: null,
    audio: null,
  };
  const first = await giftLinkRequest(identity, async () => 'old-link');
  const second = await giftLinkRequest(identity, async () => 'new-link');
  assert.equal(first, 'old-link');
  assert.equal(second, 'new-link');
});

void test('closing a dialog detaches its observer; reopening the saved gift joins the pending upload', async () => {
  const identity = {
    ...identityFor('closed-pending'),
    image: new Blob(['art']),
  };
  let calls = 0,
    finish;
  const create = () => {
    calls++;
    return new Promise((resolve) => {
      finish = resolve;
    });
  };
  const request = giftLinkRequest(identity, create, retained);
  const firstEvents = [],
    secondEvents = [];
  const close = observeGiftLinkRequest(request, {
    onSuccess: (value) => firstEvents.push(value),
    onFailure: (value) => firstEvents.push(value),
    onWaitTimeout: () => firstEvents.push('timeout'),
  });
  close();
  // IndexedDB gives the reopened saved gift a fresh Blob object.
  const reopened = giftLinkRequest(
    { ...identity, image: new Blob(['art']) },
    create,
    retained,
  );
  assert.equal(reopened, request);
  const stop = observeGiftLinkRequest(reopened, {
    onSuccess: (value) => secondEvents.push(value),
    onFailure: (value) => secondEvents.push(value),
    onWaitTimeout: () => secondEvents.push('timeout'),
  });
  await Promise.resolve();
  finish('one-link');
  await reopened;
  assert.equal(calls, 1);
  assert.deepEqual(firstEvents, []);
  assert.deepEqual(secondEvents, ['one-link']);
  stop();
  acknowledgeGiftLinkRequest(request);
});

void test('late success while closed is retained until an open dialog remembers the link', async () => {
  const identity = identityFor('closed-success');
  let calls = 0;
  const request = giftLinkRequest(
    identity,
    async () => {
      calls++;
      return 'same-link';
    },
    retained,
  );
  await request;
  const reopened = giftLinkRequest(
    identity,
    async () => {
      calls++;
      return 'duplicate';
    },
    retained,
  );
  assert.equal(reopened, request);
  assert.equal(await reopened, 'same-link');
  assert.equal(calls, 1);
  acknowledgeGiftLinkRequest(request);
  // A deliberately revoked and re-shared gift can now receive a fresh link.
  assert.equal(
    await giftLinkRequest(identity, async () => 'new-link', retained),
    'new-link',
  );
  acknowledgeGiftLinkRequest(
    giftLinkRequest(identity, async () => 'unused', retained),
  );
});

void test('saved gift identity still isolates owners and changed gift metadata', async () => {
  const identity = identityFor('versioned');
  const requests = [
    identity,
    { ...identity, owner: 'another-owner' },
    { ...identity, metadata: 'fulfilled-daruma' },
  ].map((value, index) => giftLinkRequest(value, async () => index, retained));
  assert.deepEqual(await Promise.all(requests), [0, 1, 2]);
  requests.forEach(acknowledgeGiftLinkRequest);
});

void test('a stalled response body times out the wait, while retry and late completion use the same POST', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const identity = identityFor('stalled-body');
  let calls = 0,
    finishBody;
  const request = giftLinkRequest(
    identity,
    async () => {
      calls++;
      const response = {
        json: () =>
          new Promise((resolve) => {
            finishBody = resolve;
          }),
      };
      return response.json();
    },
    retained,
  );
  const events = [];
  const stop = observeGiftLinkRequest(request, {
    onSuccess: (value) => events.push(value),
    onFailure: (value) => events.push(value),
    onWaitTimeout: () => events.push('waited'),
  });
  await Promise.resolve();
  t.mock.timers.tick(30_000);
  assert.deepEqual(events, ['waited']);
  const retry = giftLinkRequest(
    identity,
    async () => {
      calls++;
      return 'duplicate';
    },
    retained,
  );
  assert.equal(retry, request);
  finishBody('completed-link');
  await request;
  assert.equal(calls, 1);
  assert.deepEqual(events, ['waited', 'completed-link']);
  stop();
  acknowledgeGiftLinkRequest(request);
});

void test('closing clears the waiting timer and never delivers a late result to the old gift', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let finish;
  const request = new Promise((resolve) => {
    finish = resolve;
  });
  const events = [];
  const close = observeGiftLinkRequest(request, {
    onSuccess: (value) => events.push(value),
    onFailure: (value) => events.push(value),
    onWaitTimeout: () => events.push('timeout'),
  });
  close();
  t.mock.timers.tick(30_000);
  finish('old-gift-link');
  await request;
  assert.deepEqual(events, []);
});

void test('a rejected retained upload reports failure and permits a fresh explicit retry', async () => {
  const identity = identityFor('retained-failure');
  let calls = 0;
  const request = giftLinkRequest(
    identity,
    async () => {
      calls++;
      throw new Error('offline');
    },
    retained,
  );
  const events = [];
  const stop = observeGiftLinkRequest(request, {
    onSuccess: () => events.push('unexpected'),
    onFailure: (reason) => events.push(reason.message),
    onWaitTimeout: () => events.push('timeout'),
  });
  await assert.rejects(request, /offline/);
  assert.deepEqual(events, ['offline']);
  assert.equal(calls, 1);
  const retry = giftLinkRequest(
    identity,
    async () => {
      calls++;
      return 'recovered';
    },
    retained,
  );
  assert.equal(await retry, 'recovered');
  assert.equal(calls, 2);
  stop();
  acknowledgeGiftLinkRequest(retry);
});

void test('undelivered completed results expire after 30 minutes', async () => {
  const identity = identityFor('expiry');
  const realNow = Date.now;
  let now = 1_000;
  Date.now = () => now;
  try {
    const first = giftLinkRequest(identity, async () => 'old-link', retained);
    await first;
    now += 30 * 60 * 1000;
    const later = giftLinkRequest(identity, async () => 'fresh-link', retained);
    assert.notEqual(later, first);
    assert.equal(await later, 'fresh-link');
    acknowledgeGiftLinkRequest(later);
  } finally {
    Date.now = realNow;
  }
});

void test('stalled retained uploads are capped without cancelling or duplicating existing ones', async () => {
  const jobs = [];
  const finishes = [];
  let calls = 0;
  for (let i = 0; i < 24; i++) {
    jobs.push(
      giftLinkRequest(
        identityFor('bounded-' + i),
        () => {
          calls++;
          return new Promise((resolve) => finishes.push(resolve));
        },
        retained,
      ),
    );
  }
  await Promise.resolve();
  await assert.rejects(
    giftLinkRequest(
      identityFor('overflow'),
      async () => {
        calls++;
        return 'should-not-upload';
      },
      retained,
    ),
    /cloudError/,
  );
  assert.equal(calls, 24);
  assert.equal(
    giftLinkRequest(
      identityFor('bounded-0'),
      async () => 'duplicate',
      retained,
    ),
    jobs[0],
  );
  finishes.forEach((finish, i) => finish('gift-' + i));
  await Promise.all(jobs);
  jobs.forEach(acknowledgeGiftLinkRequest);
});
