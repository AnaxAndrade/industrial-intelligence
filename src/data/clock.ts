/**
 * Demo clock. All mock data is anchored to this moment so the prototype is
 * deterministic regardless of when it is opened. The live simulation advances
 * a virtual clock from here.
 */
export const DEMO_TODAY = '2026-12-02';
export const DEMO_NOW = new Date(2026, 11, 2, 14, 30, 0).getTime();
export const DATA_START = '2026-08-01';
export const DEFAULT_REPORT_MONTH = '2026-11';
