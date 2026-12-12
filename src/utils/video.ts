/**
 * Browser-side helpers for local video files: read metadata and capture still
 * frames. Everything runs on the user's device; nothing is uploaded.
 */

function once(el: HTMLMediaElement, event: string, ms: number) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      el.removeEventListener(event, ok);
      el.removeEventListener('error', fail);
    };
    const ok = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error('Media error'));
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for ${event}`));
    }, ms);
    el.addEventListener(event, ok);
    el.addEventListener('error', fail);
  });
}

function makeVideo(url: string) {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.src = url;
  return v;
}

function release(v: HTMLVideoElement) {
  v.removeAttribute('src');
  v.load();
}

async function grab(v: HTMLVideoElement, t: number, width: number): Promise<string> {
  if (Math.abs(v.currentTime - t) > 0.01) {
    v.currentTime = t;
    await once(v, 'seeked', 5000);
  } else if (v.readyState < 2) {
    await once(v, 'loadeddata', 5000);
  }
  const canvas = document.createElement('canvas');
  const ratio = v.videoWidth ? v.videoHeight / v.videoWidth : 9 / 16;
  canvas.width = width;
  canvas.height = Math.round(width * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

export interface VideoMeta {
  durationSec: number | null;
  width: number | null;
  height: number | null;
  /** The browser can decode frames (playback and evidence capture will work) */
  previewable: boolean;
  poster: string | null;
}

/** Reads duration / resolution and captures a poster frame. Never throws. */
export async function readVideoMeta(url: string): Promise<VideoMeta> {
  const v = makeVideo(url);
  try {
    await once(v, 'loadedmetadata', 8000);
    const d = v.duration;
    const durationSec = isFinite(d) && d > 0 ? d : null;
    const width = v.videoWidth || null;
    const height = v.videoHeight || null;
    let poster: string | null = null;
    if (durationSec && width) {
      try {
        poster = await grab(v, Math.min(1, durationSec * 0.1), 480);
      } catch {
        poster = null;
      }
    }
    return { durationSec, width, height, previewable: !!poster, poster };
  } catch {
    return { durationSec: null, width: null, height: null, previewable: false, poster: null };
  } finally {
    release(v);
  }
}

/** Captures one JPEG frame per timestamp (seconds). Failed frames are null. */
export async function captureFrames(url: string, times: number[], width = 320): Promise<(string | null)[]> {
  const v = makeVideo(url);
  const out: (string | null)[] = [];
  try {
    await once(v, 'loadeddata', 8000);
    for (const t of times) {
      try {
        out.push(await grab(v, Math.max(0, Math.min(t, (v.duration || t) - 0.05)), width));
      } catch {
        out.push(null);
      }
    }
  } catch {
    while (out.length < times.length) out.push(null);
  } finally {
    release(v);
  }
  return out;
}
