/**
 * Rebuilds every product screenshot in screens/.
 *
 *   npm run screenshots              all of them
 *   npm run screenshots -- reports   only scenarios whose name matches "reports"
 *
 * Needs Google Chrome. ffmpeg is only needed for the three upload screens (22–24).
 * It finds things by button labels and page layout, so update it when the UI changes.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'screens');
const W = 1440, H = 900;
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;

function stop(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const [{ chromium }, { createServer }] = await Promise.all([import('playwright-core'), import('vite')]).catch(() =>
  stop('Screenshots need the project packages. Run `npm install`, then `npm run screenshots` again.'),
);

const browser = await chromium.launch({ channel: 'chrome' }).catch((e) =>
  stop(
    /distribution .* is not found/i.test(e.message)
      ? 'Screenshots need Google Chrome, and it was not found on this computer.\n' +
          'Install it from https://www.google.com/chrome/ and run `npm run screenshots` again.\n' +
          'Nothing else in this project needs Chrome.'
      : `Google Chrome is installed but could not be started:\n${e.message}`,
  ),
);

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const TMP = mkdtempSync(join(tmpdir(), 'screenshots-'));
mkdirSync(join(OUT, 'full-page'), { recursive: true });

// Own dev server on a free port, so an app already running elsewhere is left alone
const server = await createServer({ root: ROOT, logLevel: 'error', server: { host: '127.0.0.1', port: 5199 } });
await server.listen();
const BASE = `http://127.0.0.1:${server.httpServer.address().port}`;

const newContext = (state) => browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, storageState: state, locale: 'en-US', timezoneId: 'America/New_York' });
const failures = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function settle(page, ms = 1400) {
  await page.evaluate(() => document.fonts.ready);
  await sleep(ms);
}
async function clearToasts(page) {
  const b = page.locator('button[aria-label="Dismiss"]');
  while (await b.count()) await b.first().click();
  await sleep(150);
}
/**
 * Native date and time inputs follow the computer's region, which Chrome can't be told to override
 * (on macOS at least). Draw the US format over them for the moment of the capture.
 */
async function capture(page, path) {
  await page.evaluate(() => {
    const hide = document.createElement('style');
    hide.dataset.shotLabel = '';
    hide.textContent = 'input[data-shot-hidden]::-webkit-datetime-edit { opacity: 0 }';
    document.head.append(hide);
    for (const input of document.querySelectorAll('input[type="date"], input[type="time"]')) {
      if (!input.value) continue;
      let text;
      if (input.type === 'date') {
        const [y, m, d] = input.value.split('-');
        text = `${m}/${d}/${y}`;
      } else {
        const [h, m] = input.value.split(':').map(Number);
        text = `${String(h % 12 || 12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
      }
      const parent = input.parentElement;
      parent.dataset.shotPosition = parent.style.position;
      if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
      const css = getComputedStyle(input);
      const label = document.createElement('span');
      label.dataset.shotLabel = '';
      label.textContent = text;
      Object.assign(label.style, {
        position: 'absolute',
        left: `${input.offsetLeft + parseFloat(css.borderLeftWidth) + parseFloat(css.paddingLeft)}px`,
        top: `${input.offsetTop}px`,
        lineHeight: `${input.offsetHeight}px`,
        fontFamily: css.fontFamily,
        fontSize: css.fontSize,
        color: css.color,
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
      });
      input.dataset.shotHidden = '';
      input.after(label);
    }
  });
  await page.screenshot({ path });
  await page.evaluate(() => {
    document.querySelectorAll('[data-shot-label]').forEach((label) => label.remove());
    document.querySelectorAll('[data-shot-hidden]').forEach((input) => {
      input.parentElement.style.position = input.parentElement.dataset.shotPosition;
      delete input.dataset.shotHidden;
      delete input.parentElement.dataset.shotPosition;
    });
  });
}
async function shot(page, name, { toasts = false } = {}) {
  if (!toasts) await clearToasts(page);
  await capture(page, `${OUT}/${name}.png`);
  console.log('ok', name);
}
/** Whole page in one image: grow the viewport to the document height. */
async function full(page, name, minHeight = 0) {
  await clearToasts(page);
  const h = Math.max(minHeight, await page.evaluate(() => document.documentElement.scrollHeight));
  if (h <= H) return;
  await page.setViewportSize({ width: W, height: h });
  await sleep(900);
  await clearToasts(page);
  await capture(page, `${OUT}/full-page/${name}.png`);
  console.log('ok full', name);
  await page.setViewportSize({ width: W, height: H });
  await sleep(400);
}
/** A fresh load per scenario keeps the demo data clean and free of live toasts. */
async function scene(ctx, name, path, fn) {
  if (only && !only.test(name)) return;
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  try {
    await page.goto(BASE + path);
    await settle(page);
    await fn(page);
  } catch (e) {
    failures.push(`${name}: ${e.message.split('\n')[0]}`);
  }
  await page.close();
}
const tab = (page, name) => page.getByRole('tab', { name }).first();
const facility = (page, v) => page.locator('header select[aria-label="Facility"]').selectOption(v);
const panel = (page) => page.locator('aside[aria-label="Detail panel"]');
const nav = (page, href) => page.locator(`nav a[href="${href}"]`).first().click();

// ─── Sign in ──────────────────────────────────────────────────────────────────
const alertOn = (page) =>
  page.waitForFunction(() => [...document.querySelectorAll('aside div')].some((d) => d.textContent === 'Proximity alert' && d.className.includes('opacity-100')), null, { timeout: 12000 });

async function signIn(email, record) {
  const ctx = await newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login`);
  await settle(page);
  if (record) {
    await alertOn(page); await sleep(400);
    await shot(page, '01-login');
  }
  await page.fill('#email', email);
  await page.fill('#code', 'ergopy-demo');
  if (record) {
    await alertOn(page); await sleep(400);
    await shot(page, '02-login-filled');
  }
  await page.getByRole('button', { name: /Sign in/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  await settle(page);
  const state = await ctx.storageState();
  await ctx.close();
  return state;
}
const rtState = await signIn('realtime@example.com', !only || only.test('login'));
const ftState = await signIn('footage@example.com', false);
const rt = await newContext(rtState);
const ft = await newContext(ftState);

// ─── Overview ─────────────────────────────────────────────────────────────────
await scene(rt, 'overview', '/', async (p) => {
  await shot(p, '03-overview');
  await full(p, '03-overview');
  await p.getByRole('button', { name: /^Notifications/ }).click(); await sleep(500);
  await shot(p, '04-overview-notifications');
  await p.mouse.click(700, 30);
  await p.getByRole('button', { name: 'User menu' }).click(); await sleep(500);
  await shot(p, '05-overview-user-menu');
  await p.mouse.click(700, 30);
  await p.keyboard.press('Meta+k'); await sleep(500);
  await shot(p, '06-search-palette');
  await p.keyboard.type('forklift'); await sleep(600);
  await shot(p, '07-search-results');
});

// ─── Real-time monitoring ─────────────────────────────────────────────────────
await scene(rt, 'realtime', '/monitoring', async (p) => {
  await shot(p, '10-realtime-map');
  await full(p, '10-realtime-map');
  await tab(p, 'Cameras').click(); await sleep(900);
  await shot(p, '11-realtime-cameras');
  await full(p, '11-realtime-cameras');
  await tab(p, 'List').click(); await sleep(600);
  await shot(p, '12-realtime-zone-list');
  await facility(p, 'all'); await sleep(900);
  await tab(p, 'Map').click(); await sleep(900);
  await shot(p, '13-realtime-all-facilities');
  await full(p, '13-realtime-all-facilities');
});
await scene(rt, 'realtime-panels', '/monitoring', async (p) => {
  await p.locator('main .scroll-thin button').first().click(); await sleep(900);
  await shot(p, '14-realtime-event-panel');
  await full(p, '14-realtime-event-panel-tall', 1600);
  await panel(p).getByRole('button', { name: /Full footage/ }).click(); await sleep(900);
  await shot(p, '15-full-footage-modal');
  await p.getByRole('button', { name: 'Close', exact: true }).click();
  await panel(p).getByRole('button', { name: /Add note/ }).click();
  await panel(p).locator('textarea').fill('Spoke with the shift lead. Pedestrian walkway to be re-marked before next shift.');
  await sleep(400);
  await shot(p, '16-event-panel-add-note');
  await p.getByRole('button', { name: 'Close panel' }).click();
  const zones = p.locator('main svg g[role="button"][aria-pressed]');
  const critical = p.locator('main svg g[role="button"][aria-pressed][aria-label*="Critical"]');
  await ((await critical.count()) ? critical : zones).first().click({ position: { x: 60, y: 110 } }); await sleep(1000);
  await shot(p, '17-realtime-zone-panel');
  await full(p, '17-realtime-zone-panel-tall', 1600);
  await p.getByRole('button', { name: 'Close panel' }).click();
  await p.locator('main svg g[aria-label^="Camera "][aria-label$="(online)"]').first().click(); await sleep(1000);
  await shot(p, '18-realtime-camera-panel');
  await full(p, '18-realtime-camera-panel-tall', 1500);
});
// Drive the simulation forward so a live critical alert is on screen
await scene(rt, 'realtime-live-alert', '/settings', async (p) => {
  for (let i = 0; i < 4; i++) await p.getByRole('button', { name: /Trigger next update/ }).click();
  await nav(p, '/monitoring'); await sleep(1200);
  await shot(p, '19-realtime-live-alerts', { toasts: true });
});

// ─── Footage analysis ─────────────────────────────────────────────────────────
await scene(rt, 'analysis', '/analysis', async (p) => {
  await shot(p, '20-footage-analysis');
  await full(p, '20-footage-analysis');
  await p.getByRole('button', { name: /What the report includes/ }).click(); await sleep(500);
  await shot(p, '21-footage-analysis-whats-included');

  if (!hasFfmpeg) return;

  // Build a short clip from the app's own simulated scene, to walk through the upload flow
  await p.locator('main a[href^="/analysis/FA-"]').first().click(); await settle(p);
  const svg = await p.locator('.scroll-mt-20 svg[preserveAspectRatio]').first().evaluate((e) => e.outerHTML)
    .catch(() => p.locator('.scroll-mt-20 svg').evaluateAll((l) => l.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0].outerHTML));
  const artCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const art = await artCtx.newPage();
  await art.setContent(`<style>body{margin:0;background:#0f172a}svg{display:block;width:1280px!important;height:720px!important}</style>${svg}`);
  await sleep(800);
  await art.screenshot({ path: `${TMP}/frame.png` });
  await artCtx.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-framerate', '10', '-i', `${TMP}/frame.png`, '-t', '150', '-vf', 'scale=1280:720', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-b:v', '3M', '-minrate', '3M', '-maxrate', '3M', '-bufsize', '3M', '-x264-params', 'nal-hrd=cbr', `${TMP}/loading-dock_shift-B.mp4`]);
  await nav(p, '/analysis'); await sleep(600);
  await p.locator('input[type="file"]').setInputFiles(`${TMP}/loading-dock_shift-B.mp4`);
  await p.getByRole('button', { name: /Start analysis/ }).waitFor();
  await p.getByPlaceholder('e.g. Manual palletizing').fill('Truck loading / unloading');
  await sleep(700);
  await shot(p, '22-footage-new-analysis-setup');
  await full(p, '22-footage-new-analysis-setup');
  await p.getByRole('button', { name: /Start analysis/ }).click();
  await p.waitForFunction(() => Number(document.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')) >= 60, null, { timeout: 60000 });
  await shot(p, '23-footage-analyzing');
  await full(p, '23-footage-analyzing');
  await p.getByText('Footage review').waitFor({ timeout: 60000 });
  await sleep(2500);
  await shot(p, '24-footage-report-uploaded');
});
await scene(rt, 'report', '/analysis/FA-1043', async (p) => {
  await shot(p, '25-footage-report');
  await full(p, '25-footage-report');
  await p.getByRole('button', { name: /^Details/ }).filter({ visible: true }).first().click(); await sleep(500);
  await p.getByRole('heading', { name: 'Findings' }).evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 80));
  await sleep(600);
  await shot(p, '26-footage-report-finding-detail');
  await p.getByRole('heading', { name: /Safety assessment/ }).evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 80));
  await sleep(600);
  await shot(p, '27-footage-report-safety-ergonomics');
});

// ─── Daily timeline ───────────────────────────────────────────────────────────
await scene(rt, 'timeline', '/timeline', async (p) => {
  await shot(p, '30-daily-timeline');
  await full(p, '30-daily-timeline');
  const cells = p.locator('main button[aria-label*=":"][aria-label$="Critical"]');
  await cells.first().hover(); await sleep(500);
  await shot(p, '31-timeline-hover-tooltip');
  await p.mouse.move(5, 5);
  const multi = p.locator('main button[aria-label*=":"]:has(span)');
  await multi.last().click(); await p.mouse.move(5, 5); await sleep(900);
  await shot(p, '32-timeline-interval-events-panel');
  await panel(p).locator('button').filter({ hasText: /./ }).nth(0).click(); await sleep(900);
  await shot(p, '33-timeline-event-panel');
});
await scene(rt, 'timeline-ergo', '/timeline', async (p) => {
  await tab(p, 'Ergonomics').click(); await sleep(900);
  await p.getByLabel('Exposure intensity').check(); await sleep(600);
  await shot(p, '34-timeline-ergonomics-intensity');
});

// ─── Events & investigations ──────────────────────────────────────────────────
await scene(rt, 'events', '/events', async (p) => {
  await shot(p, '40-events');
  await full(p, '40-events');
  await p.getByRole('button', { name: /^Filters/ }).click(); await sleep(500);
  await shot(p, '41-events-filters');
  await p.getByRole('button', { name: /^Filters/ }).click();
  for (const i of [0, 1, 2]) await p.locator('tbody input[type="checkbox"]').nth(i).check();
  await sleep(400);
  await shot(p, '42-events-bulk-actions');
  await p.getByRole('button', { name: 'Clear', exact: true }).click();
  await p.locator('tbody tr', { hasText: 'Critical' }).first().locator('td').nth(2).click(); await sleep(900);
  await shot(p, '43-events-detail-panel');
  await panel(p).getByRole('button', { name: /Open details/ }).click(); await settle(p);
  await shot(p, '44-event-detail-page');
  await full(p, '44-event-detail-page');
  await p.getByRole('button', { name: /Add note/ }).click();
  await p.locator('textarea').fill('Reviewed footage. Marked walkway was blocked by staged pallets; area cleared and team briefed.');
  await sleep(400);
  await shot(p, '45-event-detail-add-note');
  await p.getByRole('button', { name: 'Save note' }).click(); await sleep(500);
  const ack = p.getByRole('button', { name: 'Acknowledge', exact: true });
  if (await ack.count()) await ack.click();
  await p.getByRole('button', { name: 'Investigate', exact: true }).click(); await sleep(600);
  await full(p, '46-event-detail-investigating');
});

// ─── Reports ──────────────────────────────────────────────────────────────────
await scene(rt, 'reports', '/reports', async (p) => {
  await shot(p, '50-reports');
  await full(p, '50-reports');
  await p.getByRole('button', { name: /Export/ }).click(); await sleep(400);
  await shot(p, '51-reports-export-menu');
  await p.mouse.click(600, 30);
  await tab(p, 'Safety').click(); await sleep(1500);
  await shot(p, '52-reports-safety');
  await full(p, '52-reports-safety');
  await tab(p, 'Ergonomics').click(); await sleep(1500);
  await shot(p, '53-reports-ergonomics');
  await full(p, '53-reports-ergonomics');
  await tab(p, 'All modules').click(); await sleep(900);
  await facility(p, 'all'); await sleep(1500);
  await shot(p, '54-reports-all-facilities');
  await full(p, '54-reports-all-facilities');
});
await scene(rt, 'reports-panel', '/reports', async (p) => {
  await p.locator('main td button[title*="events"]:not([disabled])').nth(12).click(); await sleep(900);
  await shot(p, '55-reports-peak-time-events-panel');
});
await scene(rt, 'automated', '/reports', async (p) => {
  await p.getByRole('button', { name: /Activate automated reporting/ }).click(); await sleep(600);
  await shot(p, '56-automated-reporting-dialog');
  const input = p.getByRole('dialog').locator('input[type="email"]');
  for (const e of ['safety.manager@example.com', 'plant.director@example.com']) { await input.fill(e); await input.press('Enter'); }
  await tab(p, 'PDF + CSV').click();
  await tab(p, 'Weekly').click(); await sleep(500);
  await shot(p, '57-automated-reporting-weekly');
  await p.getByRole('button', { name: 'Schedule details' }).click(); await sleep(500);
  await shot(p, '58-automated-reporting-schedule-details');
  await p.getByRole('button', { name: 'Confirm' }).click(); await sleep(700);
  await shot(p, '59-automated-reporting-activated', { toasts: true });
});

// ─── Facilities, cameras, settings ────────────────────────────────────────────
await scene(rt, 'facilities', '/facilities', async (p) => {
  await shot(p, '60-facilities-zones');
  await full(p, '60-facilities-zones');
  await facility(p, 'all'); await sleep(800);
  await full(p, '61-facilities-all');
  await p.locator('main tbody tr', { hasText: 'Critical' }).first().click(); await sleep(900);
  await shot(p, '62-facilities-zone-panel');
});
await scene(rt, 'cameras', '/cameras', async (p) => {
  await shot(p, '70-cameras-grid');
  await full(p, '70-cameras-grid');
  await tab(p, 'Table').click(); await sleep(700);
  await shot(p, '71-cameras-table');
  await full(p, '71-cameras-table');
  await tab(p, 'Grid').click(); await sleep(700);
  await p.locator('main button.card', { hasText: 'Z2 Line End' }).click(); await sleep(900);
  await shot(p, '72-camera-panel');
});
await scene(rt, 'settings', '/settings', async (p) => {
  await shot(p, '80-settings');
  await full(p, '80-settings');
});

// ─── Footage-only plan ────────────────────────────────────────────────────────
await scene(ft, 'footageplan-overview', '/', async (p) => {
  await shot(p, '90-footage-plan-overview');
  await full(p, '90-footage-plan-overview');
});
await scene(ft, 'footageplan-reports', '/reports', async (p) => {
  await shot(p, '91-footage-plan-reports');
});
await scene(ft, 'footageplan-settings', '/settings', async (p) => {
  await shot(p, '92-footage-plan-settings');
});

await browser.close();
await server.close();
rmSync(TMP, { recursive: true, force: true });

if (!hasFfmpeg) console.warn('\nSkipped the upload screens (22–24): ffmpeg is not installed. On macOS: brew install ffmpeg');
if (failures.length) {
  console.error(`\n${failures.length} scenario(s) failed, probably because the UI changed:\n${failures.join('\n')}`);
  process.exitCode = 1;
} else console.log(`\nDone. Screenshots are in ${OUT}`);
