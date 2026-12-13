# Ergopy Vision

Frontend prototype of an industrial safety and ergonomics monitoring product. All data is simulated. See README.md.

## US market

The main audience is in the US. Use US conventions in all UI text, demo data, exports and screenshots:

- Imperial units: ft, in, lb, mph, °F. No metric units.
- 12-hour clock (2:30 PM) through `fmtTime`, `fmtTimeSec` and `fmtHour` in `src/utils/time.ts`.
- Month before day (Dec 2, 2026), and `'en-US'` for any `toLocale…` call.
- US English spelling.

## Screenshots

`npm run screenshots` rebuilds `screens/` (git-ignored) with `scripts/screenshots.mjs`. The script finds things by button labels and page layout, so update it when you change those.
