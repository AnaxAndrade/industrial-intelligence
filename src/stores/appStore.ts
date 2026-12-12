import { create } from 'zustand';
import type { AppNotification, DrawerEntry, ModuleFilter, Outage, ReviewStatus, RiskEvent, StreamStatus } from '@/types';
import { dataService } from '@/services/dataService';
import { DEFAULT_REPORT_MONTH, DEMO_NOW, DEMO_TODAY } from '@/data/clock';
import { CAMERA_BY_ID, CURRENT_USER, FACILITY_BY_ID, ZONES, ZONE_BY_ID, camerasOfZone } from '@/data/facilities';
import { CATEGORY_BY_ID, categoryName } from '@/data/modules';
import { REVIEW_META } from '@/utils/risk';
import { dateKey } from '@/utils/time';
import { hashString, mulberry32 } from '@/data/generator';

export interface Toast {
  id: string;
  title: string;
  body?: string;
  tone: 'success' | 'info' | 'warning' | 'critical';
  eventId?: string;
  /** Optional in-app link shown under the toast body */
  link?: { to: string; label: string };
}

interface AppState {
  // global filters
  facilityId: string; // 'all' or facility id
  module: ModuleFilter;
  timelineDate: string;
  reportMonth: string;
  // data
  events: RiskEvent[];
  outages: Outage[];
  cameraStatus: Record<string, StreamStatus>;
  // live simulation
  simNow: number;
  simRunning: boolean;
  simSpeed: number;
  simStep: number;
  ticksSinceStep: number;
  lastUpdate: number;
  connection: 'live' | 'paused' | 'reconnecting';
  // ui
  notifications: AppNotification[];
  toasts: Toast[];
  drawer: DrawerEntry[];
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  searchOpen: boolean;
  notificationsEnabled: { critical: boolean; warning: boolean; camera: boolean };

  setFacility: (id: string) => void;
  setModule: (m: ModuleFilter) => void;
  setTimelineDate: (d: string) => void;
  setReportMonth: (m: string) => void;
  updateEventStatus: (id: string, status: ReviewStatus, note?: string) => void;
  addNote: (id: string, note: string) => void;
  /** Adds events (e.g. findings logged from footage analysis), keeping the list sorted by start time */
  openDrawer: (e: DrawerEntry) => void;
  pushDrawer: (e: DrawerEntry) => void;
  popDrawer: () => void;
  closeDrawer: () => void;
  pushToast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllRead: () => void;
  toggleSidebar: () => void;
  setMobileNav: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setSimRunning: (r: boolean) => void;
  setSimSpeed: (s: number) => void;
  setNotificationPref: (k: keyof AppState['notificationsEnabled'], v: boolean) => void;
  tick: () => void;
  runSimStep: () => void;
  resetDemo: () => void;
}

let toastSeq = 0;
let notifSeq = 0;

const initialNotifications = (events: RiskEvent[]): AppNotification[] =>
  events
    .filter((e) => e.start_timestamp > DEMO_NOW - 3 * 3600_000 && (e.severity === 'critical' || e.status === 'new'))
    .slice(-8)
    .reverse()
    .map((e, i) => ({
      id: `n-init-${i}`,
      at: e.start_timestamp,
      title: `${e.severity === 'critical' ? 'Critical' : 'Warning'}: ${categoryName(e.category_id)}`,
      body: `${ZONE_BY_ID.get(e.zone_id)?.code} ${ZONE_BY_ID.get(e.zone_id)?.name} · ${FACILITY_BY_ID.get(e.facility_id)?.shortName}`,
      severity: e.severity,
      eventId: e.id,
      read: i > 2,
    }));

function initialData() {
  const events = dataService.getEvents();
  return {
    events,
    outages: dataService.getOutages(),
    cameraStatus: {} as Record<string, StreamStatus>,
    notifications: initialNotifications(events),
    simNow: DEMO_NOW,
    lastUpdate: DEMO_NOW,
    simStep: 0,
    ticksSinceStep: 0,
  };
}

/** Seconds between simulated live updates */
const STEP_EVERY = 14;

export const useAppStore = create<AppState>((set, get) => ({
  facilityId: 'fac-a',
  module: 'all',
  timelineDate: DEMO_TODAY,
  reportMonth: DEFAULT_REPORT_MONTH,
  ...initialData(),
  simRunning: true,
  simSpeed: 1,
  connection: 'live',
  toasts: [],
  drawer: [],
  sidebarCollapsed: false,
  mobileNavOpen: false,
  searchOpen: false,
  notificationsEnabled: { critical: true, warning: true, camera: true },

  setFacility: (facilityId) => set({ facilityId, drawer: [] }),
  setModule: (module) => set({ module }),
  setTimelineDate: (timelineDate) => set({ timelineDate }),
  setReportMonth: (reportMonth) => set({ reportMonth }),

  updateEventStatus: (id, status, note) => {
    const { simNow } = get();
    set((s) => ({
      events: s.events.map((e) =>
        e.id === id
          ? { ...e, status, reviewed_by: CURRENT_USER.name, history: [...e.history, { at: simNow, by: CURRENT_USER.name, action: status, note }] }
          : e,
      ),
    }));
    get().pushToast({ tone: 'success', title: `${id} → ${REVIEW_META[status].label}` });
  },
  addNote: (id, note) => {
    const { simNow } = get();
    set((s) => ({ events: s.events.map((e) => (e.id === id ? { ...e, history: [...e.history, { at: simNow, by: CURRENT_USER.name, action: 'note', note }] } : e)) }));
    get().pushToast({ tone: 'success', title: 'Note added' });
  },


  openDrawer: (entry) => set({ drawer: [entry] }),
  pushDrawer: (entry) => set((s) => ({ drawer: [...s.drawer, entry] })),
  popDrawer: () => set((s) => ({ drawer: s.drawer.slice(0, -1) })),
  closeDrawer: () => set({ drawer: [] }),

  pushToast: (t) => {
    const id = `t${++toastSeq}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    setTimeout(() => get().dismissToast(id), t.tone === 'critical' || t.link ? 7000 : 4000);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  markNotificationRead: (id) => set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
  markAllRead: () => set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setMobileNav: (mobileNavOpen) => set({ mobileNavOpen }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setSimRunning: (simRunning) => set({ simRunning, connection: simRunning ? 'live' : 'paused' }),
  setSimSpeed: (simSpeed) => set({ simSpeed }),
  setNotificationPref: (k, v) => set((s) => ({ notificationsEnabled: { ...s.notificationsEnabled, [k]: v } })),

  tick: () => {
    const s = get();
    if (!s.simRunning) return;
    // keep the simulated day inside operating hours: stop advancing at 19:55
    const next = Math.min(s.simNow + 1000 * s.simSpeed, DEMO_NOW + 5.4 * 3600_000);
    const ticks = s.ticksSinceStep + s.simSpeed;
    set({ simNow: next, lastUpdate: next, ticksSinceStep: ticks >= STEP_EVERY ? 0 : ticks });
    if (ticks >= STEP_EVERY) get().runSimStep();
  },

  runSimStep: () => {
    const s = get();
    const step = s.simStep;
    const now = s.simNow;
    const ongoing = s.events.filter((e) => e.end_timestamp === null);
    const notify = (n: Omit<AppNotification, 'id' | 'read' | 'at'>) => {
      const kind = n.severity === 'info' ? 'camera' : n.severity;
      if (!s.notificationsEnabled[kind as 'critical' | 'warning' | 'camera']) return;
      set((st) => ({ notifications: [{ ...n, id: `n${++notifSeq}`, at: now, read: false }, ...st.notifications].slice(0, 40) }));
      get().pushToast({ tone: n.severity === 'info' ? 'info' : n.severity, title: n.title, body: n.body, eventId: n.eventId });
    };
    const startEvent = (zoneId: string, categoryId: string, severity: 'warning' | 'critical', confidence: number) => {
      const zone = ZONE_BY_ID.get(zoneId)!;
      const cams = camerasOfZone(zoneId).filter((c) => (get().cameraStatus[c.id] ?? c.stream_status) !== 'offline');
      if (!cams.length) return;
      const r = mulberry32(hashString(`sim|${step}`));
      const cam = cams[Math.floor(r() * cams.length)];
      const cat = CATEGORY_BY_ID.get(categoryId)!;
      const lastNum = Math.max(...get().events.map((e) => parseInt(e.id.slice(3), 10)));
      const ev: RiskEvent = {
        id: `EV-${lastNum + 1}`,
        organization_id: 'org-1',
        facility_id: zone.facility_id,
        zone_id: zoneId,
        camera_id: cam.id,
        module_id: cat.module_id,
        category_id: categoryId,
        severity,
        confidence,
        status: 'new',
        start_timestamp: now,
        end_timestamp: null,
        duration_seconds: 0,
        description: `${cat.description} Detected live by ${cam.camera_identifier} (simulated).`,
        evidence_url: `demo://live/${cam.camera_identifier}`,
        thumbnail_url: `demo://thumb/${step}`,
        reviewed_by: null,
        history: [{ at: now, by: 'AI detection', action: 'created' }],
        measurements: [],
        seed: Math.floor(r() * 1e9),
        live: true,
      };
      set((st) => ({ events: [...st.events, ev] }));
      notify({ title: `${severity === 'critical' ? 'Critical' : 'Warning'}: ${cat.name}`, body: `${zone.code} ${zone.name} · ${FACILITY_BY_ID.get(zone.facility_id)!.shortName}`, severity, eventId: ev.id });
    };
    const endEvent = (id: string) =>
      set((st) => ({
        events: st.events.map((e) => (e.id === id ? { ...e, end_timestamp: now, duration_seconds: Math.round((now - e.start_timestamp) / 1000) } : e)),
      }));
    const setCamera = (camId: string, status: StreamStatus) => {
      set((st) => ({ cameraStatus: { ...st.cameraStatus, [camId]: status } }));
      const cam = CAMERA_BY_ID.get(camId)!;
      notify({ title: status === 'offline' ? `Camera offline: ${cam.camera_identifier}` : `Camera restored: ${cam.camera_identifier}`, body: `${cam.name} · ${FACILITY_BY_ID.get(cam.facility_id)!.shortName}`, severity: 'info' });
    };
    const ongoingIn = (zoneId: string) => ongoing.filter((e) => e.zone_id === zoneId);

    // Scripted opening sequence, then a deterministic pseudo-random walk
    const script: (() => void)[] = [
      () => startEvent('fa-z4', 'e-bending', 'warning', 0.84),
      () => ongoingIn('fa-z5').forEach((e) => endEvent(e.id)),
      () => setCamera('fa-z6-c1', 'offline'),
      () => startEvent('fa-z3', 's-machinery', 'critical', 0.93),
      () => ongoingIn('fa-z2').forEach((e) => endEvent(e.id)),
      () => ongoingIn('fa-z4').forEach((e) => endEvent(e.id)),
      () => startEvent('db-z4', 's-forklift-ped', 'warning', 0.89),
      () => setCamera('fa-z6-c1', 'online'),
      () => ongoingIn('fa-z3').forEach((e) => endEvent(e.id)),
    ];
    if (step < script.length) script[step]();
    else {
      const r = mulberry32(hashString(`walk|${step}`));
      if (ongoing.length >= 3 || (ongoing.length > 0 && r() < 0.45)) endEvent(ongoing[0].id);
      else {
        const candidates = ZONES.filter((z) => z.monitoring_status === 'active' && z.id !== 'fa-z1' && !ongoingIn(z.id).length);
        const zone = candidates[Math.floor(r() * candidates.length)];
        const cats = zone.profile.categories;
        const catId = cats[Math.floor(r() * cats.length)][0];
        startEvent(zone.id, catId, r() < 0.2 ? 'critical' : 'warning', Math.round((0.75 + r() * 0.23) * 100) / 100);
      }
    }
    set({ simStep: step + 1 });
  },

  resetDemo: () => {
    set({ ...initialData(), drawer: [], timelineDate: DEMO_TODAY, reportMonth: DEFAULT_REPORT_MONTH });
    get().pushToast({ tone: 'info', title: 'Demo data reset', body: 'All review changes and simulated events were cleared.' });
  },
}));

export const todayKey = () => dateKey(useAppStore.getState().simNow);
