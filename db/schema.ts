import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  primaryKey,
} from 'drizzle-orm/sqlite-core';
export const encounters = sqliteTable(
  'encounters',
  {
    id: text('id').primaryKey(),
    owner: text('owner').notNull(),
    name: text('name').notNull(),
    country: text('country').notNull(),
    place: text('place').notNull(),
    likes: text('likes').notNull(),
    notes: text('notes').notNull().default(''),
    wish: text('wish').notNull().default(''),
    connectionId: text('connection_id'),
    photo: text('photo'),
    created: integer('created').notNull(),
  },
  (t) => [
    index('encounters_owner_created').on(t.owner, t.created),
    uniqueIndex('encounters_owner_connection').on(t.owner, t.connectionId),
  ],
);
export const sharedGifts = sqliteTable(
  'shared_gifts',
  {
    id: text('id').primaryKey(),
    owner: text('owner').notNull(),
    encounter: text('encounter'),
    metadata: text('metadata').notNull(),
    recipientSeed: text('recipient_seed'),
    meetingPlace: text('meeting_place'),
    image: text('image'),
    audio: text('audio'),
    created: integer('created').notNull(),
  },
  (t) => [index('gifts_owner_created').on(t.owner, t.created)],
);
export const uploadLimits = sqliteTable('upload_limits', {
  id: text('id').primaryKey(),
  count: integer('count').notNull(),
  expires: integer('expires').notNull(),
});
export const profiles = sqliteTable('profiles', {
  owner: text('owner').primaryKey(),
  metadata: text('metadata').notNull(),
  updated: integer('updated').notNull(),
});
export const accountCollections = sqliteTable('account_collections', {
  accountHash: text('account_hash').primaryKey(),
  canonicalOwner: text('canonical_owner').notNull().unique(),
});
export const accountMembers = sqliteTable(
  'account_members',
  {
    browserOwner: text('browser_owner').primaryKey(),
    accountHash: text('account_hash').notNull(),
    canonicalOwner: text('canonical_owner').notNull(),
  },
  (t) => [
    index('account_members_account').on(t.accountHash),
    index('account_members_canonical').on(t.canonicalOwner),
  ],
);
export const profileConnections = sqliteTable(
  'profile_connections',
  {
    id: text('id').primaryKey(),
    ownerA: text('owner_a').notNull(),
    ownerB: text('owner_b').notNull(),
    place: text('place').notNull().default(''),
    created: integer('created').notNull(),
    updated: integer('updated').notNull(),
  },
  (t) => [uniqueIndex('connections_pair').on(t.ownerA, t.ownerB)],
);
export const appVisitors = sqliteTable('app_visitors', {
  id: text('id').primaryKey(),
  firstSeen: integer('first_seen').notNull(),
  lastSeen: integer('last_seen').notNull(),
});
export const appSettings = sqliteTable('app_settings', {
  id: integer('id').primaryKey(),
  generationLimit: integer('generation_limit').notNull(),
  quotaPeriod: text('quota_period').notNull(),
  measuredFrom: integer('measured_from').notNull(),
});
export const generationRuns = sqliteTable(
  'generation_runs',
  {
    id: text('id').primaryKey(),
    visitor: text('visitor').notNull(),
    giftType: text('gift_type').notNull(),
    day: integer('day').notNull(),
    status: text('status').notNull(),
    started: integer('started').notNull(),
    leaseUntil: integer('lease_until').notNull(),
    finished: integer('finished'),
  },
  (t) => [
    index('generation_visitor_day_status').on(
      t.visitor,
      t.day,
      t.status,
      t.leaseUntil,
    ),
    index('generation_status_finished').on(t.status, t.finished),
  ],
);
export const feedback = sqliteTable(
  'feedback',
  {
    id: text('id').primaryKey(),
    category: text('category').notNull(),
    rating: integer('rating'),
    ratings: text('ratings'),
    message: text('message').notNull(),
    locale: text('locale').notNull(),
    giftType: text('gift_type'),
    source: text('source').notNull(),
    created: integer('created').notNull(),
  },
  (t) => [index('feedback_created').on(t.created)],
);
export const receivedGifts = sqliteTable(
  'received_gifts',
  {
    id: text('id').primaryKey(),
    owner: text('owner').notNull(),
    source: text('source').notNull(),
    senderOwner: text('sender_owner'),
    metadata: text('metadata').notNull(),
    image: text('image'),
    audio: text('audio'),
    created: integer('created').notNull(),
  },
  (t) => [
    index('received_owner_created').on(t.owner, t.created),
    uniqueIndex('received_owner_source').on(t.owner, t.source),
  ],
);
export const privateCreatedGifts = sqliteTable(
  'private_created_gifts',
  {
    owner: text('owner').notNull(),
    clientId: text('client_id').notNull(),
    metadata: text('metadata').notNull(),
    image: text('image'),
    audio: text('audio'),
    originalImage: text('original_image'),
    fingerprint: text('fingerprint').notNull(),
    revision: integer('revision').notNull(),
    created: integer('created').notNull(),
    updated: integer('updated').notNull(),
    deleted: integer('deleted').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.owner, t.clientId] }),
    index('private_created_owner_created').on(t.owner, t.created),
  ],
);
export const giftClaims = sqliteTable('gift_claims', {
  source: text('source').primaryKey(),
  recipientOwner: text('recipient_owner').notNull(),
  created: integer('created').notNull(),
});

export const appEventLogs = sqliteTable(
  'app_event_logs',
  {
    id: text('id').primaryKey(),
    event: text('event').notNull(),
    status: integer('status'),
    code: text('code'),
    durationMs: integer('duration_ms'),
    ownerHash: text('owner_hash'),
    created: integer('created').notNull(),
  },
  (t) => [index('app_events_created_id').on(t.created, t.id)],
);
export const appEventLimits = sqliteTable(
  'app_event_limits',
  {
    id: text('id').primaryKey(),
    count: integer('count').notNull(),
    expires: integer('expires').notNull(),
  },
  (t) => [index('app_event_limits_expires').on(t.expires)],
);
