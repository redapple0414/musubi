import type { Allowance } from './app-usage';
let pending: Promise<Allowance> | undefined;
let fallbackId: string | undefined;
function browserId() {
  let old: string | null = null;
  try {
    old = localStorage.getItem('musubi-visitor-id');
  } catch {}
  if (old && /^[a-f0-9]{64}$/.test(old)) return old;
  const next = (fallbackId ||= Array.from(
    crypto.getRandomValues(new Uint8Array(32)),
    (n) => n.toString(16).padStart(2, '0'),
  ).join(''));
  try {
    localStorage.setItem('musubi-visitor-id', next);
  } catch {}
  return next;
}
export function visitSession(refresh = false): Promise<Allowance> {
  if (refresh) pending = undefined;
  return (pending ||= fetch('/api/visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ browserId: browserId() }),
  })
    .then(async (r) => {
      if (!r.ok) throw new Error('failed');
      return (await r.json()) as Allowance;
    })
    .catch((error) => {
      pending = undefined;
      throw error;
    }));
}
