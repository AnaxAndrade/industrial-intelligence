# Ergopy Vision — Industrial Intelligence (frontend prototype)

Interactive prototype of an AI-powered industrial Safety & Ergonomics monitoring platform.
**All camera feeds, AI detections, notifications and live updates are simulated demo data.**

## Run
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build
```

## Screenshots
```bash
npm run screenshots              # every screen, pop-up and side panel
npm run screenshots -- reports   # only scenarios whose name matches "reports"
```
Images go to `screens/` (git-ignored); longer pages also get a full-length copy in `screens/full-page/`. The script starts its own dev server.

- **Google Chrome** is required.
- **ffmpeg** is optional. Without it the three upload screens (22–24) are skipped.
- The script finds things by button labels and page layout, so UI changes can break some shots. It lists any that fail.

## Demo sign-in
The demo opens on a sign-in page (`/login`). It is a demo gate, **not security**: everything runs in the browser.

| Email | Plan | Menus |
|---|---|---|
| `realtime@example.com` | Real-time + Footage | Everything |
| `footage@example.com` | Footage Analysis | Overview, Footage Analysis, Reports & Analytics, Settings |

**Password (both accounts):** `ergopy-demo`. The session lasts 12 hours, or until *Sign out* in the user menu.

The footage plan hides real-time features everywhere, not just in the menu: blocked routes redirect to Overview, the live simulation and its alerts are off, Overview shows footage-analysis figures, and Settings hides Notifications and Demo simulation. Accounts, the code check and per-plan routes live in `src/auth/access.ts`.

## Stack
React 18 · TypeScript · Vite · Tailwind CSS v4 · Recharts · React Router · Zustand · Lucide icons

## Structure
- `src/data/` — central mock layer: modules & categories registry, facilities/zones/cameras, deterministic seeded event generator, demo clock (anchored to Dec 2, 2026 14:30)
- `src/services/dataService.ts` — data-access abstraction (swap for real APIs)
- `src/stores/appStore.ts` — global state (filters, events, review workflow, drawer stack, notifications, live simulation)
- `src/utils/analytics.ts` — all derived figures (live zone status, timeline cells, daily summary, monthly report) — every screen uses the same functions, so totals stay consistent
- `src/components/` — shared UI (badges, KPI cards, filters, facility map, video player, event drawer)
- `src/features/` — pages: Overview, Real-time Monitoring, Footage Analysis, Daily Timeline, Events & Investigations, Reports, Facilities, Cameras, Settings
- `src/features/analysis/` + `src/utils/footageAnalysis.ts` + `src/stores/analysisStore.ts` — Footage Analysis: upload any video and get a simulated safety & ergonomics assessment

## Notes
- The product targets the US: imperial units, a 12-hour clock and month/day dates. The rules are in `CLAUDE.md`.
- Severity, AI confidence and review status are kept separate. Review actions never change severity.
- Rankings and rates are normalized per 100 monitored hours (operating time minus outages).
- Adding a module means adding a `MODULES` entry, its categories and zone `active_modules`. The shell and filters pick it up from there.
- Footage Analysis (`/analysis`): drag-and-drop any video, optionally describe the work task, pick modules and detection sensitivity (no facility or camera mapping needed), then get a report with a risk score, a findings timeline synced to the video, safety rule checks and PPE compliance, REBA/RULA and body-region load, and prioritized corrective actions. Findings can be exported to CSV or printed.
  - The file never leaves the browser; duration, resolution, a poster and evidence frames are read locally. No model runs: findings are seeded from the file metadata, the work-task description (keywords such as forklift, lifting or welding steer which risks appear) and the settings (same file + settings → same report). For the demo, every report has at least 3 findings per selected module (4 from 2 min of footage), including at least one critical and one warning, whatever the clip length. Replace `buildReport` in `src/utils/footageAnalysis.ts` with a real inference call to make it live.
  - Analyses of uploaded files live for the browser session only; three sample analyses are always present.
- Settings → Demo simulation lets you pause the simulation, speed it up (1× / 5× / 15×), trigger the next update, or reset the demo data.
