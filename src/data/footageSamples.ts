import type { ModuleId } from '@/types';

/**
 * Demo library of recordings for the Footage Analysis page. They have no
 * video file: playback uses the same procedurally drawn scene as the
 * simulated camera feeds.
 */
export interface SampleClip {
  id: string;
  title: string;
  fileName: string;
  durationSec: number;
  task: string;
  modules: ModuleId[];
  sceneSeed: number;
  width: number;
  height: number;
}

export const SAMPLE_CLIPS: SampleClip[] = [
  {
    id: 'sample-forklift',
    title: 'Forklift crossing — shift A',
    fileName: 'FA-Z5_forklift-crossing_shiftA.mp4',
    durationSec: 162,
    task: 'Forklift and pedestrian traffic at the dock crossing',
    modules: ['safety'],
    sceneSeed: 41817,
    width: 1920,
    height: 1080,
  },
  {
    id: 'sample-assembly',
    title: 'Assembly line — manual stations 1–4',
    fileName: 'FA-Z2_line-stations_1-4.mp4',
    durationSec: 255,
    task: 'Pump housing assembly and component kitting',
    modules: ['safety', 'ergonomics'],
    sceneSeed: 1000,
    width: 2560,
    height: 1440,
  },
  {
    id: 'sample-pickpack',
    title: 'Pick & pack — repetitive handling',
    fileName: 'DB-Z3_pick-pack_stations-9-16.mov',
    durationSec: 185,
    task: 'Order picking and case packing',
    modules: ['safety', 'ergonomics'],
    sceneSeed: 1279,
    width: 1920,
    height: 1080,
  },
];

/** Typical work tasks offered as suggestions in the upload form */
export const TASK_SUGGESTIONS = [
  'Manual palletizing',
  'Truck loading / unloading',
  'Component kitting and lifting',
  'Order picking and case packing',
  'Machine loading and unloading',
  'Welding and grinding',
  'Forklift and pedestrian traffic',
  'Work at height / scaffolding',
  'Material handling with crane or hoist',
];
