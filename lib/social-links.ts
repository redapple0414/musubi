/** Public profile links are rebuilt from a known service, never used as arbitrary URLs. */
export const socialServices = [
  {
    id: 'instagram',
    label: 'Instagram',
    hint: '@username or profile URL',
    supportsUsername: true,
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    hint: '@username or profile URL',
    supportsUsername: true,
  },
  {
    id: 'x',
    label: 'X',
    hint: '@username or profile URL',
    supportsUsername: true,
  },
  {
    id: 'youtube',
    label: 'YouTube',
    hint: '@handle or channel URL',
    supportsUsername: true,
  },
  {
    id: 'threads',
    label: 'Threads',
    hint: '@username or profile URL',
    supportsUsername: true,
  },
  {
    id: 'facebook',
    label: 'Facebook',
    hint: 'Username or profile URL',
    supportsUsername: true,
  },
  {
    id: 'snapchat',
    label: 'Snapchat',
    hint: 'Username or profile URL',
    supportsUsername: true,
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    hint: 'Profile name or linkedin.com/in/ URL',
    supportsUsername: true,
  },
  {
    id: 'github',
    label: 'GitHub',
    hint: 'Username or profile URL',
    supportsUsername: true,
  },
  {
    id: 'line',
    label: 'LINE',
    hint: 'Friend invitation URL from LINE',
    supportsUsername: false,
  },
] as const;

export type SocialService = (typeof socialServices)[number]['id'];
export type SocialLink = { service: SocialService; username: string };
export const MAX_SOCIAL_LINKS = 10;
export const MAX_SOCIAL_INPUT_LENGTH = 512;

export class SocialLinksError extends Error {
  readonly code: 'invalid' | 'too-many';
  readonly index?: number;
  constructor(code: 'invalid' | 'too-many', index?: number) {
    super(
      code === 'too-many'
        ? 'Choose up to 10 social profiles.'
        : 'Enter a valid social username or profile URL.',
    );
    this.name = 'SocialLinksError';
    this.code = code;
    this.index = index;
  }
}

const hosts: Record<SocialService, readonly string[]> = {
  instagram: ['instagram.com', 'www.instagram.com'],
  tiktok: ['tiktok.com', 'www.tiktok.com'],
  x: ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'],
  youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com'],
  threads: ['threads.com', 'www.threads.com', 'threads.net', 'www.threads.net'],
  facebook: ['facebook.com', 'www.facebook.com', 'm.facebook.com'],
  snapchat: ['snapchat.com', 'www.snapchat.com'],
  linkedin: ['linkedin.com', 'www.linkedin.com'],
  github: ['github.com', 'www.github.com'],
  line: ['line.me', 'lin.ee'],
};
const tracking = new Set([
  'igsh',
  'igshid',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'hl',
  'lang',
  'mibextid',
  'si',
  's',
  't',
  '_t',
  '_r',
]);
/* oxlint-disable eslint/no-control-regex -- Control and invisible characters must never become profile links. */
const invisible =
  /[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\\]/u;
/* oxlint-enable eslint/no-control-regex */
const simpleHandle = /^[A-Za-z0-9_.]{1,30}$/;
const unicodeHandle = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}_.·-]{0,99}$/u;
const reserved: Partial<Record<SocialService, readonly string[]>> = {
  instagram: [
    'accounts',
    'direct',
    'explore',
    'p',
    'reel',
    'reels',
    'stories',
    'about',
    'developer',
    'legal',
    'web',
  ],
  tiktok: [
    'login',
    'signup',
    'explore',
    'foryou',
    'discover',
    'search',
    'tag',
    'music',
  ],
  x: [
    'i',
    'intent',
    'home',
    'search',
    'explore',
    'settings',
    'messages',
    'notifications',
    'login',
    'logout',
    'signup',
    'compose',
    'share',
    'tos',
    'privacy',
  ],
  threads: ['login', 'signup', 'search', 'activity', 'settings'],
  facebook: [
    'login',
    'logout',
    'sharer',
    'sharer.php',
    'share.php',
    'l.php',
    'dialog',
    'watch',
    'reel',
    'reels',
    'groups',
    'events',
    'marketplace',
    'gaming',
    'help',
    'privacy',
    'settings',
    'recover',
    'photo.php',
  ],
  github: [
    'login',
    'logout',
    'join',
    'signup',
    'settings',
    'explore',
    'search',
    'marketplace',
    'topics',
    'features',
    'enterprise',
    'organizations',
    'orgs',
    'apps',
    'about',
    'contact',
    'security',
    'site',
    'sponsors',
  ],
};

function isService(value: unknown): value is SocialService {
  return (
    typeof value === 'string' &&
    socialServices.some((service) => service.id === value)
  );
}

function profileURL(value: string, service: SocialService): URL | null {
  if (!/^https:\/\//i.test(value)) return null;
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    !hosts[service].includes(url.hostname)
  )
    throw new SocialLinksError('invalid');
  if (/%(?:2f|5c|00|0[ad])/i.test(url.pathname))
    throw new SocialLinksError('invalid');
  for (const [key] of url.searchParams) {
    if (
      service === 'facebook' &&
      url.pathname === '/profile.php' &&
      key === 'id'
    )
      continue;
    if (!tracking.has(key)) throw new SocialLinksError('invalid');
  }
  return url;
}

function handleFromURL(url: URL, service: SocialService): string {
  const path = decodeURIComponent(url.pathname).replace(/\/$/, '');
  if (service === 'line') {
    if (url.search) throw new SocialLinksError('invalid');
    if (url.hostname === 'lin.ee' && /^\/[A-Za-z0-9_-]{1,100}$/.test(path))
      return 'https://lin.ee' + path;
    if (
      url.hostname === 'line.me' &&
      /^\/ti\/p\/[~A-Za-z0-9_-]{1,150}$/.test(path)
    )
      return 'https://line.me' + path;
    if (
      url.hostname === 'line.me' &&
      /^\/R\/ti\/p\/@[A-Za-z0-9._-]{1,100}$/.test(path)
    )
      return (
        'https://line.me/R/ti/p/' +
        encodeURIComponent(path.slice('/R/ti/p/'.length))
      );
    throw new SocialLinksError('invalid');
  }
  if (service === 'youtube') {
    if (/^\/channel\/UC[A-Za-z0-9_-]{22}$/.test(path))
      return 'https://www.youtube.com' + path;
    if (/^\/@[^/]+$/.test(path)) return path.slice(2);
    throw new SocialLinksError('invalid');
  }
  if (service === 'facebook' && path === '/profile.php') {
    const ids = url.searchParams.getAll('id');
    if (ids.length === 1 && /^[0-9]{1,30}$/.test(ids[0]))
      return 'https://www.facebook.com/profile.php?id=' + ids[0];
    throw new SocialLinksError('invalid');
  }
  if (service === 'snapchat' && /^\/add\/[^/]+$/.test(path))
    return path.slice(5);
  if (service === 'linkedin' && /^\/in\/[^/]+$/.test(path))
    return path.slice(4);
  if (
    (service === 'tiktok' || service === 'threads') &&
    /^\/@[^/]+$/.test(path)
  )
    return path.slice(2);
  if (
    !['snapchat', 'linkedin', 'tiktok', 'threads'].includes(service) &&
    /^\/[^/]+$/.test(path)
  )
    return path.slice(1);
  throw new SocialLinksError('invalid');
}

function normalizeEntry(raw: unknown): SocialLink {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new SocialLinksError('invalid');
  const entry = raw as Record<string, unknown>;
  if (!isService(entry.service) || typeof entry.username !== 'string')
    throw new SocialLinksError('invalid');
  const service = entry.service;
  const input = entry.username.trim();
  if (!input || input.length > MAX_SOCIAL_INPUT_LENGTH || invisible.test(input))
    throw new SocialLinksError('invalid');
  const url = profileURL(input, service);
  let username = url ? handleFromURL(url, service) : input.replace(/^@/, '');
  if (service === 'line') {
    if (!url) throw new SocialLinksError('invalid');
    return { service, username };
  }
  if (username.startsWith('https://')) return { service, username };
  // A URL, encoded separator or arbitrary scheme must never become a username.
  if (/[/:?#%@]/.test(username)) throw new SocialLinksError('invalid');
  let valid = false;
  switch (service) {
    case 'instagram':
    case 'threads':
      valid =
        simpleHandle.test(username) &&
        !username.endsWith('.') &&
        !username.includes('..');
      break;
    case 'tiktok':
      valid = /^[A-Za-z0-9_.]{1,24}$/.test(username) && !username.endsWith('.');
      break;
    case 'x':
      valid = /^[A-Za-z0-9_]{1,15}$/.test(username);
      break;
    case 'youtube':
      valid =
        username.length <= 100 &&
        unicodeHandle.test(username) &&
        !/[_.·-]$/.test(username);
      break;
    case 'facebook':
      valid =
        /^[A-Za-z0-9.]{1,100}$/.test(username) && !username.includes('..');
      break;
    case 'snapchat':
      valid = /^[A-Za-z][A-Za-z0-9._-]{1,13}[A-Za-z0-9]$/.test(username);
      break;
    case 'linkedin':
      valid = /^[\p{L}\p{M}\p{N}-]{1,100}$/u.test(username);
      break;
    case 'github':
      valid =
        username.length <= 39 &&
        /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(username);
      break;
  }
  if (!valid || reserved[service]?.includes(username.toLowerCase()))
    throw new SocialLinksError('invalid');
  if (service !== 'youtube' && service !== 'linkedin')
    username = username.toLowerCase();
  return { service, username };
}

/** Strict API/form validation. Undefined/null means no profiles; malformed entries throw. */
export function normalizeSocialLinks(raw: unknown): SocialLink[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new SocialLinksError('invalid');
  if (raw.length > MAX_SOCIAL_LINKS) throw new SocialLinksError('too-many');
  const links: SocialLink[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < raw.length; index++) {
    let link: SocialLink;
    try {
      link = normalizeEntry(raw[index]);
    } catch {
      throw new SocialLinksError('invalid', index);
    }
    const key = link.service + ':' + link.username;
    if (!seen.has(key)) {
      links.push(link);
      seen.add(key);
    }
  }
  return links;
}

/** Read untrusted legacy/local data without turning one broken entry into a broken page. */
export function safeSocialLinks(raw: unknown): SocialLink[] {
  if (!Array.isArray(raw)) return [];
  const valid: SocialLink[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, MAX_SOCIAL_LINKS)) {
    try {
      const link = normalizeEntry(item);
      const key = link.service + ':' + link.username;
      if (!seen.has(key)) {
        valid.push(link);
        seen.add(key);
      }
    } catch {
      /* Old or malformed profile data never produces an outbound link. */
    }
  }
  return valid;
}

export function socialProfileUrl(raw: SocialLink): string | null {
  let link: SocialLink;
  try {
    link = normalizeEntry(raw);
  } catch {
    return null;
  }
  const { service, username } = link;
  if (username.startsWith('https://')) return username;
  const handle = encodeURIComponent(username);
  switch (service) {
    case 'instagram':
      return 'https://www.instagram.com/' + handle + '/';
    case 'tiktok':
      return 'https://www.tiktok.com/@' + handle;
    case 'x':
      return 'https://x.com/' + handle;
    case 'youtube':
      return 'https://www.youtube.com/@' + handle;
    case 'threads':
      return 'https://www.threads.com/@' + handle;
    case 'facebook':
      return 'https://www.facebook.com/' + handle;
    case 'snapchat':
      return 'https://www.snapchat.com/add/' + handle;
    case 'linkedin':
      return 'https://www.linkedin.com/in/' + handle;
    case 'github':
      return 'https://github.com/' + handle;
    case 'line':
      return null;
  }
}

export function socialLinkDisplay(link: SocialLink): string {
  if (link.username.startsWith('https://')) {
    if (link.service === 'line')
      return link.username.replace(/^https:\/\//, '');
    if (link.service === 'youtube')
      return link.username.split('/').pop() || 'YouTube';
    if (link.service === 'facebook')
      return new URL(link.username).searchParams.get('id') || 'Facebook';
  }
  return '@' + link.username;
}
