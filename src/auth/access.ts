/**
 * Demo access gate. NOT security: everything here runs in the browser and can be
 * bypassed by anyone with devtools. It exists to show two product plans and keep
 * casual visitors out.
 *
 * - Only two accounts exist, sharing one password. Emails and password are stored as
 *   hashes so they don't show up in the bundle as text.
 */

export type Plan = 'realtime' | 'footage';

export const PLAN_META: Record<Plan, { label: string; short: string; description: string }> = {
  realtime: { label: 'Real-time + Footage', short: 'Real-time', description: 'Live camera monitoring, timelines, facilities and cameras, plus footage analysis' },
  footage: { label: 'Footage Analysis', short: 'Footage', description: 'Upload recorded footage and get safety & ergonomics reports' },
};

/** cyrb53: small non-cryptographic hash, enough to keep the emails out of plain text. */
function cyrb53(str: string, seed = 0x51e9): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const ACCOUNTS: Record<string, Plan> = {
  '13z0btjztci': 'realtime',
  '2cuu8tb5ixv': 'footage',
};

/** Hash of the shared demo password. To change it: cyrb53(`pw|${newPassword}`). */
const PASSWORD_HASH = '1a3mcajugiu';

export function verifyCredentials(email: string, password: string): Plan | null {
  const plan = ACCOUNTS[cyrb53(email.trim().toLowerCase())];
  if (!plan) return null;
  return cyrb53(`pw|${password.trim()}`) === PASSWORD_HASH ? plan : null;
}

// ─── Route access ──────────────────────────────────────────────────────────────

/** Top-level routes each plan can open. Detail routes (e.g. /analysis/:id) follow their parent. */
const PLAN_ROUTES: Record<Plan, string[] | 'all'> = {
  realtime: 'all',
  footage: ['/', '/analysis', '/reports', '/settings'],
};

export function canAccess(plan: Plan, path: string): boolean {
  const routes = PLAN_ROUTES[plan];
  if (routes === 'all') return true;
  return routes.some((r) => (r === '/' ? path === '/' : path === r || path.startsWith(`${r}/`)));
}

/** Whether the plan includes the live camera feed (simulation, live alerts, timeline, cameras). */
export const hasRealtime = (plan: Plan) => plan === 'realtime';
