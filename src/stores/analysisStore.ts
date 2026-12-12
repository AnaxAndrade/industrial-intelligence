import { create } from 'zustand';
import type { FootageAnalysis, FootageSource } from '@/types';
import { useAppStore } from './appStore';
import { CURRENT_USER, SUPERVISORS } from '@/data/facilities';
import { DEMO_NOW } from '@/data/clock';
import { SAMPLE_CLIPS, type SampleClip } from '@/data/footageSamples';
import { RATING_META, buildAnalysis, type NewAnalysisInput } from '@/utils/footageAnalysis';
import { captureFrames } from '@/utils/video';
import { HOUR } from '@/utils/time';

interface AnalysisState {
  /** Newest first. Uploaded files live only for the browser session. */
  analyses: FootageAnalysis[];
  start: (input: NewAnalysisInput) => string;
  /** Stops a running analysis, or deletes a finished one */
  remove: (id: string) => void;
}

export function sampleSource(clip: SampleClip): FootageSource {
  return {
    kind: 'sample',
    fileName: clip.fileName,
    sizeBytes: Math.round(clip.durationSec * 1.35e6),
    mimeType: clip.fileName.endsWith('.mov') ? 'video/quicktime' : 'video/mp4',
    durationSec: clip.durationSec,
    durationEstimated: false,
    width: clip.width,
    height: clip.height,
    objectUrl: null,
    previewable: false,
    poster: null,
    sceneSeed: clip.sceneSeed,
  };
}

/** A few completed analyses so the history is not empty on first visit */
function seededAnalyses(): FootageAnalysis[] {
  const seeds: [SampleClip, string, number, string][] = [
    [SAMPLE_CLIPS[2], 'FA-1038', DEMO_NOW - 4 * 24 * HOUR - 3 * HOUR, SUPERVISORS[3]],
    [SAMPLE_CLIPS[0], 'FA-1041', DEMO_NOW - 2 * 24 * HOUR - 5 * HOUR, SUPERVISORS[0]],
    [SAMPLE_CLIPS[1], 'FA-1043', DEMO_NOW - 22 * HOUR, SUPERVISORS[1]],
  ];
  return seeds
    .map(([clip, id, createdAt, by]) =>
      buildAnalysis(
        { title: clip.title, source: sampleSource(clip), task: clip.task, modules: clip.modules, sensitivity: 'standard' },
        { id, createdAt, createdBy: by, complete: true },
      ),
    )
    .reverse();
}

const TICK_MS = 120;
const timers = new Map<string, ReturnType<typeof setInterval>>();
let seq = 1043;

export const useAnalysisStore = create<AnalysisState>((set, get) => {
  const find = (id: string) => get().analyses.find((a) => a.id === id);
  const patch = (id: string, p: Partial<FootageAnalysis>) => set((s) => ({ analyses: s.analyses.map((a) => (a.id === id ? { ...a, ...p } : a)) }));
  const stop = (id: string) => {
    clearInterval(timers.get(id));
    timers.delete(id);
  };

  async function finalize(id: string) {
    const a = find(id);
    if (!a) return;
    let findings = a.report.findings;
    if (a.source.objectUrl && a.source.previewable && findings.length) {
      const shots = await captureFrames(
        a.source.objectUrl,
        findings.map((f) => (f.startSec + f.endSec) / 2),
      );
      findings = findings.map((f, i) => ({ ...f, thumbnail: shots[i] ?? null }));
    }
    const cur = find(id);
    if (!cur) return; // removed while capturing
    const app = useAppStore.getState();
    patch(id, { status: 'complete', completedAt: app.simNow, elapsedMs: cur.totalMs, report: { ...cur.report, findings } });
    app.pushToast({
      tone: 'success',
      title: `Analysis complete: ${cur.title}`,
      body: `${RATING_META[cur.report.rating].label} · score ${cur.report.score} · ${cur.report.findings.length} finding${cur.report.findings.length === 1 ? '' : 's'}`,
      link: { to: `/analysis/${id}`, label: 'View report' },
    });
  }

  return {
    analyses: seededAnalyses(),

    start: (input) => {
      const id = `FA-${++seq}`;
      const a = buildAnalysis(input, { id, createdAt: useAppStore.getState().simNow, createdBy: CURRENT_USER.name });
      set((s) => ({ analyses: [a, ...s.analyses] }));
      timers.set(
        id,
        setInterval(() => {
          const cur = find(id);
          if (!cur) return stop(id);
          const elapsedMs = Math.min(cur.totalMs, cur.elapsedMs + TICK_MS);
          patch(id, { elapsedMs });
          if (elapsedMs >= cur.totalMs) {
            stop(id);
            void finalize(id);
          }
        }, TICK_MS),
      );
      return id;
    },

    remove: (id) => {
      stop(id);
      const a = find(id);
      set((s) => ({ analyses: s.analyses.filter((x) => x.id !== id) }));
      if (a?.source.objectUrl && !get().analyses.some((x) => x.source.objectUrl === a.source.objectUrl)) URL.revokeObjectURL(a.source.objectUrl);
    },

  };
});
